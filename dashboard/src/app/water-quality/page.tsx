"use client";

import { useEffect, useState } from "react";
import { FlaskConical, AlertTriangle, ShieldCheck, Droplet } from "lucide-react";

interface SystemState { turbidity: number; status: string; }

function Gauge({ value, max, label, unit, color, warn }: { value: number; max: number; label: string; unit: string; color: string; warn: number }) {
    const pct = Math.min((value / max) * 100, 100);
    const r = 40; const circ = 2 * Math.PI * r;
    const offset = circ - (pct / 100) * circ * 0.75; // 270 degrees
    const isWarn = value > warn;
    return (
        <div className="gauge-container">
            <div className="gauge-ring">
                <svg width="100" height="100" viewBox="0 0 100 100">
                    <circle cx="50" cy="50" r={r} fill="none" stroke="var(--bg-primary)" strokeWidth="8" strokeDasharray={`${circ * 0.75} ${circ * 0.25}`} strokeLinecap="round" />
                    <circle cx="50" cy="50" r={r} fill="none" stroke={isWarn ? "var(--accent-red)" : color} strokeWidth="8" strokeDasharray={`${circ * 0.75} ${circ * 0.25}`} strokeDashoffset={offset} strokeLinecap="round" style={{ transition: "stroke-dashoffset 0.5s" }} />
                </svg>
                <div className="gauge-value" style={{ color: isWarn ? "var(--accent-red)" : "var(--text-primary)" }}>
                    {value.toFixed(1)}<span style={{ fontSize: "0.65rem", color: "var(--text-muted)" }}>{unit}</span>
                </div>
            </div>
            <div className="gauge-label">{label}</div>
        </div>
    );
}

export default function WaterQualityPage() {
    const [state, setState] = useState<SystemState | null>(null);
    // Simulated quality params
    const [quality, setQuality] = useState({ pH: 7.2, tds: 320, chlorine: 0.5, turbidity: 1.2 });

    useEffect(() => {
        const ws = new WebSocket("ws://localhost:3001/ws");
        ws.onmessage = (event) => {
            const msg = JSON.parse(event.data);
            if (msg.type === "state") {
                setState(msg.data);
                setQuality({
                    pH: 6.5 + Math.random() * 2,
                    tds: 280 + Math.random() * 150,
                    chlorine: 0.2 + Math.random() * 0.8,
                    turbidity: msg.data.turbidity,
                });
            }
        };
        return () => ws.close();
    }, []);

    const isContaminated = quality.turbidity > 5;

    return (
        <>
            <header className="header">
                <h1 className="header-title">Water Quality Monitoring</h1>
                <div className="header-status">
                    <div className={`status-badge ${isContaminated ? "critical" : "normal"}`}>
                        {isContaminated ? <AlertTriangle size={14} /> : <ShieldCheck size={14} />}
                        {isContaminated ? "CONTAMINATION ALERT" : "IS 10500 Compliant"}
                    </div>
                </div>
            </header>

            <div className="page-grid">
                {/* Contamination Banner */}
                {isContaminated && (
                    <div className="card span-12" style={{ background: "rgba(239,68,68,0.1)", borderColor: "rgba(239,68,68,0.3)", display: "flex", alignItems: "center", gap: "1rem" }}>
                        <AlertTriangle size={32} color="var(--accent-red)" />
                        <div>
                            <div style={{ fontWeight: 700, color: "var(--accent-red)", fontSize: "1rem" }}>⚠ BOIL WATER ADVISORY ACTIVE</div>
                            <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                                Turbidity exceeds 5 NTU (IS 10500 limit: &lt;1 NTU). Do not consume untreated water. Emergency chlorination recommended.
                            </div>
                        </div>
                    </div>
                )}

                {/* Quality Gauges */}
                <div className="card span-12" style={{ display: "flex", justifyContent: "space-around", flexWrap: "wrap", gap: "1.5rem", padding: "2rem" }}>
                    <Gauge value={quality.turbidity} max={10} label="Turbidity" unit=" NTU" color="var(--accent-cyan)" warn={5} />
                    <Gauge value={quality.pH} max={14} label="pH Level" unit="" color="var(--accent-blue)" warn={8.5} />
                    <Gauge value={quality.tds} max={1000} label="TDS" unit=" mg/L" color="var(--accent-purple)" warn={500} />
                    <Gauge value={quality.chlorine} max={2} label="Chlorine" unit=" mg/L" color="var(--accent-green)" warn={1.0} />
                </div>

                {/* IS 10500 Standards */}
                <div className="card span-6">
                    <div className="card-title"><FlaskConical size={16} /> IS 10500 / WHO Standards</div>
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                        {[
                            { param: "pH", standard: "6.5 – 8.5", current: quality.pH.toFixed(1), ok: quality.pH >= 6.5 && quality.pH <= 8.5 },
                            { param: "Turbidity", standard: "< 1 NTU", current: quality.turbidity.toFixed(2) + " NTU", ok: quality.turbidity < 1 },
                            { param: "TDS", standard: "< 500 mg/L", current: quality.tds.toFixed(0) + " mg/L", ok: quality.tds < 500 },
                            { param: "Chlorine", standard: "0.2 – 1.0 mg/L", current: quality.chlorine.toFixed(2) + " mg/L", ok: quality.chlorine >= 0.2 && quality.chlorine <= 1.0 },
                        ].map((row, i) => (
                            <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.5rem", backgroundColor: "var(--bg-primary)", borderRadius: "0.5rem" }}>
                                <span style={{ fontWeight: 600, fontSize: "0.85rem" }}>{row.param}</span>
                                <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>{row.standard}</span>
                                <span style={{ fontWeight: 600, fontSize: "0.8rem", color: row.ok ? "var(--accent-green)" : "var(--accent-red)" }}>
                                    {row.ok ? "✓ " : "✗ "}{row.current}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Monitoring Config */}
                <div className="card span-6">
                    <div className="card-title"><Droplet size={16} /> Continuous Monitoring Pipeline</div>
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                        {[
                            { label: "Sampling Interval", value: "15 seconds" },
                            { label: "Sensor Type", value: "Multi-parameter probe (simulated)" },
                            { label: "Alert Threshold", value: "Auto (IS 10500 limits)" },
                            { label: "Response Time", value: "< 500ms to dashboard" },
                            { label: "Compliance Reports", value: "Auto-generated (NeerLLM)" },
                        ].map((item, i) => (
                            <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "0.35rem 0", borderBottom: i < 4 ? "1px solid var(--border-color)" : "none" }}>
                                <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>{item.label}</span>
                                <span style={{ fontSize: "0.8rem", fontWeight: 600, fontFamily: "monospace" }}>{item.value}</span>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </>
    );
}
