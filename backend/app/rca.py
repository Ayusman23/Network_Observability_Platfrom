from collections import deque
from typing import Dict, List, Set
from sqlalchemy.orm import Session

from .models import Incident, NetworkNode, RcaReport, TelemetrySample
from .prometheus_metrics import RCA_RUNS_COUNTER


FAULT_PLAYBOOKS = {
    "packet_loss_spike": {
        "category": "Network Congestion & Packet Drops",
        "remediation": [
            "Inspect NIC ring buffers and interface TX/RX drops (`ethtool -S eth0`, `ip -s link`).",
            "Verify QoS shaping policies and reroute ingress traffic away from saturated transit path.",
            "Enable BFD fast-failover on redundant MPLS/BGP peering links to restore <1% packet loss.",
        ],
        "mttr": 8,
    },
    "link_flap": {
        "category": "BGP / Upstream Link Instability",
        "remediation": [
            "Check BGP session hold timers and optical SFP transceiver RX power levels.",
            "Enable BGP graceful restart / route dampening to prevent routing table thrashing.",
            "Shift traffic to secondary edge gateway until carrier circuit stabilizes.",
        ],
        "mttr": 12,
    },
    "db_pool_exhaustion": {
        "category": "PostgreSQL Connection Pool Saturation",
        "remediation": [
            "Query `pg_stat_activity` for long-running or idle-in-transaction queries blocking slots.",
            "Tune PgBouncer pool mode to transaction pooling and raise `max_client_conn` safely.",
            "Add covering indexes on hot telemetry timestamp predicates to reduce lock hold time.",
        ],
        "mttr": 10,
    },
    "redis_saturation": {
        "category": "Redis Cache Eviction & Memory Saturation",
        "remediation": [
            "Run `INFO memory` and `LATENCY DOCTOR` on Redis to inspect eviction bursts.",
            "Increase `maxmemory` allocation or shorten TTL on non-critical sliding-window keys.",
            "Enable read-replica offloading for dashboard summary queries.",
        ],
        "mttr": 7,
    },
    "cpu_throttle": {
        "category": "Compute CPU Saturation & CFS Throttling",
        "remediation": [
            "Inspect top CPU consumers and goroutine/worker thread contention via profiler.",
            "Raise container CPU limits / remove aggressive CFS quota throttling.",
            "Scale horizontal replica count for the overloaded service tier.",
        ],
        "mttr": 9,
    },
}


def compute_blast_radius(root_node_id: str, all_nodes: List[NetworkNode]) -> List[str]:
    """Traverse downstream dependents via BFS to find all services affected by root_node_id."""
    dependents_map: Dict[str, List[str]] = {n.node_id: [] for n in all_nodes}
    for n in all_nodes:
        for upstream in (n.upstream_ids or []):
            if upstream in dependents_map:
                dependents_map[upstream].append(n.node_id)

    visited: Set[str] = set()
    queue = deque(dependents_map.get(root_node_id, []))
    blast_radius: List[str] = []

    while queue:
        curr = queue.popleft()
        if curr in visited or curr == root_node_id:
            continue
        visited.add(curr)
        blast_radius.append(curr)
        for nxt in dependents_map.get(curr, []):
            if nxt not in visited:
                queue.append(nxt)

    return blast_radius


def find_root_cause_node(target_node: NetworkNode, node_map: Dict[str, NetworkNode]) -> NetworkNode:
    """Walk upstream dependencies to locate the earliest unhealthy/faulty ancestor node."""
    visited: Set[str] = set()
    queue = deque([target_node.node_id])
    candidates: List[NetworkNode] = []

    while queue:
        nid = queue.popleft()
        if nid in visited or nid not in node_map:
            continue
        visited.add(nid)
        node = node_map[nid]
        if node.active_fault or node.status in ("critical", "degraded", "down"):
            candidates.append(node)
        for up_id in (node.upstream_ids or []):
            if up_id not in visited:
                queue.append(up_id)

    if not candidates:
        return target_node

    # Prioritize nodes with an explicit active fault, then deepest upstream (furthest from leaf)
    faulted = [c for c in candidates if c.active_fault]
    if faulted:
        return faulted[-1]
    return candidates[-1]


def classify_bottleneck(root_node: NetworkNode, incident: Incident) -> tuple[str, List[str], int]:
    if root_node.active_fault and root_node.active_fault in FAULT_PLAYBOOKS:
        pb = FAULT_PLAYBOOKS[root_node.active_fault]
        return pb["category"], pb["remediation"], pb["mttr"]

    metric = incident.metric_name
    if root_node.role == "database" or (metric == "latency_ms" and root_node.active_connections > 600):
        pb = FAULT_PLAYBOOKS["db_pool_exhaustion"]
        return pb["category"], pb["remediation"], pb["mttr"]
    if root_node.role == "cache" or (metric == "memory_pct" and root_node.memory_pct > 82):
        pb = FAULT_PLAYBOOKS["redis_saturation"]
        return pb["category"], pb["remediation"], pb["mttr"]
    if metric in ("packet_loss_pct", "jitter_ms"):
        pb = FAULT_PLAYBOOKS["packet_loss_spike"]
        return pb["category"], pb["remediation"], pb["mttr"]
    if metric == "cpu_pct":
        pb = FAULT_PLAYBOOKS["cpu_throttle"]
        return pb["category"], pb["remediation"], pb["mttr"]

    return (
        "Service Latency & Error Rate Degradation",
        [
            f"Inspect recent telemetry spikes on `{root_node.node_id}` and upstream links.",
            "Correlate Prometheus scrape targets for saturated worker pools or downstream timeouts.",
            "Drain traffic from degraded instance and verify circuit breaker thresholds.",
        ],
        11,
    )


def run_rca_for_incident(db: Session, incident: Incident) -> RcaReport:
    """Analyze topology, telemetry baseline, and dependencies to generate an RCA report."""
    all_nodes = db.query(NetworkNode).all()
    node_map = {n.node_id: n for n in all_nodes}
    target_node = node_map.get(incident.node_id)

    if target_node is None:
        report = RcaReport(
            incident_id=incident.id,
            root_cause_node_id=incident.node_id,
            root_cause_category="Unregistered Node Anomaly",
            confidence_score=0.62,
            summary=f"Alert triggered on {incident.node_id} for {incident.metric_name}={incident.metric_value}.",
            causal_chain=[{"step": 1, "node_id": incident.node_id, "detail": "Metric threshold breached"}],
            blast_radius_nodes=[],
            evidence=[],
            remediation_steps=["Verify telemetry agent registration and host health."],
            mttr_estimate_minutes=15,
        )
        db.add(report)
        db.commit()
        db.refresh(report)
        RCA_RUNS_COUNTER.inc()
        return report

    root_node = find_root_cause_node(target_node, node_map)
    blast_radius = compute_blast_radius(root_node.node_id, all_nodes)
    category, remediation_steps, mttr = classify_bottleneck(root_node, incident)

    # Compare recent 5 samples vs earlier baseline samples for evidence
    recent_samples = (
        db.query(TelemetrySample)
        .filter(TelemetrySample.node_id == root_node.node_id)
        .order_by(TelemetrySample.timestamp.desc())
        .limit(20)
        .all()
    )

    evidence = []
    if len(recent_samples) >= 6:
        latest_slice = recent_samples[:4]
        baseline_slice = recent_samples[4:]
        metrics_to_compare = [
            ("latency_ms", "Latency (ms)"),
            ("packet_loss_pct", "Packet Loss (%)"),
            ("cpu_pct", "CPU (%)"),
            ("memory_pct", "Memory (%)"),
            ("error_rate_pct", "Error Rate (%)"),
        ]
        for attr, label in metrics_to_compare:
            curr_avg = round(sum(getattr(s, attr) for s in latest_slice) / len(latest_slice), 2)
            base_avg = round(sum(getattr(s, attr) for s in baseline_slice) / len(baseline_slice), 2)
            delta = round(curr_avg - base_avg, 2)
            if abs(delta) > 0.2:
                evidence.append(
                    {
                        "metric": label,
                        "baseline": base_avg,
                        "current": curr_avg,
                        "delta": delta,
                    }
                )
    else:
        evidence.append(
            {
                "metric": incident.metric_name,
                "baseline": round(incident.threshold * 0.45, 2),
                "current": round(incident.metric_value, 2),
                "delta": round(incident.metric_value - incident.threshold * 0.45, 2),
            }
        )

    causal_chain = [
        {
            "step": 1,
            "node_id": root_node.node_id,
            "role": root_node.role,
            "status": root_node.status,
            "detail": (
                f"Primary fault origin detected on {root_node.name} ({root_node.region}): "
                f"{category} (latency={root_node.latency_ms:.1f}ms, loss={root_node.packet_loss_pct:.2f}%, cpu={root_node.cpu_pct:.1f}%)."
            ),
        }
    ]

    if root_node.node_id != target_node.node_id:
        causal_chain.append(
            {
                "step": 2,
                "node_id": target_node.node_id,
                "role": target_node.role,
                "status": target_node.status,
                "detail": (
                    f"Downstream propagation impacted {target_node.name}, breaching "
                    f"{incident.metric_name} ({incident.metric_value:.2f} > {incident.threshold:.2f})."
                ),
            }
        )

    if blast_radius:
        causal_chain.append(
            {
                "step": len(causal_chain) + 1,
                "node_id": ", ".join(blast_radius[:4]),
                "role": "downstream_tier",
                "status": "impacted",
                "detail": f"Topology dependency graph flags {len(blast_radius)} downstream node(s) in blast radius.",
            }
        )

    confidence = 0.94 if root_node.active_fault else (0.88 if root_node.node_id != target_node.node_id else 0.82)

    if root_node.node_id == target_node.node_id:
        summary = (
            f"Root cause localized to {root_node.name} (`{root_node.node_id}`): {category}. "
            f"{len(blast_radius)} downstream node(s) exposed in dependency blast radius."
        )
    else:
        summary = (
            f"Incident on `{target_node.node_id}` is a downstream symptom of {category} on upstream dependency "
            f"{root_node.name} (`{root_node.node_id}`). Resolving `{root_node.node_id}` will restore {len(blast_radius)} dependent node(s)."
        )

    incident.rca_summary = summary
    incident.rca_confidence = confidence

    report = RcaReport(
        incident_id=incident.id,
        root_cause_node_id=root_node.node_id,
        root_cause_category=category,
        confidence_score=confidence,
        summary=summary,
        causal_chain=causal_chain,
        blast_radius_nodes=blast_radius,
        evidence=evidence,
        remediation_steps=remediation_steps,
        mttr_estimate_minutes=mttr,
    )
    db.add(report)
    db.commit()
    db.refresh(report)
    RCA_RUNS_COUNTER.inc()
    return report
