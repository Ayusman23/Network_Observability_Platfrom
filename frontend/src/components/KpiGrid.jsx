import React from "react";
import { Activity, AlertOctagon, ArrowUpDown, Gauge, HeartPulse } from "lucide-react";

export function KpiGrid({ summary }) {
  if (!summary) return null;

  const healthColor =
    summary.cluster_health_score >= 90
      ? "text-emerald-400"
      : summary.cluster_health_score >= 70
      ? "text-amber-400"
      : "text-rose-400";

  const cards = [
    {
      label: "Cluster Health Score",
      value: `${summary.cluster_health_score.toFixed(1)}%`,
      sub: `${summary.healthy_nodes}/${summary.total_nodes} nodes healthy`,
      icon: HeartPulse,
      accent: healthColor,
    },
    {
      label: "Avg / P95 Latency",
      value: `${summary.avg_latency_ms.toFixed(1)} ms`,
      sub: `P95 tail: ${summary.p95_latency_ms.toFixed(1)} ms`,
      icon: Gauge,
      accent: summary.p95_latency_ms > 120 ? "text-amber-400" : "text-cyan-400",
    },
    {
      label: "Packet Loss",
      value: `${summary.avg_packet_loss_pct.toFixed(2)}%`,
      sub: `Error rate: ${summary.avg_error_rate_pct.toFixed(2)}%`,
      icon: Activity,
      accent: summary.avg_packet_loss_pct > 1.0 ? "text-rose-400" : "text-emerald-400",
    },
    {
      label: "Aggregate Throughput",
      value: `${summary.total_throughput_mbps.toFixed(0)} Mbps`,
      sub: `${summary.total_samples.toLocaleString()} stored samples`,
      icon: ArrowUpDown,
      accent: "text-sky-400",
    },
    {
      label: "Open Incidents",
      value: String(summary.active_incidents),
      sub:
        summary.critical_nodes > 0
          ? `${summary.critical_nodes} critical node(s)`
          : "Zero critical outages",
      icon: AlertOctagon,
      accent: summary.active_incidents > 0 ? "text-rose-400" : "text-emerald-400",
    },
  ];

  return (
    <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="rounded-xl border border-slate-800/90 bg-[#0d1424] p-4 shadow-sm transition hover:border-slate-700"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">{card.label}</span>
              <Icon className={`h-4 w-4 ${card.accent}`} />
            </div>
            <div className={`mt-2 font-mono text-2xl font-bold tabular-nums ${card.accent}`}>
              {card.value}
            </div>
            <p className="mt-1 text-[11px] text-slate-400">{card.sub}</p>
          </div>
        );
      })}
    </section>
  );
}
