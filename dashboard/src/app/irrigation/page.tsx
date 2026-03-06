"use client";

import { useState } from "react";
import { Waves, CloudRain, Thermometer, Droplet, Leaf, TrendingDown, Zap } from "lucide-react";

interface Zone {
    name: string; crop: string; soilMoisture: number; lastIrrigated: string;
    rlRecommendation: string; waterSaved: number; status: "irrigating" | "idle" | "scheduled";
}

const ZONES: Zone[] = [
    { name: "Zone A — Paddy", crop: "Rice (Kharif)", soilMoisture: 62, lastIrrigated: "2h ago", rlRecommendation: "Skip — soil moisture adequate", waterSaved: 340, status: "idle" },
    { name: "Zone B — Sugarcane", crop: "Sugarcane", soilMoisture: 38, lastIrrigated: "18h ago", rlRecommendation: "Irrigate 45min at 0.8 L/min", waterSaved: 520, status: "scheduled" },
    { name: "Zone C — Vegetables", crop: "Tomato + Brinjal", soilMoisture: 45, lastIrrigated: "6h ago", rlRecommendation: "Skip — rain forecast in 4h", waterSaved: 280, status: "idle" },
    { name: "Zone D — Orchard", crop: "Mango Trees", soilMoisture: 28, lastIrrigated: "24h ago", rlRecommendation: "Irrigate 90min — deep root watering", waterSaved: 680, status: "irrigating" },
];

export default function IrrigationPage() {
    const [zones] = useState(ZONES);
    const totalSaved = zones.reduce((a, z) => a + z.waterSaved, 0);

    return (
        <>
            <header className="header">
                <h1 className="header-title">Smart Irrigation — RL Optimizer</h1>
                <div className="header-status">
                    <div className="status-badge normal"><Waves size={14} /> PPO Agent Active</div>
                </div>
            </header>

            <div className="page-grid">
                {/* RL Summary */}
                <div className="card span-12" style={{ display: "flex", justifyContent: "space-around", flexWrap: "wrap", gap: "1rem", padding: "1.5rem" }}>
                    {[
                        { icon: Waves, label: "Algorithm", value: "PPO (Stable Baselines 3)", color: "var(--accent-blue)" },
                        { icon: TrendingDown, label: "Water Saved vs Fixed-Timer", value: "35–55%", color: "var(--accent-green)" },
                        { icon: Droplet, label: "Total Saved Today", value: `${totalSaved} L`, color: "var(--accent-cyan)" },
                        { icon: Zap, label: "Forecast Horizon", value: "72 hours", color: "var(--accent-purple)" },
                    ].map((item, i) => (
                        <div key={i} style={{ textAlign: "center" }}>
                            <item.icon size={24} style={{ color: item.color, marginBottom: "0.4rem" }} />
                            <div style={{ fontSize: "0.7rem", color: "var(--text-muted)", fontWeight: 600, marginBottom: "0.15rem" }}>{item.label}</div>
                            <div style={{ fontSize: "1rem", fontWeight: 700, color: item.color }}>{item.value}</div>
                        </div>
                    ))}
                </div>

                {/* Zone Cards */}
                {zones.map((zone, i) => (
                    <div className="card span-6" key={i}>
                        <div className="card-title">
                            <Leaf size={16} /> {zone.name}
                            <span style={{
                                marginLeft: "auto",
                                padding: "0.2rem 0.5rem",
                                borderRadius: "9999px",
                                fontSize: "0.7rem",
                                fontWeight: 600,
                                backgroundColor: zone.status === "irrigating" ? "rgba(59,130,246,0.15)" : zone.status === "scheduled" ? "rgba(245,158,11,0.15)" : "rgba(107,114,128,0.15)",
                                color: zone.status === "irrigating" ? "var(--accent-blue)" : zone.status === "scheduled" ? "var(--accent-yellow)" : "var(--text-muted)",
                            }}>
                                {zone.status.toUpperCase()}
                            </span>
                        </div>

                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem", marginBottom: "0.75rem" }}>
                            <div style={{ padding: "0.5rem", backgroundColor: "var(--bg-primary)", borderRadius: "0.5rem" }}>
                                <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>Crop</div>
                                <div style={{ fontWeight: 600, fontSize: "0.85rem" }}>{zone.crop}</div>
                            </div>
                            <div style={{ padding: "0.5rem", backgroundColor: "var(--bg-primary)", borderRadius: "0.5rem" }}>
                                <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>Last Irrigated</div>
                                <div style={{ fontWeight: 600, fontSize: "0.85rem" }}>{zone.lastIrrigated}</div>
                            </div>
                        </div>

                        {/* Soil Moisture Bar */}
                        <div style={{ marginBottom: "0.75rem" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.75rem", marginBottom: "0.25rem" }}>
                                <span style={{ color: "var(--text-muted)" }}>Soil Moisture</span>
                                <span style={{ fontWeight: 600, color: zone.soilMoisture < 30 ? "var(--accent-red)" : "var(--accent-green)" }}>{zone.soilMoisture}%</span>
                            </div>
                            <div style={{ height: 6, backgroundColor: "var(--bg-primary)", borderRadius: 3 }}>
                                <div style={{ height: "100%", width: `${zone.soilMoisture}%`, borderRadius: 3, backgroundColor: zone.soilMoisture < 30 ? "var(--accent-red)" : zone.soilMoisture < 50 ? "var(--accent-yellow)" : "var(--accent-green)", transition: "width 0.3s" }} />
                            </div>
                        </div>

                        {/* RL Recommendation */}
                        <div style={{ padding: "0.5rem 0.75rem", backgroundColor: "rgba(59,130,246,0.08)", borderRadius: "0.5rem", border: "1px solid rgba(59,130,246,0.15)" }}>
                            <div style={{ fontSize: "0.7rem", color: "var(--accent-blue)", fontWeight: 600, marginBottom: "0.15rem" }}>RL AGENT RECOMMENDATION</div>
                            <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>{zone.rlRecommendation}</div>
                        </div>

                        <div style={{ marginTop: "0.5rem", fontSize: "0.75rem", color: "var(--accent-green)" }}>
                            💧 Saved {zone.waterSaved}L vs fixed-timer today
                        </div>
                    </div>
                ))}
            </div>
        </>
    );
}
