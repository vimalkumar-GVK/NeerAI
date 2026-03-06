"use client";

import { Leaf, Droplet, Zap, Heart, BookOpen, Scale, Wallet, Building2, Globe, TreePine, Stethoscope } from "lucide-react";

const SDGS = [
    { num: 6, name: "Clean Water & Sanitation", solve: 85, color: "#06B6D4", icon: Droplet, desc: "NRW 40%→<15% via LSTM + GNN; 99.9% quality monitoring uptime" },
    { num: 2, name: "Zero Hunger", solve: 60, color: "#10B981", icon: Leaf, desc: "RL irrigation saves 35-55% water; +15% crop yield protection" },
    { num: 11, name: "Sustainable Cities", solve: 55, color: "#F59E0B", icon: Building2, desc: "<500ms leak response; +3-5yr pipe lifespan via predictive maintenance" },
    { num: 13, name: "Climate Action", solve: 50, color: "#8B5CF6", icon: Globe, desc: "~6,800 tonnes CO₂e/yr savings; water-energy nexus optimization" },
    { num: 9, name: "Industry & Infrastructure", solve: 45, color: "#3B82F6", icon: Building2, desc: "Predictive maintenance defers ₹40-60 Cr capex per city" },
    { num: 3, name: "Good Health", solve: 40, color: "#EF4444", icon: Stethoscope, desc: "Continuous water quality monitoring prevents waterborne disease" },
    { num: 7, name: "Affordable Energy", solve: 35, color: "#F59E0B", icon: Zap, desc: "Pumping electricity reduced 15-25%; solar-powered sensors" },
    { num: 10, name: "Reduced Inequalities", solve: 35, color: "#EC4899", icon: Scale, desc: "Constitutional AI guarantees equitable distribution" },
    { num: 1, name: "No Poverty", solve: 30, color: "#6366F1", icon: Wallet, desc: "Affordable tech (<$25/node); reduced water bills" },
    { num: 5, name: "Gender Equality", solve: 25, color: "#F472B6", icon: Heart, desc: "Reliable supply reduces water-fetching burden on women/girls" },
    { num: 15, name: "Life on Land", solve: 25, color: "#22C55E", icon: TreePine, desc: "Satellite monitoring prevents over-extraction" },
];

export default function SustainabilityPage() {
    const avgSolve = (SDGS.reduce((a, s) => a + s.solve, 0) / SDGS.length).toFixed(0);

    return (
        <>
            <header className="header">
                <h1 className="header-title">SDG Impact Dashboard</h1>
                <div className="header-status">
                    <div className="status-badge normal"><Leaf size={14} /> 11/17 SDGs Addressed</div>
                </div>
            </header>

            <div className="page-grid">
                {/* Summary */}
                <div className="card span-12" style={{ background: "linear-gradient(135deg, rgba(16,185,129,0.08), rgba(6,182,212,0.08))", borderColor: "rgba(16,185,129,0.2)" }}>
                    <div style={{ display: "flex", justifyContent: "space-around", flexWrap: "wrap", gap: "1.5rem", padding: "0.5rem" }}>
                        {[
                            { label: "SDGs Addressed", value: "11 / 17", color: "var(--accent-green)" },
                            { label: "Avg Solve Rate", value: `${avgSolve}%`, color: "var(--accent-cyan)" },
                            { label: "Water Saved/yr", value: "~1.2B L", color: "var(--accent-blue)" },
                            { label: "Energy Saved/yr", value: "~8.4 GWh", color: "var(--accent-yellow)" },
                            { label: "CO₂ Reduced/yr", value: "~6,800 t", color: "var(--accent-purple)" },
                            { label: "Cost Saved/yr", value: "₹2.1 Cr", color: "var(--accent-green)" },
                        ].map((item, i) => (
                            <div key={i} style={{ textAlign: "center" }}>
                                <div style={{ fontSize: "0.7rem", color: "var(--text-muted)", fontWeight: 600, marginBottom: "0.2rem" }}>{item.label}</div>
                                <div style={{ fontSize: "1.25rem", fontWeight: 700, color: item.color }}>{item.value}</div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* SDG Progress Bars */}
                <div className="card span-8">
                    <div className="card-title"><Leaf size={16} /> SDG Solve Rate — Per Goal</div>
                    {SDGS.map(sdg => (
                        <div className="sdg-bar-wrap" key={sdg.num}>
                            <div className="sdg-bar-header">
                                <div className="sdg-bar-name" style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                                    <span style={{ backgroundColor: sdg.color, color: "white", padding: "0.1rem 0.4rem", borderRadius: "0.2rem", fontSize: "0.7rem", fontWeight: 700 }}>
                                        {sdg.num}
                                    </span>
                                    {sdg.name}
                                </div>
                                <div className="sdg-bar-value">{sdg.solve}%</div>
                            </div>
                            <div className="sdg-bar-track">
                                <div className="sdg-bar-fill" style={{ width: `${sdg.solve}%`, backgroundColor: sdg.color }} />
                            </div>
                            <div style={{ fontSize: "0.7rem", color: "var(--text-muted)", marginTop: "0.15rem" }}>{sdg.desc}</div>
                        </div>
                    ))}
                </div>

                {/* Why Water is SDG Multiplier */}
                <div className="card span-4 flex-col gap-1">
                    <div className="card-title"><Globe size={16} /> SDG Multiplier Effect</div>
                    <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)", lineHeight: 1.6 }}>
                        <p style={{ marginBottom: "0.75rem" }}>Water is the <strong style={{ color: "var(--accent-cyan)" }}>single resource</strong> that connects the most SDGs. Optimizing water creates a cascade:</p>
                        <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                            {[
                                "💧 Save water → ⚡ Save energy → 🌍 Reduce CO₂",
                                "💧 Clean water → 🏥 Better health → 📚 Girls in school",
                                "💧 Smart irrigation → 🌾 More food/drop → 💰 Income ↑",
                            ].map((chain, i) => (
                                <div key={i} style={{ padding: "0.5rem", backgroundColor: "var(--bg-primary)", borderRadius: "0.5rem", fontSize: "0.8rem" }}>
                                    {chain}
                                </div>
                            ))}
                        </div>
                        <p style={{ marginTop: "0.75rem", fontWeight: 600, color: "var(--accent-cyan)" }}>
                            NeerAI is not just a water platform — it's an SDG multiplier engine.
                        </p>
                    </div>
                </div>
            </div>
        </>
    );
}
