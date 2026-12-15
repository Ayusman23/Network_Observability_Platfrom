import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI, Response
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .database import Base, SessionLocal, engine
from .prometheus_metrics import render_prometheus_metrics
from .routers import alerts, nodes, rca, system, telemetry
from .seed import seed_initial_data
from .telemetry import collect_cluster_tick

settings = get_settings()


async def _collector_loop() -> None:
    while True:
        await asyncio.sleep(max(2, settings.collection_interval_seconds))
        db = SessionLocal()
        try:
            collect_cluster_tick(db)
        except Exception as exc:
            print(f"[collector] tick error: {exc}")
        finally:
            db.close()


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_initial_data(db)
    finally:
        db.close()

    task = None
    if settings.enable_background_collector:
        task = asyncio.create_task(_collector_loop())

    try:
        yield
    finally:
        if task is not None:
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=(
        "End-to-end Network Observability, Telemetry Collection, Fault Management, "
        "Prometheus Monitoring, and Automated Root Cause Analysis (RCA) API."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=False if settings.cors_origins.strip() == "*" else True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(system.router)
app.include_router(nodes.router)
app.include_router(telemetry.router)
app.include_router(alerts.router)
app.include_router(rca.router)


@app.get("/")
def root():
    return {
        "name": settings.app_name,
        "version": settings.app_version,
        "docs": "/docs",
        "health": "/api/health",
        "metrics": "/metrics",
    }


@app.get("/metrics")
def prometheus_metrics():
    payload, content_type = render_prometheus_metrics()
    return Response(content=payload, media_type=content_type)
