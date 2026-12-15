import React, { useState } from "react";
import { ShieldAlert, X } from "lucide-react";

const SCENARIOS = [
  {
    id: "packet_loss_spike",
    name: "Packet Loss Spike (Congestion)",
    desc: "Simulates interface buffer saturation (5–11% packet loss, high jitter & tail latency).",
  },
  {
    id: "link_flap",
    name: "BGP / Upstream Link Flap",
    desc: "Simulates severe carrier link instability (15–25% drops) cascading to downstream nodes.",
  },
  {
    id: "db_pool_exhaustion",
    name: "PostgreSQL Connection Pool Exhaustion",
    desc: "Saturates DB connection slots (700+ conns, 250–400ms queries) impacting API services.",
  },
  {
    id: "redis_saturation",
    name: "Redis Cache Memory Saturation",
    desc: "Pushes cache memory >92% causing eviction storms and cache-miss latency spikes.",
  },
  {
    id: "cpu_throttle",
    name: "Compute CPU Saturation / Throttling",
    desc: "Drives CPU >93% causing CFS throttling and HTTP 5xx error bursts.",
  },
];

export function FaultSimulatorModal({ open, onClose, nodes, onSimulate }) {
  const [nodeId, setNodeId] = useState(nodes?.[0]?.node_id || "gw-core-us-east");
  const [faultType, setFaultType] = useState("packet_loss_spike");
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onSimulate(nodeId, faultType);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-[#0b1222] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-rose-400" />
            <h2 className="text-base font-semibold text-white">Chaos & Fault Simulator</h2>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-800">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300">Target Node</label>
            <select
              value={nodeId}
              onChange={(e) => setNodeId(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#070b14] px-3 py-2 font-mono text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
            >
              {nodes.map((n) => (
                <option key={n.node_id} value={n.node_id}>
                  {n.node_id} — {n.name} ({n.role})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300">Fault Scenario</label>
            <div className="mt-1.5 space-y-2">
              {SCENARIOS.map((sc) => (
                <label
                  key={sc.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${
                    faultType === sc.id
                      ? "border-rose-500/50 bg-rose-500/10"
                      : "border-slate-800 bg-[#070b14] hover:border-slate-700"
                  }`}
                >
                  <input
                    type="radio"
                    name="faultType"
                    value={sc.id}
                    checked={faultType === sc.id}
                    onChange={() => setFaultType(sc.id)}
                    className="mt-1 accent-rose-500"
                  />
                  <div>
                    <div className="text-xs font-semibold text-slate-100">{sc.name}</div>
                    <div className="mt-0.5 text-[11px] text-slate-400">{sc.desc}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
            >
              {submitting ? "Injecting..." : "Inject Fault & Trigger RCA"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
