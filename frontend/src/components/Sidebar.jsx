import React from "react";
import {
  Activity,
  AlertTriangle,
  Cpu,
  Database,
  GitBranch,
  Radio,
  ShieldAlert,
  Terminal,
} from "lucide-react";

const NAV_ITEMS = [
  { id: "overview", label: "Cluster Overview", icon: Activity },
  { id: "alerts", label: "Faults & Alerting", icon: AlertTriangle },
  { id: "rca", label: "RCA Workbench", icon: GitBranch },
  { id: "telemetry", label: "Telemetry & PromQL", icon: Terminal },
];

export function Sidebar({ activeTab, setActiveTab, openIncidentsCount, summary, onOpenFaultModal }) {
  return (
    <aside className="flex w-full flex-col justify-between border-b border-slate-800/80 bg-[#0a101d] lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r">
      <div>
        <div className="flex items-center gap-3 border-b border-slate-800/80 px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 shadow-lg shadow-cyan-500/20">
            <Radio className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-bold tracking-tight text-white">NetPulse</span>
              <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-300">
                NOC
              </span>
            </div>
            <p className="text-[11px] text-slate-400">Observability & RCA</p>
          </div>
        </div>

        <nav className="grid grid-cols-2 gap-1.5 p-3 lg:grid-cols-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-medium transition-all ${
                  active
                    ? "bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-500/30"
                    : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.id === "alerts" && openIncidentsCount > 0 && (
                  <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                    {openIncidentsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="hidden px-3 pt-2 lg:block">
          <button
            onClick={onOpenFaultModal}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20"
          >
            <ShieldAlert className="h-4 w-4" />
            Inject Network Fault
          </button>
        </div>
      </div>

      <div className="hidden border-t border-slate-800/80 p-4 lg:block">
        <p className="mb-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Telemetry Pipeline
        </p>
        <div className="space-y-2 text-xs">
          <div className="flex items-center justify-between text-slate-300">
            <span className="flex items-center gap-1.5 text-slate-400">
              <Database className="h-3.5 w-3.5 text-cyan-400" />
              Storage
            </span>
            <span className="font-mono text-[11px] text-emerald-300">
              {summary?.db_backend || "postgresql"}
            </span>
          </div>
          <div className="flex items-center justify-between text-slate-300">
            <span className="flex items-center gap-1.5 text-slate-400">
              <Cpu className="h-3.5 w-3.5 text-amber-400" />
              Hot Cache
            </span>
            <span className="font-mono text-[11px] text-cyan-300">
              {summary?.cache_backend === "redis" ? "Redis" : "Memory TTL"}
            </span>
          </div>
          <div className="flex items-center justify-between text-slate-300">
            <span className="text-slate-400">Prometheus</span>
            <span className="font-mono text-[11px] text-emerald-300">/metrics</span>
          </div>
        </div>
      </div>
    </aside>
  );
}
