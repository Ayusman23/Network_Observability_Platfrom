import React from "react";

const ROLE_COLORS = {
  healthy: { stroke: "#10b981", fill: "#064e3b", text: "#6ee7b7" },
  degraded: { stroke: "#f59e0b", fill: "#451a03", text: "#fcd34d" },
  critical: { stroke: "#ef4444", fill: "#450a0a", text: "#fca5a5" },
  down: { stroke: "#ef4444", fill: "#450a0a", text: "#fca5a5" },
};

const NODE_COORDS = {
  "gw-core-us-east": { x: 410, y: 55 },
  "lb-ingress-01": { x: 200, y: 155 },
  "pg-primary-01": { x: 410, y: 155 },
  "cache-redis-01": { x: 610, y: 155 },
  "gw-edge-eu-west": { x: 750, y: 105 },
  "api-telemetry-01": { x: 305, y: 265 },
  "api-rca-engine": { x: 520, y: 265 },
  "collector-ap-south": { x: 115, y: 265 },
};

export function TopologyMap({ nodes, selectedNodeId, onSelectNode }) {
  if (!nodes || nodes.length === 0) return null;

  const nodeMap = Object.fromEntries(nodes.map((n) => [n.node_id, n]));

  // Position any dynamically registered nodes cleanly at the bottom row
  const dynamicNodes = nodes.filter((n) => !NODE_COORDS[n.node_id]);
  const coords = { ...NODE_COORDS };
  dynamicNodes.forEach((n, idx) => {
    coords[n.node_id] = { x: 160 + (idx % 4) * 190, y: 345 };
  });

  const viewH = dynamicNodes.length > 0 ? 405 : 330;

  return (
    <section className="rounded-xl border border-slate-800/90 bg-[#0d1424] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-white">Live Service & Network Dependency Map</h2>
          <p className="text-xs text-slate-400">
            Click any node to inspect telemetry or isolate upstream fault propagation
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-slate-400">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-400" /> Healthy
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-400" /> Degraded
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-rose-500" /> Critical / Fault
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <svg viewBox={`0 0 860 ${viewH}`} className="min-w-[680px] w-full">
          <defs>
            <marker
              id="arrow-healthy"
              markerWidth="7"
              markerHeight="7"
              refX="6"
              refY="3.5"
              orient="auto"
            >
              <polygon points="0 0, 7 3.5, 0 7" fill="#334155" />
            </marker>
            <marker
              id="arrow-fault"
              markerWidth="7"
              markerHeight="7"
              refX="6"
              refY="3.5"
              orient="auto"
            >
              <polygon points="0 0, 7 3.5, 0 7" fill="#ef4444" />
            </marker>
          </defs>

          {/* Dependency edges (upstream -> node) */}
          {nodes.map((node) =>
            (node.upstream_ids || []).map((upId) => {
              const from = coords[upId];
              const to = coords[node.node_id];
              if (!from || !to) return null;
              const upstreamNode = nodeMap[upId];
              const faultedEdge =
                upstreamNode?.status !== "healthy" || node.status !== "healthy";

              return (
                <line
                  key={`${upId}->${node.node_id}`}
                  x1={from.x}
                  y1={from.y + 22}
                  x2={to.x}
                  y2={to.y - 24}
                  stroke={faultedEdge ? "#ef4444" : "#334155"}
                  strokeWidth={faultedEdge ? "2" : "1.5"}
                  strokeDasharray={faultedEdge ? "5 4" : undefined}
                  markerEnd={`url(#${faultedEdge ? "arrow-fault" : "arrow-healthy"})`}
                  opacity={faultedEdge ? 0.9 : 0.75}
                />
              );
            })
          )}

          {/* Nodes */}
          {nodes.map((node) => {
            const pos = coords[node.node_id];
            if (!pos) return null;
            const theme = ROLE_COLORS[node.status] || ROLE_COLORS.healthy;
            const selected = selectedNodeId === node.node_id;

            return (
              <g
                key={node.node_id}
                transform={`translate(${pos.x}, ${pos.y})`}
                onClick={() => onSelectNode(node.node_id)}
                className="cursor-pointer"
              >
                {node.active_fault && (
                  <rect
                    x="-82"
                    y="-27"
                    width="164"
                    height="54"
                    rx="12"
                    fill="none"
                    stroke="#ef4444"
                    strokeWidth="2"
                    opacity="0.65"
                  >
                    <animate
                      attributeName="opacity"
                      values="0.8;0.15;0.8"
                      dur="1.6s"
                      repeatCount="indefinite"
                    />
                  </rect>
                )}

                <rect
                  x="-76"
                  y="-22"
                  width="152"
                  height="44"
                  rx="10"
                  fill={selected ? "#111c33" : "#0b1222"}
                  stroke={selected ? "#38bdf8" : theme.stroke}
                  strokeWidth={selected ? "2.2" : "1.5"}
                />

                <circle cx="-60" cy="-5" r="4.5" fill={theme.stroke} />

                <text
                  x="-49"
                  y="-2"
                  className="fill-slate-100 text-[11px] font-semibold font-mono"
                >
                  {node.node_id.length > 17
                    ? `${node.node_id.slice(0, 16)}…`
                    : node.node_id}
                </text>

                <text
                  x="-60"
                  y="13"
                  className="fill-slate-400 text-[9.5px] font-mono"
                >
                  {node.latency_ms.toFixed(0)}ms · {node.packet_loss_pct.toFixed(2)}% loss
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
}
