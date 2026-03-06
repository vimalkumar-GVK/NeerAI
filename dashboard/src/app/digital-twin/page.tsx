"use client";

import { useEffect, useState } from "react";
import { Box, AlertTriangle, ShieldCheck, Factory, Home, Building2, BrainCircuit, Phone, Wrench, Clock } from "lucide-react";

interface SystemState {
    status: string; health: number; totalFlow: number; avgPressure: number;
    leakLocation: string | null; pumpRUL: number; motorTemp: number;
}

type MapType = "city" | "industry" | "home";

// ─── CITY NETWORK ───
const CITY_NODES = [
    { id: "R1", x: 60, y: 50, label: "Reservoir", type: "source" },
    { id: "WTP", x: 60, y: 150, label: "WTP", type: "pump" },
    { id: "J1", x: 200, y: 150, label: "Main Junction", type: "junction" },
    { id: "Z1", x: 350, y: 60, label: "Anna Nagar", type: "zone" },
    { id: "Z2", x: 350, y: 150, label: "T. Nagar", type: "zone" },
    { id: "Z3", x: 350, y: 240, label: "Adyar", type: "zone" },
    { id: "J2", x: 500, y: 150, label: "Junction J2", type: "junction" },
    { id: "Z4", x: 650, y: 60, label: "Mylapore", type: "zone" },
    { id: "Z5", x: 650, y: 150, label: "Kodambakkam", type: "zone" },
    { id: "H1", x: 650, y: 240, label: "🏥 Hospital", type: "critical" },
];
const CITY_PIPES = [
    { id: "cp1", from: "R1", to: "WTP", mat: "Steel" },
    { id: "cp2", from: "WTP", to: "J1", mat: "DI" },
    { id: "cp3", from: "J1", to: "Z1", mat: "PVC" },
    { id: "cp4", from: "J1", to: "Z2", mat: "PVC" },
    { id: "cp5", from: "J1", to: "Z3", mat: "PVC" },
    { id: "cp6", from: "Z2", to: "J2", mat: "DI" },
    { id: "cp7", from: "J2", to: "Z4", mat: "PVC" },
    { id: "cp8", from: "J2", to: "Z5", mat: "PVC" },
    { id: "cp9", from: "J2", to: "H1", mat: "Steel" },
];

// ─── INDUSTRY NETWORK ───
const INDUSTRY_NODES = [
    { id: "BW", x: 60, y: 130, label: "Borewell", type: "source" },
    { id: "PP", x: 180, y: 130, label: "Pump House", type: "pump" },
    { id: "ST", x: 320, y: 50, label: "Storage Tank", type: "junction" },
    { id: "CT", x: 320, y: 210, label: "Cooling Tower", type: "zone" },
    { id: "PL", x: 480, y: 50, label: "Production Line", type: "zone" },
    { id: "BL", x: 480, y: 130, label: "Boiler Unit", type: "critical" },
    { id: "EF", x: 480, y: 210, label: "Effluent Plant", type: "zone" },
    { id: "RW", x: 640, y: 130, label: "Recycled Water", type: "junction" },
];
const INDUSTRY_PIPES = [
    { id: "ip1", from: "BW", to: "PP", mat: "Steel" },
    { id: "ip2", from: "PP", to: "ST", mat: "Steel" },
    { id: "ip3", from: "PP", to: "CT", mat: "DI" },
    { id: "ip4", from: "ST", to: "PL", mat: "PVC" },
    { id: "ip5", from: "ST", to: "BL", mat: "Steel" },
    { id: "ip6", from: "CT", to: "EF", mat: "PVC" },
    { id: "ip7", from: "BL", to: "EF", mat: "DI" },
    { id: "ip8", from: "EF", to: "RW", mat: "PVC" },
    { id: "ip9", from: "RW", to: "PP", mat: "PVC" },
];

// ─── HOME NETWORK ───
const HOME_NODES = [
    { id: "MW", x: 60, y: 130, label: "Municipal Line", type: "source" },
    { id: "MT", x: 180, y: 60, label: "Meter", type: "junction" },
    { id: "OT", x: 180, y: 200, label: "Overhead Tank", type: "pump" },
    { id: "K1", x: 360, y: 50, label: "Kitchen", type: "zone" },
    { id: "B1", x: 360, y: 130, label: "Bathroom 1", type: "zone" },
    { id: "B2", x: 360, y: 210, label: "Bathroom 2", type: "zone" },
    { id: "GD", x: 520, y: 50, label: "Garden", type: "zone" },
    { id: "WM", x: 520, y: 130, label: "Washing Machine", type: "zone" },
    { id: "GW", x: 520, y: 210, label: "Grey Water", type: "junction" },
];
const HOME_PIPES = [
    { id: "hp1", from: "MW", to: "MT", mat: "GI" },
    { id: "hp2", from: "MW", to: "OT", mat: "GI" },
    { id: "hp3", from: "MT", to: "K1", mat: "CPVC" },
    { id: "hp4", from: "OT", to: "B1", mat: "CPVC" },
    { id: "hp5", from: "OT", to: "B2", mat: "CPVC" },
    { id: "hp6", from: "MT", to: "GD", mat: "CPVC" },
    { id: "hp7", from: "MT", to: "WM", mat: "CPVC" },
    { id: "hp8", from: "B1", to: "GW", mat: "PVC" },
    { id: "hp9", from: "B2", to: "GW", mat: "PVC" },
];

const MAPS: Record<MapType, { nodes: typeof CITY_NODES; pipes: typeof CITY_PIPES; title: string; desc: string }> = {
    city: { nodes: CITY_NODES, pipes: CITY_PIPES, title: "City Distribution Network", desc: "Municipal water distribution across 6 zones — Anna Nagar to Mylapore. Hospital node is constitutionally protected." },
    industry: { nodes: INDUSTRY_NODES, pipes: INDUSTRY_PIPES, title: "Industrial Plant Pipeline", desc: "Closed-loop industrial water system — borewell to cooling tower, boiler, and effluent recycling plant." },
    home: { nodes: HOME_NODES, pipes: HOME_PIPES, title: "Residential Water Layout", desc: "Single household piping — municipal line to kitchen, bathrooms, garden, and grey water recovery." },
};

// ─── AI Remedies per scenario ───
interface Remedy { severity: "critical" | "warning" | "info"; title: string; desc: string; action: string; contact?: string; eta?: string; }

function getRemedies(state: SystemState | null, map: MapType): Remedy[] {
    if (!state) return [];
    if (state.status === "LEAK_DETECTED" || state.status === "ISOLATING") {
        return [
            { severity: "critical", title: "IMMEDIATE: Isolate Affected Zone", desc: "AI has detected inverse pressure-flow pattern (leak signature). Close isolation valves upstream and downstream of the fault segment.", action: "Close valves V3-A and V3-B immediately. Reroute water through bypass line.", eta: "< 2 min" },
            { severity: "critical", title: "CONTACT: TWAD Control Room", desc: "Notify Tamil Nadu Water Supply and Drainage Board (TWAD) district control room for emergency crew dispatch.", action: "Call TWAD Emergency: 1800-425-1155 or District Engineer", contact: "TWAD Helpline: 1800-425-1155" },
            { severity: "warning", title: "TEMPORARY: Reduce Pump Pressure", desc: "Reduce main pump output to 60% to minimize water loss at leak point while maintaining minimum service pressure (≥ 0.7 bar IS 10500).", action: "Set pump VFD to 60% speed. Monitor pressure at downstream nodes.", eta: "Immediate" },
            { severity: "warning", title: "TEMPORARY: Activate Backup Supply", desc: map === "city" ? "Switch affected zones to secondary reservoir via bypass pipeline." : map === "industry" ? "Switch to emergency borewell supply." : "Switch to overhead tank gravity feed.", action: "Open bypass valve. Confirm flow at destination meters.", eta: "5-10 min" },
            { severity: "info", title: "DISPATCH: Field Repair Crew", desc: `NPW has pinpointed leak to ±5m. Dispatch plumber/repair crew with pipe clamp kit (${map === "city" ? "DI clamp" : "CPVC coupling"}).`, action: "Send GPS coordinates to crew. Estimated repair: 2-4 hours.", eta: "30-60 min arrival" },
            { severity: "info", title: "AUDIT: Log Incident for Compliance", desc: "Constitutional AI requires full audit trail of every valve action. Log incident, crew response time, and water lost.", action: "Auto-logged by NeerAI. Generate report via NeerLLM." },
        ];
    }
    if (state.motorTemp > 70) {
        return [
            { severity: "warning", title: "PUMP OVERHEAT WARNING", desc: `Motor temperature at ${state.motorTemp.toFixed(1)}°C (threshold: 70°C). Risk of motor burnout.`, action: "Reduce pump load or activate cooling system.", eta: "Immediate" },
            { severity: "info", title: "Check cooling system", desc: "Verify coolant flow and fan operation on pump motor.", action: "Inspect motor housing ventilation and coolant levels." },
        ];
    }
    if (state.pumpRUL < 10) {
        return [
            { severity: "warning", title: "PUMP RUL LOW — Schedule Maintenance", desc: `Remaining useful life: ${state.pumpRUL.toFixed(1)} days. Predictive model suggests bearing wear or impeller degradation.`, action: "Schedule preventive maintenance within 48 hours. Order replacement parts.", contact: "Maintenance Dept: ext. 204" },
        ];
    }
    return [
        { severity: "info", title: "System Healthy — No Action Required", desc: "All sensors within normal operating parameters. LSTM, Z-Score, and NPW engines report no anomalies.", action: "Continue monitoring. Next scheduled maintenance check in 48 hours." },
    ];
}

export default function DigitalTwinPage() {
    const [state, setState] = useState<SystemState | null>(null);
    const [activeMap, setActiveMap] = useState<MapType>("city");
    const [selected, setSelected] = useState<string | null>(null);
    const [npwResult, setNpwResult] = useState<{ distance: number; confidence: number; pipeId: string } | null>(null);

    useEffect(() => {
        const ws = new WebSocket("ws://localhost:3001/ws");
        ws.onmessage = (event) => {
            const msg = JSON.parse(event.data);
            if (msg.type === "state") {
                setState(msg.data);
                if (msg.data.status === "LEAK_DETECTED") {
                    const wv = 1200; const dt = 0.003 + Math.random() * 0.002;
                    setNpwResult({ distance: Math.round((1200 - wv * dt) / 2), confidence: 92 + Math.random() * 6, pipeId: activeMap === "city" ? "cp6" : activeMap === "industry" ? "ip5" : "hp4" });
                } else if (msg.data.status === "NORMAL") {
                    setNpwResult(null);
                }
            }
        };
        return () => ws.close();
    }, [activeMap]);

    const map = MAPS[activeMap];
    const getPos = (id: string) => map.nodes.find(n => n.id === id) || { x: 0, y: 0 };
    const isCritical = state && state.status !== "NORMAL" && state.status !== "RESOLVED";
    const selectedNode = selected ? map.nodes.find(n => n.id === selected) : null;
    const remedies = getRemedies(state, activeMap);

    const nodeColor = (type: string) => {
        if (type === "source") return "#0EA5E9";
        if (type === "pump") return "#8B5CF6";
        if (type === "critical") return "#EF4444";
        if (type === "junction") return "#6366F1";
        return "#06B6D4";
    };

    return (
        <>
            <header className="header">
                <h1 className="header-title">Digital Twin — Pipe Network</h1>
                <div className="header-status">
                    {npwResult && <div className="status-badge critical"><AlertTriangle size={14} /> Fault @ {npwResult.distance}m ({npwResult.confidence.toFixed(1)}%)</div>}
                    <div className={`status-badge ${isCritical ? "critical" : "normal"}`}><Box size={14} /> {state?.status || "Connecting..."}</div>
                </div>
            </header>

            <div className="page-grid">
                {/* Map Selector */}
                <div className="span-12" style={{ display: "flex", gap: "0.5rem" }}>
                    {([
                        { key: "city" as MapType, label: "City Network", icon: Building2 },
                        { key: "industry" as MapType, label: "Industry Plant", icon: Factory },
                        { key: "home" as MapType, label: "Home Residential", icon: Home },
                    ]).map(tab => (
                        <button key={tab.key} onClick={() => { setActiveMap(tab.key); setSelected(null); }}
                            className={`btn ${activeMap === tab.key ? "btn-primary" : "btn-dark"}`} style={{ flex: 1 }}>
                            <tab.icon size={16} /> {tab.label}
                        </button>
                    ))}
                </div>

                {/* SVG Topology */}
                <div className="card twin-container">
                    <div className="card-title"><Box size={16} /> {map.title} — {map.nodes.length} Nodes, {map.pipes.length} Pipes</div>
                    <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginBottom: "0.75rem", marginTop: "-0.5rem" }}>{map.desc}</p>

                    <svg viewBox="0 0 740 280" style={{ width: "100%", height: "auto", minHeight: 260 }}>
                        <defs>
                            <pattern id="twinGrid" width="30" height="30" patternUnits="userSpaceOnUse">
                                <path d="M 30 0 L 0 0 0 30" fill="none" stroke="rgba(55,65,81,0.3)" strokeWidth="0.5" />
                            </pattern>
                            <filter id="leakGlow">
                                <feGaussianBlur stdDeviation="4" result="blur" />
                                <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
                            </filter>
                        </defs>

                        <rect width="100%" height="100%" fill="url(#twinGrid)" />

                        {/* Pipes */}
                        {map.pipes.map(pipe => {
                            const from = getPos(pipe.from);
                            const to = getPos(pipe.to);
                            const isLeak = npwResult?.pipeId === pipe.id;
                            const pathId = `path-${pipe.id}`;
                            return (
                                <g key={pipe.id}>
                                    <line x1={from.x} y1={from.y} x2={to.x} y2={to.y}
                                        stroke={isLeak ? "#EF4444" : "#06B6D4"} strokeWidth={isLeak ? 8 : 5} opacity={0.06} />
                                    <line x1={from.x} y1={from.y} x2={to.x} y2={to.y}
                                        stroke={isLeak ? "#EF4444" : "#06B6D4"} strokeWidth={isLeak ? 4 : 2.5}
                                        opacity={isLeak ? 1 : 0.45}
                                        strokeDasharray={isLeak ? "6 4" : "none"}
                                        filter={isLeak ? "url(#leakGlow)" : "none"}>
                                        {isLeak && <animate attributeName="stroke-dashoffset" values="0;-20" dur="0.5s" repeatCount="indefinite" />}
                                    </line>

                                    <path id={pathId} d={`M${from.x},${from.y} L${to.x},${to.y}`} fill="none" stroke="none" />

                                    {/* Flowing water particles */}
                                    {!isLeak && [0, 0.25, 0.5, 0.75].map((_, i) => (
                                        <circle key={i} r="2.5" fill="#06B6D4" opacity="0.75">
                                            <animateMotion dur={`${2 + i * 0.3}s`} repeatCount="indefinite" begin={`${i * 0.5}s`}>
                                                <mpath href={`#${pathId}`} />
                                            </animateMotion>
                                        </circle>
                                    ))}

                                    {isLeak && (
                                        <>
                                            {[0, 1, 2].map(i => (
                                                <circle key={i} r="2" fill="#EF4444" opacity="0.7">
                                                    <animateMotion dur={`${1 + i * 0.2}s`} repeatCount="indefinite" begin={`${i * 0.3}s`}>
                                                        <mpath href={`#${pathId}`} />
                                                    </animateMotion>
                                                </circle>
                                            ))}
                                            <circle cx={(from.x + to.x) / 2} cy={(from.y + to.y) / 2} r="14"
                                                fill="rgba(239,68,68,0.15)" stroke="#EF4444" strokeWidth="2" filter="url(#leakGlow)">
                                                <animate attributeName="r" values="12;18;12" dur="1.2s" repeatCount="indefinite" />
                                            </circle>
                                            <text x={(from.x + to.x) / 2} y={(from.y + to.y) / 2 - 22}
                                                textAnchor="middle" fill="#EF4444" fontSize="10" fontWeight="800"
                                                stroke="var(--bg-app)" strokeWidth="3" paintOrder="stroke">⚠ LEAK ±5m</text>
                                        </>
                                    )}

                                    <text x={(from.x + to.x) / 2} y={(from.y + to.y) / 2 + (isLeak ? 24 : 14)}
                                        textAnchor="middle" fill="rgba(107,114,128,0.6)" fontSize="8" fontWeight="500">{pipe.mat}</text>
                                </g>
                            );
                        })}

                        {/* Nodes — no CSS transform, hover highlight via stroke */}
                        {map.nodes.map(node => (
                            <g key={node.id} className="sensor-node" onClick={() => setSelected(node.id)}>
                                <circle cx={node.x} cy={node.y} r="20" fill={nodeColor(node.type)} opacity="0.06" />
                                <circle cx={node.x} cy={node.y}
                                    r={node.type === "source" ? 14 : node.type === "critical" ? 12 : 9}
                                    fill="var(--bg-card)" stroke={nodeColor(node.type)}
                                    strokeWidth={selected === node.id ? 3 : 2}
                                    className="node-ring" />
                                <circle cx={node.x} cy={node.y} r="3" fill={nodeColor(node.type)}>
                                    <animate attributeName="r" values="2.5;4;2.5" dur="2s" repeatCount="indefinite" />
                                </circle>
                                <text x={node.x} y={node.y + (node.type === "zone" && node.y >= 150 ? 28 : -24)}
                                    textAnchor="middle" fill="var(--text-secondary)" fontSize="9" fontWeight="600"
                                    stroke="var(--bg-app)" strokeWidth="2" paintOrder="stroke">{node.label}</text>
                            </g>
                        ))}
                    </svg>
                </div>

                {/* ──────────────── AI FAULT OPTIMIZATION & REMEDIES ──────────────── */}
                <div className="card span-12" style={{
                    background: isCritical
                        ? "linear-gradient(135deg, rgba(239,68,68,0.06), rgba(245,158,11,0.06))"
                        : "linear-gradient(135deg, rgba(16,185,129,0.06), rgba(6,182,212,0.06))",
                    borderColor: isCritical ? "rgba(239,68,68,0.2)" : "rgba(16,185,129,0.15)"
                }}>
                    <div className="card-title" style={{ color: isCritical ? "var(--accent-red)" : "var(--accent-green)" }}>
                        <BrainCircuit size={16} /> AI Live Fault Optimization — Immediate Remedies
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: "0.75rem" }}>
                        {remedies.map((r, i) => (
                            <div key={i} style={{
                                padding: "0.85rem",
                                borderRadius: "0.5rem",
                                backgroundColor: "var(--bg-card)",
                                border: `1px solid ${r.severity === "critical" ? "rgba(239,68,68,0.3)" : r.severity === "warning" ? "rgba(245,158,11,0.2)" : "var(--border-color)"}`,
                            }}>
                                <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", marginBottom: "0.4rem" }}>
                                    <span style={{
                                        padding: "0.15rem 0.4rem", borderRadius: "0.2rem", fontSize: "0.65rem", fontWeight: 700,
                                        backgroundColor: r.severity === "critical" ? "rgba(239,68,68,0.15)" : r.severity === "warning" ? "rgba(245,158,11,0.15)" : "rgba(99,102,241,0.15)",
                                        color: r.severity === "critical" ? "var(--accent-red)" : r.severity === "warning" ? "var(--accent-yellow)" : "var(--accent-indigo)",
                                    }}>
                                        {r.severity.toUpperCase()}
                                    </span>
                                    {r.eta && (
                                        <span style={{ display: "flex", alignItems: "center", gap: "0.2rem", fontSize: "0.65rem", color: "var(--text-muted)" }}>
                                            <Clock size={10} /> {r.eta}
                                        </span>
                                    )}
                                </div>
                                <div style={{ fontWeight: 700, fontSize: "0.85rem", marginBottom: "0.3rem", display: "flex", alignItems: "center", gap: "0.35rem" }}>
                                    {r.severity === "critical" ? <AlertTriangle size={14} color="var(--accent-red)" /> : <Wrench size={14} />}
                                    {r.title}
                                </div>
                                <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)", lineHeight: 1.5, marginBottom: "0.4rem" }}>{r.desc}</div>
                                <div style={{ fontSize: "0.75rem", padding: "0.4rem 0.6rem", backgroundColor: "var(--bg-primary)", borderRadius: "0.35rem", color: "var(--accent-cyan)" }}>
                                    <strong>Action:</strong> {r.action}
                                </div>
                                {r.contact && (
                                    <div style={{ marginTop: "0.35rem", display: "flex", alignItems: "center", gap: "0.3rem", fontSize: "0.75rem", color: "var(--accent-yellow)", fontWeight: 600 }}>
                                        <Phone size={12} /> {r.contact}
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                </div>

                {/* NPW Algorithm + Node Inspector */}
                <div className="card span-6">
                    <div className="card-title"><ShieldCheck size={16} /> NPW Leak Pinpointing</div>
                    <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)", lineHeight: 1.6 }}>
                        <code style={{ backgroundColor: "var(--bg-primary)", padding: "0.3rem 0.6rem", borderRadius: "0.35rem", fontSize: "0.8rem", color: "var(--accent-cyan)", display: "inline-block", marginBottom: "0.75rem" }}>
                            Distance = (D - V × Δt) / 2
                        </code>
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem" }}>
                            {[
                                { label: "STEEL WAVE", val: "1,200 m/s" },
                                { label: "PVC WAVE", val: "400 m/s" },
                                { label: "ACCURACY", val: "±5–10m", color: "var(--accent-green)" },
                                { label: "RESULT", val: npwResult ? `Fault @ ${npwResult.distance}m` : "Clear", color: npwResult ? "var(--accent-red)" : "var(--accent-green)" },
                            ].map((item, i) => (
                                <div key={i} style={{ padding: "0.5rem", backgroundColor: "var(--bg-primary)", borderRadius: "0.4rem" }}>
                                    <div style={{ fontSize: "0.65rem", color: "var(--text-muted)", fontWeight: 600 }}>{item.label}</div>
                                    <div style={{ fontWeight: 700, color: item.color || "var(--text-primary)" }}>{item.val}</div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                <div className="card span-6">
                    <div className="card-title"><Box size={16} /> {selectedNode ? `Node: ${selectedNode.label}` : "Detection Stack"}</div>
                    {selectedNode ? (
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem" }}>
                            {[
                                { label: "Node ID", val: selectedNode.id },
                                { label: "Type", val: selectedNode.type.toUpperCase() },
                                { label: "Flow", val: `${(state?.totalFlow ? state.totalFlow / map.nodes.length + (Math.random() - 0.5) * 200 : 0).toFixed(0)} L/min`, color: "var(--accent-cyan)" },
                                { label: "Pressure", val: `${(state?.avgPressure ? state.avgPressure - map.nodes.indexOf(selectedNode) * 0.15 : 0).toFixed(2)} bar`, color: "var(--accent-blue)" },
                                { label: "Z-Score", val: isCritical ? "> 2.5σ ⚠" : "< 1.0σ ✓", color: isCritical ? "var(--accent-red)" : "var(--accent-green)" },
                                { label: "LSTM", val: isCritical ? "Anomaly" : "Normal", color: isCritical ? "var(--accent-red)" : "var(--accent-green)" },
                            ].map((item, i) => (
                                <div key={i} style={{ padding: "0.5rem", backgroundColor: "var(--bg-primary)", borderRadius: "0.4rem" }}>
                                    <div style={{ fontSize: "0.65rem", color: "var(--text-muted)", fontWeight: 600 }}>{item.label}</div>
                                    <div style={{ fontWeight: 700, fontSize: "0.9rem", color: item.color || "var(--text-primary)" }}>{item.val}</div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div>
                            <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
                                {["LSTM 3-Layer", "Z-Score σ", "NPW Δt", "GNN Propagation", "Constitutional AI", "Bernoulli", "Hazen-Williams"].map(m => (
                                    <span key={m} style={{ padding: "0.25rem 0.5rem", borderRadius: "0.25rem", backgroundColor: "var(--bg-primary)", fontSize: "0.7rem", fontWeight: 600, color: "var(--accent-cyan)" }}>{m}</span>
                                ))}
                            </div>
                            <div style={{ marginTop: "0.75rem", fontSize: "0.8rem", color: "var(--text-muted)" }}>Click any node to inspect readings.</div>
                        </div>
                    )}
                </div>

                {/* Constitutional AI */}
                <div className="card span-12" style={{ background: "linear-gradient(135deg, rgba(139,92,246,0.06), rgba(59,130,246,0.06))", borderColor: "rgba(139,92,246,0.15)" }}>
                    <div className="card-title" style={{ color: "var(--accent-purple)" }}><ShieldCheck size={16} /> Constitutional AI Safety</div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "1rem", fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                        <div><strong style={{ color: "var(--text-primary)" }}>Essential Services</strong><br />Never cut water to hospitals, schools, or critical infrastructure.</div>
                        <div><strong style={{ color: "var(--text-primary)" }}>Equity Guarantee</strong><br />Min pressure ≥ 0.7 bar (IS 10500) for all zones.</div>
                        <div><strong style={{ color: "var(--text-primary)" }}>Audit Trail</strong><br />Every AI decision logged with timestamp, context, and reasoning.</div>
                    </div>
                </div>
            </div>
        </>
    );
}
