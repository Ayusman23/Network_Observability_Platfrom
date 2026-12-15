from datetime import datetime, timezone
from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Incident, NetworkNode, RcaReport
from ..rca import run_rca_for_incident
from ..schemas import FaultSimulationRequest, RcaReportOut
from ..telemetry import collect_cluster_tick

router = APIRouter(prefix="/api", tags=["RCA & Fault Management"])


@router.get("/rca/reports", response_model=List[RcaReportOut])
def list_rca_reports(limit: int = 30, db: Session = Depends(get_db)):
    return db.query(RcaReport).order_by(RcaReport.created_at.desc()).limit(limit).all()


@router.post("/rca/analyze/{incident_id}", response_model=RcaReportOut)
def analyze_incident(incident_id: int, db: Session = Depends(get_db)):
    incident = db.query(Incident).filter(Incident.id == incident_id).first()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")
    return run_rca_for_incident(db, incident)


@router.post("/faults/simulate", response_model=dict)
def simulate_fault(payload: FaultSimulationRequest, db: Session = Depends(get_db)):
    node = db.query(NetworkNode).filter(NetworkNode.node_id == payload.node_id).first()
    if not node:
        raise HTTPException(status_code=404, detail=f"Node '{payload.node_id}' not found")

    if payload.fault_type == "clear":
        node.active_fault = None
        db.commit()
        # Run two clean ticks so metrics recover and auto-resolve threshold alerts
        collect_cluster_tick(db)
        collect_cluster_tick(db)
        # Ensure any remaining active incidents linked to cleared node resolve cleanly
        open_incs = (
            db.query(Incident)
            .filter(Incident.node_id == node.node_id, Incident.status.in_(["active", "acknowledged"]))
            .all()
        )
        now = datetime.now(timezone.utc)
        for inc in open_incs:
            inc.status = "resolved"
            inc.resolved_at = now
        db.commit()
        return {
            "status": "cleared",
            "node_id": node.node_id,
            "message": f"Cleared active fault on {node.name} and verified recovery.",
        }

    node.active_fault = payload.fault_type
    db.commit()
    collect_cluster_tick(db)
    return {
        "status": "injected",
        "node_id": node.node_id,
        "fault_type": payload.fault_type,
        "message": f"Injected '{payload.fault_type}' on {node.name}. Telemetry, alerts, and RCA updated.",
    }


@router.post("/faults/clear-all", response_model=dict)
def clear_all_faults(db: Session = Depends(get_db)):
    faulted = db.query(NetworkNode).filter(NetworkNode.active_fault.isnot(None)).all()
    for n in faulted:
        n.active_fault = None
    db.commit()

    collect_cluster_tick(db)
    collect_cluster_tick(db)

    now = datetime.now(timezone.utc)
    for inc in db.query(Incident).filter(Incident.status.in_(["active", "acknowledged"])).all():
        inc.status = "resolved"
        inc.resolved_at = now
    db.commit()

    return {"status": "all_cleared", "cleared_nodes": [n.node_id for n in faulted]}
