import React from "react";
import { Pause, Play, RefreshCw, ShieldAlert, Sparkles, Zap } from "lucide-react";

export function TopBar({
  activeTabTitle,
  liveStreaming,
  setLiveStreaming,
  onRefresh,
  onCollectNow,
  onOpenFaultModal,
  onClearAllFaults,
  hasActiveFaults,
  loading,
  lastUpdated,
}) {
  return (
    <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-[#070b14]/90 px-4 py-3 backdrop-blur-md sm:px-6">
      <div>
        <div className="flex items-center gap-2.5">
          <h1 className="text-base font-semibold text-white sm:text-lg">{activeTabTitle}</h1>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
              liveStreaming
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : "border-slate-700 bg-slate-800/70 text-slate-400"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                liveStreaming ? "bg-emerald-400 animate-pulse" : "bg-slate-500"
              }`}
            />
            {liveStreaming ? "Live 5s Stream" : "Stream Paused"}
          </span>
        </div>
        <p className="text-xs text-slate-400">
          Multi-region telemetry collection, Prometheus alerting & dependency-aware RCA
          {lastUpdated ? ` · Updated ${lastUpdated}` : ""}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => setLiveStreaming(!liveStreaming)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
        >
          {liveStreaming ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {liveStreaming ? "Pause" : "Resume"}
        </button>

        <button
          onClick={onCollectNow}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-300 transition hover:bg-cyan-500/20 disabled:opacity-50"
          title="Trigger immediate telemetry scrape across all nodes"
        >
          <Zap className="h-3.5 w-3.5" />
          Scrape Now
        </button>

        <button
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800 disabled:opacity-50"
          title="Refresh dashboard data"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
        </button>

        {hasActiveFaults && (
          <button
            onClick={onClearAllFaults}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Recover All Faults
          </button>
        )}

        <button
          onClick={onOpenFaultModal}
          className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm shadow-rose-900/40 transition hover:bg-rose-500 lg:hidden"
        >
          <ShieldAlert className="h-3.5 w-3.5" />
          Simulate Fault
        </button>
      </div>
    </header>
  );
}
