"use client";

import { useState, useEffect, useRef } from "react";
import {
    History, Play, Pause, SkipForward, RotateCcw, FastForward,
    AlertTriangle, CheckCircle2, ShieldCheck, BrainCircuit,
    Activity, Gauge, Droplet, Zap, Clock
} from "lucide-react";

interface ReplayEvent {
    time: number;        // seconds from start
    phase: string;
    title: string;
    description: string;
    severity: "info" | "warning" | "critical" | "success";
    metrics?: { flow: number; pressure: number; pumpLoad: number; motorTemp: number; health: number };
    aiModel?: string;
}

const INCIDENT_TIMELINE: ReplayEvent[] = [
    {
        time: 0, phase: "BASELINE", title: "System Normal — All Sensors Nominal",
        description: "Monitoring 3 sensor nodes across 6 distribution zones. Flow: 12,450 L/min, Pressure: 4.2 bar.",
        severity: "info", metrics: { flow: 12450, pressure: 4.2, pumpLoad: 245, motorTemp: 42.5, health: 98 },
    },
    {
        time: 8, phase: "ANOMALY", title: "Z-Score Anomaly Detected",
        description: "Statistical deviation from baseline: Flow Z-score = 3.1σ, Pressure Z-score = 2.8σ. Inverse correlation pattern matches leak signature.",
        severity: "warning", aiModel: "Z-Score Engine", metrics: { flow: 13300, pressure: 2.8, pumpLoad: 310, motorTemp: 58.2, health: 62 },
    },
    {
        time: 16, phase: "LSTM", title: "LSTM Neural Network Confirms Anomaly",
        description: "3-layer LSTM model (trained on 2 years of historical data) confirms anomaly with 97.3% confidence. Pattern consistent with underground pipe fracture.",
        severity: "critical", aiModel: "LSTM 3-Layer",
        metrics: { flow: 13300, pressure: 2.8, pumpLoad: 310, motorTemp: 58.2, health: 62 },
    },
    {
        time: 24, phase: "NPW", title: "NPW Leak Pinpointing Complete",
        description: "Negative Pressure Wave analysis: Δt = 0.0034s, Wave velocity = 1,200 m/s (Steel pipe). Leak pinpointed at Branch 2, Segment 7b — 45m from N-02 (±2.4m accuracy).",
        severity: "critical", aiModel: "NPW Δt Engine",
        metrics: { flow: 13300, pressure: 2.5, pumpLoad: 320, motorTemp: 60.1, health: 55 },
    },
    {
        time: 35, phase: "CONSTITUTIONAL", title: "Constitutional AI Safety Check",
        description: "RL Agent verifying equity constraints: Apollo Hospital minimum pressure = 2.0 bar (currently 2.3 bar). Schools in Zone 4 confirmed safe. No vulnerable populations at risk.",
        severity: "warning", aiModel: "Constitutional RL",
        metrics: { flow: 12000, pressure: 2.3, pumpLoad: 290, motorTemp: 55.0, health: 58 },
    },
    {
        time: 42, phase: "ACTION", title: "Automated Valve Isolation",
        description: "RL Agent action: Valve V2 CLOSED to isolate leak segment. Bypass valve VB OPENED to maintain hospital supply via secondary route. Hospital pressure maintained at 3.8 bar.",
        severity: "success", aiModel: "RL Agent",
        metrics: { flow: 11800, pressure: 3.8, pumpLoad: 260, motorTemp: 48.5, health: 91 },
    },
    {
        time: 50, phase: "DISPATCH", title: "Field Crew Auto-Dispatched",
        description: "GPS coordinates sent to maintenance crew. Estimated arrival: 30 min. Repair kit: DI pipe clamp. NeerLLM generating incident report...",
        severity: "success", metrics: { flow: 11800, pressure: 4.0, pumpLoad: 255, motorTemp: 45.0, health: 93 },
    },
    {
        time: 58, phase: "RESOLVED", title: "Incident Resolved — System Recovery",
        description: "Leak isolated, bypass active, hospital supply secured. NRW loss reduced from 15.1% to 2.3%. Total water saved: 847L. Energy saved: 1.2 kWh. CO₂ reduced: 0.6 kg.",
        severity: "success", aiModel: "NeerLLM Report",
        metrics: { flow: 12400, pressure: 4.1, pumpLoad: 248, motorTemp: 43.0, health: 96 },
    },
];

export default function ReplayPage() {
    const [currentTime, setCurrentTime] = useState(0);
    const [isPlaying, setIsPlaying] = useState(false);
    const [speed, setSpeed] = useState(1);
    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

    const maxTime = INCIDENT_TIMELINE[INCIDENT_TIMELINE.length - 1].time;

    useEffect(() => {
        if (isPlaying) {
            timerRef.current = setInterval(() => {
                setCurrentTime(prev => {
                    if (prev >= maxTime) {
                        setIsPlaying(false);
                        return maxTime;
                    }
                    return prev + 1;
                });
            }, 1000 / speed);
        }
        return () => { if (timerRef.current) clearInterval(timerRef.current); };
    }, [isPlaying, speed, maxTime]);

    const currentEvents = INCIDENT_TIMELINE.filter(e => e.time <= currentTime);
    const latestEvent = currentEvents[currentEvents.length - 1] || INCIDENT_TIMELINE[0];
    const metrics = latestEvent.metrics || { flow: 0, pressure: 0, pumpLoad: 0, motorTemp: 0, health: 0 };

    const reset = () => { setCurrentTime(0); setIsPlaying(false); };
    const skipNext = () => {
        const next = INCIDENT_TIMELINE.find(e => e.time > currentTime);
        if (next) setCurrentTime(next.time);
    };

    const phaseColor = (severity: string) => {
        if (severity === "critical") return "var(--accent-red)";
        if (severity === "warning") return "var(--accent-yellow)";
        if (severity === "success") return "var(--accent-green)";
        return "var(--accent-cyan)";
    };

    return (
        <>
            <header className="header">
                <h1 className="header-title">Anomaly Replay — AI Incident Timeline</h1>
                <div className="header-status">
                    <div className={`status-badge ${latestEvent.severity === "critical" ? "critical" : latestEvent.severity === "warning" ? "warning" : "normal"}`}>
                        <Activity size={14} /> {latestEvent.phase}
                    </div>
                </div>
            </header>

            <div className="page-grid">
                {/* Playback Controls */}
                <div className="card span-12">
                    <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
                        <div style={{ display: "flex", gap: "0.4rem" }}>
                            <button onClick={() => setIsPlaying(!isPlaying)} className="btn btn-primary" style={{ width: 40, height: 40, padding: 0 }}>
                                {isPlaying ? <Pause size={18} /> : <Play size={18} />}
                            </button>
                            <button onClick={skipNext} className="btn btn-dark" style={{ width: 40, height: 40, padding: 0 }}>
                                <SkipForward size={18} />
                            </button>
                            <button onClick={reset} className="btn btn-dark" style={{ width: 40, height: 40, padding: 0 }}>
                                <RotateCcw size={18} />
                            </button>
                            <button onClick={() => setSpeed(speed === 1 ? 2 : speed === 2 ? 4 : 1)}
                                className="btn btn-dark" style={{ width: 40, height: 40, padding: 0, fontSize: "0.7rem", fontWeight: 700 }}>
                                {speed}x
                            </button>
                        </div>

                        {/* Timeline Scrubber */}
                        <div style={{ flex: 1, position: "relative" }}>
                            <input type="range" min={0} max={maxTime} value={currentTime}
                                onChange={e => setCurrentTime(parseInt(e.target.value))}
                                style={{
                                    width: "100%", height: 8, appearance: "none", WebkitAppearance: "none",
                                    borderRadius: 4,
                                    background: `linear-gradient(to right, var(--accent-blue) ${(currentTime / maxTime) * 100}%, var(--bg-primary) ${(currentTime / maxTime) * 100}%)`,
                                    outline: "none", cursor: "pointer",
                                }}
                            />
                            {/* Phase markers */}
                            <div style={{ display: "flex", justifyContent: "space-between", marginTop: "0.3rem" }}>
                                {INCIDENT_TIMELINE.map(e => (
                                    <div key={e.time} style={{
                                        fontSize: "0.6rem", color: e.time <= currentTime ? phaseColor(e.severity) : "var(--text-muted)",
                                        fontWeight: e.time <= currentTime ? 700 : 500, cursor: "pointer",
                                        transition: "all 0.2s",
                                    }} onClick={() => setCurrentTime(e.time)}>
                                        {e.phase}
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div style={{ textAlign: "right", minWidth: 80 }}>
                            <div style={{ fontSize: "1.5rem", fontWeight: 800, fontVariantNumeric: "tabular-nums", color: "var(--accent-cyan)" }}>
                                {Math.floor(currentTime / 60)}:{(currentTime % 60).toString().padStart(2, "0")}
                            </div>
                            <div style={{ fontSize: "0.65rem", color: "var(--text-muted)" }}>/{Math.floor(maxTime / 60)}:{(maxTime % 60).toString().padStart(2, "0")}</div>
                        </div>
                    </div>
                </div>

                {/* Live Metrics */}
                <div className="kpi-row">
                    {[
                        { label: "Flow Rate", value: metrics.flow.toLocaleString(), unit: "L/min", icon: Droplet, color: "var(--accent-cyan)" },
                        { label: "Pressure", value: metrics.pressure.toFixed(2), unit: "bar", icon: Gauge, color: metrics.pressure < 3 ? "var(--accent-red)" : "var(--accent-green)" },
                        { label: "Pump Load", value: `${metrics.pumpLoad}`, unit: "kW", icon: Zap, color: metrics.pumpLoad > 300 ? "var(--accent-red)" : "var(--accent-blue)" },
                        { label: "System Health", value: `${metrics.health}`, unit: "%", icon: Activity, color: metrics.health < 70 ? "var(--accent-red)" : "var(--accent-green)" },
                    ].map(kpi => (
                        <div key={kpi.label} className="card">
                            <div className="card-title"><kpi.icon size={14} /> {kpi.label}</div>
                            <div className="metric-value" style={{ color: kpi.color, transition: "color 0.3s" }}>
                                {kpi.value}<span className="metric-unit">{kpi.unit}</span>
                            </div>
                        </div>
                    ))}
                </div>

                {/* Event Log */}
                <div className="card span-8">
                    <div className="card-title"><History size={14} /> AI Pipeline Event Log</div>
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", maxHeight: 400, overflowY: "auto" }}>
                        {currentEvents.map((event, i) => (
                            <div key={i} style={{
                                display: "flex", gap: "0.75rem", padding: "0.75rem",
                                backgroundColor: i === currentEvents.length - 1 ? `${phaseColor(event.severity)}10` : "var(--bg-primary)",
                                borderRadius: "0.5rem",
                                borderLeft: `4px solid ${phaseColor(event.severity)}`,
                                animation: i === currentEvents.length - 1 ? "fadeIn 0.3s ease" : "none",
                            }}>
                                <div style={{
                                    width: 32, height: 32, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center",
                                    backgroundColor: phaseColor(event.severity), flexShrink: 0,
                                }}>
                                    {event.severity === "critical" ? <AlertTriangle size={16} color="white" /> :
                                        event.severity === "success" ? <CheckCircle2 size={16} color="white" /> :
                                            event.severity === "warning" ? <ShieldCheck size={16} color="white" /> :
                                                <Activity size={16} color="white" />}
                                </div>
                                <div style={{ flex: 1 }}>
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                        <div style={{ fontWeight: 700, fontSize: "0.85rem", color: phaseColor(event.severity) }}>{event.title}</div>
                                        <span style={{ fontSize: "0.7rem", color: "var(--text-muted)", display: "flex", alignItems: "center", gap: "0.2rem" }}>
                                            <Clock size={10} /> T+{event.time}s
                                        </span>
                                    </div>
                                    <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)", lineHeight: 1.5, marginTop: "0.2rem" }}>{event.description}</div>
                                    {event.aiModel && (
                                        <span style={{
                                            display: "inline-flex", alignItems: "center", gap: "0.2rem", marginTop: "0.3rem",
                                            padding: "0.1rem 0.4rem", borderRadius: "0.2rem", backgroundColor: "rgba(139,92,246,0.15)",
                                            fontSize: "0.65rem", fontWeight: 700, color: "var(--accent-purple)",
                                        }}>
                                            <BrainCircuit size={10} /> {event.aiModel}
                                        </span>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* AI Models Used */}
                <div className="card span-4">
                    <div className="card-title"><BrainCircuit size={14} /> AI Detection Stack</div>
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
                        {[
                            { name: "Z-Score Anomaly", desc: "Statistical deviation detector", phase: "ANOMALY", active: currentTime >= 8 },
                            { name: "LSTM 3-Layer", desc: "Deep learning time-series", phase: "LSTM", active: currentTime >= 16 },
                            { name: "NPW Δt Engine", desc: "Negative pressure wave pinpointing", phase: "NPW", active: currentTime >= 24 },
                            { name: "Constitutional RL", desc: "Safety-constrained reinforcement learning", phase: "CONSTITUTIONAL", active: currentTime >= 35 },
                            { name: "GNN Propagation", desc: "Graph neural network flow analysis", phase: "ACTION", active: currentTime >= 42 },
                            { name: "NeerLLM Report", desc: "Natural language incident summary", phase: "RESOLVED", active: currentTime >= 58 },
                        ].map(model => (
                            <div key={model.name} style={{
                                padding: "0.6rem", backgroundColor: "var(--bg-primary)", borderRadius: "0.4rem",
                                borderLeft: `3px solid ${model.active ? "var(--accent-green)" : "var(--border-color)"}`,
                                opacity: model.active ? 1 : 0.5, transition: "all 0.3s",
                            }}>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                    <div style={{ fontWeight: 700, fontSize: "0.82rem" }}>{model.name}</div>
                                    <span style={{
                                        fontSize: "0.6rem", fontWeight: 700, padding: "0.1rem 0.3rem", borderRadius: "0.15rem",
                                        backgroundColor: model.active ? "rgba(16,185,129,0.15)" : "rgba(107,114,128,0.1)",
                                        color: model.active ? "var(--accent-green)" : "var(--text-muted)",
                                    }}>{model.active ? "ACTIVE" : "STANDBY"}</span>
                                </div>
                                <div style={{ fontSize: "0.72rem", color: "var(--text-muted)", marginTop: "0.1rem" }}>{model.desc}</div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </>
    );
}
