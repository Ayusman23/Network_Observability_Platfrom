from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field


class NetworkNodeBase(BaseModel):
    node_id: str = Field(..., min_length=2, max_length=64)
    name: str = Field(..., min_length=2, max_length=120)
    role: str = Field(..., min_length=2, max_length=40)
    region: str = Field(..., min_length=2, max_length=40)
    ip_address: str = Field(..., min_length=4, max_length=45)
    upstream_ids: List[str] = Field(default_factory=list)


class NetworkNodeCreate(NetworkNodeBase):
    pass


class NetworkNodeOut(NetworkNodeBase):
    id: int
    status: str
    active_fault: Optional[str] = None
    cpu_pct: float
    memory_pct: float
    latency_ms: float
    jitter_ms: float
    packet_loss_pct: float
    throughput_mbps: float
    error_rate_pct: float
    active_connections: int
    uptime_pct: float
    last_seen_at: datetime

    model_config = ConfigDict(from_attributes=True)


class TelemetryIngest(BaseModel):
    node_id: str
    cpu_pct: float = Field(..., ge=0, le=100)
    memory_pct: float = Field(..., ge=0, le=100)
    latency_ms: float = Field(..., ge=0)
    jitter_ms: float = Field(default=1.5, ge=0)
    packet_loss_pct: float = Field(default=0.0, ge=0, le=100)
    throughput_mbps: float = Field(default=250.0, ge=0)
    error_rate_pct: float = Field(default=0.0, ge=0, le=100)
    active_connections: int = Field(default=120, ge=0)
    source: str = Field(default="api_ingest", max_length=32)


class TelemetrySampleOut(BaseModel):
    id: int
    node_id: str
    timestamp: datetime
    cpu_pct: float
    memory_pct: float
    latency_ms: float
    jitter_ms: float
    packet_loss_pct: float
    throughput_mbps: float
    error_rate_pct: float
    active_connections: int
    source: str

    model_config = ConfigDict(from_attributes=True)


class AlertRuleCreate(BaseModel):
    name: str = Field(..., min_length=3, max_length=120)
    metric: Literal["latency_ms", "packet_loss_pct", "cpu_pct", "memory_pct", "error_rate_pct", "jitter_ms"]
    operator: Literal["gt", "lt"] = "gt"
    threshold: float
    severity: Literal["warning", "high", "critical"] = "high"
    target_role: str = "all"
    enabled: bool = True
    description: str = ""


class AlertRuleUpdate(BaseModel):
    threshold: Optional[float] = None
    severity: Optional[Literal["warning", "high", "critical"]] = None
    enabled: Optional[bool] = None
    description: Optional[str] = None


class AlertRuleOut(AlertRuleCreate):
    id: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class IncidentUpdate(BaseModel):
    status: Literal["active", "acknowledged", "resolved"]


class IncidentOut(BaseModel):
    id: int
    incident_code: str
    node_id: str
    rule_id: Optional[int] = None
    title: str
    severity: str
    status: str
    metric_name: str
    metric_value: float
    threshold: float
    started_at: datetime
    acknowledged_at: Optional[datetime] = None
    resolved_at: Optional[datetime] = None
    rca_summary: Optional[str] = None
    rca_confidence: Optional[float] = None

    model_config = ConfigDict(from_attributes=True)


class RcaReportOut(BaseModel):
    id: int
    incident_id: int
    root_cause_node_id: str
    root_cause_category: str
    confidence_score: float
    summary: str
    causal_chain: List[Dict[str, Any]]
    blast_radius_nodes: List[str]
    evidence: List[Dict[str, Any]]
    remediation_steps: List[str]
    mttr_estimate_minutes: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class FaultSimulationRequest(BaseModel):
    node_id: str
    fault_type: Literal[
        "packet_loss_spike",
        "link_flap",
        "db_pool_exhaustion",
        "redis_saturation",
        "cpu_throttle",
        "clear",
    ]


class DashboardSummaryOut(BaseModel):
    cluster_health_score: float
    total_nodes: int
    healthy_nodes: int
    degraded_nodes: int
    critical_nodes: int
    active_incidents: int
    avg_latency_ms: float
    p95_latency_ms: float
    avg_packet_loss_pct: float
    total_throughput_mbps: float
    avg_error_rate_pct: float
    total_samples: int
    cache_backend: str
    db_backend: str
    collector_status: str
    last_collected_at: Optional[datetime] = None
