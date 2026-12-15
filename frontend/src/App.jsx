import React, { useCallback, useEffect, useState } from "react";
import { api } from "./api/client";
import { AlertsView } from "./components/AlertsView";
import { FaultSimulatorModal } from "./components/FaultSimulatorModal";
import { KpiGrid } from "./components/KpiGrid";
import { NodeDetailDrawer } from "./components/NodeDetailDrawer";
import { NodeTable } from "./components/NodeTable";
import { RcaWorkbench } from "./components/RcaWorkbench";
import { Sidebar } from "./components/Sidebar";
import { TelemetryCharts } from "./components/TelemetryCharts";
import { TelemetryExplorer } from "./components/TelemetryExplorer";
import { TopBar } from "./components/TopBar";
import { TopologyMap } from "./components/TopologyMap";

const TAB_TITLES = {
  overview: "Network Observability & Telemetry Overview",
  alerts: "Fault Management & Alerting Console",
  rca: "Automated Root Cause Analysis (RCA) Workbench",
  telemetry: "Telemetry Ingest & Prometheus Exposition",
};

export default function App() {
  const [activeTab, setActiveTab] = useState("overview");
  const [liveStreaming, setLiveStreaming] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [toast, setToast] = useState(null);

  const [summary, setSummary] = useState(null);
  const [nodes, setNodes] = useState([]);
  const [timeseries, setTimeseries] = useState([]);
  const [incidents, setIncidents] = useState([]);
  const [rules, setRules] = useState([]);
  const [rcaReports, setRcaReports] = useState([]);

  const [selectedNodeId, setSelectedNodeId] = useState("");
  const [nodeDetail, setNodeDetail] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [faultModalOpen, setFaultModalOpen] = useState(false);
  const [selectedRcaId, setSelectedRcaId] = useState(null);
  const [lastUpdated, setLastUpdated] = useState("");

  const notify = useCallback((message, type = "info") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const loadAll = useCallback(
    async (nodeScope = selectedNodeId) => {
      setLoading(true);
      try {
        const [sumRes, nodesRes, tsRes, incRes, rulesRes, rcaRes] = await Promise.all([
          api.getSummary(),
          api.getNodes(),
          api.getTimeseries(nodeScope, 30),
          api.getIncidents("all"),
          api.getAlertRules(),
          api.getRcaReports(),
        ]);

        setSummary(sumRes);
        setNodes(nodesRes);
        setTimeseries(tsRes);
        setIncidents(incRes);
        setRules(rulesRes);
        setRcaReports(rcaRes);
        setErrorMsg("");
        setLastUpdated(new Date().toLocaleTimeString());
      } catch (err) {
        setErrorMsg(
          err?.message || "Unable to reach backend API. If hosted on Render free tier, it may be waking up."
        );
      } finally {
        setLoading(false);
      }
    },
    [selectedNodeId]
  );

  useEffect(() => {
    loadAll(selectedNodeId);
  }, [loadAll, selectedNodeId]);

  useEffect(() => {
    if (!liveStreaming) return;
    const timer = setInterval(() => {
      loadAll(selectedNodeId);
    }, 5000);
    return () => clearInterval(timer);
  }, [liveStreaming, loadAll, selectedNodeId]);

  const handleSelectNode = async (nodeId) => {
    setSelectedNodeId(nodeId);
    setDrawerOpen(true);
    try {
      const detail = await api.getNodeDetail(nodeId, 30);
      setNodeDetail(detail);
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleCollectNow = async () => {
    try {
      await api.collectNow();
      await loadAll(selectedNodeId);
      notify("Collected fresh telemetry scrape across all nodes.", "success");
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleSimulateFault = async (nodeId, faultType) => {
    try {
      const res = await api.simulateFault(nodeId, faultType);
      await loadAll(selectedNodeId);
      if (drawerOpen && selectedNodeId === nodeId) {
        const detail = await api.getNodeDetail(nodeId, 30);
        setNodeDetail(detail);
      }
      notify(res.message || "Fault state updated.", faultType === "clear" ? "success" : "warning");
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleClearAllFaults = async () => {
    try {
      await api.clearAllFaults();
      await loadAll(selectedNodeId);
      if (drawerOpen && selectedNodeId) {
        const detail = await api.getNodeDetail(selectedNodeId, 30);
        setNodeDetail(detail);
      }
      notify("All injected faults cleared and cluster recovered.", "success");
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleUpdateIncident = async (id, status) => {
    try {
      await api.updateIncident(id, status);
      await loadAll(selectedNodeId);
      notify(`Incident marked as ${status}.`, "success");
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleOpenRcaForIncident = async (incidentId) => {
    const existing = rcaReports.find((r) => r.incident_id === incidentId);
    if (existing) {
      setSelectedRcaId(existing.id);
      setActiveTab("rca");
      return;
    }
    try {
      const rep = await api.analyzeIncident(incidentId);
      await loadAll(selectedNodeId);
      setSelectedRcaId(rep.id);
      setActiveTab("rca");
      notify("Generated automated RCA diagnosis.", "success");
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleToggleRule = async (id, enabled) => {
    try {
      await api.updateAlertRule(id, { enabled });
      await loadAll(selectedNodeId);
      notify(`Alert rule ${enabled ? "enabled" : "disabled"}.`, "info");
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleCreateRule = async (payload) => {
    try {
      await api.createAlertRule(payload);
      await loadAll(selectedNodeId);
      notify(`Created alert rule '${payload.name}'.`, "success");
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleDeleteRule = async (id) => {
    try {
      await api.deleteAlertRule(id);
      await loadAll(selectedNodeId);
      notify("Alert rule deleted.", "info");
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleIngest = async (payload) => {
    try {
      await api.ingestTelemetry(payload);
      await loadAll(selectedNodeId);
      notify(`Ingested telemetry sample for ${payload.node_id}.`, "success");
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleRegisterNode = async (payload) => {
    try {
      await api.createNode(payload);
      await loadAll(selectedNodeId);
      notify(`Registered new node '${payload.node_id}'.`, "success");
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const openIncidentsCount = incidents.filter(
    (i) => i.status === "active" || i.status === "acknowledged"
  ).length;
  const hasActiveFaults = nodes.some((n) => Boolean(n.active_fault));

  return (
    <div className="flex min-h-screen flex-col bg-[#070b14] text-slate-100 lg:flex-row">
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        openIncidentsCount={openIncidentsCount}
        summary={summary}
        onOpenFaultModal={() => setFaultModalOpen(true)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          activeTabTitle={TAB_TITLES[activeTab]}
          liveStreaming={liveStreaming}
          setLiveStreaming={setLiveStreaming}
          onRefresh={() => loadAll(selectedNodeId)}
          onCollectNow={handleCollectNow}
          onOpenFaultModal={() => setFaultModalOpen(true)}
          onClearAllFaults={handleClearAllFaults}
          hasActiveFaults={hasActiveFaults}
          loading={loading}
          lastUpdated={lastUpdated}
        />

        <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-5 p-4 sm:p-6">
          {errorMsg && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
              <span>{errorMsg}</span>
              <button
                onClick={() => loadAll(selectedNodeId)}
                className="rounded-md bg-amber-500/20 px-3 py-1 font-semibold text-amber-100 hover:bg-amber-500/30"
              >
                Retry Connection
              </button>
            </div>
          )}

          {activeTab === "overview" && (
            <>
              <KpiGrid summary={summary} />

              {selectedNodeId && (
                <div className="flex items-center justify-between rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-4 py-2 text-xs text-cyan-200">
                  <span>
                    Filtering time-series charts for node{" "}
                    <strong className="font-mono">{selectedNodeId}</strong>
                  </span>
                  <button
                    onClick={() => {
                      setSelectedNodeId("");
                      setDrawerOpen(false);
                    }}
                    className="font-semibold text-cyan-300 underline hover:text-white"
                  >
                    Reset to Cluster Aggregate
                  </button>
                </div>
              )}

              <TopologyMap
                nodes={nodes}
                selectedNodeId={selectedNodeId}
                onSelectNode={handleSelectNode}
              />

              <TelemetryCharts timeseries={timeseries} selectedNodeId={selectedNodeId} />

              <NodeTable
                nodes={nodes}
                selectedNodeId={selectedNodeId}
                onSelectNode={handleSelectNode}
              />
            </>
          )}

          {activeTab === "alerts" && (
            <AlertsView
              incidents={incidents}
              rules={rules}
              onUpdateIncident={handleUpdateIncident}
              onOpenRcaForIncident={handleOpenRcaForIncident}
              onToggleRule={handleToggleRule}
              onCreateRule={handleCreateRule}
              onDeleteRule={handleDeleteRule}
            />
          )}

          {activeTab === "rca" && (
            <RcaWorkbench
              reports={rcaReports}
              selectedReportId={selectedRcaId}
              onSelectReport={setSelectedRcaId}
            />
          )}

          {activeTab === "telemetry" && (
            <TelemetryExplorer
              nodes={nodes}
              onIngest={handleIngest}
              onRegisterNode={handleRegisterNode}
              onFetchPrometheus={api.getPrometheusPreview}
            />
          )}
        </main>
      </div>

      {drawerOpen && (
        <NodeDetailDrawer
          detail={nodeDetail}
          onClose={() => setDrawerOpen(false)}
          onSimulateFault={handleSimulateFault}
        />
      )}

      <FaultSimulatorModal
        open={faultModalOpen}
        onClose={() => setFaultModalOpen(false)}
        nodes={nodes}
        onSimulate={handleSimulateFault}
      />

      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 rounded-xl border px-4 py-2.5 text-xs font-medium shadow-xl ${
            toast.type === "error"
              ? "border-rose-500/40 bg-rose-950/90 text-rose-200"
              : toast.type === "warning"
              ? "border-amber-500/40 bg-amber-950/90 text-amber-200"
              : "border-emerald-500/40 bg-emerald-950/90 text-emerald-200"
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
