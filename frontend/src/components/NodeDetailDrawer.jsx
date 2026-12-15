import React from "react";
import { ArrowRight, ShieldAlert, Sparkles, X } from "lucide-react";
import { StatusBadge } from "./StatusBadge";

const QUICK_FAULTS = [
  { id: "packet_loss_spike", label: "Packet Loss Spike" },
  { id: "link_flap", label: "Link Flap" },
  { id: "db_pool_exhaustion", label: "DB Pool Exhaustion" },
  { id: "redis_saturation", label: "Redis Saturation" },
  { id: "cpu_throttle", label: "CPU Throttle" },
];

export function NodeDetailDrawer({ detail, onClose, onSimulateFault }) {
  if (!detail?.node) return null;
  const { node, dependents = [] } = detail;

  return (
    <div className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l border-slate-800 bg-[#090f1d] shadow-2xl">
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-mono text-sm font-bold text-white">{node.node_id}</h3>
            <StatusBadge value={node.status} />
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            {node.name} · {node.region} · <span className="font-mono">{node.ip_address}</span>
          </p>
        </div>
        <button
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto p-5">
        <div className="grid grid-cols-2 gap-2.5">
          {[
            { label: "Latency", val: `${node.latency_ms.toFixed(1)} ms` },
            { label: "Jitter", val: `${node.jitter_ms.toFixed(1)} ms` },
            { label: "Packet Loss", val: `${node.packet_loss_pct.toFixed(2)}%` },
            { label: "Error Rate", val: `${node.error_rate_pct.toFixed(2)}%` },
            { label: "CPU Usage", val: `${node.cpu_pct.toFixed(1)}%` },
            { label: "Memory Usage", val: `${node.memory_pct.toFixed(1)}%` },
            { label: "Throughput", val: `${node.throughput_mbps.toFixed(0)} Mbps` },
            { label: "Active Conns", val: `${node.active_connections}` },
          ].map((m) => (
            <div key={m.label} className="rounded-lg border border-slate-800 bg-[#0d1527] p-3">
              <div className="text-[11px] text-slate-400">{m.label}</div>
              <div className="mt-1 font-mono text-base font-semibold text-slate-100 tabular-nums">
                {m.val}
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0d1527] p-4">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Topology Dependencies
          </h4>
          <div className="mt-3 space-y-2 text-xs">
            <div>
              <span className="text-slate-400">Upstream Parents:</span>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {(node.upstream_ids || []).length === 0 ? (
                  <span className="font-mono text-slate-500">Root edge gateway (none)</span>
                ) : (
                  node.upstream_ids.map((id) => (
                    <span
                      key={id}
                      className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-cyan-300"
                    >
                      {id}
                    </span>
                  ))
                )}
              </div>
            </div>

            <div className="pt-1">
              <span className="text-slate-400">Downstream Blast Radius:</span>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {dependents.length === 0 ? (
                  <span className="font-mono text-slate-500">Leaf node (no dependents)</span>
                ) : (
                  dependents.map((id) => (
                    <span
                      key={id}
                      className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-amber-300"
                    >
                      <ArrowRight className="h-3 w-3" />
                      {id}
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0d1527] p-4">
          <div className="flex items-center justify-between">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
              <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
              Fault Injection Controls
            </h4>
            {node.active_fault && (
              <button
                onClick={() => onSimulateFault(node.node_id, "clear")}
                className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-2 py-1 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/30"
              >
                <Sparkles className="h-3 w-3" />
                Clear Fault
              </button>
            )}
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            Test fault propagation, threshold alerting, and automated RCA correlation on this node.
          </p>
          <div className="mt-3 grid grid-cols-1 gap-2">
            {QUICK_FAULTS.map((f) => {
              const isActive = node.active_fault === f.id;
              return (
                <button
                  key={f.id}
                  onClick={() => onSimulateFault(node.node_id, f.id)}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition ${
                    isActive
                      ? "border-rose-500/50 bg-rose-500/15 text-rose-200"
                      : "border-slate-700/80 bg-[#070b14] text-slate-300 hover:border-rose-500/40 hover:text-white"
                  }`}
                >
                  <span>{f.label}</span>
                  <span className="font-mono text-[10px] text-slate-400">
                    {isActive ? "ACTIVE" : "Inject"}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
