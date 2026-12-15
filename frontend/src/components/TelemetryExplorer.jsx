import React, { useEffect, useState } from "react";
import { Copy, PlusCircle, RefreshCw, Send, Terminal } from "lucide-react";

export function TelemetryExplorer({ nodes, onIngest, onRegisterNode, onFetchPrometheus }) {
  const [promText, setPromText] = useState("");
  const [promFilter, setPromFilter] = useState("netpulse_");
  const [loadingProm, setLoadingProm] = useState(false);

  const [sample, setSample] = useState({
    node_id: nodes?.[0]?.node_id || "collector-ap-south",
    cpu_pct: 48.5,
    memory_pct: 61.0,
    latency_ms: 28.4,
    jitter_ms: 2.3,
    packet_loss_pct: 0.05,
    throughput_mbps: 310.0,
    error_rate_pct: 0.1,
    active_connections: 190,
    source: "go_agent",
  });

  const [newNode, setNewNode] = useState({
    node_id: "",
    name: "",
    role: "api_service",
    region: "ap-south-1",
    ip_address: "10.30.4.22",
    upstream_ids: "lb-ingress-01",
  });

  const loadMetrics = async () => {
    setLoadingProm(true);
    try {
      const res = await onFetchPrometheus();
      setPromText(res?.metrics || "");
    } finally {
      setLoadingProm(false);
    }
  };

  useEffect(() => {
    loadMetrics();
  }, []);

  const filteredLines = promText
    .split("\n")
    .filter((line) => !promFilter.trim() || line.toLowerCase().includes(promFilter.toLowerCase()))
    .join("\n");

  const handleIngestSubmit = async (e) => {
    e.preventDefault();
    await onIngest({
      ...sample,
      cpu_pct: Number(sample.cpu_pct),
      memory_pct: Number(sample.memory_pct),
      latency_ms: Number(sample.latency_ms),
      jitter_ms: Number(sample.jitter_ms),
      packet_loss_pct: Number(sample.packet_loss_pct),
      throughput_mbps: Number(sample.throughput_mbps),
      error_rate_pct: Number(sample.error_rate_pct),
      active_connections: Number(sample.active_connections),
    });
    await loadMetrics();
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    if (!newNode.node_id.trim() || !newNode.name.trim()) return;
    await onRegisterNode({
      ...newNode,
      upstream_ids: newNode.upstream_ids
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    });
    setNewNode({
      node_id: "",
      name: "",
      role: "api_service",
      region: "ap-south-1",
      ip_address: "10.30.4.22",
      upstream_ids: "lb-ingress-01",
    });
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {/* Telemetry Ingest Push Tester */}
        <section className="rounded-xl border border-slate-800/90 bg-[#0d1424] p-5">
          <div className="flex items-center gap-2">
            <Send className="h-4 w-4 text-cyan-400" />
            <h2 className="text-sm font-semibold text-white">Telemetry Ingest API Tester</h2>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Push a custom telemetry payload directly to{" "}
            <code className="font-mono text-cyan-300">POST /api/telemetry/ingest</code> (same endpoint used by the Go collector agent).
          </p>

          <form onSubmit={handleIngestSubmit} className="mt-4 grid grid-cols-2 gap-3 text-xs">
            <div className="col-span-2">
              <label className="text-[11px] text-slate-400">Target Node ID</label>
              <select
                value={sample.node_id}
                onChange={(e) => setSample({ ...sample, node_id: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#070b14] px-3 py-2 font-mono text-white"
              >
                {nodes.map((n) => (
                  <option key={n.node_id} value={n.node_id}>
                    {n.node_id}
                  </option>
                ))}
              </select>
            </div>
            {[
              { key: "latency_ms", label: "Latency (ms)" },
              { key: "packet_loss_pct", label: "Packet Loss (%)" },
              { key: "cpu_pct", label: "CPU (%)" },
              { key: "memory_pct", label: "Memory (%)" },
              { key: "throughput_mbps", label: "Throughput (Mbps)" },
              { key: "error_rate_pct", label: "Error Rate (%)" },
            ].map((field) => (
              <div key={field.key}>
                <label className="text-[11px] text-slate-400">{field.label}</label>
                <input
                  type="number"
                  step="0.01"
                  value={sample[field.key]}
                  onChange={(e) => setSample({ ...sample, [field.key]: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-[#070b14] px-3 py-1.5 font-mono text-white"
                />
              </div>
            ))}
            <div className="col-span-2 pt-1">
              <button
                type="submit"
                className="w-full rounded-lg bg-cyan-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-500"
              >
                Push Telemetry Sample
              </button>
            </div>
          </form>
        </section>

        {/* Register New Node */}
        <section className="rounded-xl border border-slate-800/90 bg-[#0d1424] p-5">
          <div className="flex items-center gap-2">
            <PlusCircle className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-white">Register Monitored Node</h2>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Dynamically add a new service, router, database, or Go collector agent into the live topology map.
          </p>

          <form onSubmit={handleRegisterSubmit} className="mt-4 grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="text-[11px] text-slate-400">Node ID</label>
              <input
                required
                placeholder="edge-gw-tokyo"
                value={newNode.node_id}
                onChange={(e) => setNewNode({ ...newNode, node_id: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#070b14] px-3 py-1.5 font-mono text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400">Display Name</label>
              <input
                required
                placeholder="Tokyo Edge Gateway"
                value={newNode.name}
                onChange={(e) => setNewNode({ ...newNode, name: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#070b14] px-3 py-1.5 text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400">Role</label>
              <select
                value={newNode.role}
                onChange={(e) => setNewNode({ ...newNode, role: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#070b14] px-3 py-1.5 text-white"
              >
                <option value="gateway">gateway</option>
                <option value="router">router</option>
                <option value="load_balancer">load_balancer</option>
                <option value="api_service">api_service</option>
                <option value="database">database</option>
                <option value="cache">cache</option>
                <option value="collector">collector</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] text-slate-400">Region</label>
              <input
                value={newNode.region}
                onChange={(e) => setNewNode({ ...newNode, region: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#070b14] px-3 py-1.5 font-mono text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400">IP Address</label>
              <input
                value={newNode.ip_address}
                onChange={(e) => setNewNode({ ...newNode, ip_address: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#070b14] px-3 py-1.5 font-mono text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400">Upstream IDs (comma-sep)</label>
              <input
                value={newNode.upstream_ids}
                onChange={(e) => setNewNode({ ...newNode, upstream_ids: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#070b14] px-3 py-1.5 font-mono text-white"
              />
            </div>
            <div className="col-span-2 pt-1">
              <button
                type="submit"
                className="w-full rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                Register Node in Topology
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Live Prometheus /metrics Exposition Viewer */}
      <section className="rounded-xl border border-slate-800/90 bg-[#0d1424] p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-amber-400" />
            <div>
              <h2 className="text-sm font-semibold text-white">Live Prometheus Scrape Output (`/metrics`)</h2>
              <p className="text-xs text-slate-400">
                Real-time OpenMetrics exposition scraped by Prometheus every 5s
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={promFilter}
              onChange={(e) => setPromFilter(e.target.value)}
              placeholder="Filter metrics..."
              className="rounded-lg border border-slate-700 bg-[#070b14] px-3 py-1.5 font-mono text-xs text-slate-200"
            />
            <button
              onClick={loadMetrics}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingProm ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <button
              onClick={() => navigator.clipboard?.writeText(filteredLines)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy
            </button>
          </div>
        </div>

        <pre className="max-h-96 overflow-auto rounded-xl border border-slate-800 bg-[#050811] p-4 font-mono text-[11px] leading-relaxed text-emerald-300">
          {filteredLines || "No matching metrics lines."}
        </pre>
      </section>
    </div>
  );
}
