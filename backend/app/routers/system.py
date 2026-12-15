from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..cache import cache
from ..config import get_settings
from ..database import get_db
from ..models import Incident, NetworkNode
from ..prometheus_metrics import render_prometheus_metrics

router = APIRouter(prefix="/api", tags=["System"])


@router.get("/health")
def health_check(db: Session = Depends(get_db)):
    settings = get_settings()
    db_ok = True
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_ok = False

    node_count = db.query(NetworkNode).count() if db_ok else 0
    return {
        "status": "ok" if db_ok else "degraded",
        "service": settings.app_name,
        "version": settings.app_version,
        "database": "postgresql" if "postgresql" in settings.normalized_database_url else "sqlite",
        "cache": cache.backend_name,
        "monitored_nodes": node_count,
    }


@router.get("/system/status")
def system_status(db: Session = Depends(get_db)):
    settings = get_settings()
    faulted_nodes = db.query(NetworkNode).filter(NetworkNode.active_fault.isnot(None)).all()
    open_incidents = db.query(Incident).filter(Incident.status.in_(["active", "acknowledged"])).count()
    return {
        "environment": settings.environment,
        "db_backend": "postgresql" if "postgresql" in settings.normalized_database_url else "sqlite",
        "cache": cache.stats(),
        "collector_interval_seconds": settings.collection_interval_seconds,
        "background_collector_enabled": settings.enable_background_collector,
        "active_faults": [{"node_id": n.node_id, "fault": n.active_fault} for n in faulted_nodes],
        "open_incidents": open_incidents,
        "prometheus_endpoint": "/metrics",
    }


@router.get("/prometheus/preview")
def prometheus_preview():
    payload, _ = render_prometheus_metrics()
    return {"metrics": payload.decode("utf-8")}
