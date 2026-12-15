import React, { useState } from "react";
import { Search, Server } from "lucide-react";
import { StatusBadge } from "./StatusBadge";

export function NodeTable({ nodes, selectedNodeId, onSelectNode }) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const filtered = nodes.filter((n) => {
    const matchesQuery =
      !query.trim() ||
      n.node_id.toLowerCase().includes(query.toLowerCase()) ||
      n.name.toLowerCase().includes(query.toLowerCase()) ||
      n.region.toLowerCase().includes(query.toLowerCase()) ||
      n.role.toLowerCase().includes(query.toLowerCase());
    const matchesStatus = statusFilter === "all" || n.status === statusFilter;
    return matchesQuery && matchesStatus;
  });

  return (
    <section className="rounded-xl border border-slate-800/90 bg-[#0d1424] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Server className="h-4 w-4 text-cyan-400" />
          <h2 className="text-sm font-semibold text-white">Monitored Network Nodes</h2>
          <span className="rounded-full bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300">
            {filtered.length}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter node, role, region..."
              className="rounded-lg border border-slate-700/80 bg-[#070b14] py-1.5 pl-8 pr-3 text-xs text-slate-200 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-700/80 bg-[#070b14] px-2.5 py-1.5 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="healthy">Healthy</option>
            <option value="degraded">Degraded</option>
            <option value="critical">Critical</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[780px] text-left text-xs">
          <thead>
            <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
              <th className="py-2.5 pr-3 font-medium">Node / IP</th>
              <th className="px-3 py-2.5 font-medium">Role & Region</th>
              <th className="px-3 py-2.5 font-medium">Status</th>
              <th className="px-3 py-2.5 font-medium text-right">Latency</th>
              <th className="px-3 py-2.5 font-medium text-right">Loss</th>
              <th className="px-3 py-2.5 font-medium text-right">CPU / Mem</th>
              <th className="px-3 py-2.5 font-medium text-right">Throughput</th>
              <th className="pl-3 py-2.5 font-medium text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {filtered.map((node) => {
              const selected = selectedNodeId === node.node_id;
              return (
                <tr
                  key={node.node_id}
                  onClick={() => onSelectNode(node.node_id)}
                  className={`cursor-pointer transition ${
                    selected ? "bg-cyan-500/10" : "hover:bg-slate-800/40"
                  }`}
                >
                  <td className="py-2.5 pr-3">
                    <div className="font-mono font-semibold text-slate-100">{node.node_id}</div>
                    <div className="text-[11px] text-slate-400">
                      {node.name} · <span className="font-mono">{node.ip_address}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300">
                      {node.role}
                    </span>
                    <div className="mt-0.5 font-mono text-[11px] text-slate-500">{node.region}</div>
                  </td>
                  <td className="px-3 py-2.5">
                    <StatusBadge value={node.status} />
                    {node.active_fault && (
                      <div className="mt-1 font-mono text-[10px] text-rose-300">
                        fault: {node.active_fault}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-200">
                    {node.latency_ms.toFixed(1)} ms
                  </td>
                  <td
                    className={`px-3 py-2.5 text-right font-mono tabular-nums ${
                      node.packet_loss_pct > 1 ? "text-rose-400 font-semibold" : "text-slate-200"
                    }`}
                  >
                    {node.packet_loss_pct.toFixed(2)}%
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                    {node.cpu_pct.toFixed(0)}% / {node.memory_pct.toFixed(0)}%
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-cyan-300">
                    {node.throughput_mbps.toFixed(0)} Mbps
                  </td>
                  <td className="pl-3 py-2.5 text-right">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectNode(node.node_id);
                      }}
                      className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-cyan-500/50 hover:text-cyan-300"
                    >
                      Inspect
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
