from datetime import datetime, timezone
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ..cache import cache
from ..database import get_db
from ..models import AlertRule, Incident
from ..prometheus_metrics import update_incident_prometheus_metrics
from ..schemas import AlertRuleCreate, AlertRuleOut, AlertRuleUpdate, IncidentOut, IncidentUpdate

router = APIRouter(prefix="/api", tags=["Alerts & Incidents"])


@router.get("/alerts/rules", response_model=List[AlertRuleOut])
def list_alert_rules(db: Session = Depends(get_db)):
    return db.query(AlertRule).order_by(AlertRule.id).all()


@router.post("/alerts/rules", response_model=AlertRuleOut, status_code=status.HTTP_201_CREATED)
def create_alert_rule(payload: AlertRuleCreate, db: Session = Depends(get_db)):
    if db.query(AlertRule).filter(AlertRule.name == payload.name).first():
        raise HTTPException(status_code=409, detail=f"Alert rule '{payload.name}' already exists")
    rule = AlertRule(**payload.model_dump())
    db.add(rule)
    db.commit()
    db.refresh(rule)
    return rule


@router.patch("/alerts/rules/{rule_id}", response_model=AlertRuleOut)
def update_alert_rule(rule_id: int, payload: AlertRuleUpdate, db: Session = Depends(get_db)):
    rule = db.query(AlertRule).filter(AlertRule.id == rule_id).first()
    if not rule:
        raise HTTPException(status_code=404, detail="Alert rule not found")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(rule, field, value)
    db.commit()
    db.refresh(rule)
    return rule


@router.delete("/alerts/rules/{rule_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_alert_rule(rule_id: int, db: Session = Depends(get_db)):
    rule = db.query(AlertRule).filter(AlertRule.id == rule_id).first()
    if not rule:
        raise HTTPException(status_code=404, detail="Alert rule not found")
    db.delete(rule)
    db.commit()


@router.get("/incidents", response_model=List[IncidentOut])
def list_incidents(status_filter: str = "all", db: Session = Depends(get_db)):
    query = db.query(Incident)
    if status_filter != "all":
        query = query.filter(Incident.status == status_filter)
    return query.order_by(Incident.started_at.desc()).limit(100).all()


@router.patch("/incidents/{incident_id}", response_model=IncidentOut)
def update_incident_status(incident_id: int, payload: IncidentUpdate, db: Session = Depends(get_db)):
    inc = db.query(Incident).filter(Incident.id == incident_id).first()
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found")

    now = datetime.now(timezone.utc)
    inc.status = payload.status
    if payload.status == "acknowledged" and not inc.acknowledged_at:
        inc.acknowledged_at = now
    elif payload.status == "resolved":
        inc.resolved_at = now

    db.commit()
    db.refresh(inc)
    update_incident_prometheus_metrics(db.query(Incident).all())
    cache.invalidate_prefix("summary:")
    return inc
