import React, { useState } from "react";

function MiniChart({ title, unit, data, series }) {
  const [hoverIdx, setHoverIdx] = useState(null);
  const width = 520;
  const height = 175;
  const pad = { top: 14, right: 14, bottom: 26, left: 42 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  if (!data || data.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center rounded-xl border border-slate-800 bg-[#0d1424] text-xs text-slate-500">
        Waiting for telemetry samples...
      </div>
    );
  }

  const allValues = series.flatMap((s) => data.map((d) => Number(d[s.key] || 0)));
  const maxVal = Math.max(1, ...allValues) * 1.15;
  const minVal = 0;

  const getX = (i) =>
    data.length === 1 ? pad.left + plotW / 2 : pad.left + (i / (data.length - 1)) * plotW;
  const getY = (v) => pad.top + plotH - ((v - minVal) / (maxVal - minVal || 1)) * plotH;

  const buildPath = (key) =>
    data
      .map((d, i) => `${i === 0 ? "M" : "L"} ${getX(i).toFixed(1)} ${getY(Number(d[key] || 0)).toFixed(1)}`)
      .join(" ");

  const buildArea = (key) => {
    const line = buildPath(key);
    const lastX = getX(data.length - 1).toFixed(1);
    const firstX = getX(0).toFixed(1);
    const baseY = (pad.top + plotH).toFixed(1);
    return `${line} L ${lastX} ${baseY} L ${firstX} ${baseY} Z`;
  };

  const latest = data[data.length - 1];
  const inspected = hoverIdx !== null && data[hoverIdx] ? data[hoverIdx] : latest;

  return (
    <div className="rounded-xl border border-slate-800/90 bg-[#0d1424] p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">{title}</h3>
          <p className="text-[11px] text-slate-500 font-mono">
            {inspected?.label || ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {series.map((s) => (
            <div key={s.key} className="flex items-center gap-1.5 text-xs">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} />
              <span className="text-slate-400">{s.label}:</span>
              <span className="font-mono font-semibold text-slate-100 tabular-nums">
                {Number(inspected?.[s.key] ?? 0).toFixed(s.decimals ?? 1)}
                {unit}
              </span>
            </div>
          ))}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          {series.map((s) => (
            <linearGradient key={s.key} id={`grad-${s.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color} stopOpacity="0.28" />
              <stop offset="100%" stopColor={s.color} stopOpacity="0.0" />
            </linearGradient>
          ))}
        </defs>

        {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
          const y = pad.top + plotH * (1 - tick);
          const val = maxVal * tick;
          return (
            <g key={tick}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y}
                y2={y}
                stroke="#1e293b"
                strokeDasharray="3 3"
              />
              <text
                x={pad.left - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-500 text-[10px] font-mono"
              >
                {val >= 100 ? Math.round(val) : val.toFixed(1)}
              </text>
            </g>
          );
        })}

        {series.map((s) => (
          <g key={s.key}>
            <path d={buildArea(s.key)} fill={`url(#grad-${s.key})`} />
            <path
              d={buildPath(s.key)}
              fill="none"
              stroke={s.color}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        ))}

        {hoverIdx !== null && data[hoverIdx] && (
          <g>
            <line
              x1={getX(hoverIdx)}
              x2={getX(hoverIdx)}
              y1={pad.top}
              y2={pad.top + plotH}
              stroke="#475569"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            {series.map((s) => (
              <circle
                key={s.key}
                cx={getX(hoverIdx)}
                cy={getY(Number(data[hoverIdx][s.key] || 0))}
                r="4"
                fill={s.color}
                stroke="#070b14"
                strokeWidth="1.5"
              />
            ))}
          </g>
        )}

        {/* X-axis labels (first, middle, last) */}
        {[0, Math.floor((data.length - 1) / 2), data.length - 1]
          .filter((v, i, arr) => arr.indexOf(v) === i && data[v])
          .map((idx) => (
            <text
              key={idx}
              x={getX(idx)}
              y={height - 6}
              textAnchor="middle"
              className="fill-slate-500 text-[10px] font-mono"
            >
              {data[idx].label}
            </text>
          ))}

        {/* Invisible hover targets */}
        {data.map((_, i) => {
          const sliceW = plotW / Math.max(1, data.length);
          return (
            <rect
              key={i}
              x={getX(i) - sliceW / 2}
              y={pad.top}
              width={sliceW}
              height={plotH}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(i)}
            />
          );
        })}
      </svg>
    </div>
  );
}

export function TelemetryCharts({ timeseries, selectedNodeId }) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-white">
          Real-Time Telemetry Streams{" "}
          <span className="font-mono text-xs font-normal text-cyan-400">
            ({selectedNodeId || "cluster-aggregate"})
          </span>
        </h2>
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <MiniChart
          title="Latency & Jitter"
          unit="ms"
          data={timeseries}
          series={[
            { key: "latency_ms", label: "Latency", color: "#38bdf8", decimals: 1 },
            { key: "jitter_ms", label: "Jitter", color: "#a78bfa", decimals: 1 },
          ]}
        />
        <MiniChart
          title="Packet Loss & Error Rate"
          unit="%"
          data={timeseries}
          series={[
            { key: "packet_loss_pct", label: "Loss", color: "#fb7185", decimals: 2 },
            { key: "error_rate_pct", label: "Errors", color: "#fbbf24", decimals: 2 },
          ]}
        />
        <MiniChart
          title="CPU & Memory Saturation"
          unit="%"
          data={timeseries}
          series={[
            { key: "cpu_pct", label: "CPU", color: "#34d399", decimals: 1 },
            { key: "memory_pct", label: "Memory", color: "#f472b6", decimals: 1 },
          ]}
        />
        <MiniChart
          title="Network Throughput"
          unit=" Mbps"
          data={timeseries}
          series={[{ key: "throughput_mbps", label: "Throughput", color: "#22d3ee", decimals: 0 }]}
        />
      </div>
    </section>
  );
}
