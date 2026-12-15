const RAW_BASE = (import.meta.env.VITE_API_URL || "").trim().replace(/\/+$/, "");

export const API_BASE_URL = RAW_BASE;

async function request(path, options = {}) {
  const url = `${RAW_BASE}${path}`;
  const res = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) {
        detail = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
      }
    } catch {
      // ignore parse failure
    }
    throw new Error(detail);
  }

  if (res.status === 204) {
    return null;
  }
  return res.json();
}

export const api = {
  getHealth: () => request("/api/health"),
  getSystemStatus: () => request("/api/system/status"),
  getSummary: () => request("/api/telemetry/summary"),
  getTimeseries: (nodeId = "", limit = 30) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (nodeId) params.set("node_id", nodeId);
    return request(`/api/telemetry/timeseries?${params.toString()}`);
  },
  getNodes: () => request("/api/nodes"),
  getNodeDetail: (nodeId, limit = 30) => request(`/api/nodes/${encodeURIComponent(nodeId)}?limit=${limit}`),
  createNode: (payload) => request("/api/nodes", { method: "POST", body: JSON.stringify(payload) }),
  ingestTelemetry: (payload) => request("/api/telemetry/ingest", { method: "POST", body: JSON.stringify(payload) }),
  collectNow: () => request("/api/telemetry/collect-now", { method: "POST" }),
  getAlertRules: () => request("/api/alerts/rules"),
  createAlertRule: (payload) => request("/api/alerts/rules", { method: "POST", body: JSON.stringify(payload) }),
  updateAlertRule: (id, payload) => request(`/api/alerts/rules/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteAlertRule: (id) => request(`/api/alerts/rules/${id}`, { method: "DELETE" }),
  getIncidents: (statusFilter = "all") =>
    request(`/api/incidents?status_filter=${encodeURIComponent(statusFilter)}`),
  updateIncident: (id, status) =>
    request(`/api/incidents/${id}`, { method: "PATCH", body: JSON.stringify({ status }) }),
  getRcaReports: () => request("/api/rca/reports"),
  analyzeIncident: (incidentId) => request(`/api/rca/analyze/${incidentId}`, { method: "POST" }),
  simulateFault: (nodeId, faultType) =>
    request("/api/faults/simulate", {
      method: "POST",
      body: JSON.stringify({ node_id: nodeId, fault_type: faultType }),
    }),
  clearAllFaults: () => request("/api/faults/clear-all", { method: "POST" }),
  getPrometheusPreview: () => request("/api/prometheus/preview"),
};
