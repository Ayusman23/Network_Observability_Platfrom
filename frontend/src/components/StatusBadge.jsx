import React from "react";

const STATUS_STYLES = {
  healthy: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  degraded: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  critical: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  down: "bg-rose-600/20 text-rose-200 border-rose-500/40",
  active: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  acknowledged: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  resolved: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  warning: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  high: "bg-orange-500/15 text-orange-300 border-orange-500/30",
};

const DOT_COLORS = {
  healthy: "bg-emerald-400",
  resolved: "bg-emerald-400",
  degraded: "bg-amber-400",
  warning: "bg-amber-400",
  acknowledged: "bg-amber-400",
  high: "bg-orange-400",
  critical: "bg-rose-400 animate-pulse",
  active: "bg-rose-400 animate-pulse",
  down: "bg-rose-500 animate-pulse",
};

export function StatusBadge({ value, className = "" }) {
  const key = (value || "healthy").toLowerCase();
  const style = STATUS_STYLES[key] || "bg-slate-700/40 text-slate-300 border-slate-600/50";
  const dot = DOT_COLORS[key] || "bg-slate-400";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-wider ${style} ${className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {value}
    </span>
  );
}
