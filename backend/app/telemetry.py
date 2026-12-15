from datetime import datetime, timezone
import random
from typing import Dict, Optional
from sqlalchemy.orm import Session

from .cache import cache
from .models import AlertRule, Incident, NetworkNode, TelemetrySample
from .prometheus_metrics import (
    TELEMETRY_INGESTED_COUNTER,
    update_incident_prometheus_metrics,
    update_node_prometheus_metrics,
)
from .rca import run_rca_for_incident


ROLE_BASELINES: Dict[str, Dict[str, float]] = {
    "gateway": {"cpu": 28.0, "mem": 42.0, "lat": 9.5, "jit": 1.2, "loss": 0.02, "tput": 860.0, "err": 0.03, "conn": 420},
    "router": {"cpu": 24.0, "mem": 38.0, "lat": 16.0, "jit": 2.1, "loss": 0.04, "tput": 640.0, "err": 0.04, "conn": 310},
    "load_balancer": {"cpu": 34.0, "mem": 46.0, "lat": 12.0, "jit": 1.5, "loss": 0.02, "tput": 790.0, "err": 0.06, "conn": 580},
    "api_service": {"cpu": 39.0, "mem": 54.0, "lat": 24.0, "jit": 2.8, "loss": 0.03, "tput": 410.0, "err": 0.12, "conn": 260},
    "database": {"cpu": 42.0, "mem": 64.0, "lat": 18.0, "jit": 1.9, "loss": 0.01, "tput": 520.0, "err": 0.05, "conn": 195},
    "cache": {"cpu": 22.0, "mem": 58.0, "lat": 4.2, "jit": 0.6, "loss": 0.01, "tput": 690.0, "err": 0.02, "conn": 340},
    "collector": {"cpu": 18.0, "mem": 34.0, "lat": 29.0, "jit": 3.4, "loss": 0.05, "tput": 210.0, "err": 0.08, "conn": 95},
}


def compute_node_status(node: NetworkNode) -> str:
    if node.active_fault == "link_flap" and node.packet_loss_pct > 15.0:
        return "critical"
    if (
        node.packet_loss_pct >= 2.5
        or node.latency_ms >= 220.0
        or node.error_rate_pct >= 5.0
        or node.cpu_pct >= 92.0
    ):
        return "critical"
    if (
        node.packet_loss_pct >= 0.8
        or node.latency_ms >= 100.0
        or node.error_rate_pct >= 1.5
        or node.cpu_pct >= 78.0
        or node.memory_pct >= 84.0
    ):
        return "degraded"
    return "healthy"


def _apply_fault_signature(metrics: Dict[str, float], fault: str) -> Dict[str, float]:
    if fault == "packet_loss_spike":
        metrics["packet_loss_pct"] = round(random.uniform(4.8, 11.5), 2)
        metrics["latency_ms"] = round(metrics["latency_ms"] + random.uniform(95.0, 175.0), 2)
        metrics["jitter_ms"] = round(random.uniform(18.0, 38.0), 2)
        metrics["error_rate_pct"] = round(random.uniform(2.5, 6.4), 2)
        metrics["throughput_mbps"] = round(metrics["throughput_mbps"] * 0.52, 1)
    elif fault == "link_flap":
        metrics["packet_loss_pct"] = round(random.uniform(14.0, 26.0), 2)
        metrics["latency_ms"] = round(metrics["latency_ms"] + random.uniform(180.0, 310.0), 2)
        metrics["jitter_ms"] = round(random.uniform(32.0, 65.0), 2)
        metrics["error_rate_pct"] = round(random.uniform(6.0, 14.0), 2)
        metrics["throughput_mbps"] = round(metrics["throughput_mbps"] * 0.25, 1)
    elif fault == "db_pool_exhaustion":
        metrics["latency_ms"] = round(random.uniform(240.0, 420.0), 2)
        metrics["cpu_pct"] = round(random.uniform(76.0, 91.0), 1)
        metrics["memory_pct"] = round(random.uniform(82.0, 93.0), 1)
        metrics["error_rate_pct"] = round(random.uniform(3.5, 8.5), 2)
        metrics["active_connections"] = random.randint(680, 960)
    elif fault == "redis_saturation":
        metrics["memory_pct"] = round(random.uniform(91.0, 98.5), 1)
        metrics["latency_ms"] = round(random.uniform(115.0, 210.0), 2)
        metrics["cpu_pct"] = round(random.uniform(72.0, 88.0), 1)
        metrics["error_rate_pct"] = round(random.uniform(1.8, 4.5), 2)
    elif fault == "cpu_throttle":
        metrics["cpu_pct"] = round(random.uniform(92.0, 99.0), 1)
        metrics["latency_ms"] = round(metrics["latency_ms"] + random.uniform(130.0, 240.0), 2)
        metrics["error_rate_pct"] = round(random.uniform(2.1, 5.2), 2)
    return metrics


def generate_tick_metrics(node: NetworkNode, upstream_faulted: bool = False) -> Dict[str, float]:
    base = ROLE_BASELINES.get(node.role, ROLE_BASELINES["api_service"])
    metrics = {
        "cpu_pct": round(max(5.0, min(99.0, base["cpu"] + random.uniform(-4.5, 6.5))), 1),
        "memory_pct": round(max(12.0, min(98.0, base["mem"] + random.uniform(-2.5, 3.5))), 1),
        "latency_ms": round(max(1.5, base["lat"] + random.uniform(-2.2, 4.5)), 2),
        "jitter_ms": round(max(0.2, base["jit"] + random.uniform(-0.4, 1.1)), 2),
        "packet_loss_pct": round(max(0.0, base["loss"] + random.uniform(-0.01, 0.04)), 3),
        "throughput_mbps": round(max(20.0, base["tput"] + random.uniform(-45.0, 60.0)), 1),
        "error_rate_pct": round(max(0.0, base["err"] + random.uniform(-0.02, 0.08)), 3),
        "active_connections": int(max(10, base["conn"] + random.randint(-28, 35))),
    }

    if node.active_fault:
        metrics = _apply_fault_signature(metrics, node.active_fault)
    elif upstream_faulted:
        # Realistic cascading impact on downstream dependents
        metrics["latency_ms"] = round(metrics["latency_ms"] + random.uniform(85.0, 155.0), 2)
        metrics["error_rate_pct"] = round(metrics["error_rate_pct"] + random.uniform(1.8, 4.2), 2)
        metrics["packet_loss_pct"] = round(metrics["packet_loss_pct"] + random.uniform(0.5, 1.8), 2)
        metrics["throughput_mbps"] = round(metrics["throughput_mbps"] * 0.68, 1)

    return metrics


def evaluate_alert_rules(db: Session, node: NetworkNode) -> None:
    rules = db.query(AlertRule).filter(AlertRule.enabled.is_(True)).all()
    open_incidents = (
        db.query(Incident)
        .filter(Incident.node_id == node.node_id, Incident.status.in_(["active", "acknowledged"]))
        .all()
    )
    open_by_rule = {inc.rule_id: inc for inc in open_incidents}

    for rule in rules:
        if rule.target_role != "all" and rule.target_role != node.role:
            continue

        val = float(getattr(node, rule.metric, 0.0))
        breached = val > rule.threshold if rule.operator == "gt" else val < rule.threshold

        existing = open_by_rule.get(rule.id)
        if breached:
            if existing is None:
                code = f"INC-{random.randint(1000, 9999)}"
                while db.query(Incident).filter(Incident.incident_code == code).first():
                    code = f"INC-{random.randint(1000, 9999)}"

                inc = Incident(
                    incident_code=code,
                    node_id=node.node_id,
                    rule_id=rule.id,
                    title=f"{rule.name} on {node.name}",
                    severity=rule.severity,
                    status="active",
                    metric_name=rule.metric,
                    metric_value=round(val, 2),
                    threshold=rule.threshold,
                    started_at=datetime.now(timezone.utc),
                )
                db.add(inc)
                db.commit()
                db.refresh(inc)
                run_rca_for_incident(db, inc)
            else:
                existing.metric_value = round(val, 2)
                db.commit()
        else:
            # Auto-recover incident if node has no active fault and metric is safely below threshold
            if existing is not None and not node.active_fault:
                safe_margin = val < (rule.threshold * 0.8) if rule.operator == "gt" else val > (rule.threshold * 1.2)
                if safe_margin:
                    existing.status = "resolved"
                    existing.resolved_at = datetime.now(timezone.utc)
                    db.commit()


def record_sample_for_node(
    db: Session,
    node: NetworkNode,
    metrics: Dict[str, float],
    source: str = "collector_daemon",
    timestamp: Optional[datetime] = None,
) -> TelemetrySample:
    ts = timestamp or datetime.now(timezone.utc)
    node.cpu_pct = metrics["cpu_pct"]
    node.memory_pct = metrics["memory_pct"]
    node.latency_ms = metrics["latency_ms"]
    node.jitter_ms = metrics["jitter_ms"]
    node.packet_loss_pct = metrics["packet_loss_pct"]
    node.throughput_mbps = metrics["throughput_mbps"]
    node.error_rate_pct = metrics["error_rate_pct"]
    node.active_connections = int(metrics["active_connections"])
    node.last_seen_at = ts
    node.status = compute_node_status(node)

    sample = TelemetrySample(
        node_id=node.node_id,
        timestamp=ts,
        cpu_pct=node.cpu_pct,
        memory_pct=node.memory_pct,
        latency_ms=node.latency_ms,
        jitter_ms=node.jitter_ms,
        packet_loss_pct=node.packet_loss_pct,
        throughput_mbps=node.throughput_mbps,
        error_rate_pct=node.error_rate_pct,
        active_connections=node.active_connections,
        source=source,
    )
    db.add(sample)
    db.commit()
    db.refresh(sample)

    update_node_prometheus_metrics(node)
    TELEMETRY_INGESTED_COUNTER.labels(source=source).inc()
    return sample


def collect_cluster_tick(db: Session) -> None:
    """Collect one telemetry cycle across all nodes, propagate faults, and evaluate alert rules."""
    nodes = db.query(NetworkNode).all()
    if not nodes:
        return

    faulted_ids = {n.node_id for n in nodes if n.active_fault}

    # Propagate two hops so gateway -> load_balancer -> api_service shows realistic cascading impact
    downstream_impacted = set(faulted_ids)
    for _ in range(2):
        for n in nodes:
            if any(up in downstream_impacted for up in (n.upstream_ids or [])):
                downstream_impacted.add(n.node_id)

    for node in nodes:
        upstream_faulted = node.node_id not in faulted_ids and node.node_id in downstream_impacted
        metrics = generate_tick_metrics(node, upstream_faulted=upstream_faulted)
        record_sample_for_node(db, node, metrics, source="collector_daemon")
        evaluate_alert_rules(db, node)

    # Prune older samples beyond 120 per node to keep DB lean
    for node in nodes:
        subq = (
            db.query(TelemetrySample.id)
            .filter(TelemetrySample.node_id == node.node_id)
            .order_by(TelemetrySample.timestamp.desc())
            .offset(120)
            .all()
        )
        if subq:
            old_ids = [row[0] for row in subq]
            db.query(TelemetrySample).filter(TelemetrySample.id.in_(old_ids)).delete(synchronize_session=False)
            db.commit()

    all_incidents = db.query(Incident).all()
    update_incident_prometheus_metrics(all_incidents)
    cache.invalidate_prefix("summary:")
    cache.invalidate_prefix("timeseries:")
