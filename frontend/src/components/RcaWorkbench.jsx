import React, { useEffect, useState } from "react";
import { CheckSquare, Clock, GitBranch, Layers, ShieldAlert, TrendingUp } from "lucide-react";

export function RcaWorkbench({ reports, selectedReportId, onSelectReport }) {
  const [activeId, setActiveId] = useState(selectedReportId || reports?.[0]?.id || null);

  useEffect(() => {
    if (selectedReportId) {
      setActiveId(selectedReportId);
    } else if (!activeId && reports?.length > 0) {
      setActiveId(reports[0].id);
    }
  }, [selectedReportId, reports, activeId]);

  const current = reports.find((r) => r.id === activeId) || reports[0];

  if (!reports || reports.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-800 bg-[#0d1424] p-12 text-center text-sm text-slate-400">
        No RCA reports generated yet. Inject a fault or trigger an alert to inspect automated root cause analysis.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Report list */}
      <div className="space-y-2 lg:col-span-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Automated RCA Reports ({reports.length})
        </h2>
        <div className="space-y-2">
          {reports.map((rep) => {
            const active = current?.id === rep.id;
            return (
              <button
                key={rep.id}
                onClick={() => {
                  setActiveId(rep.id);
                  onSelectReport?.(rep.id);
                }}
                className={`w-full rounded-xl border p-3.5 text-left transition ${
                  active
                    ? "border-cyan-500/50 bg-cyan-500/10"
                    : "border-slate-800 bg-[#0d1424] hover:border-slate-700"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-cyan-300">
                    {rep.root_cause_node_id}
                  </span>
                  <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                    {(rep.confidence_score * 100).toFixed(0)}% conf
                  </span>
                </div>
                <div className="mt-1 text-xs font-semibold text-white">{rep.root_cause_category}</div>
                <div className="mt-1 line-clamp-2 text-[11px] text-slate-400">{rep.summary}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected RCA detail */}
      {current && (
        <div className="space-y-4 lg:col-span-8">
          <div className="rounded-xl border border-slate-800 bg-[#0d1424] p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs text-cyan-400">
                  <GitBranch className="h-4 w-4" />
                  <span className="font-semibold uppercase tracking-wider">Root Cause Diagnosis</span>
                </div>
                <h3 className="mt-1 text-lg font-bold text-white">{current.root_cause_category}</h3>
                <p className="mt-1 text-xs text-slate-300">{current.summary}</p>
              </div>
              <div className="flex items-center gap-2">
                <div className="rounded-lg border border-slate-800 bg-[#070b14] px-3 py-2 text-right">
                  <div className="text-[10px] uppercase text-slate-400">Confidence</div>
                  <div className="font-mono text-sm font-bold text-emerald-400">
                    {(current.confidence_score * 100).toFixed(0)}%
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#070b14] px-3 py-2 text-right">
                  <div className="flex items-center gap-1 text-[10px] uppercase text-slate-400">
                    <Clock className="h-3 w-3" /> Est. MTTR
                  </div>
                  <div className="font-mono text-sm font-bold text-cyan-300">
                    {current.mttr_estimate_minutes} min
                  </div>
                </div>
              </div>
            </div>

            {/* Blast radius */}
            <div className="mt-4 border-t border-slate-800/80 pt-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                <Layers className="h-3.5 w-3.5 text-amber-400" />
                Blast Radius Impacted Services
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <span className="rounded-md border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 font-mono text-xs text-rose-200">
                  origin: {current.root_cause_node_id}
                </span>
                {(current.blast_radius_nodes || []).map((nid) => (
                  <span
                    key={nid}
                    className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 font-mono text-xs text-amber-200"
                  >
                    {nid}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Causal Chain */}
          <div className="rounded-xl border border-slate-800 bg-[#0d1424] p-5">
            <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
              <ShieldAlert className="h-4 w-4 text-rose-400" />
              Fault Propagation Causal Chain
            </h4>
            <div className="mt-3 space-y-3">
              {(current.causal_chain || []).map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-3 rounded-lg border border-slate-800 bg-[#080d1a] p-3"
                >
                  <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-cyan-500/20 font-mono text-xs font-bold text-cyan-300">
                    {item.step}
                  </div>
                  <div>
                    <div className="font-mono text-xs font-semibold text-white">
                      {item.node_id}{" "}
                      <span className="text-[11px] font-normal text-slate-400">({item.role})</span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-300">{item.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Evidence + Remediation */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-[#0d1424] p-5">
              <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                <TrendingUp className="h-4 w-4 text-cyan-400" />
                Metric Anomaly Evidence
              </h4>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-[11px] text-slate-400">
                      <th className="py-1.5">Metric</th>
                      <th className="py-1.5 text-right">Baseline</th>
                      <th className="py-1.5 text-right">Current</th>
                      <th className="py-1.5 text-right">Delta</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono">
                    {(current.evidence || []).map((ev, i) => (
                      <tr key={i}>
                        <td className="py-2 font-sans text-slate-200">{ev.metric}</td>
                        <td className="py-2 text-right text-slate-400">{ev.baseline}</td>
                        <td className="py-2 text-right text-white">{ev.current}</td>
                        <td
                          className={`py-2 text-right font-semibold ${
                            ev.delta > 0 ? "text-rose-400" : "text-emerald-400"
                          }`}
                        >
                          {ev.delta > 0 ? `+${ev.delta}` : ev.delta}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0d1424] p-5">
              <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                <CheckSquare className="h-4 w-4 text-emerald-400" />
                SRE Remediation Playbook
              </h4>
              <ol className="mt-3 space-y-2.5 text-xs text-slate-300">
                {(current.remediation_steps || []).map((step, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <span className="mt-0.5 font-mono text-[11px] font-bold text-emerald-400">
                      0{i + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
