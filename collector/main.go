package main

import (
	"bytes"
	"encoding/json"
	"log"
	"math/rand"
	"net"
	"net/http"
	"os"
	"runtime"
	"time"
)

type TelemetryPayload struct {
	NodeID            string  `json:"node_id"`
	CPUPct            float64 `json:"cpu_pct"`
	MemoryPct         float64 `json:"memory_pct"`
	LatencyMs         float64 `json:"latency_ms"`
	JitterMs          float64 `json:"jitter_ms"`
	PacketLossPct     float64 `json:"packet_loss_pct"`
	ThroughputMbps    float64 `json:"throughput_mbps"`
	ErrorRatePct      float64 `json:"error_rate_pct"`
	ActiveConnections int     `json:"active_connections"`
	Source            string  `json:"source"`
}

func envOrDefault(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func measureTCPProbeLatency(target string) (float64, float64) {
	if target == "" {
		return 18.0 + rand.Float64()*8.0, 0.0
	}
	start := time.Now()
	conn, err := net.DialTimeout("tcp", target, 1500*time.Millisecond)
	elapsed := float64(time.Since(start).Microseconds()) / 1000.0
	if err != nil {
		return 150.0, 2.5
	}
	_ = conn.Close()
	return elapsed, 0.02
}

func main() {
	apiBase := envOrDefault("NETPULSE_API_URL", "http://localhost:8000")
	nodeID := envOrDefault("NETPULSE_NODE_ID", "collector-ap-south")
	probeAddr := envOrDefault("NETPULSE_PROBE_ADDR", "")
	intervalStr := envOrDefault("NETPULSE_INTERVAL", "5s")

	interval, err := time.ParseDuration(intervalStr)
	if err != nil {
		interval = 5 * time.Second
	}

	client := &http.Client{Timeout: 5 * time.Second}
	log.Printf("[netpulse-go-collector] started for node=%s endpoint=%s interval=%s", nodeID, apiBase, interval)

	ticker := time.NewTicker(interval)
	defer ticker.Stop()

	for {
		var mem runtime.MemStats
		runtime.ReadMemStats(&mem)
		memPct := 32.0 + float64(mem.Alloc%1024)/128.0
		latencyMs, lossPct := measureTCPProbeLatency(probeAddr)

		payload := TelemetryPayload{
			NodeID:            nodeID,
			CPUPct:            16.5 + rand.Float64()*12.0,
			MemoryPct:         memPct,
			LatencyMs:         latencyMs,
			JitterMs:          1.1 + rand.Float64()*2.4,
			PacketLossPct:     lossPct,
			ThroughputMbps:    195.0 + rand.Float64()*65.0,
			ErrorRatePct:      0.04 + rand.Float64()*0.08,
			ActiveConnections: 85 + rand.Intn(40),
			Source:            "go_agent",
		}

		body, _ := json.Marshal(payload)
		resp, err := client.Post(apiBase+"/api/telemetry/ingest", "application/json", bytes.NewReader(body))
		if err != nil {
			log.Printf("[netpulse-go-collector] ingest error: %v", err)
		} else {
			_ = resp.Body.Close()
			log.Printf("[netpulse-go-collector] shipped sample node=%s status=%d latency=%.2fms", nodeID, resp.StatusCode, latencyMs)
		}

		<-ticker.C
	}
}
