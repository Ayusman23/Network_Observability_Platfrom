# NetPulse — Network Observability, Fault Management & RCA Platform

An end-to-end **Network Observability Platform** built for real-time **telemetry collection**, **health & performance monitoring**, **Prometheus alerting & dashboards**, and **automated Root Cause Analysis (RCA)** for diagnosing system bottlenecks and cascading failures.

### Live Deployment
- **Live Dashboard (Vercel):** https://networkobservabilityplatfrom.vercel.app/
- **Backend API (Render):** https://network-observability-platfrom.onrender.com
- **Interactive API Docs (Swagger):** https://network-observability-platfrom.onrender.com/docs
- **Prometheus `/metrics` Endpoint:** https://network-observability-platfrom.onrender.com/metrics
- **Health Check:** https://network-observability-platfrom.onrender.com/api/health

---

## Key Capabilities

- **Telemetry Collection & Edge Ingest**
  - Continuous multi-region collector loop + `POST /api/telemetry/ingest` ingestion API.
  - Standalone **Go Telemetry Collector Agent** (`collector/main.go`) measuring TCP probe latency, packet loss, CPU/memory, and shipping JSON metrics to the backend.
- **Health & Performance Monitoring**
  - Tracks per-node and cluster-wide **Latency (Avg & P95)**, **Jitter**, **Packet Loss (%)**, **CPU / Memory Saturation**, **Throughput (Mbps)**, **Error Rate (%)**, and **Active Connections**.
  - Interactive **Service & Network Dependency Topology Map** highlighting upstream/downstream links and fault propagation paths.
- **Alerting, Fault Management & Dashboards**
  - Configurable threshold alert rules (`latency_ms`, `packet_loss_pct`, `cpu_pct`, `memory_pct`, `error_rate_pct`, `jitter_ms`) with **Active / Acknowledged / Resolved** incident lifecycle.
  - Native **Prometheus** `/metrics` OpenMetrics exposition (`netpulse_node_latency_ms`, `netpulse_node_packet_loss_percent`, `netpulse_active_incidents_total`, etc.) with live in-app PromQL preview.
  - **Redis** hot-window caching for sub-millisecond dashboard summary & time-series queries (with automatic in-memory TTL fallback when Redis is omitted).
- **Automated Bottleneck Diagnosis & RCA Workbench**
  - Built-in **Chaos & Fault Simulator** (`Packet Loss Spike`, `BGP Link Flap`, `PostgreSQL Pool Exhaustion`, `Redis Saturation`, `CPU Throttle`).
  - Dependency-aware **RCA Engine** walks upstream parents to pinpoint root-cause origin nodes, computes downstream **Blast Radius**, compares baseline vs. current anomaly evidence, estimates MTTR, and surfaces SRE remediation playbooks.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Frontend UI** | React 18, Vite, Tailwind CSS, Lucide Icons, Interactive SVG Charts & Topology Map |
| **Backend API & RCA Engine** | Python 3.11, FastAPI, SQLAlchemy 2.0, Pydantic v2 |
| **Edge Collector Agent** | Go 1.22 (`collector/main.go`) |
| **Primary Database** | PostgreSQL (Render Managed PostgreSQL / Docker; SQLite fallback for zero-config local dev) |
| **Caching Layer** | Redis (`REDIS_URL` with automatic in-memory TTL fallback) |
| **Metrics & Scraping** | Prometheus (`prometheus-client` `/metrics` endpoint + `infra/prometheus.yml`) |
| **Deployment** | **Render** (Backend + PostgreSQL via `render.yaml`) & **Vercel** (Frontend via `vercel.json`) |

---

## Architecture

```mermaid
flowchart LR
    Go["Go Edge Collector<br/>(collector/main.go)"] -->|POST /api/telemetry/ingest| API["FastAPI Backend<br/>(Telemetry + Alert + RCA)"]
    Daemon["Background Collector Loop"] --> API
    API -->|Time-series & Incidents| PG[("PostgreSQL")]
    API -->|Hot-Window Cache| Redis[("Redis")]
    Prom["Prometheus Server"] -->|Scrapes /metrics| API
    React["React NOC Dashboard<br/>(Vercel)"] -->|REST JSON| API
```

---

## Project Structure

```text
Network_Observability_Platfrom/
├── backend/
│   ├── app/
│   │   ├── main.py                # FastAPI entrypoint, lifespan, CORS, /metrics
│   │   ├── config.py              # Env configuration & Render postgres:// normalization
│   │   ├── database.py            # SQLAlchemy engine & session setup
│   │   ├── models.py              # NetworkNode, TelemetrySample, AlertRule, Incident, RcaReport
│   │   ├── schemas.py             # Pydantic v2 contracts
│   │   ├── cache.py               # Redis cache wrapper with in-memory TTL fallback
│   │   ├── prometheus_metrics.py  # Prometheus gauges & counters
│   │   ├── telemetry.py           # Collector tick, fault propagation, alert evaluator
│   │   ├── rca.py                 # Dependency-graph RCA & remediation playbook engine
│   │   ├── seed.py                # Multi-region topology & baseline telemetry seeder
│   │   └── routers/               # nodes, telemetry, alerts, rca, system endpoints
│   ├── tests/test_api.py          # End-to-end pytest API & RCA integration tests
│   ├── Dockerfile
│   └── requirements.txt
├── collector/
│   ├── go.mod
│   └── main.go                    # Lightweight Go edge telemetry shipper
├── frontend/
│   ├── src/
│   │   ├── api/client.js          # API client configured via VITE_API_URL
│   │   ├── components/            # Sidebar, TopBar, KpiGrid, TopologyMap, TelemetryCharts,
│   │   │                          # NodeTable, NodeDetailDrawer, FaultSimulatorModal,
│   │   │                          # AlertsView, RcaWorkbench, TelemetryExplorer
│   │   └── App.jsx
│   ├── vercel.json
│   └── package.json
├── infra/
│   ├── docker-compose.yml         # Full local stack: Postgres + Redis + Prometheus + Backend
│   └── prometheus.yml
├── render.yaml                    # Render Blueprint (FastAPI Web Service + PostgreSQL)
└── vercel.json                    # Root Vercel SPA config
```

---

## Local Development

### Option 1: Quick Local Run (Backend + Frontend)

**1. Start the FastAPI backend** (uses SQLite automatically if `DATABASE_URL` is not set):

```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Backend API Docs: `http://localhost:8000/docs`  
Prometheus Metrics: `http://localhost:8000/metrics`

**2. Start the React frontend:**

```bash
cd frontend
npm install
npm run dev
```

Frontend Dashboard: `http://localhost:5173`

**3. (Optional) Run the Go Telemetry Collector:**

```bash
cd collector
NETPULSE_API_URL=http://localhost:8000 NETPULSE_NODE_ID=collector-ap-south go run main.go
```

### Option 2: Full Infrastructure Stack (PostgreSQL + Redis + Prometheus)

```bash
cd infra
docker compose up --build
```

- FastAPI Backend: `http://localhost:8000`
- Prometheus UI: `http://localhost:9090`
- PostgreSQL: `localhost:5432`
- Redis: `localhost:6379`

---

## Running Tests

```bash
cd backend
pytest -v
```

---

## Deployment Guide (Render + Vercel)

### 1. Deploy Backend & PostgreSQL on Render

1. Push this repository to GitHub (`Ayusman23/Network_Observability_Platfrom`).
2. In the [Render Dashboard](https://dashboard.render.com/), click **New +** → **Blueprint** and select this repository.
3. Render automatically reads `render.yaml` and provisions:
   - `netpulse-postgres` (Free PostgreSQL database)
   - `netpulse-observability-api` (Python FastAPI web service with `DATABASE_URL` auto-linked)
4. *(Optional)* To connect Redis, add an external/Render Redis URL to the `REDIS_URL` environment variable in Render. If left blank, NetPulse automatically uses its built-in in-memory TTL cache.
5. Once deployed, copy your Render service URL (e.g. `https://netpulse-observability-api.onrender.com`) and verify `https://<your-render-url>/api/health`.

### 2. Deploy Frontend on Vercel

1. In the [Vercel Dashboard](https://vercel.com/new), click **Add New Project** and import this GitHub repository.
2. You can keep the repo root (root `vercel.json` is configured) **or** set **Root Directory** to `frontend` (uses `frontend/vercel.json`).
3. Add the environment variable:
   - `VITE_API_URL` = `https://<your-render-service>.onrender.com` *(no trailing slash)*
4. Click **Deploy**.
5. *(Recommended for strict security)* Once Vercel gives you your live URL (e.g. `https://netpulse-noc.vercel.app`), set `CORS_ORIGINS` in Render to `https://netpulse-noc.vercel.app` (or keep `*` for public demo access).

---

## Core API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Health status, DB & cache backend info |
| `GET` | `/metrics` | Prometheus OpenMetrics scrape target |
| `GET` | `/api/nodes` | List all monitored network nodes |
| `POST` | `/api/nodes` | Register a new node in the topology |
| `GET` | `/api/telemetry/summary` | Cluster KPI health & latency summary |
| `GET` | `/api/telemetry/timeseries` | Cluster or per-node telemetry streams |
| `POST` | `/api/telemetry/ingest` | Ingest telemetry sample from collector agents |
| `GET/POST` | `/api/alerts/rules` | List or create alert threshold rules |
| `GET/PATCH` | `/api/incidents` | Manage active, acknowledged, & resolved incidents |
| `GET` | `/api/rca/reports` | Fetch automated RCA reports & remediation steps |
| `POST` | `/api/faults/simulate` | Inject or clear network/DB/Redis/CPU faults |
