"use client";

import { useState, useEffect } from "react";
import {
    SlidersHorizontal, Gauge, Droplet, Zap, Thermometer,
    TrendingUp, TrendingDown, AlertTriangle, CheckCircle2, Activity
} from "lucide-react";

interface Scenario {
    demandMultiplier: number;   // 0.5 – 2.0
    pumpEfficiency: number;     // 40 – 100%
    pipeAgeFactor: number;      // 0 – 50 years
    leakRate: number;           // 0 – 30% NRW
    reservoirLevel: number;     // 10 – 100%
    tempAmbient: number;        // 20 – 50°C
}

interface SimResult {
    pressure: number;
    flow: number;
    energy: number;
    pumpTemp: number;
    rul: number;
    headLoss: number;
    costPerDay: number;
    waterLost: number;
    riskLevel: "low" | "medium" | "high" | "critical";
    warnings: string[];
}

function simulate(s: Scenario): SimResult {
    const basePressure = 4.2;
    const baseFlow = 12450;
    const baseEnergy = 245;

    // Pressure drops with demand, leaks, pipe age
    const ageDegradation = 1 - (s.pipeAgeFactor / 100);
    const pressure = basePressure * (s.reservoirLevel / 100) * ageDegradation * (1 / s.demandMultiplier) * (1 - s.leakRate / 200);
    const flow = baseFlow * s.demandMultiplier * (1 - s.leakRate / 100);
    const energy = baseEnergy * s.demandMultiplier * (100 / s.pumpEfficiency);
    const pumpTemp = 35 + (energy / 100) * 15 + s.tempAmbient * 0.3;
    const rul = Math.max(0, 365 * (s.pumpEfficiency / 100) * ageDegradation - (pumpTemp > 60 ? 200 : 0));
    const headLoss = (10.67 * Math.pow(flow / 60000, 1.852)) / (Math.pow(130 * ageDegradation, 1.852) * Math.pow(0.3, 4.87)) * 500;
    const costPerDay = energy * 8 + (baseFlow * s.leakRate / 100 * 1440 * 0.035 / 1000);
    const waterLost = baseFlow * s.leakRate / 100 * 1440 / 1000; // KL per day

    const warnings: string[] = [];
    if (pressure < 0.7) warnings.push("Pressure below IS 10500 minimum (0.7 bar)");
    if (pressure < 2.0) warnings.push("Hospital supply at risk (min 2.0 bar)");
    if (pumpTemp > 70) warnings.push("Motor overheat risk — schedule cooling check");
    if (rul < 30) warnings.push("Pump RUL critically low — schedule replacement");
    if (s.leakRate > 15) warnings.push("NRW exceeds 15% — investigate network for leaks");
    if (headLoss > 20) warnings.push("Excessive friction loss — consider pipe upgrade");

    const riskLevel = warnings.length >= 3 ? "critical" : warnings.length >= 2 ? "high" : warnings.length >= 1 ? "medium" : "low";

    return { pressure: Math.max(0, pressure), flow, energy, pumpTemp, rul, headLoss, costPerDay, waterLost, riskLevel, warnings };
}

const SLIDER_CONFIG = [
    { key: "demandMultiplier", label: "Demand Multiplier", min: 0.5, max: 2.0, step: 0.1, unit: "x", icon: Droplet, desc: "Simulate seasonal/peak demand changes" },
    { key: "pumpEfficiency", label: "Pump Efficiency", min: 40, max: 100, step: 1, unit: "%", icon: Zap, desc: "Model pump degradation over time" },
    { key: "pipeAgeFactor", label: "Pipe Age Factor", min: 0, max: 50, step: 1, unit: "yrs", icon: Activity, desc: "Simulate aged infrastructure effects" },
    { key: "leakRate", label: "NRW / Leak Rate", min: 0, max: 30, step: 0.5, unit: "%", icon: AlertTriangle, desc: "Non-revenue water loss percentage" },
    { key: "reservoirLevel", label: "Reservoir Level", min: 10, max: 100, step: 5, unit: "%", icon: Gauge, desc: "Source water availability" },
    { key: "tempAmbient", label: "Ambient Temperature", min: 20, max: 50, step: 1, unit: "°C", icon: Thermometer, desc: "Environmental temperature stress" },
];

export default function WhatIfPage() {
    const [scenario, setScenario] = useState<Scenario>({
        demandMultiplier: 1.0, pumpEfficiency: 82, pipeAgeFactor: 10,
        leakRate: 5, reservoirLevel: 85, tempAmbient: 32,
    });
    const [baseline] = useState<SimResult>(simulate({
        demandMultiplier: 1.0, pumpEfficiency: 82, pipeAgeFactor: 10,
        leakRate: 5, reservoirLevel: 85, tempAmbient: 32,
    }));

    const result = simulate(scenario);

    const updateParam = (key: string, val: number) => {
        setScenario(prev => ({ ...prev, [key]: val }));
    };

    const resetDefaults = () => {
        setScenario({ demandMultiplier: 1.0, pumpEfficiency: 82, pipeAgeFactor: 10, leakRate: 5, reservoirLevel: 85, tempAmbient: 32 });
    };

    const presets = [
        { name: "Normal Operation", values: { demandMultiplier: 1.0, pumpEfficiency: 82, pipeAgeFactor: 10, leakRate: 5, reservoirLevel: 85, tempAmbient: 32 } },
        { name: "Peak Summer Demand", values: { demandMultiplier: 1.8, pumpEfficiency: 75, pipeAgeFactor: 10, leakRate: 8, reservoirLevel: 45, tempAmbient: 45 } },
        { name: "Aging Infrastructure", values: { demandMultiplier: 1.2, pumpEfficiency: 60, pipeAgeFactor: 35, leakRate: 20, reservoirLevel: 70, tempAmbient: 35 } },
        { name: "Emergency Drought", values: { demandMultiplier: 0.7, pumpEfficiency: 82, pipeAgeFactor: 10, leakRate: 5, reservoirLevel: 15, tempAmbient: 42 } },
    ];

    const riskColor = result.riskLevel === "critical" ? "var(--accent-red)" : result.riskLevel === "high" ? "var(--accent-yellow)" : result.riskLevel === "medium" ? "var(--accent-blue)" : "var(--accent-green)";

    return (
        <>
            <header className="header">
                <h1 className="header-title">What-If Simulator — Scenario Modeling</h1>
                <div className="header-status">
                    <div className={`status-badge ${result.riskLevel === "critical" ? "critical" : result.riskLevel === "high" ? "warning" : "normal"}`}>
                        <Activity size={14} /> Risk: {result.riskLevel.toUpperCase()}
                    </div>
                </div>
            </header>

            <div className="page-grid">
                {/* Presets */}
                <div className="span-12" style={{ display: "flex", gap: "0.5rem" }}>
                    {presets.map(p => (
                        <button key={p.name} onClick={() => setScenario(p.values as Scenario)}
                            className="btn btn-dark" style={{ flex: 1, fontSize: "0.78rem" }}>
                            {p.name}
                        </button>
                    ))}
                    <button onClick={resetDefaults} className="btn btn-primary" style={{ fontSize: "0.78rem", width: "auto", padding: "0 1rem" }}>
                        Reset
                    </button>
                </div>

                {/* Sliders */}
                <div className="card span-5">
                    <div className="card-title"><SlidersHorizontal size={14} /> Scenario Parameters</div>
                    <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                        {SLIDER_CONFIG.map(cfg => {
                            const val = scenario[cfg.key as keyof Scenario];
                            return (
                                <div key={cfg.key}>
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.3rem" }}>
                                        <div style={{ display: "flex", alignItems: "center", gap: "0.3rem", fontSize: "0.8rem", fontWeight: 600 }}>
                                            <cfg.icon size={14} color="var(--accent-cyan)" /> {cfg.label}
                                        </div>
                                        <span style={{ fontSize: "0.85rem", fontWeight: 700, color: "var(--accent-cyan)" }}>
                                            {val}{cfg.unit}
                                        </span>
                                    </div>
                                    <input type="range" min={cfg.min} max={cfg.max} step={cfg.step} value={val}
                                        onChange={e => updateParam(cfg.key, parseFloat(e.target.value))}
                                        style={{
                                            width: "100%", height: 6, appearance: "none", WebkitAppearance: "none",
                                            borderRadius: 3, background: `linear-gradient(to right, var(--accent-cyan) ${((val - cfg.min) / (cfg.max - cfg.min)) * 100}%, var(--bg-primary) ${((val - cfg.min) / (cfg.max - cfg.min)) * 100}%)`,
                                            outline: "none", cursor: "pointer",
                                        }}
                                    />
                                    <div style={{ fontSize: "0.65rem", color: "var(--text-muted)", marginTop: "0.1rem" }}>{cfg.desc}</div>
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* Results */}
                <div className="span-7" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                    {/* Result KPIs */}
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "0.75rem" }}>
                        {[
                            { label: "Pressure", value: result.pressure.toFixed(2), unit: "bar", base: baseline.pressure, color: result.pressure < 2 ? "var(--accent-red)" : "var(--accent-cyan)" },
                            { label: "Flow Rate", value: result.flow.toFixed(0), unit: "L/min", base: baseline.flow, color: "var(--accent-blue)" },
                            { label: "Energy", value: result.energy.toFixed(0), unit: "kW", base: baseline.energy, color: result.energy > 400 ? "var(--accent-red)" : "var(--accent-green)" },
                            { label: "Pump Temp", value: result.pumpTemp.toFixed(1), unit: "°C", base: baseline.pumpTemp, color: result.pumpTemp > 70 ? "var(--accent-red)" : "var(--accent-cyan)" },
                            { label: "Pump RUL", value: result.rul.toFixed(0), unit: "days", base: baseline.rul, color: result.rul < 30 ? "var(--accent-red)" : "var(--accent-green)" },
                            { label: "Head Loss", value: result.headLoss.toFixed(1), unit: "m", base: baseline.headLoss, color: result.headLoss > 20 ? "var(--accent-red)" : "var(--accent-green)" },
                            { label: "Cost/Day", value: `₹${result.costPerDay.toFixed(0)}`, unit: "", base: baseline.costPerDay, color: "var(--accent-yellow)" },
                            { label: "Water Lost", value: result.waterLost.toFixed(0), unit: "KL/day", base: baseline.waterLost, color: result.waterLost > 500 ? "var(--accent-red)" : "var(--accent-green)" },
                        ].map(kpi => {
                            const diff = kpi.base ? ((parseFloat(kpi.value.replace(/[₹,]/g, "")) - kpi.base) / kpi.base * 100) : 0;
                            const isUp = diff > 0;
                            return (
                                <div key={kpi.label} className="card" style={{ padding: "0.75rem" }}>
                                    <div style={{ fontSize: "0.65rem", color: "var(--text-muted)", fontWeight: 600, marginBottom: "0.2rem" }}>{kpi.label}</div>
                                    <div style={{ fontSize: "1.2rem", fontWeight: 700, color: kpi.color }}>
                                        {kpi.value}<span style={{ fontSize: "0.7rem", color: "var(--text-muted)", marginLeft: "0.15rem" }}>{kpi.unit}</span>
                                    </div>
                                    {diff !== 0 && !isNaN(diff) && (
                                        <div style={{ fontSize: "0.65rem", fontWeight: 600, color: isUp ? "var(--accent-red)" : "var(--accent-green)", display: "flex", alignItems: "center", gap: "0.15rem", marginTop: "0.15rem" }}>
                                            {isUp ? <TrendingUp size={10} /> : <TrendingDown size={10} />} {Math.abs(diff).toFixed(1)}% vs baseline
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>

                    {/* Warnings */}
                    <div className="card" style={{
                        borderColor: riskColor + "30",
                        background: `linear-gradient(135deg, ${riskColor}08, transparent)`,
                    }}>
                        <div className="card-title" style={{ color: riskColor }}>
                            {result.warnings.length > 0 ? <AlertTriangle size={14} /> : <CheckCircle2 size={14} />}
                            AI Risk Assessment — {result.warnings.length} Warning{result.warnings.length !== 1 ? "s" : ""}
                        </div>
                        {result.warnings.length > 0 ? (
                            <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                                {result.warnings.map((w, i) => (
                                    <div key={i} style={{
                                        display: "flex", alignItems: "center", gap: "0.5rem",
                                        padding: "0.5rem 0.6rem", backgroundColor: "var(--bg-primary)", borderRadius: "0.35rem",
                                        fontSize: "0.8rem", borderLeft: `3px solid ${riskColor}`,
                                    }}>
                                        <AlertTriangle size={14} color={riskColor} /> {w}
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div style={{ fontSize: "0.85rem", color: "var(--accent-green)", display: "flex", alignItems: "center", gap: "0.4rem" }}>
                                <CheckCircle2 size={16} /> All parameters within safe operating limits.
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </>
    );
}
