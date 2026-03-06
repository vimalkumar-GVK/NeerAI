"use client";

import { useEffect, useState, useRef } from "react";
import {
    HeartPulse, Gauge, Thermometer, Timer, TrendingDown, AlertTriangle,
    Activity, Wrench, Calendar, BarChart3, CircleDot, ShieldCheck
} from "lucide-react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area, ReferenceLine } from "recharts";

interface PumpData {
    rul: number;
    motorTemp: number;
    pumpLoad: number;
    health: number;
    vibration: number;
    bearingWear: number;
    impellerHealth: number;
    sealCondition: number;
}

// Generate degradation curve data
function generateDegradationCurve(rul: number): { day: number; health: number; predicted: number }[] {
    const data = [];
    const totalDays = 365;
    const currentDay = totalDays - rul;
    for (let d = 0; d <= totalDays; d += 5) {
        const baseHealth = 100 - (d / totalDays) * 40 - Math.pow(d / totalDays, 3) * 30;
        const noise = (Math.random() - 0.5) * 4;
        if (d <= currentDay) {
            data.push({ day: d, health: Math.max(0, baseHealth + noise), predicted: 0 });
        } else {
            data.push({ day: d, health: 0, predicted: Math.max(0, baseHealth) });
        }
    }
    return data;
}

function generateTempHistory(): { time: string; temp: number; threshold: number }[] {
    const data = [];
    for (let i = 24; i >= 0; i--) {
        const hour = new Date(Date.now() - i * 3600000).getHours();
        data.push({
            time: `${hour}:00`,
            temp: 35 + Math.random() * 15 + (hour > 10 && hour < 16 ? 8 : 0),
            threshold: 70,
        });
    }
    return data;
}

export default function PredictivePage() {
    const [pump, setPump] = useState<PumpData>({
        rul: 14.5, motorTemp: 42.5, pumpLoad: 245, health: 98,
        vibration: 2.3, bearingWear: 18, impellerHealth: 92, sealCondition: 87,
    });
    const [degradation] = useState(generateDegradationCurve(14.5));
    const [tempHistory] = useState(generateTempHistory());

    useEffect(() => {
        const ws = new WebSocket("ws://localhost:3001/ws");
        ws.onmessage = (event) => {
            const msg = JSON.parse(event.data);
            if (msg.type === "state") {
                setPump(prev => ({
                    ...prev,
                    rul: msg.data.pumpRUL,
                    motorTemp: msg.data.motorTemp,
                    pumpLoad: msg.data.pumpLoad,
                    health: msg.data.health,
                }));
            }
        };
        return () => ws.close();
    }, []);

    const rulStatus = pump.rul < 7 ? "critical" : pump.rul < 14 ? "warning" : "normal";
    const tempStatus = pump.motorTemp > 70 ? "critical" : pump.motorTemp > 55 ? "warning" : "normal";

    const components = [
        { name: "Bearing Assembly", health: 100 - pump.bearingWear, icon: CircleDot, status: pump.bearingWear > 30 ? "Replace soon" : "Good", color: pump.bearingWear > 30 ? "var(--accent-red)" : "var(--accent-green)" },
        { name: "Impeller", health: pump.impellerHealth, icon: Activity, status: pump.impellerHealth < 80 ? "Degrading" : "Optimal", color: pump.impellerHealth < 80 ? "var(--accent-yellow)" : "var(--accent-green)" },
        { name: "Mechanical Seal", health: pump.sealCondition, icon: ShieldCheck, status: pump.sealCondition < 75 ? "Check required" : "Sealed", color: pump.sealCondition < 75 ? "var(--accent-yellow)" : "var(--accent-green)" },
        { name: "Motor Winding", health: pump.motorTemp < 60 ? 95 : 70, icon: Thermometer, status: pump.motorTemp > 60 ? "Overheating" : "Normal", color: pump.motorTemp > 60 ? "var(--accent-red)" : "var(--accent-green)" },
    ];

    const maintenanceTasks = [
        { task: "Bearing lubrication", due: "3 days", priority: "high" },
        { task: "Impeller inspection", due: "7 days", priority: "medium" },
        { task: "Seal replacement", due: "14 days", priority: "low" },
        { task: "Motor winding test", due: "21 days", priority: "low" },
        { task: "Full pump overhaul", due: `${Math.round(pump.rul)} days`, priority: pump.rul < 10 ? "critical" : "medium" },
    ];

    return (
        <>
            <header className="header">
                <h1 className="header-title">Predictive Maintenance — AI Health Monitor</h1>
                <div className="header-status">
                    <div className={`status-badge ${rulStatus}`}>
                        <Timer size={14} /> RUL: {pump.rul.toFixed(1)} days
                    </div>
                    <div className={`status-badge ${tempStatus}`}>
                        <Thermometer size={14} /> {pump.motorTemp.toFixed(1)}°C
                    </div>
                </div>
            </header>

            <div className="page-grid">
                {/* KPI Row */}
                <div className="kpi-row">
                    {[
                        { label: "RUL (Remaining Life)", value: `${pump.rul.toFixed(1)}`, unit: "days", color: rulStatus === "critical" ? "var(--accent-red)" : rulStatus === "warning" ? "var(--accent-yellow)" : "var(--accent-green)", icon: Timer },
                        { label: "Motor Temperature", value: `${pump.motorTemp.toFixed(1)}`, unit: "°C", color: tempStatus === "critical" ? "var(--accent-red)" : tempStatus === "warning" ? "var(--accent-yellow)" : "var(--accent-cyan)", icon: Thermometer },
                        { label: "Pump Load", value: `${pump.pumpLoad}`, unit: "kW", color: "var(--accent-blue)", icon: Gauge },
                        { label: "Vibration Level", value: `${pump.vibration.toFixed(1)}`, unit: "mm/s", color: pump.vibration > 4 ? "var(--accent-red)" : "var(--accent-green)", icon: Activity },
                        { label: "System Health", value: `${pump.health}`, unit: "%", color: pump.health > 80 ? "var(--accent-green)" : "var(--accent-yellow)", icon: HeartPulse },
                    ].map((kpi) => (
                        <div key={kpi.label} className="card">
                            <div className="card-title"><kpi.icon size={14} /> {kpi.label}</div>
                            <div className="metric-value" style={{ color: kpi.color }}>
                                {kpi.value}<span className="metric-unit">{kpi.unit}</span>
                            </div>
                        </div>
                    ))}
                </div>

                {/* Degradation Curve */}
                <div className="card span-8" style={{ height: 360 }}>
                    <div className="card-title"><TrendingDown size={14} /> Pump Degradation Curve — LSTM Prediction</div>
                    <ResponsiveContainer width="100%" height="90%">
                        <AreaChart data={degradation}>
                            <CartesianGrid strokeDasharray="3 3" stroke="rgba(55,65,81,0.5)" />
                            <XAxis dataKey="day" stroke="#6B7280" fontSize={11} label={{ value: "Days", position: "bottom", fill: "#6B7280", fontSize: 11 }} />
                            <YAxis stroke="#6B7280" fontSize={11} domain={[0, 100]} label={{ value: "Health %", angle: -90, position: "insideLeft", fill: "#6B7280", fontSize: 11 }} />
                            <Tooltip contentStyle={{ backgroundColor: "#1F2937", border: "1px solid #374151", borderRadius: "0.5rem", fontSize: "0.8rem" }} />
                            <ReferenceLine y={30} stroke="#EF4444" strokeDasharray="5 5" label={{ value: "Failure Threshold", fill: "#EF4444", fontSize: 10 }} />
                            <Area type="monotone" dataKey="health" stroke="#10B981" fill="rgba(16,185,129,0.15)" strokeWidth={2} name="Observed" />
                            <Area type="monotone" dataKey="predicted" stroke="#F59E0B" fill="rgba(245,158,11,0.1)" strokeWidth={2} strokeDasharray="5 5" name="Predicted" />
                        </AreaChart>
                    </ResponsiveContainer>
                </div>

                {/* Component Health */}
                <div className="card span-4">
                    <div className="card-title"><Wrench size={14} /> Component Health</div>
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                        {components.map(comp => (
                            <div key={comp.name} style={{ padding: "0.6rem", backgroundColor: "var(--bg-primary)", borderRadius: "0.5rem" }}>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.4rem" }}>
                                    <div style={{ display: "flex", alignItems: "center", gap: "0.3rem", fontSize: "0.8rem", fontWeight: 600 }}>
                                        <comp.icon size={14} /> {comp.name}
                                    </div>
                                    <span style={{ fontSize: "0.7rem", fontWeight: 700, color: comp.color }}>{comp.status}</span>
                                </div>
                                <div style={{ height: 6, backgroundColor: "var(--bg-card)", borderRadius: 3, overflow: "hidden" }}>
                                    <div style={{
                                        width: `${comp.health}%`, height: "100%", borderRadius: 3,
                                        backgroundColor: comp.health > 80 ? "var(--accent-green)" : comp.health > 50 ? "var(--accent-yellow)" : "var(--accent-red)",
                                        transition: "width 0.5s ease",
                                    }} />
                                </div>
                                <div style={{ fontSize: "0.7rem", color: "var(--text-muted)", marginTop: "0.2rem" }}>{comp.health.toFixed(0)}%</div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Temperature History */}
                <div className="card span-6" style={{ height: 280 }}>
                    <div className="card-title"><Thermometer size={14} /> Motor Temperature — 24h History</div>
                    <ResponsiveContainer width="100%" height="85%">
                        <LineChart data={tempHistory}>
                            <CartesianGrid strokeDasharray="3 3" stroke="rgba(55,65,81,0.5)" />
                            <XAxis dataKey="time" stroke="#6B7280" fontSize={10} />
                            <YAxis stroke="#6B7280" fontSize={10} domain={[30, 80]} />
                            <Tooltip contentStyle={{ backgroundColor: "#1F2937", border: "1px solid #374151", borderRadius: "0.5rem", fontSize: "0.8rem" }} />
                            <ReferenceLine y={70} stroke="#EF4444" strokeDasharray="5 5" />
                            <Line type="monotone" dataKey="temp" stroke="#F59E0B" strokeWidth={2} dot={false} name="Temp °C" />
                            <Line type="monotone" dataKey="threshold" stroke="rgba(239,68,68,0.3)" strokeWidth={1} dot={false} name="Threshold" />
                        </LineChart>
                    </ResponsiveContainer>
                </div>

                {/* Maintenance Schedule */}
                <div className="card span-6">
                    <div className="card-title"><Calendar size={14} /> Predictive Maintenance Schedule</div>
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                        {maintenanceTasks.map((t, i) => (
                            <div key={i} style={{
                                display: "flex", justifyContent: "space-between", alignItems: "center",
                                padding: "0.6rem 0.75rem", backgroundColor: "var(--bg-primary)", borderRadius: "0.4rem",
                                borderLeft: `3px solid ${t.priority === "critical" ? "var(--accent-red)" : t.priority === "high" ? "var(--accent-yellow)" : t.priority === "medium" ? "var(--accent-blue)" : "var(--accent-green)"}`,
                            }}>
                                <div>
                                    <div style={{ fontSize: "0.82rem", fontWeight: 600 }}>{t.task}</div>
                                    <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>Due in {t.due}</div>
                                </div>
                                <span style={{
                                    padding: "0.15rem 0.45rem", borderRadius: "0.2rem", fontSize: "0.65rem", fontWeight: 700, textTransform: "uppercase",
                                    backgroundColor: t.priority === "critical" ? "rgba(239,68,68,0.15)" : t.priority === "high" ? "rgba(245,158,11,0.15)" : "rgba(99,102,241,0.1)",
                                    color: t.priority === "critical" ? "var(--accent-red)" : t.priority === "high" ? "var(--accent-yellow)" : "var(--accent-indigo)",
                                }}>{t.priority}</span>
                            </div>
                        ))}
                    </div>
                </div>

                {/* AI Insight */}
                <div className="ai-banner">
                    <div className="ai-icon-wrap"><HeartPulse size={24} color="white" /></div>
                    <div className="ai-content">
                        <div className="ai-title"><HeartPulse size={16} /> AI Predictive Analysis</div>
                        <div className="ai-message">
                            Based on LSTM degradation modeling: Master Pump P1 has <strong>{pump.rul.toFixed(1)} days</strong> remaining useful life.
                            Bearing wear at {pump.bearingWear}% suggests lubrication needed within 72 hours.
                            Motor temperature trend indicates {pump.motorTemp > 55 ? "increasing thermal stress — consider reducing duty cycle by 15%" : "stable operation within normal parameters"}.
                            Recommended action: Schedule preventive maintenance before RUL drops below 7 days to avoid unplanned downtime.
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
}
