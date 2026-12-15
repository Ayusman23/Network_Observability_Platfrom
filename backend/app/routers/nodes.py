from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List

from ..database import get_db
from ..models import NetworkNode, TelemetrySample
from ..prometheus_metrics import update_node_prometheus_metrics
from ..schemas import NetworkNodeCreate, NetworkNodeOut, TelemetrySampleOut
from ..telemetry import ROLE_BASELINES

router = APIRouter(prefix="/api/nodes", tags=["Nodes"])


@router.get("", response_model=List[NetworkNodeOut])
def list_nodes(db: Session = Depends(get_db)):
    return db.query(NetworkNode).order_by(NetworkNode.region, NetworkNode.role, NetworkNode.node_id).all()


@router.get("/{node_id}", response_model=dict)
def get_node_detail(node_id: str, limit: int = 30, db: Session = Depends(get_db)):
    node = db.query(NetworkNode).filter(NetworkNode.node_id == node_id).first()
    if not node:
        raise HTTPException(status_code=404, detail=f"Node '{node_id}' not found")

    samples = (
        db.query(TelemetrySample)
        .filter(TelemetrySample.node_id == node_id)
        .order_by(TelemetrySample.timestamp.desc())
        .limit(limit)
        .all()
    )
    samples.reverse()

    all_nodes = db.query(NetworkNode).all()
    dependents = [n.node_id for n in all_nodes if node_id in (n.upstream_ids or [])]

    return {
        "node": NetworkNodeOut.model_validate(node),
        "dependents": dependents,
        "samples": [TelemetrySampleOut.model_validate(s) for s in samples],
    }


@router.post("", response_model=NetworkNodeOut, status_code=status.HTTP_201_CREATED)
def register_node(payload: NetworkNodeCreate, db: Session = Depends(get_db)):
    existing = db.query(NetworkNode).filter(NetworkNode.node_id == payload.node_id).first()
    if existing:
        raise HTTPException(status_code=409, detail=f"Node '{payload.node_id}' already exists")

    base = ROLE_BASELINES.get(payload.role, ROLE_BASELINES["api_service"])
    node = NetworkNode(
        node_id=payload.node_id,
        name=payload.name,
        role=payload.role,
        region=payload.region,
        ip_address=payload.ip_address,
        upstream_ids=payload.upstream_ids,
        status="healthy",
        cpu_pct=base["cpu"],
        memory_pct=base["mem"],
        latency_ms=base["lat"],
        jitter_ms=base["jit"],
        packet_loss_pct=base["loss"],
        throughput_mbps=base["tput"],
        error_rate_pct=base["err"],
        active_connections=int(base["conn"]),
    )
    db.add(node)
    db.commit()
    db.refresh(node)
    update_node_prometheus_metrics(node)
    return node
