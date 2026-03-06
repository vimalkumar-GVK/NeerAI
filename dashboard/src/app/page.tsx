"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import {
  Activity, Droplet, AlertTriangle, ShieldCheck,
  DollarSign, TrendingDown, TrendingUp,
  BrainCircuit, Zap, Play, Cloud, Leaf, Cpu,
  Wifi, Battery, Signal, Thermometer, X
} from "lucide-react";
import { XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area, Line } from "recharts";

interface SystemState {
  status: string; health: number; totalFlow: number; avgPressure: number;
  pumpLoad: number; motorTemp: number; financialLoss: number;
  nrwLostLiters: number; turbidity: number; pumpRUL: number; leakLocation: string | null;
  waterSaved: number; powerSaved: number; co2Saved: number;
  aiModels?: {
    lstm: { predicted: { flow: number; pressure: number }; anomalyScore: number; confidence: number; isConfirmed: boolean };
    bernoulli: { expectedPressure: number; actualPressure: number; energyGap: number };
    torricelli: { leakFlow_Lmin: number } | null;
    gnn: { affectedZones: string[]; hospitalSafe: boolean } | null;
    ppo: { pumpSpeedPct: number; action: string; reward: number; energySaved_kWh: number };
    edge: { accepted: boolean; filtered: boolean; reason: string };
    tftNextHours: { hour: number; predictedFlow: number; confidence: number }[];
    penmanMonteith: { et0_mm: number; irrigationNeeded_L: number };
  };
}

interface Toast {
  id: number; message: string; severity: "info" | "warning" | "critical" | "success"; time: number;
}

export default function CommandCenter() {
  const [state, setState] = useState<SystemState | null>(null);
  const [history, setHistory] = useState<{ time: string; flow: number; pressure: number }[]>([]);
  const [wsStatus, setWsStatus] = useState("Connecting...");
  const [aiMessage, setAiMessage] = useState("System monitoring active. LSTM engine analyzing sensor streams in real time...");
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [cloudData, setCloudData] = useState<any>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const addToast = useCallback((message: string, severity: Toast["severity"]) => {
    const id = Date.now();
    setToasts(prev => [...prev.slice(-4), { id, message, severity, time: id }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 6000);
  }, []);
  const synthRef = useRef<SpeechSynthesis | null>(null);

  useEffect(() => {
    synthRef.current = window.speechSynthesis;

    // ThingSpeak cloud data
    fetch("http://localhost:3001/api/cloud/latest").then(r => r.json()).then(setCloudData).catch(() => { });

    const ws = new WebSocket("ws://localhost:3001/ws");
    ws.onopen = () => setWsStatus("Connected");
    ws.onclose = () => setWsStatus("Disconnected");
    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.type === "state") {
        setState(msg.data);
        setHistory(prev => {
          const t = new Date().toLocaleTimeString("en-US", { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" });
          const next = [...prev, { time: t, flow: msg.data.totalFlow, pressure: msg.data.avgPressure }];
          return next.length > 25 ? next.slice(1) : next;
        });
      }
      if (msg.type === "event") {
        if (msg.data?.type === "LLM_REPORT") {
          setAiMessage(msg.data.message);
          if (synthRef.current) {
            synthRef.current.cancel();
            const u = new SpeechSynthesisUtterance(msg.data.message);
            u.rate = 1.0;
            u.onstart = () => setIsSpeaking(true);
            u.onend = () => setIsSpeaking(false);
            synthRef.current.speak(u);
          }
        }
        // Toast notifications for events
        if (msg.data?.message) {
          const sevMap: Record<string, Toast["severity"]> = { critical: "critical", warning: "warning", success: "success", info: "info" };
          addToast(msg.data.message.substring(0, 120), sevMap[msg.data.severity] || "info");
        }
      }
    };
    return () => ws.close();
  }, []);

  const simulateLeak = () => fetch("http://localhost:3001/api/simulate-leak", { method: "POST" }).catch(console.error);
  const resetSystem = () => {
    fetch("http://localhost:3001/api/reset", { method: "POST" }).catch(console.error);
    if (synthRef.current) synthRef.current.cancel();
    setIsSpeaking(false);
  };

  if (!state) return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh", color: "var(--text-secondary)" }}>
      <div style={{ textAlign: "center" }}>
        <Droplet size={48} style={{ marginBottom: "1rem", opacity: 0.4 }} />
        <div style={{ fontSize: "1.1rem" }}>Connecting to NeerAI Backend...</div>
        <div style={{ fontSize: "0.85rem", marginTop: "0.5rem", color: "var(--text-muted)" }}>{wsStatus}</div>
      </div>
    </div>
  );

  const isCritical = state.status !== "NORMAL" && state.status !== "RESOLVED";

  return (
    <>
      <header className="header">
        <h1 className="header-title">Command Center</h1>
        <div className="header-status">
          {cloudData && (
            <div className="status-badge normal" style={{ fontSize: "0.75rem" }}>
              <Cloud size={14} /> ThingSpeak Synced
            </div>
          )}
          <div className={`status-badge ${state.status === "NORMAL" ? "normal" : isCritical ? "critical" : "warning"}`}>
            {state.status === "NORMAL" || state.status === "RESOLVED" ? <ShieldCheck size={16} /> : <AlertTriangle size={16} />}
            {state.status.replace("_", " ")}
          </div>
          <span style={{ fontWeight: 600, fontSize: "0.85rem", color: state.health > 80 ? "var(--accent-green)" : "var(--accent-red)" }}>
            Health: {state.health}%
          </span>
        </div>
      </header>

      <div className="page-grid">
        {/* AI Banner */}
        <div className="ai-banner" style={{
          boxShadow: isSpeaking ? "0 0 20px rgba(139, 92, 246, 0.4)" : "none",
          transition: "box-shadow 0.3s ease",
          border: isSpeaking ? "1px solid rgba(139, 92, 246, 0.6)" : "1px solid rgba(59, 130, 246, 0.25)"
        }}>
          <div className="ai-icon-wrap" style={{
            animation: isSpeaking ? "pulse-ai 1.5s infinite" : "none"
          }}>
            <BrainCircuit size={28} color="white" />
          </div>
          <div className="ai-content">
            <div className="ai-title">
              NeerLLM Intelligence
              <span style={{ fontSize: "0.7rem", fontWeight: 500, color: "var(--text-muted)", marginLeft: "0.4rem" }}>Constitutional AI Active</span>
              {isSpeaking && <span style={{ fontSize: "0.7rem", fontWeight: 700, color: "var(--accent-purple)", marginLeft: "0.5rem", animation: "blink 1s infinite" }}>● SPEAKING</span>}
            </div>
            <div className="ai-message">{aiMessage}</div>
          </div>
          <style dangerouslySetInnerHTML={{
            __html: `
            @keyframes pulse-ai {
              0% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(139, 92, 246, 0.7); }
              70% { transform: scale(1.05); box-shadow: 0 0 0 10px rgba(139, 92, 246, 0); }
              100% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(139, 92, 246, 0); }
            }
            @keyframes blink { 50% { opacity: 0.3; } }
          `}} />
        </div>

        {/* KPI Row */}
        <div className="kpi-row">
          <div className="card">
            <div className="card-title"><Activity size={16} /> Flow Rate</div>
            <div className="metric-value" style={{ color: "var(--accent-cyan)" }}>{state.totalFlow}<span className="metric-unit">L/min</span></div>
            <div className={`kpi-trend ${state.totalFlow > 13000 ? "down" : "up"}`}>
              {state.totalFlow > 13000 ? <><TrendingUp size={14} /> Anomalous</> : <><TrendingDown size={14} /> Stable</>}
            </div>
          </div>
          <div className="card">
            <div className="card-title"><Droplet size={16} /> Avg Pressure</div>
            <div className="metric-value" style={{ color: "var(--accent-blue)" }}>{state.avgPressure}<span className="metric-unit">bar</span></div>
            <div className={`kpi-trend ${state.avgPressure < 3.5 ? "down" : "up"}`}>
              {state.avgPressure < 3.5 ? <><TrendingDown size={14} /> Low</> : <><TrendingUp size={14} /> Optimal</>}
            </div>
          </div>
          <div className="card">
            <div className="card-title"><Zap size={16} /> Pump RUL</div>
            <div className="metric-value" style={{ color: state.pumpRUL < 10 ? "var(--accent-red)" : "var(--accent-green)" }}>
              {state.pumpRUL.toFixed(1)}<span className="metric-unit">days</span>
            </div>
            <div style={{ height: 4, borderRadius: 2, backgroundColor: "var(--bg-primary)", marginTop: "0.5rem" }}>
              <div style={{ height: "100%", width: `${Math.min((state.pumpRUL / 20) * 100, 100)}%`, borderRadius: 2, backgroundColor: state.pumpRUL < 10 ? "var(--accent-red)" : "var(--accent-green)", transition: "width 0.3s" }} />
            </div>
          </div>
          <div className="card">
            <div className="card-title">
              {state.turbidity > 5 ? <AlertTriangle size={16} color="var(--accent-red)" /> : <ShieldCheck size={16} />} Turbidity
            </div>
            <div className="metric-value" style={{ color: state.turbidity > 5 ? "var(--accent-red)" : "var(--text-primary)" }}>
              {state.turbidity.toFixed(2)}<span className="metric-unit">NTU</span>
            </div>
            <div className={`kpi-trend ${state.turbidity > 5 ? "down" : "up"}`} style={{ fontWeight: 700 }}>
              {state.turbidity > 5 ? "⚠ BOIL ADVISORY" : "✓ IS 10500 Compliant"}
            </div>
          </div>
        </div>

        {/* Telemetry Chart */}
        <div className="card chart-card flex-col">
          <div className="card-title">Real-Time Flow & Pressure Telemetry</div>
          <div style={{ flex: 1, minHeight: 0 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={history} margin={{ top: 5, right: 20, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="gFlow" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06B6D4" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#06B6D4" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#374151" />
                <XAxis dataKey="time" tick={{ fontSize: 11, fill: "#6B7280" }} minTickGap={30} />
                <YAxis yAxisId="l" tick={{ fontSize: 11, fill: "#6B7280" }} axisLine={false} tickLine={false} />
                <YAxis yAxisId="r" orientation="right" tick={{ fontSize: 11, fill: "#6B7280" }} axisLine={false} tickLine={false} domain={[0, 6]} />
                <Tooltip contentStyle={{ backgroundColor: "#1F2937", border: "1px solid #374151", borderRadius: 8, color: "#F9FAFB" }} />
                <Area yAxisId="l" type="monotone" dataKey="flow" stroke="#06B6D4" strokeWidth={2} fill="url(#gFlow)" isAnimationActive={false} />
                <Line yAxisId="r" type="monotone" dataKey="pressure" stroke="#10B981" strokeWidth={2} dot={false} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Side */}
        <div className="side-card">
          <div className="card">
            <div className="card-title"><DollarSign size={16} /> NRW Financial Impact</div>
            <div className={`finance-meter ${state.financialLoss > 0 ? "finance-loss" : ""}`}>
              <div style={{ fontSize: "0.7rem", color: "var(--text-muted)", fontWeight: 600, marginBottom: "0.2rem" }}>CASH BLEED</div>
              <div className="metric-value"><span style={{ fontSize: "1rem", marginRight: 2 }}>₹</span>{state.financialLoss.toFixed(2)}</div>
              <div style={{ fontSize: "0.75rem", marginTop: "0.2rem", color: "var(--text-muted)" }}>Lost: {state.nrwLostLiters.toFixed(1)} L</div>
            </div>
          </div>
          <div className="card flex-col gap-1" style={{ flex: 1 }}>
            <div className="card-title">Demo Control</div>
            <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", lineHeight: 1.5 }}>
              Trigger the full AI pipeline: LSTM anomaly, NPW pinpointing, Constitutional AI, NeerLLM report.
            </p>
            <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: "0.5rem" }}>
              <button onClick={simulateLeak} className="btn btn-danger"><AlertTriangle size={16} /> Simulate Leak</button>
              <button onClick={resetSystem} className="btn btn-dark"><Play size={16} /> Reset System</button>
            </div>
          </div>
        </div>

        {/* Live CO₂ Counter + ESP32 Hardware Status */}
        <div className="span-12" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: "1rem" }}>
          <div className="card" style={{ background: "linear-gradient(135deg, rgba(16,185,129,0.08), rgba(6,182,212,0.08))", borderColor: "rgba(16,185,129,0.2)" }}>
            <div className="card-title" style={{ color: "var(--accent-green)" }}><Leaf size={14} /> CO₂ Saved Today</div>
            <div className="metric-value" style={{ color: "var(--accent-green)", fontSize: "1.6rem" }}>
              {(state.co2Saved || 0).toFixed(3)}<span className="metric-unit">kg</span>
            </div>
            <div style={{ fontSize: "0.7rem", color: "var(--text-muted)", marginTop: "0.2rem" }}>Equivalent to {((state.co2Saved || 0) / 0.022).toFixed(0)} tree-hours</div>
          </div>
          <div className="card" style={{ background: "linear-gradient(135deg, rgba(6,182,212,0.08), rgba(59,130,246,0.08))", borderColor: "rgba(6,182,212,0.2)" }}>
            <div className="card-title" style={{ color: "var(--accent-cyan)" }}><Droplet size={14} /> Water Saved</div>
            <div className="metric-value" style={{ color: "var(--accent-cyan)", fontSize: "1.6rem" }}>
              {(state.waterSaved || 0).toFixed(1)}<span className="metric-unit">L</span>
            </div>
            <div style={{ fontSize: "0.7rem", color: "var(--text-muted)", marginTop: "0.2rem" }}>Since last incident resolution</div>
          </div>
          <div className="card" style={{ background: "linear-gradient(135deg, rgba(139,92,246,0.08), rgba(59,130,246,0.08))", borderColor: "rgba(139,92,246,0.2)" }}>
            <div className="card-title" style={{ color: "var(--accent-purple)" }}><Zap size={14} /> Energy Saved</div>
            <div className="metric-value" style={{ color: "var(--accent-purple)", fontSize: "1.6rem" }}>
              {(state.powerSaved || 0).toFixed(3)}<span className="metric-unit">kWh</span>
            </div>
            <div style={{ fontSize: "0.7rem", color: "var(--text-muted)", marginTop: "0.2rem" }}>Pump optimization active</div>
          </div>

          {/* ESP32 Hardware Status */}
          <div className="card">
            <div className="card-title"><Cpu size={14} /> ESP32 IoT Nodes</div>
            {[
              { id: "N-01", battery: 94, signal: -38, status: "online" },
              { id: "N-02", battery: 87, signal: -42, status: "online" },
              { id: "N-03", battery: 71, signal: -55, status: "online" },
            ].map(node => (
              <div key={node.id} style={{
                display: "flex", alignItems: "center", justifyContent: "space-between",
                padding: "0.3rem 0", fontSize: "0.75rem", borderBottom: "1px solid var(--border-color)",
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: "0.3rem" }}>
                  <div className="status-dot green" />
                  <span style={{ fontWeight: 600 }}>{node.id}</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", color: "var(--text-muted)" }}>
                  <span style={{ display: "flex", alignItems: "center", gap: "0.15rem" }}><Battery size={10} /> {node.battery}%</span>
                  <span style={{ display: "flex", alignItems: "center", gap: "0.15rem" }}><Signal size={10} /> {node.signal}dBm</span>
                </div>
              </div>
            ))}
            <div style={{ fontSize: "0.65rem", color: "var(--accent-green)", marginTop: "0.3rem", fontWeight: 600 }}>3/3 Online</div>
          </div>
        </div>

        {/* PINN AI Models Live Status */}
        {state.aiModels && (
          <div className="span-12">
            <div className="card" style={{ background: "linear-gradient(135deg, rgba(99,102,241,0.05), rgba(139,92,246,0.05))", borderColor: "rgba(99,102,241,0.2)" }}>
              <div className="card-title" style={{ marginBottom: "0.6rem" }}><BrainCircuit size={14} /> PINN AI Models — Live Status</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "0.6rem" }}>
                {[
                  { name: "LSTM", status: state.aiModels.lstm.confidence > 80 ? "Active" : "Alert", color: state.aiModels.lstm.confidence > 80 ? "var(--accent-green)" : "var(--accent-red)", detail: `Confidence: ${state.aiModels.lstm.confidence.toFixed(1)}%` },
                  { name: "Bernoulli", status: "Active", color: "var(--accent-green)", detail: `Energy gap: ${state.aiModels.bernoulli.energyGap.toFixed(3)} bar` },
                  { name: "GNN", status: state.aiModels.gnn ? "Running" : "Idle", color: state.aiModels.gnn ? "var(--accent-cyan)" : "var(--text-muted)", detail: state.aiModels.gnn ? `${state.aiModels.gnn.affectedZones.length} zones affected` : "No leak active" },
                  { name: "TFT", status: "Forecasting", color: "var(--accent-blue)", detail: state.aiModels.tftNextHours?.[1] ? `Next hr: ${state.aiModels.tftNextHours[1].predictedFlow} L/min` : "Loading..." },
                  { name: "RL-PPO", status: state.aiModels.ppo.action, color: state.aiModels.ppo.action === "MAINTAIN" ? "var(--accent-green)" : "var(--accent-yellow)", detail: `Pump: ${state.aiModels.ppo.pumpSpeedPct.toFixed(0)}% | R: ${state.aiModels.ppo.reward.toFixed(2)}` },
                  { name: "Torricelli", status: state.aiModels.torricelli ? "Active" : "Idle", color: state.aiModels.torricelli ? "var(--accent-red)" : "var(--text-muted)", detail: state.aiModels.torricelli ? `Leak: ${state.aiModels.torricelli.leakFlow_Lmin} L/min` : "No leak" },
                  { name: "Edge Filter", status: state.aiModels.edge.accepted ? "Pass" : "Rejected", color: state.aiModels.edge.accepted ? "var(--accent-green)" : "var(--accent-red)", detail: state.aiModels.edge.reason },
                  { name: "Penman-Monteith", status: "Active", color: "var(--accent-green)", detail: `ET₀: ${state.aiModels.penmanMonteith.et0_mm} mm/day` },
                ].map(m => (
                  <div key={m.name} style={{ padding: "0.5rem 0.6rem", borderRadius: "0.4rem", backgroundColor: "rgba(0,0,0,0.2)", border: "1px solid var(--border-color)" }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "0.2rem" }}>
                      <span style={{ fontSize: "0.72rem", fontWeight: 700 }}>{m.name}</span>
                      <span style={{ fontSize: "0.6rem", fontWeight: 700, color: m.color, display: "flex", alignItems: "center", gap: "0.2rem" }}>
                        <span style={{ width: 6, height: 6, borderRadius: "50%", background: m.color, display: "inline-block" }} />
                        {m.status}
                      </span>
                    </div>
                    <div style={{ fontSize: "0.65rem", color: "var(--text-muted)" }}>{m.detail}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Toast Notifications Overlay */}
      <div style={{
        position: "fixed", top: "1rem", right: "1rem", zIndex: 100,
        display: "flex", flexDirection: "column", gap: "0.5rem", maxWidth: 380, pointerEvents: "none",
      }}>
        {toasts.map(toast => {
          const colors: Record<string, { bg: string; border: string; text: string }> = {
            critical: { bg: "rgba(239,68,68,0.95)", border: "#DC2626", text: "white" },
            warning: { bg: "rgba(245,158,11,0.95)", border: "#D97706", text: "white" },
            success: { bg: "rgba(16,185,129,0.95)", border: "#059669", text: "white" },
            info: { bg: "rgba(59,130,246,0.95)", border: "#2563EB", text: "white" },
          };
          const c = colors[toast.severity] || colors.info;
          return (
            <div key={toast.id} style={{
              padding: "0.6rem 0.85rem", borderRadius: "0.5rem",
              backgroundColor: c.bg, border: `1px solid ${c.border}`, color: c.text,
              fontSize: "0.78rem", fontWeight: 600, lineHeight: 1.4,
              boxShadow: "0 8px 24px rgba(0,0,0,0.4)",
              animation: "slideIn 0.3s ease",
              display: "flex", alignItems: "flex-start", gap: "0.5rem", pointerEvents: "auto",
            }}>
              {toast.severity === "critical" ? <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} /> :
                toast.severity === "success" ? <ShieldCheck size={16} style={{ flexShrink: 0, marginTop: 1 }} /> :
                  <Activity size={16} style={{ flexShrink: 0, marginTop: 1 }} />}
              <span>{toast.message}</span>
            </div>
          );
        })}
      </div>
      <style dangerouslySetInnerHTML={{ __html: `@keyframes slideIn { from { transform: translateX(100%); opacity: 0; } to { transform: translateX(0); opacity: 1; } }` }} />
    </>
  );
}
