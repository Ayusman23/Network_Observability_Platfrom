import os
import tempfile
from fastapi.testclient import TestClient

# Point tests at a clean temporary SQLite file and disable background loop
tmp_db = os.path.join(tempfile.gettempdir(), "netpulse_test.db")
if os.path.exists(tmp_db):
    os.remove(tmp_db)

os.environ["DATABASE_URL"] = f"sqlite:///{tmp_db}"
os.environ["ENABLE_BACKGROUND_COLLECTOR"] = "false"
os.environ["REDIS_URL"] = ""

from app.main import app  # noqa: E402


def test_end_to_end_observability_fault_and_rca():
    with TestClient(app) as client:
        # 1. Health & Prometheus /metrics
        health = client.get("/api/health")
        assert health.status_code == 200
        assert health.json()["status"] == "ok"
        assert health.json()["monitored_nodes"] >= 8

        prom = client.get("/metrics")
        assert prom.status_code == 200
        assert "netpulse_node_latency_ms" in prom.text

        # 2. Nodes & Summary
        nodes_res = client.get("/api/nodes")
        assert nodes_res.status_code == 200
        nodes = nodes_res.json()
        assert any(n["node_id"] == "pg-primary-01" for n in nodes)

        summary = client.get("/api/telemetry/summary")
        assert summary.status_code == 200
        assert summary.json()["total_nodes"] >= 8

        # 3. Telemetry ingest API
        ingest_res = client.post(
            "/api/telemetry/ingest",
            json={
                "node_id": "collector-ap-south",
                "cpu_pct": 33.2,
                "memory_pct": 48.0,
                "latency_ms": 24.5,
                "jitter_ms": 1.9,
                "packet_loss_pct": 0.02,
                "throughput_mbps": 280.0,
                "error_rate_pct": 0.04,
                "active_connections": 110,
                "source": "go_agent",
            },
        )
        assert ingest_res.status_code == 201
        assert ingest_res.json()["source"] == "go_agent"

        # 4. Inject upstream fault on pg-primary-01 -> triggers alert + RCA + blast radius
        fault_res = client.post(
            "/api/faults/simulate",
            json={"node_id": "pg-primary-01", "fault_type": "db_pool_exhaustion"},
        )
        assert fault_res.status_code == 200
        assert fault_res.json()["status"] == "injected"

        incidents_res = client.get("/api/incidents?status_filter=active")
        assert incidents_res.status_code == 200
        active_incidents = incidents_res.json()
        assert len(active_incidents) >= 1

        rca_res = client.get("/api/rca/reports")
        assert rca_res.status_code == 200
        reports = rca_res.json()
        assert any(r["root_cause_node_id"] == "pg-primary-01" for r in reports)
        pg_report = next(r for r in reports if r["root_cause_node_id"] == "pg-primary-01")
        assert "api-telemetry-01" in pg_report["blast_radius_nodes"]
        assert len(pg_report["remediation_steps"]) >= 1

        # 5. Clear faults and verify recovery
        clear_res = client.post("/api/faults/clear-all")
        assert clear_res.status_code == 200
        assert "pg-primary-01" in clear_res.json()["cleared_nodes"]

        active_after = client.get("/api/incidents?status_filter=active").json()
        assert len(active_after) == 0

        # 6. Alert rule lifecycle
        rule_create = client.post(
            "/api/alerts/rules",
            json={
                "name": "Test Custom Latency Rule",
                "metric": "latency_ms",
                "operator": "gt",
                "threshold": 190.0,
                "severity": "warning",
                "target_role": "api_service",
                "enabled": True,
                "description": "Pytest rule",
            },
        )
        assert rule_create.status_code == 201
        rule_id = rule_create.json()["id"]

        rule_patch = client.patch(f"/api/alerts/rules/{rule_id}", json={"enabled": False})
        assert rule_patch.status_code == 200
        assert rule_patch.json()["enabled"] is False

        rule_del = client.delete(f"/api/alerts/rules/{rule_id}")
        assert rule_del.status_code == 204
