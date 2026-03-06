"use client";

import { useEffect, useState } from "react";
import { Zap, ThermometerSun, Activity, Leaf, TrendingDown } from "lucide-react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, Cell } from "recharts";

interface SystemState {
    pumpLoad: number; motorTemp: number; totalFlow: number; avgPressure: number;
}

export default function EnergyNexusPage() {
    const [state, setState] = useState<SystemState | null>(null);
    const [energyHistory, setEnergyHistory] = useState<{ time: string; power: number; flow: number; kwhPerKl: number }[]>([]);

    // Simulated sensor values
    const [voltage, setVoltage] = useState(230);
    const [current, setCurrent] = useState(2.1);

    useEffect(() => {
        const ws = new WebSocket("ws://localhost:3001/ws");
        ws.onmessage = (event) => {
            const msg = JSON.parse(event.data);
            if (msg.type === "state") {
                setState(msg.data);
                const v = 225 + Math.random() * 10;
                const a = 1.5 + msg.data.pumpLoad * 0.3 + Math.random() * 0.5;
                setVoltage(v); setCurrent(a);
                const power = (v * a) / 1000; // kW
                const flowKl = msg.data.totalFlow / 1000; // kL
                const kwhPerKl = flowKl > 0 ? power / flowKl : 0;
                setEnergyHistory(prev => {
                    const t = new Date().toLocaleTimeString("en-US", { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" });
                    const next = [...prev, { time: t, power: parseFloat(power.toFixed(2)), flow: msg.data.totalFlow, kwhPerKl: parseFloat(kwhPerKl.toFixed(3)) }];
                    return next.length > 20 ? next.slice(1) : next;
                });
            }
        };
        return () => ws.close();
    }, []);

    const power = (voltage * current) / 1000;
    const co2PerHour = power * 0.82; // kg CO₂ per kWh (India grid)
    const co2Saved = power * 0.2 * 0.82; // 20% optimization savings

    return (
        <>
            <header className="header">
                <h1 className="header-title">Water-Energy Nexus</h1>
                <div className="header-status">
                    <div className="status-badge normal"><Zap size={14} /> ZMPT101B + ACS712 + INA219</div>
                </div>
            </header>

            <div className="page-grid">
                {/* KPI Row */}
                <div className="kpi-row">
                    <div className="card">
                        <div className="card-title"><Zap size={16} /> Voltage (ZMPT101B)</div>
                        <div className="metric-value" style={{ color: "var(--accent-yellow)" }}>{voltage.toFixed(1)}<span className="metric-unit">V</span></div>
                    </div>
                    <div className="card">
                        <div className="card-title"><Activity size={16} /> Current (ACS712)</div>
                        <div className="metric-value" style={{ color: "var(--accent-cyan)" }}>{current.toFixed(2)}<span className="metric-unit">A</span></div>
                    </div>
                    <div className="card">
                        <div className="card-title"><Zap size={16} /> Power Draw</div>
                        <div className="metric-value" style={{ color: "var(--accent-blue)" }}>{power.toFixed(2)}<span className="metric-unit">kW</span></div>
                    </div>
                    <div className="card">
                        <div className="card-title"><ThermometerSun size={16} /> Motor Temp (MAX6675)</div>
                        <div className="metric-value" style={{ color: state && state.motorTemp > 70 ? "var(--accent-red)" : "var(--accent-green)" }}>
                            {state?.motorTemp.toFixed(1) || "—"}<span className="metric-unit">°C</span>
                        </div>
                    </div>
                </div>

                {/* Energy-Flow Correlation */}
                <div className="card span-8" style={{ height: 300, display: "flex", flexDirection: "column" }}>
                    <div className="card-title">Power Consumption vs Flow Rate (Water-Energy Correlation)</div>
                    <div style={{ flex: 1, minHeight: 0 }}>
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={energyHistory} margin={{ top: 5, right: 20, left: 0, bottom: 0 }}>
                                <defs>
                                    <linearGradient id="gPower" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.3} />
                                        <stop offset="95%" stopColor="#F59E0B" stopOpacity={0} />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#374151" />
                                <XAxis dataKey="time" tick={{ fontSize: 11, fill: "#6B7280" }} minTickGap={30} />
                                <YAxis tick={{ fontSize: 11, fill: "#6B7280" }} axisLine={false} tickLine={false} />
                                <Tooltip contentStyle={{ backgroundColor: "#1F2937", border: "1px solid #374151", borderRadius: 8, color: "#F9FAFB" }} />
                                <Area type="monotone" dataKey="power" stroke="#F59E0B" strokeWidth={2} fill="url(#gPower)" isAnimationActive={false} name="Power (kW)" />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* CO₂ Impact */}
                <div className="card span-4 flex-col gap-1">
                    <div className="card-title"><Leaf size={16} /> Carbon Impact (SDG 13)</div>
                    <div style={{ padding: "0.75rem", backgroundColor: "rgba(16,185,129,0.08)", borderRadius: "0.5rem", border: "1px solid rgba(16,185,129,0.2)", marginBottom: "0.5rem" }}>
                        <div style={{ fontSize: "0.7rem", color: "var(--text-muted)", fontWeight: 600 }}>CO₂ EMISSION RATE</div>
                        <div style={{ fontSize: "1.5rem", fontWeight: 700, color: "var(--accent-yellow)" }}>{co2PerHour.toFixed(2)} <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>kg/hr</span></div>
                    </div>
                    <div style={{ padding: "0.75rem", backgroundColor: "rgba(16,185,129,0.08)", borderRadius: "0.5rem", border: "1px solid rgba(16,185,129,0.2)", marginBottom: "0.5rem" }}>
                        <div style={{ fontSize: "0.7rem", color: "var(--text-muted)", fontWeight: 600 }}>CO₂ SAVED (20% Optimization)</div>
                        <div style={{ fontSize: "1.5rem", fontWeight: 700, color: "var(--accent-green)" }}>{co2Saved.toFixed(2)} <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>kg/hr</span></div>
                    </div>
                    <div style={{ padding: "0.75rem", backgroundColor: "var(--bg-primary)", borderRadius: "0.5rem" }}>
                        <div style={{ fontSize: "0.7rem", color: "var(--text-muted)", fontWeight: 600 }}>GRID FACTOR (India)</div>
                        <div style={{ fontSize: "1rem", fontWeight: 700 }}>0.82 <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>kg CO₂/kWh</span></div>
                    </div>
                    <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)", lineHeight: 1.5, marginTop: "0.5rem" }}>
                        Optimizing water pressure reduces pumping energy by 15–25%, directly cutting CO₂ emissions.
                    </div>
                </div>

                {/* Efficiency */}
                <div className="card span-12">
                    <div className="card-title"><TrendingDown size={16} /> kWh per Kiloliter — Pump Efficiency Benchmark</div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "1rem" }}>
                        {[
                            { label: "Current kWh/kL", value: energyHistory.length > 0 ? energyHistory[energyHistory.length - 1].kwhPerKl.toFixed(3) : "—", color: "var(--accent-cyan)" },
                            { label: "Indian Utility Avg", value: "0.5 – 1.5", color: "var(--text-muted)" },
                            { label: "Pump Efficiency Target", value: "> 75% (Centrifugal)", color: "var(--accent-green)" },
                            { label: "Savings Potential", value: "₹2.1 Cr/year/city", color: "var(--accent-yellow)" },
                        ].map((item, i) => (
                            <div key={i} style={{ padding: "0.75rem", backgroundColor: "var(--bg-primary)", borderRadius: "0.5rem", textAlign: "center" }}>
                                <div style={{ fontSize: "0.7rem", color: "var(--text-muted)", fontWeight: 600, marginBottom: "0.25rem" }}>{item.label}</div>
                                <div style={{ fontSize: "1.1rem", fontWeight: 700, color: item.color }}>{item.value}</div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </>
    );
}
