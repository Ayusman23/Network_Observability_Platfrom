from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session

from .models import AlertRule, Incident, NetworkNode, RcaReport, TelemetrySample
from .prometheus_metrics import update_incident_prometheus_metrics, update_node_prometheus_metrics
from .telemetry import ROLE_BASELINES, generate_tick_metrics


INITIAL_NODES = [
    {
        "node_id": "gw-core-us-east",
        "name": "US-East Core BGP Gateway",
        "role": "gateway",
        "region": "us-east-1",
        "ip_address": "10.10.0.1",
        "upstream_ids": [],
    },
    {
        "node_id": "lb-ingress-01",
        "name": "Envoy L7 Edge Load Balancer",
        "role": "load_balancer",
        "region": "us-east-1",
        "ip_address": "10.10.1.10",
        "upstream_ids": ["gw-core-us-east"],
    },
    {
        "node_id": "pg-primary-01",
        "name": "PostgreSQL Telemetry Primary",
        "role": "database",
        "region": "us-east-1",
        "ip_address": "10.10.4.50",
        "upstream_ids": ["gw-core-us-east"],
    },
    {
        "node_id": "cache-redis-01",
        "name": "Redis Hot-Window Cache",
        "role": "cache",
        "region": "us-east-1",
        "ip_address": "10.10.4.60",
        "upstream_ids": ["gw-core-us-east"],
    },
    {
        "node_id": "api-telemetry-01",
        "name": "Telemetry Ingest Service",
        "role": "api_service",
        "region": "us-east-1",
        "ip_address": "10.10.2.21",
        "upstream_ids": ["lb-ingress-01", "pg-primary-01", "cache-redis-01"],
    },
    {
        "node_id": "api-rca-engine",
        "name": "Fault Correlation & RCA Engine",
        "role": "api_service",
        "region": "us-east-1",
        "ip_address": "10.10.2.25",
        "upstream_ids": ["pg-primary-01", "cache-redis-01"],
    },
    {
        "node_id": "gw-edge-eu-west",
        "name": "EU-West Transit Router",
        "role": "router",
        "region": "eu-west-1",
        "ip_address": "10.20.0.1",
        "upstream_ids": ["gw-core-us-east"],
    },
    {
        "node_id": "collector-ap-south",
        "name": "AP-South Go Telemetry Agent",
        "role": "collector",
        "region": "ap-south-1",
        "ip_address": "10.30.3.14",
        "upstream_ids": ["lb-ingress-01"],
    },
]

INITIAL_RULES = [
    {
        "name": "High Tail Latency SLA Breach",
        "metric": "latency_ms",
        "operator": "gt",
        "threshold": 120.0,
        "severity": "high",
        "target_role": "all",
        "enabled": True,
        "description": "Triggers when node round-trip latency exceeds 120 ms.",
    },
    {
        "name": "Critical Packet Loss Detected",
        "metric": "packet_loss_pct",
        "operator": "gt",
        "threshold": 2.0,
        "severity": "critical",
        "target_role": "all",
        "enabled": True,
        "description": "Detects severe network interface drops or link congestion (> 2.0%).",
    },
    {
        "name": "Compute CPU Saturation",
        "metric": "cpu_pct",
        "operator": "gt",
        "threshold": 85.0,
        "severity": "high",
        "target_role": "all",
        "enabled": True,
        "description": "Alerts when host or container CPU exceeds 85% utilization.",
    },
    {
        "name": "Memory Pressure / Cache Eviction Risk",
        "metric": "memory_pct",
        "operator": "gt",
        "threshold": 88.0,
        "severity": "warning",
        "target_role": "all",
        "enabled": True,
        "description": "Monitors memory exhaustion risk on databases and Redis cache nodes.",
    },
    {
        "name": "Elevated HTTP/Transport Error Rate",
        "metric": "error_rate_pct",
        "operator": "gt",
        "threshold": 2.5,
        "severity": "critical",
        "target_role": "all",
        "enabled": True,
        "description": "Flags 5xx/dropped RPC errors exceeding 2.5% of traffic.",
    },
    {
        "name": "Network Jitter Instability",
        "metric": "jitter_ms",
        "operator": "gt",
        "threshold": 15.0,
        "severity": "warning",
        "target_role": "all",
        "enabled": True,
        "description": "Monitors packet delay variation impacting real-time streams.",
    },
]


def seed_initial_data(db: Session) -> None:
    """Populate initial network topology, alert rules, baseline telemetry, and sample resolved RCA."""
    existing_nodes = db.query(NetworkNode).count()
    if existing_nodes > 0:
        # Refresh Prometheus gauges from persisted state
        for node in db.query(NetworkNode).all():
            update_node_prometheus_metrics(node)
        update_incident_prometheus_metrics(db.query(Incident).all())
        return

    now = datetime.now(timezone.utc)
    created_nodes = []

    for item in INITIAL_NODES:
        base = ROLE_BASELINES.get(item["role"], ROLE_BASELINES["api_service"])
        node = NetworkNode(
            node_id=item["node_id"],
            name=item["name"],
            role=item["role"],
            region=item["region"],
            ip_address=item["ip_address"],
            upstream_ids=item["upstream_ids"],
            status="healthy",
            cpu_pct=base["cpu"],
            memory_pct=base["mem"],
            latency_ms=base["lat"],
            jitter_ms=base["jit"],
            packet_loss_pct=base["loss"],
            throughput_mbps=base["tput"],
            error_rate_pct=base["err"],
            active_connections=int(base["conn"]),
            uptime_pct=99.98,
            last_seen_at=now,
        )
        db.add(node)
        created_nodes.append(node)

    db.commit()

    # Seed 24 baseline samples over the past 24 minutes per node
    for node in created_nodes:
        latest_sample = None
        for idx in range(24, 0, -1):
            ts = now - timedelta(minutes=idx)
            m = generate_tick_metrics(node, upstream_faulted=False)
            sample = TelemetrySample(
                node_id=node.node_id,
                timestamp=ts,
                cpu_pct=m["cpu_pct"],
                memory_pct=m["memory_pct"],
                latency_ms=m["latency_ms"],
                jitter_ms=m["jitter_ms"],
                packet_loss_pct=m["packet_loss_pct"],
                throughput_mbps=m["throughput_mbps"],
                error_rate_pct=m["error_rate_pct"],
                active_connections=int(m["active_connections"]),
                source="collector_daemon",
            )
            db.add(sample)
            latest_sample = sample

        if latest_sample is not None:
            node.cpu_pct = latest_sample.cpu_pct
            node.memory_pct = latest_sample.memory_pct
            node.latency_ms = latest_sample.latency_ms
            node.jitter_ms = latest_sample.jitter_ms
            node.packet_loss_pct = latest_sample.packet_loss_pct
            node.throughput_mbps = latest_sample.throughput_mbps
            node.error_rate_pct = latest_sample.error_rate_pct
            node.active_connections = latest_sample.active_connections
            node.last_seen_at = latest_sample.timestamp

        update_node_prometheus_metrics(node)

    for rule_data in INITIAL_RULES:
        db.add(AlertRule(**rule_data))
    db.commit()

    # Seed 1 historical resolved incident + RCA report so the RCA Workbench is populated out of the box
    first_rule = db.query(AlertRule).filter(AlertRule.metric == "latency_ms").first()
    hist_inc = Incident(
        incident_code="INC-1001",
        node_id="api-telemetry-01",
        rule_id=first_rule.id if first_rule else None,
        title="High Tail Latency SLA Breach on Telemetry Ingest Service",
        severity="high",
        status="resolved",
        metric_name="latency_ms",
        metric_value=284.6,
        threshold=120.0,
        started_at=now - timedelta(hours=3, minutes=18),
        acknowledged_at=now - timedelta(hours=3, minutes=15),
        resolved_at=now - timedelta(hours=3, minutes=6),
        rca_summary=(
            "Incident on `api-telemetry-01` was traced to PostgreSQL Connection Pool Saturation on upstream "
            "`pg-primary-01`. Pool exhaustion resolved after PgBouncer transaction pooling adjustment."
        ),
        rca_confidence=0.92,
    )
    db.add(hist_inc)
    db.commit()
    db.refresh(hist_inc)

    hist_rca = RcaReport(
        incident_id=hist_inc.id,
        root_cause_node_id="pg-primary-01",
        root_cause_category="PostgreSQL Connection Pool Saturation",
        confidence_score=0.92,
        summary=hist_inc.rca_summary,
        causal_chain=[
            {
                "step": 1,
                "node_id": "pg-primary-01",
                "role": "database",
                "status": "critical",
                "detail": "Active connections spiked to 890/900 causing query queue buildup (265ms DB latency).",
            },
            {
                "step": 2,
                "node_id": "api-telemetry-01",
                "role": "api_service",
                "status": "degraded",
                "detail": "Downstream ingest workers stalled awaiting DB connections (284.6ms > 120ms SLA).",
            },
        ],
        blast_radius_nodes=["api-telemetry-01", "api-rca-engine", "collector-ap-south"],
        evidence=[
            {"metric": "Latency (ms)", "baseline": 18.4, "current": 265.2, "delta": 246.8},
            {"metric": "Error Rate (%)", "baseline": 0.05, "current": 4.12, "delta": 4.07},
        ],
        remediation_steps=[
            "Query `pg_stat_activity` for idle-in-transaction locks.",
            "Enable PgBouncer transaction pooling and cap per-worker pool size.",
            "Verify recovery via `netpulse_node_latency_ms` Prometheus gauge.",
        ],
        mttr_estimate_minutes=12,
    )
    db.add(hist_rca)
    db.commit()
    update_incident_prometheus_metrics(db.query(Incident).all())
