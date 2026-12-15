from collections import defaultdict
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..cache import cache
from ..config import get_settings
from ..database import get_db
from ..models import Incident, NetworkNode, TelemetrySample
from ..schemas import DashboardSummaryOut, TelemetryIngest, TelemetrySampleOut
from ..telemetry import collect_cluster_tick, evaluate_alert_rules, record_sample_for_node

router = APIRouter(prefix="/api/telemetry", tags=["Telemetry"])


def _percentile(sorted_vals: List[float], pct: float) -> float:
    if not sorted_vals:
        return 0.0
    idx = min(len(sorted_vals) - 1, max(0, int(round((pct / 100.0) * (len(sorted_vals) - 1)))))
    return sorted_vals[idx]


@router.get("/summary", response_model=DashboardSummaryOut)
def get_telemetry_summary(db: Session = Depends(get_db)):
    cached = cache.get_json("summary:cluster")
    if cached:
        return cached

    settings = get_settings()
    nodes = db.query(NetworkNode).all()
    total = len(nodes)
    healthy = sum(1 for n in nodes if n.status == "healthy")
    degraded = sum(1 for n in nodes if n.status == "degraded")
    critical = sum(1 for n in nodes if n.status in ("critical", "down"))

    active_incidents = db.query(Incident).filter(Incident.status.in_(["active", "acknowledged"])).count()
    total_samples = db.query(TelemetrySample).count()

    latencies = sorted(n.latency_ms for n in nodes)
    avg_lat = round(sum(latencies) / total, 2) if total else 0.0
    p95_lat = round(_percentile(latencies, 95), 2)
    avg_loss = round(sum(n.packet_loss_pct for n in nodes) / total, 3) if total else 0.0
    total_tput = round(sum(n.throughput_mbps for n in nodes), 1)
    avg_err = round(sum(n.error_rate_pct for n in nodes) / total, 3) if total else 0.0

    # Health score weights node status & open incident penalties
    if total == 0:
        health_score = 100.0
    else:
        raw_score = ((healthy * 1.0 + degraded * 0.6 + critical * 0.15) / total) * 100.0
        health_score = round(max(5.0, min(100.0, raw_score - min(15.0, active_incidents * 2.5))), 1)

    last_ts = max((n.last_seen_at for n in nodes if n.last_seen_at), default=None)
    db_backend = "postgresql" if "postgresql" in settings.normalized_database_url else "sqlite"

    payload = {
        "cluster_health_score": health_score,
        "total_nodes": total,
        "healthy_nodes": healthy,
        "degraded_nodes": degraded,
        "critical_nodes": critical,
        "active_incidents": active_incidents,
        "avg_latency_ms": avg_lat,
        "p95_latency_ms": p95_lat,
        "avg_packet_loss_pct": avg_loss,
        "total_throughput_mbps": total_tput,
        "avg_error_rate_pct": avg_err,
        "total_samples": total_samples,
        "cache_backend": cache.backend_name,
        "db_backend": db_backend,
        "collector_status": "running" if settings.enable_background_collector else "manual",
        "last_collected_at": last_ts.isoformat() if last_ts else None,
    }
    cache.set_json("summary:cluster", payload, ttl_seconds=4)
    return payload


@router.get("/timeseries", response_model=List[Dict[str, Any]])
def get_telemetry_timeseries(node_id: Optional[str] = None, limit: int = 30, db: Session = Depends(get_db)):
    cache_key = f"timeseries:{node_id or 'cluster'}:{limit}"
    cached = cache.get_json(cache_key)
    if cached:
        return cached

    if node_id:
        samples = (
            db.query(TelemetrySample)
            .filter(TelemetrySample.node_id == node_id)
            .order_by(TelemetrySample.timestamp.desc())
            .limit(limit)
            .all()
        )
        samples.reverse()
        data = [
            {
                "timestamp": s.timestamp.isoformat(),
                "label": s.timestamp.strftime("%H:%M:%S"),
                "latency_ms": round(s.latency_ms, 2),
                "jitter_ms": round(s.jitter_ms, 2),
                "packet_loss_pct": round(s.packet_loss_pct, 3),
                "cpu_pct": round(s.cpu_pct, 1),
                "memory_pct": round(s.memory_pct, 1),
                "throughput_mbps": round(s.throughput_mbps, 1),
                "error_rate_pct": round(s.error_rate_pct, 3),
            }
            for s in samples
        ]
        cache.set_json(cache_key, data, ttl_seconds=4)
        return data

    # Cluster-wide aggregated timeline bucketed by rounded 5-second slot / sequence
    node_count = max(1, db.query(NetworkNode).count())
    recent = (
        db.query(TelemetrySample)
        .order_by(TelemetrySample.timestamp.desc())
        .limit(limit * node_count)
        .all()
    )
    recent.reverse()

    buckets = defaultdict(list)
    for s in recent:
        # Group into 5-second windows so concurrent node ticks align cleanly
        epoch = int(s.timestamp.timestamp())
        bucket_epoch = epoch - (epoch % 5)
        buckets[bucket_epoch].append(s)

    sorted_keys = sorted(buckets.keys())[-limit:]
    result = []
    for k in sorted_keys:
        items = buckets[k]
        n = len(items)
        ts = items[0].timestamp
        result.append(
            {
                "timestamp": ts.isoformat(),
                "label": ts.strftime("%H:%M:%S"),
                "latency_ms": round(sum(x.latency_ms for x in items) / n, 2),
                "jitter_ms": round(sum(x.jitter_ms for x in items) / n, 2),
                "packet_loss_pct": round(sum(x.packet_loss_pct for x in items) / n, 3),
                "cpu_pct": round(sum(x.cpu_pct for x in items) / n, 1),
                "memory_pct": round(sum(x.memory_pct for x in items) / n, 1),
                "throughput_mbps": round(sum(x.throughput_mbps for x in items), 1),
                "error_rate_pct": round(sum(x.error_rate_pct for x in items) / n, 3),
            }
        )

    cache.set_json(cache_key, result, ttl_seconds=4)
    return result


@router.post("/ingest", response_model=TelemetrySampleOut, status_code=201)
def ingest_telemetry(payload: TelemetryIngest, db: Session = Depends(get_db)):
    node = db.query(NetworkNode).filter(NetworkNode.node_id == payload.node_id).first()
    if not node:
        raise HTTPException(status_code=404, detail=f"Unknown node_id '{payload.node_id}'")

    metrics = {
        "cpu_pct": payload.cpu_pct,
        "memory_pct": payload.memory_pct,
        "latency_ms": payload.latency_ms,
        "jitter_ms": payload.jitter_ms,
        "packet_loss_pct": payload.packet_loss_pct,
        "throughput_mbps": payload.throughput_mbps,
        "error_rate_pct": payload.error_rate_pct,
        "active_connections": payload.active_connections,
    }
    sample = record_sample_for_node(db, node, metrics, source=payload.source)
    evaluate_alert_rules(db, node)
    cache.invalidate_prefix("summary:")
    cache.invalidate_prefix("timeseries:")
    return sample


@router.post("/collect-now", response_model=dict)
def trigger_collection_tick(db: Session = Depends(get_db)):
    collect_cluster_tick(db)
    return {"status": "collected", "message": "Cluster telemetry cycle completed"}
