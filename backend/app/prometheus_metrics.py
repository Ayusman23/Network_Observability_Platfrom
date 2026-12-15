from prometheus_client import CollectorRegistry, Counter, Gauge, generate_latest, CONTENT_TYPE_LATEST

REGISTRY = CollectorRegistry(auto_describe=True)

NODE_LATENCY_MS = Gauge(
    "netpulse_node_latency_ms",
    "Current round-trip latency in milliseconds per network node",
    ["node_id", "role", "region"],
    registry=REGISTRY,
)

NODE_PACKET_LOSS_PCT = Gauge(
    "netpulse_node_packet_loss_percent",
    "Current packet loss percentage per network node",
    ["node_id", "role", "region"],
    registry=REGISTRY,
)

NODE_CPU_PCT = Gauge(
    "netpulse_node_cpu_percent",
    "CPU utilization percentage per network node",
    ["node_id", "role", "region"],
    registry=REGISTRY,
)

NODE_MEMORY_PCT = Gauge(
    "netpulse_node_memory_percent",
    "Memory utilization percentage per network node",
    ["node_id", "role", "region"],
    registry=REGISTRY,
)

NODE_THROUGHPUT_MBPS = Gauge(
    "netpulse_node_throughput_mbps",
    "Network throughput in Mbps per node",
    ["node_id", "role", "region"],
    registry=REGISTRY,
)

NODE_ERROR_RATE_PCT = Gauge(
    "netpulse_node_error_rate_percent",
    "HTTP/transport error rate percentage per node",
    ["node_id", "role", "region"],
    registry=REGISTRY,
)

NODE_HEALTH_STATE = Gauge(
    "netpulse_node_health_state",
    "Node health indicator (1=healthy, 0.5=degraded, 0=critical/down)",
    ["node_id", "role", "region"],
    registry=REGISTRY,
)

ACTIVE_INCIDENTS_GAUGE = Gauge(
    "netpulse_active_incidents_total",
    "Number of currently open incidents by severity",
    ["severity"],
    registry=REGISTRY,
)

TELEMETRY_INGESTED_COUNTER = Counter(
    "netpulse_telemetry_samples_ingested_total",
    "Total telemetry samples processed by the observability collector",
    ["source"],
    registry=REGISTRY,
)

RCA_RUNS_COUNTER = Counter(
    "netpulse_rca_analyses_total",
    "Total automated root cause analysis runs completed",
    registry=REGISTRY,
)


def update_node_prometheus_metrics(node) -> None:
    labels = {"node_id": node.node_id, "role": node.role, "region": node.region}
    NODE_LATENCY_MS.labels(**labels).set(round(node.latency_ms, 2))
    NODE_PACKET_LOSS_PCT.labels(**labels).set(round(node.packet_loss_pct, 3))
    NODE_CPU_PCT.labels(**labels).set(round(node.cpu_pct, 2))
    NODE_MEMORY_PCT.labels(**labels).set(round(node.memory_pct, 2))
    NODE_THROUGHPUT_MBPS.labels(**labels).set(round(node.throughput_mbps, 2))
    NODE_ERROR_RATE_PCT.labels(**labels).set(round(node.error_rate_pct, 3))

    state_val = 1.0 if node.status == "healthy" else (0.5 if node.status == "degraded" else 0.0)
    NODE_HEALTH_STATE.labels(**labels).set(state_val)


def update_incident_prometheus_metrics(incidents) -> None:
    counts = {"warning": 0, "high": 0, "critical": 0}
    for inc in incidents:
        if inc.status in ("active", "acknowledged") and inc.severity in counts:
            counts[inc.severity] += 1
    for sev, cnt in counts.items():
        ACTIVE_INCIDENTS_GAUGE.labels(severity=sev).set(cnt)


def render_prometheus_metrics() -> tuple[bytes, str]:
    return generate_latest(REGISTRY), CONTENT_TYPE_LATEST
