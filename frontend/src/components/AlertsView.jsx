import React, { useState } from "react";
import { AlertTriangle, CheckCircle2, GitBranch, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { StatusBadge } from "./StatusBadge";

export function AlertsView({
  incidents,
  rules,
  onUpdateIncident,
  onOpenRcaForIncident,
  onToggleRule,
  onCreateRule,
  onDeleteRule,
}) {
  const [statusFilter, setStatusFilter] = useState("all");
  const [showNewRule, setShowNewRule] = useState(false);
  const [newRule, setNewRule] = useState({
    name: "",
    metric: "latency_ms",
    operator: "gt",
    threshold: 150,
    severity: "high",
    target_role: "all",
    description: "",
  });

  const filteredIncidents = incidents.filter(
    (inc) => statusFilter === "all" || inc.status === statusFilter
  );

  const handleRuleSubmit = async (e) => {
    e.preventDefault();
    if (!newRule.name.trim()) return;
    await onCreateRule({
      ...newRule,
      threshold: Number(newRule.threshold),
    });
    setNewRule({
      name: "",
      metric: "latency_ms",
      operator: "gt",
      threshold: 150,
      severity: "high",
      target_role: "all",
      description: "",
    });
    setShowNewRule(false);
  };

  return (
    <div className="space-y-6">
      {/* Incidents Queue */}
      <section className="rounded-xl border border-slate-800/90 bg-[#0d1424] p-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-rose-400" />
            <h2 className="text-sm font-semibold text-white">Fault Management & Incidents</h2>
          </div>
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#070b14] p-1">
            {["all", "active", "acknowledged", "resolved"].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium capitalize transition ${
                  statusFilter === st
                    ? "bg-cyan-500/20 text-cyan-300"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {filteredIncidents.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-800 p-8 text-center text-xs text-slate-500">
            No incidents match the selected filter. Inject a network fault or adjust thresholds to test alerting.
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredIncidents.map((inc) => (
              <div
                key={inc.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-slate-800 bg-[#080d1a] p-4 md:flex-row md:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-cyan-300">
                      {inc.incident_code}
                    </span>
                    <StatusBadge value={inc.severity} />
                    <StatusBadge value={inc.status} />
                    <span className="font-mono text-[11px] text-slate-400">
                      node: {inc.node_id}
                    </span>
                  </div>
                  <div className="text-sm font-medium text-white">{inc.title}</div>
                  <div className="font-mono text-xs text-slate-400">
                    {inc.metric_name}:{" "}
                    <span className="font-semibold text-rose-300">{inc.metric_value}</span> (threshold{" "}
                    {inc.threshold}) · Started {new Date(inc.started_at).toLocaleTimeString()}
                  </div>
                  {inc.rca_summary && (
                    <p className="mt-1 text-xs text-slate-300">
                      <span className="font-semibold text-cyan-400">RCA:</span> {inc.rca_summary}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {inc.status === "active" && (
                    <button
                      onClick={() => onUpdateIncident(inc.id, "acknowledged")}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/20"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Acknowledge
                    </button>
                  )}
                  {inc.status !== "resolved" && (
                    <button
                      onClick={() => onUpdateIncident(inc.id, "resolved")}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Resolve
                    </button>
                  )}
                  <button
                    onClick={() => onOpenRcaForIncident(inc.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-500/20"
                  >
                    <GitBranch className="h-3.5 w-3.5" />
                    Inspect RCA
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Alert Rules Engine */}
      <section className="rounded-xl border border-slate-800/90 bg-[#0d1424] p-4">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white">Alerting Rules & Thresholds</h2>
            <p className="text-xs text-slate-400">
              Evaluated continuously on every telemetry scrape & agent ingest event
            </p>
          </div>
          <button
            onClick={() => setShowNewRule(!showNewRule)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-500"
          >
            <Plus className="h-3.5 w-3.5" />
            New Alert Rule
          </button>
        </div>

        {showNewRule && (
          <form
            onSubmit={handleRuleSubmit}
            className="mb-4 grid grid-cols-1 gap-3 rounded-xl border border-slate-700 bg-[#070b14] p-4 md:grid-cols-6"
          >
            <input
              required
              type="text"
              placeholder="Rule name (e.g. Edge CPU Spike)"
              value={newRule.name}
              onChange={(e) => setNewRule({ ...newRule, name: e.target.value })}
              className="rounded-lg border border-slate-700 bg-[#0d1424] px-3 py-2 text-xs text-white md:col-span-2"
            />
            <select
              value={newRule.metric}
              onChange={(e) => setNewRule({ ...newRule, metric: e.target.value })}
              className="rounded-lg border border-slate-700 bg-[#0d1424] px-2.5 py-2 text-xs text-white"
            >
              <option value="latency_ms">latency_ms</option>
              <option value="packet_loss_pct">packet_loss_pct</option>
              <option value="cpu_pct">cpu_pct</option>
              <option value="memory_pct">memory_pct</option>
              <option value="error_rate_pct">error_rate_pct</option>
              <option value="jitter_ms">jitter_ms</option>
            </select>
            <input
              type="number"
              step="0.1"
              value={newRule.threshold}
              onChange={(e) => setNewRule({ ...newRule, threshold: e.target.value })}
              className="rounded-lg border border-slate-700 bg-[#0d1424] px-3 py-2 font-mono text-xs text-white"
            />
            <select
              value={newRule.severity}
              onChange={(e) => setNewRule({ ...newRule, severity: e.target.value })}
              className="rounded-lg border border-slate-700 bg-[#0d1424] px-2.5 py-2 text-xs text-white"
            >
              <option value="warning">warning</option>
              <option value="high">high</option>
              <option value="critical">critical</option>
            </select>
            <button
              type="submit"
              className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              Create Rule
            </button>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-2.5 pr-3">Rule</th>
                <th className="px-3 py-2.5">Condition</th>
                <th className="px-3 py-2.5">Severity</th>
                <th className="px-3 py-2.5">Scope</th>
                <th className="px-3 py-2.5">State</th>
                <th className="pl-3 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {rules.map((r) => (
                <tr key={r.id} className="hover:bg-slate-800/30">
                  <td className="py-2.5 pr-3">
                    <div className="font-medium text-slate-100">{r.name}</div>
                    <div className="text-[11px] text-slate-400">{r.description}</div>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-cyan-300">
                    {r.metric} {r.operator === "gt" ? ">" : "<"} {r.threshold}
                  </td>
                  <td className="px-3 py-2.5">
                    <StatusBadge value={r.severity} />
                  </td>
                  <td className="px-3 py-2.5 font-mono text-slate-300">{r.target_role}</td>
                  <td className="px-3 py-2.5">
                    <button
                      onClick={() => onToggleRule(r.id, !r.enabled)}
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        r.enabled
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {r.enabled ? "Enabled" : "Disabled"}
                    </button>
                  </td>
                  <td className="pl-3 py-2.5 text-right">
                    <button
                      onClick={() => onDeleteRule(r.id)}
                      className="rounded p-1.5 text-slate-500 hover:bg-rose-500/15 hover:text-rose-400"
                      title="Delete rule"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
