from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import relationship

from .database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class NetworkNode(Base):
    __tablename__ = "network_nodes"

    id = Column(Integer, primary_key=True, index=True)
    node_id = Column(String(64), unique=True, nullable=False, index=True)
    name = Column(String(120), nullable=False)
    role = Column(String(40), nullable=False, index=True)
    region = Column(String(40), nullable=False, index=True)
    ip_address = Column(String(45), nullable=False)
    status = Column(String(20), nullable=False, default="healthy", index=True)
    upstream_ids = Column(JSON, nullable=False, default=list)
    active_fault = Column(String(64), nullable=True)

    # Latest snapshot metrics for fast dashboard queries
    cpu_pct = Column(Float, nullable=False, default=22.0)
    memory_pct = Column(Float, nullable=False, default=44.0)
    latency_ms = Column(Float, nullable=False, default=14.0)
    jitter_ms = Column(Float, nullable=False, default=1.8)
    packet_loss_pct = Column(Float, nullable=False, default=0.02)
    throughput_mbps = Column(Float, nullable=False, default=420.0)
    error_rate_pct = Column(Float, nullable=False, default=0.05)
    active_connections = Column(Integer, nullable=False, default=180)
    uptime_pct = Column(Float, nullable=False, default=99.98)

    last_seen_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    samples = relationship("TelemetrySample", back_populates="node", cascade="all, delete-orphan")


class TelemetrySample(Base):
    __tablename__ = "telemetry_samples"

    id = Column(Integer, primary_key=True, index=True)
    node_id = Column(String(64), ForeignKey("network_nodes.node_id", ondelete="CASCADE"), nullable=False, index=True)
    timestamp = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)

    cpu_pct = Column(Float, nullable=False)
    memory_pct = Column(Float, nullable=False)
    latency_ms = Column(Float, nullable=False)
    jitter_ms = Column(Float, nullable=False)
    packet_loss_pct = Column(Float, nullable=False)
    throughput_mbps = Column(Float, nullable=False)
    error_rate_pct = Column(Float, nullable=False)
    active_connections = Column(Integer, nullable=False, default=0)
    source = Column(String(32), nullable=False, default="collector_daemon")

    node = relationship("NetworkNode", back_populates="samples")


class AlertRule(Base):
    __tablename__ = "alert_rules"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False, unique=True)
    metric = Column(String(40), nullable=False)
    operator = Column(String(8), nullable=False, default="gt")
    threshold = Column(Float, nullable=False)
    severity = Column(String(20), nullable=False, default="high")
    target_role = Column(String(40), nullable=False, default="all")
    enabled = Column(Boolean, nullable=False, default=True)
    description = Column(Text, nullable=False, default="")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class Incident(Base):
    __tablename__ = "incidents"

    id = Column(Integer, primary_key=True, index=True)
    incident_code = Column(String(32), unique=True, nullable=False, index=True)
    node_id = Column(String(64), nullable=False, index=True)
    rule_id = Column(Integer, ForeignKey("alert_rules.id", ondelete="SET NULL"), nullable=True)
    title = Column(String(200), nullable=False)
    severity = Column(String(20), nullable=False, index=True)
    status = Column(String(20), nullable=False, default="active", index=True)
    metric_name = Column(String(40), nullable=False)
    metric_value = Column(Float, nullable=False)
    threshold = Column(Float, nullable=False)
    started_at = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)
    acknowledged_at = Column(DateTime(timezone=True), nullable=True)
    resolved_at = Column(DateTime(timezone=True), nullable=True)
    rca_summary = Column(Text, nullable=True)
    rca_confidence = Column(Float, nullable=True)


class RcaReport(Base):
    __tablename__ = "rca_reports"

    id = Column(Integer, primary_key=True, index=True)
    incident_id = Column(Integer, ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True)
    root_cause_node_id = Column(String(64), nullable=False)
    root_cause_category = Column(String(80), nullable=False)
    confidence_score = Column(Float, nullable=False)
    summary = Column(Text, nullable=False)
    causal_chain = Column(JSON, nullable=False, default=list)
    blast_radius_nodes = Column(JSON, nullable=False, default=list)
    evidence = Column(JSON, nullable=False, default=list)
    remediation_steps = Column(JSON, nullable=False, default=list)
    mttr_estimate_minutes = Column(Integer, nullable=False, default=10)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
