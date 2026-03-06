"use client";

import { useState, useRef } from "react";
import {
    Box, Droplet, Factory, Zap, GitCommit, PlusCircle, Link as LinkIcon,
    Trash2, Save, MousePointer2, Settings2, Ruler, CircleDot, Gauge,
    Thermometer, Activity, Timer, Users, ShieldCheck, ChevronDown,
    BarChart3, MapPin, Link2, Container, QrCode
} from "lucide-react";

// ═══════════════════════════════════════════
// PIPE MATERIAL DATABASE — Algorithm Constants
// ═══════════════════════════════════════════

const PIPE_MATERIALS: Record<string, { label: string; hazenC: number; waveSpeed: number; maxPressure: number; color: string }> = {
    PVC: { label: "PVC (Polyvinyl Chloride)", hazenC: 150, waveSpeed: 400, maxPressure: 10, color: "#06B6D4" },
    DI: { label: "DI (Ductile Iron)", hazenC: 130, waveSpeed: 1100, maxPressure: 35, color: "#6366F1" },
    Steel: { label: "Steel", hazenC: 120, waveSpeed: 1200, maxPressure: 40, color: "#94A3B8" },
    GI: { label: "GI (Galvanized Iron)", hazenC: 100, waveSpeed: 1150, maxPressure: 25, color: "#78716C" },
    CPVC: { label: "CPVC (Chlorinated PVC)", hazenC: 150, waveSpeed: 420, maxPressure: 12, color: "#F59E0B" },
    HDPE: { label: "HDPE (High-Density PE)", hazenC: 155, waveSpeed: 350, maxPressure: 16, color: "#10B981" },
    CI: { label: "CI (Cast Iron)", hazenC: 100, waveSpeed: 1100, maxPressure: 20, color: "#64748B" },
    AC: { label: "AC (Asbestos Cement)", hazenC: 140, waveSpeed: 900, maxPressure: 10, color: "#A1A1AA" },
};

const PIPE_DIAMETERS = [50, 75, 100, 150, 200, 250, 300, 400, 450, 500, 600, 700, 800, 900, 1000, 1200];

// ═══════════════════════════════════════════
// NODE TYPE DEFAULTS
// ═══════════════════════════════════════════

type NodeType = "source" | "pump" | "junction" | "zone" | "tank" | "valve";

interface NodeProps {
    // Source
    capacity?: number;         // L/min
    headPressure?: number;     // bar
    waterQuality?: number;     // TDS mg/L
    sourceType?: "reservoir" | "borewell" | "river" | "desal";
    // Pump
    ratedPower?: number;       // kW
    ratedFlow?: number;        // L/min
    efficiency?: number;       // %
    motorTemp?: number;        // °C
    remainingLife?: number;    // days (RUL)
    pumpType?: "centrifugal" | "submersible" | "booster";
    // Junction
    elevation?: number;        // m above datum
    demandBase?: number;       // L/min
    // Zone
    population?: number;       // households
    dailyDemand?: number;      // KLD (kilo liters per day)
    minPressure?: number;      // bar
    priority?: "normal" | "high" | "critical";
    // Tank
    tankCapacity?: number;     // KL
    currentLevel?: number;     // %
    // Valve
    valveType?: "gate" | "butterfly" | "check" | "PRV";
    valveState?: "open" | "closed" | "throttled";
    setting?: number;          // % open or PRV set pressure
}

const NODE_DEFAULTS: Record<NodeType, NodeProps> = {
    source: { capacity: 5000, headPressure: 6.0, waterQuality: 350, sourceType: "reservoir" },
    pump: { ratedPower: 15, ratedFlow: 3000, efficiency: 82, motorTemp: 38, remainingLife: 365, pumpType: "centrifugal" },
    junction: { elevation: 10, demandBase: 0 },
    zone: { population: 500, dailyDemand: 75, minPressure: 0.7, priority: "normal" },
    tank: { tankCapacity: 500, currentLevel: 75 },
    valve: { valveType: "gate", valveState: "open", setting: 100 },
};

interface Node {
    id: string;
    x: number;
    y: number;
    type: NodeType;
    label: string;
    props: NodeProps;
}

interface Pipe {
    id: string;
    from: string;
    to: string;
    material: string;
    diameter: number;       // mm
    length: number;         // m
    age: number;            // years
    roughness: number;      // Hazen-Williams C
}

const nodeColor = (type: NodeType) => {
    if (type === "source") return "#0EA5E9";
    if (type === "pump") return "#8B5CF6";
    if (type === "tank") return "#3B82F6";
    if (type === "valve") return "#F59E0B";
    if (type === "junction") return "#6366F1";
    return "#10B981"; // zone
};

const NodeIconSvg = ({ type, size = 10 }: { type: NodeType; size?: number }) => {
    const color = "white";
    if (type === "source") return <Droplet size={size} color={color} />;
    if (type === "pump") return <Zap size={size} color={color} />;
    if (type === "tank") return <Container size={size} color={color} />;
    if (type === "valve") return <Settings2 size={size} color={color} />;
    if (type === "junction") return <GitCommit size={size} color={color} />;
    return <Factory size={size} color={color} />;
};

// ═══════════════════════════════════════════
// AUTO-COMPUTED VALUES
// ═══════════════════════════════════════════

function calcHazenWilliamsC(material: string, age: number): number {
    const baseC = PIPE_MATERIALS[material]?.hazenC || 120;
    // C degrades with age: ~1 unit per 2 years for metallic, 0.5 per 2 years for plastic
    const isPlastic = ["PVC", "CPVC", "HDPE"].includes(material);
    const degradation = isPlastic ? age * 0.25 : age * 0.5;
    return Math.max(60, Math.round(baseC - degradation));
}

function calcFlowVelocity(flowLPM: number, diameterMM: number): number {
    // v = Q / A, Q in m³/s, A in m²
    const Q = flowLPM / 60000; // L/min to m³/s
    const A = Math.PI * Math.pow(diameterMM / 2000, 2); // mm to m, area
    return A > 0 ? Q / A : 0;
}

function calcHeadLoss(C: number, flowLPM: number, diameterMM: number, lengthM: number): number {
    // Hazen-Williams: hf = (10.67 × Q^1.852) / (C^1.852 × D^4.87) × L
    // Q in m³/s, D in m, L in m → hf in m of head
    const Q = flowLPM / 60000;
    const D = diameterMM / 1000;
    if (C <= 0 || D <= 0) return 0;
    const hf = (10.67 * Math.pow(Q, 1.852)) / (Math.pow(C, 1.852) * Math.pow(D, 4.87)) * lengthM;
    return hf;
}

// ═══════════════════════════════════════════
// COMPONENT
// ═══════════════════════════════════════════

export default function SystemBuilderPage() {
    const [nodes, setNodes] = useState<Node[]>([]);
    const [pipes, setPipes] = useState<Pipe[]>([]);
    const [mode, setMode] = useState<"select" | "add_source" | "add_pump" | "add_junction" | "add_zone" | "add_tank" | "add_valve" | "link">("select");

    // Selection
    const [selectedNode, setSelectedNode] = useState<string | null>(null);
    const [selectedPipe, setSelectedPipe] = useState<string | null>(null);

    // Dragging state
    const [draggingNode, setDraggingNode] = useState<string | null>(null);
    const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });

    // Linking state
    const [linkStart, setLinkStart] = useState<string | null>(null);
    const [mousePos, setMousePos] = useState({ x: 0, y: 0 });

    const svgRef = useRef<SVGSVGElement>(null);
    const skipNextSvgClick = useRef(false);

    const getMouseCoords = (evt: React.MouseEvent | React.PointerEvent) => {
        if (!svgRef.current) return { x: 0, y: 0 };
        const CTM = svgRef.current.getScreenCTM();
        if (!CTM) return { x: 0, y: 0 };
        return { x: (evt.clientX - CTM.e) / CTM.a, y: (evt.clientY - CTM.f) / CTM.d };
    };

    const handleSvgClick = (e: React.MouseEvent) => {
        if (skipNextSvgClick.current) {
            skipNextSvgClick.current = false;
            return;
        }
        if (mode === "select" || mode === "link") {
            // Deselect when clicking empty space
            setSelectedNode(null);
            setSelectedPipe(null);
            return;
        }

        const pos = getMouseCoords(e);
        const nodeType = mode.replace("add_", "") as NodeType;
        const id = `${nodeType.substring(0, 1).toUpperCase()}${Date.now().toString().slice(-4)}`;

        const defaultLabel = nodeType === "source" ? "Water Source" :
            nodeType === "pump" ? "Pump Station" :
                nodeType === "tank" ? "Storage Tank" :
                    nodeType === "valve" ? "Valve" :
                        nodeType === "junction" ? "Junction" : "Distribution Zone";

        setNodes([...nodes, {
            id,
            x: Math.round(pos.x / 10) * 10,
            y: Math.round(pos.y / 10) * 10,
            type: nodeType,
            label: defaultLabel,
            props: { ...NODE_DEFAULTS[nodeType] },
        }]);
        setMode("select");
    };

    const handleNodePointerDown = (e: React.PointerEvent, id: string) => {
        e.stopPropagation();
        skipNextSvgClick.current = true;
        if (mode === "link") {
            if (!linkStart) {
                setLinkStart(id);
            } else {
                if (linkStart !== id) {
                    const mat = "PVC";
                    setPipes([...pipes, {
                        id: `p${Date.now()}`,
                        from: linkStart,
                        to: id,
                        material: mat,
                        diameter: 200,
                        length: 100,
                        age: 5,
                        roughness: calcHazenWilliamsC(mat, 5),
                    }]);
                }
                setLinkStart(null);
            }
            return;
        }

        if (mode === "select") {
            setSelectedNode(id);
            setSelectedPipe(null);
            const node = nodes.find(n => n.id === id);
            if (!node) return;
            const pos = getMouseCoords(e);
            setDraggingNode(id);
            setDragOffset({ x: pos.x - node.x, y: pos.y - node.y });
            (e.target as Element).setPointerCapture(e.pointerId);
        }
    };

    const handlePipeClick = (e: React.MouseEvent, pipeId: string) => {
        e.stopPropagation();
        skipNextSvgClick.current = true;
        if (mode === "select") {
            setSelectedPipe(pipeId);
            setSelectedNode(null);
        }
    };

    const handlePointerMove = (e: React.PointerEvent) => {
        const pos = getMouseCoords(e);
        setMousePos(pos);
        if (draggingNode) {
            setNodes(nodes.map(n =>
                n.id === draggingNode
                    ? { ...n, x: Math.round((pos.x - dragOffset.x) / 10) * 10, y: Math.round((pos.y - dragOffset.y) / 10) * 10 }
                    : n
            ));
        }
    };

    const handlePointerUp = (e: React.PointerEvent) => {
        if (draggingNode) {
            setDraggingNode(null);
            (e.target as Element).releasePointerCapture(e.pointerId);
        }
    };

    const deleteNode = (id: string) => {
        setNodes(nodes.filter(n => n.id !== id));
        setPipes(pipes.filter(p => p.from !== id && p.to !== id));
        if (selectedNode === id) setSelectedNode(null);
    };

    const deletePipe = (id: string) => {
        setPipes(pipes.filter(p => p.id !== id));
        if (selectedPipe === id) setSelectedPipe(null);
    };

    const updateNodeProp = (nodeId: string, key: string, value: any) => {
        setNodes(nodes.map(n => n.id === nodeId ? { ...n, props: { ...n.props, [key]: value } } : n));
    };

    const updateNodeLabel = (nodeId: string, label: string) => {
        setNodes(nodes.map(n => n.id === nodeId ? { ...n, label } : n));
    };

    const updatePipeProp = (pipeId: string, key: string, value: any) => {
        setPipes(pipes.map(p => {
            if (p.id !== pipeId) return p;
            const updated = { ...p, [key]: value };
            // Auto-recalculate roughness when material or age changes
            if (key === "material" || key === "age") {
                updated.roughness = calcHazenWilliamsC(
                    key === "material" ? value : p.material,
                    key === "age" ? value : p.age
                );
            }
            return updated;
        }));
    };

    const clearAll = () => {
        if (confirm("Clear entire canvas?")) {
            setNodes([]); setPipes([]);
            setLinkStart(null); setSelectedNode(null); setSelectedPipe(null);
        }
    };

    const getNodePos = (id: string) => nodes.find(n => n.id === id) || { x: 0, y: 0 };

    // Topology Summary
    const totalPipeLength = pipes.reduce((a, p) => a + p.length, 0);
    const totalSourceCapacity = nodes.filter(n => n.type === "source").reduce((a, n) => a + (n.props.capacity || 0), 0);
    const totalDemand = nodes.filter(n => n.type === "zone").reduce((a, n) => a + (n.props.dailyDemand || 0), 0);

    const activeNode = selectedNode ? nodes.find(n => n.id === selectedNode) : null;
    const activePipe = selectedPipe ? pipes.find(p => p.id === selectedPipe) : null;

    const showPanel = activeNode || activePipe;

    return (
        <>
            <header className="header">
                <h1 className="header-title">System Builder — Topology Mapper</h1>
                <div className="header-status">
                    <button onClick={clearAll} className="btn btn-danger" style={{ padding: "0.25rem 0.5rem", fontSize: "0.75rem" }}>
                        <Trash2 size={12} /> Clear
                    </button>
                    <button className="btn btn-primary" style={{ padding: "0.25rem 0.5rem", fontSize: "0.75rem" }}>
                        <Save size={12} /> Save Topology
                    </button>
                </div>
            </header>

            <div style={{ height: "calc(100vh - 100px)", display: "flex", gap: "0.75rem", padding: "0 1rem 1rem 1rem" }}>
                {/* ═══ TOOLS SIDEBAR ═══ */}
                <div className="card" style={{ width: "200px", display: "flex", flexDirection: "column", gap: "0.5rem", flexShrink: 0, overflowY: "auto" }}>
                    <div className="card-title" style={{ fontSize: "0.8rem" }}>Tools</div>

                    <button onClick={() => { setMode("select"); setLinkStart(null); }} className={`btn ${mode === "select" ? "btn-primary" : "btn-dark"}`} style={{ display: "flex", justifyContent: "flex-start", gap: "0.4rem", width: "100%", fontSize: "0.78rem", padding: "0.4rem 0.5rem" }}>
                        <MousePointer2 size={14} /> Select & Drag
                    </button>
                    <button onClick={() => { setMode("link"); setLinkStart(null); }} className={`btn ${mode === "link" ? "btn-primary" : "btn-dark"}`} style={{ display: "flex", justifyContent: "flex-start", gap: "0.4rem", width: "100%", fontSize: "0.78rem", padding: "0.4rem 0.5rem" }}>
                        <LinkIcon size={14} /> Draw Pipe
                    </button>

                    <hr style={{ borderColor: "var(--border-color)", margin: "0.25rem 0" }} />
                    <div style={{ fontSize: "0.65rem", color: "var(--text-muted)", fontWeight: 600 }}>ADD NODES:</div>

                    {([
                        { type: "source", label: "Water Source", icon: Droplet },
                        { type: "pump", label: "Pump / Motor", icon: Zap },
                        { type: "tank", label: "Storage Tank", icon: Box },
                        { type: "valve", label: "Valve / PRV", icon: Settings2 },
                        { type: "zone", label: "Demand Zone", icon: Factory },
                        { type: "junction", label: "Junction", icon: GitCommit },
                    ] as { type: NodeType; label: string; icon: any }[]).map(item => (
                        <button key={item.type} onClick={() => { setMode(`add_${item.type}` as any); setLinkStart(null); }}
                            className={`btn ${mode === `add_${item.type}` ? "btn-primary" : "btn-dark"}`}
                            style={{ display: "flex", justifyContent: "flex-start", gap: "0.4rem", width: "100%", fontSize: "0.78rem", padding: "0.4rem 0.5rem", borderLeft: `3px solid ${nodeColor(item.type)}` }}>
                            <item.icon size={14} color={nodeColor(item.type)} /> {item.label}
                        </button>
                    ))}

                    {/* Topology Summary */}
                    <div style={{ marginTop: "auto", padding: "0.6rem", backgroundColor: "var(--bg-primary)", borderRadius: "0.5rem", fontSize: "0.72rem", lineHeight: 1.7 }}>
                        <div style={{ fontWeight: 700, color: "var(--text-primary)", marginBottom: "0.25rem", fontSize: "0.7rem", display: "flex", alignItems: "center", gap: "0.3rem" }}><BarChart3 size={12} /> Topology Summary</div>
                        <div style={{ color: "var(--text-muted)" }}>
                            Nodes: <b style={{ color: "var(--accent-cyan)" }}>{nodes.length}</b> &nbsp;•&nbsp;
                            Pipes: <b style={{ color: "var(--accent-blue)" }}>{pipes.length}</b><br />
                            Total Length: <b style={{ color: "var(--text-primary)" }}>{totalPipeLength.toLocaleString()} m</b><br />
                            Source Capacity: <b style={{ color: "var(--accent-cyan)" }}>{totalSourceCapacity.toLocaleString()} L/min</b><br />
                            Zone Demand: <b style={{ color: "var(--accent-green)" }}>{totalDemand} KLD</b>
                        </div>
                    </div>
                </div>

                {/* ═══ SVG CANVAS ═══ */}
                <div className="card" style={{ flex: 1, padding: 0, overflow: "hidden", position: "relative", cursor: mode === "select" ? "default" : "crosshair" }}>
                    <svg
                        ref={svgRef}
                        style={{ width: "100%", height: "100%", background: "var(--bg-app)" }}
                        onClick={handleSvgClick}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                    >
                        <defs>
                            <pattern id="builderGrid" width="40" height="40" patternUnits="userSpaceOnUse">
                                <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(255,255,255,0.03)" strokeWidth="1" />
                            </pattern>
                        </defs>
                        <rect width="100%" height="100%" fill="url(#builderGrid)" />

                        {/* Pipes */}
                        {pipes.map(pipe => {
                            const from = getNodePos(pipe.from);
                            const to = getNodePos(pipe.to);
                            const isSelected = selectedPipe === pipe.id;
                            const matColor = PIPE_MATERIALS[pipe.material]?.color || "#06B6D4";
                            const mx = (from.x + to.x) / 2;
                            const my = (from.y + to.y) / 2;
                            return (
                                <g key={pipe.id} onClick={(e) => handlePipeClick(e, pipe.id)} style={{ cursor: "pointer" }}>
                                    {/* Hit area (wider invisible line for easier clicking) */}
                                    <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="transparent" strokeWidth="16" />
                                    {/* Glow */}
                                    <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={isSelected ? "#8B5CF6" : matColor} strokeWidth={isSelected ? 8 : 6} opacity={isSelected ? 0.2 : 0.08} />
                                    {/* Main pipe line */}
                                    <line x1={from.x} y1={from.y} x2={to.x} y2={to.y}
                                        stroke={isSelected ? "#8B5CF6" : matColor} strokeWidth={isSelected ? 3 : 2} opacity={isSelected ? 1 : 0.7} />
                                    {/* Label */}
                                    <text x={mx} y={my - 8} textAnchor="middle" fill={isSelected ? "#8B5CF6" : "rgba(148,163,184,0.7)"} fontSize="8" fontWeight="600"
                                        stroke="var(--bg-app)" strokeWidth="3" paintOrder="stroke">
                                        {pipe.material} Ø{pipe.diameter} • {pipe.length}m
                                    </text>
                                </g>
                            );
                        })}

                        {/* Active Linking Line */}
                        {mode === "link" && linkStart && (
                            <line
                                x1={getNodePos(linkStart).x} y1={getNodePos(linkStart).y}
                                x2={mousePos.x} y2={mousePos.y}
                                stroke="#8B5CF6" strokeWidth="3" strokeDasharray="5,5"
                            />
                        )}

                        {/* Nodes */}
                        {nodes.map(node => {
                            const isSelected = selectedNode === node.id;
                            const r = node.type === "source" ? 18 : node.type === "tank" ? 16 : 13;
                            return (
                                <g
                                    key={node.id}
                                    transform={`translate(${node.x}, ${node.y})`}
                                    onPointerDown={(e) => handleNodePointerDown(e, node.id)}
                                    style={{ cursor: mode === "link" ? "crosshair" : "grab", transition: draggingNode === node.id ? "none" : "transform 0.1s" }}
                                >
                                    {/* Outer glow */}
                                    <circle r={r + 8} fill={nodeColor(node.type)} opacity={isSelected ? 0.15 : 0.05} />
                                    {/* Ring */}
                                    <circle r={r} fill="var(--bg-card)" stroke={nodeColor(node.type)}
                                        strokeWidth={isSelected ? 3.5 : linkStart === node.id ? 4 : 2} />
                                    {/* Center icon */}
                                    <foreignObject x={-7} y={-7} width={14} height={14} style={{ pointerEvents: "none" }}>
                                        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: "100%", height: "100%" }}>
                                            <NodeIconSvg type={node.type} size={10} />
                                        </div>
                                    </foreignObject>
                                    {/* Label */}
                                    <text y={r + 14} textAnchor="middle" fill="var(--text-secondary)" fontSize="9.5" fontWeight="600"
                                        stroke="var(--bg-app)" strokeWidth="3" paintOrder="stroke">
                                        {node.label}
                                    </text>
                                    {/* ID badge */}
                                    <text y={r + 24} textAnchor="middle" fill="var(--text-muted)" fontSize="7" fontWeight="500"
                                        stroke="var(--bg-app)" strokeWidth="2" paintOrder="stroke">
                                        {node.id}
                                    </text>

                                    {/* Delete Button */}
                                    {mode === "select" && isSelected && !draggingNode && (
                                        <g onClick={(e) => { e.stopPropagation(); deleteNode(node.id); }} style={{ cursor: "pointer" }} transform={`translate(${r}, ${-r})`}>
                                            <circle r="8" fill="#EF4444" />
                                            <path d="M -3 -3 L 3 3 M 3 -3 L -3 3" stroke="white" strokeWidth="2" />
                                        </g>
                                    )}
                                </g>
                            );
                        })}
                    </svg>

                    {/* Active Mode Banner */}
                    {mode !== "select" && (
                        <div style={{
                            position: "absolute", top: "0.75rem", left: "50%", transform: "translateX(-50%)",
                            padding: "0.4rem 1rem", backgroundColor: "rgba(139, 92, 246, 0.2)", border: "1px solid rgba(139, 92, 246, 0.5)",
                            borderRadius: "2rem", color: "var(--accent-purple)", fontSize: "0.8rem", fontWeight: 700, pointerEvents: "none",
                            display: "flex", gap: "0.5rem", alignItems: "center"
                        }}>
                            {mode === "link" ? <><Link2 size={14} /> Click a node to start pipe, click another to link</> : <><MapPin size={14} /> Click on grid to place {mode.replace("add_", "").toUpperCase()}</>}
                        </div>
                    )}
                </div>

                {/* ═══ PROPERTIES INSPECTOR PANEL ═══ */}
                <div className="card" style={{
                    width: showPanel ? "280px" : "0px",
                    minWidth: showPanel ? "280px" : "0px",
                    overflow: "hidden",
                    transition: "width 0.2s, min-width 0.2s",
                    display: "flex", flexDirection: "column",
                    padding: showPanel ? undefined : "0",
                    flexShrink: 0,
                }}>
                    {activeNode && <NodeInspector node={activeNode} pipes={pipes} nodes={nodes}
                        onUpdateProp={updateNodeProp} onUpdateLabel={updateNodeLabel} onDelete={deleteNode} />}
                    {activePipe && <PipeInspector pipe={activePipe} nodes={nodes}
                        onUpdateProp={updatePipeProp} onDelete={deletePipe} />}
                </div>
            </div>
        </>
    );
}

// ═══════════════════════════════════════════
// NODE INSPECTOR
// ═══════════════════════════════════════════

function NodeInspector({ node, pipes, nodes, onUpdateProp, onUpdateLabel, onDelete }: {
    node: Node; pipes: Pipe[]; nodes: Node[];
    onUpdateProp: (id: string, key: string, val: any) => void;
    onUpdateLabel: (id: string, label: string) => void;
    onDelete: (id: string) => void;
}) {
    const connectedPipes = pipes.filter(p => p.from === node.id || p.to === node.id);

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem", overflowY: "auto", flex: 1 }}>
            {/* Header */}
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <div style={{ width: 28, height: 28, borderRadius: "50%", backgroundColor: nodeColor(node.type), display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <NodeIconSvg type={node.type} size={14} />
                </div>
                <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: "0.85rem" }}>{node.type.toUpperCase()}</div>
                    <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>ID: {node.id}</div>
                </div>
                <button onClick={() => onDelete(node.id)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--accent-red)", padding: "0.2rem" }}>
                    <Trash2 size={14} />
                </button>
            </div>

            {/* Label */}
            <FieldInput label="Label" value={node.label} onChange={v => onUpdateLabel(node.id, v)} />

            <hr style={{ borderColor: "var(--border-color)", margin: "0" }} />
            <div style={{ fontSize: "0.65rem", fontWeight: 700, color: "var(--text-muted)", letterSpacing: "0.05em" }}>PARAMETERS</div>

            {/* Source Properties */}
            {node.type === "source" && (
                <>
                    <FieldSelect label="Source Type" value={node.props.sourceType || "reservoir"}
                        options={["reservoir", "borewell", "river", "desal"]}
                        onChange={v => onUpdateProp(node.id, "sourceType", v)} />
                    <FieldNumber label="Capacity" value={node.props.capacity} unit="L/min"
                        onChange={v => onUpdateProp(node.id, "capacity", v)} />
                    <FieldNumber label="Head Pressure" value={node.props.headPressure} unit="bar" step={0.1}
                        onChange={v => onUpdateProp(node.id, "headPressure", v)} />
                    <FieldNumber label="Water Quality (TDS)" value={node.props.waterQuality} unit="mg/L"
                        onChange={v => onUpdateProp(node.id, "waterQuality", v)} />
                </>
            )}

            {/* Pump Properties */}
            {node.type === "pump" && (
                <>
                    <FieldSelect label="Pump Type" value={node.props.pumpType || "centrifugal"}
                        options={["centrifugal", "submersible", "booster"]}
                        onChange={v => onUpdateProp(node.id, "pumpType", v)} />
                    <FieldNumber label="Rated Power" value={node.props.ratedPower} unit="kW"
                        onChange={v => onUpdateProp(node.id, "ratedPower", v)} />
                    <FieldNumber label="Rated Flow" value={node.props.ratedFlow} unit="L/min"
                        onChange={v => onUpdateProp(node.id, "ratedFlow", v)} />
                    <FieldNumber label="Efficiency" value={node.props.efficiency} unit="%" step={1} min={0} max={100}
                        onChange={v => onUpdateProp(node.id, "efficiency", v)} />
                    <FieldNumber label="Motor Temp" value={node.props.motorTemp} unit="°C" step={0.5}
                        onChange={v => onUpdateProp(node.id, "motorTemp", v)} />
                    <FieldNumber label="RUL (Remaining Life)" value={node.props.remainingLife} unit="days"
                        onChange={v => onUpdateProp(node.id, "remainingLife", v)} />
                </>
            )}

            {/* Junction Properties */}
            {node.type === "junction" && (
                <>
                    <FieldNumber label="Elevation" value={node.props.elevation} unit="m" step={0.5}
                        onChange={v => onUpdateProp(node.id, "elevation", v)} />
                    <FieldNumber label="Base Demand" value={node.props.demandBase} unit="L/min"
                        onChange={v => onUpdateProp(node.id, "demandBase", v)} />
                </>
            )}

            {/* Zone Properties */}
            {node.type === "zone" && (
                <>
                    <FieldNumber label="Population" value={node.props.population} unit="households"
                        onChange={v => onUpdateProp(node.id, "population", v)} />
                    <FieldNumber label="Daily Demand" value={node.props.dailyDemand} unit="KLD"
                        onChange={v => onUpdateProp(node.id, "dailyDemand", v)} />
                    <FieldNumber label="Min Pressure (IS 10500)" value={node.props.minPressure} unit="bar" step={0.1}
                        onChange={v => onUpdateProp(node.id, "minPressure", v)} />
                    <FieldSelect label="Priority" value={node.props.priority || "normal"}
                        options={["normal", "high", "critical"]}
                        onChange={v => onUpdateProp(node.id, "priority", v)} />
                </>
            )}

            {/* Tank Properties */}
            {node.type === "tank" && (
                <>
                    <FieldNumber label="Tank Capacity" value={node.props.tankCapacity} unit="KL"
                        onChange={v => onUpdateProp(node.id, "tankCapacity", v)} />
                    <FieldNumber label="Current Level" value={node.props.currentLevel} unit="%" min={0} max={100}
                        onChange={v => onUpdateProp(node.id, "currentLevel", v)} />
                </>
            )}

            {/* Valve Properties */}
            {node.type === "valve" && (
                <>
                    <FieldSelect label="Valve Type" value={node.props.valveType || "gate"}
                        options={["gate", "butterfly", "check", "PRV"]}
                        onChange={v => onUpdateProp(node.id, "valveType", v)} />
                    <FieldSelect label="State" value={node.props.valveState || "open"}
                        options={["open", "closed", "throttled"]}
                        onChange={v => onUpdateProp(node.id, "valveState", v)} />
                    <FieldNumber label="Setting" value={node.props.setting} unit={node.props.valveType === "PRV" ? "bar" : "%"} min={0} max={100}
                        onChange={v => onUpdateProp(node.id, "setting", v)} />
                </>
            )}

            {/* Connected Pipes Summary */}
            <hr style={{ borderColor: "var(--border-color)", margin: "0" }} />
            <div style={{ fontSize: "0.65rem", fontWeight: 700, color: "var(--text-muted)", letterSpacing: "0.05em" }}>CONNECTIONS ({connectedPipes.length})</div>
            {connectedPipes.length > 0 ? (
                <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                    {connectedPipes.map(p => {
                        const otherNodeId = p.from === node.id ? p.to : p.from;
                        const otherNode = nodes.find(n => n.id === otherNodeId);
                        const dir = p.from === node.id ? "→" : "←";
                        return (
                            <div key={p.id} style={{ padding: "0.3rem 0.5rem", backgroundColor: "var(--bg-primary)", borderRadius: "0.3rem", fontSize: "0.72rem" }}>
                                <span style={{ color: "var(--text-muted)" }}>{dir}</span>{" "}
                                <span style={{ fontWeight: 600, color: "var(--text-primary)" }}>{otherNode?.label || otherNodeId}</span>
                                <span style={{ color: "var(--text-muted)", marginLeft: "0.3rem" }}>• {p.material} Ø{p.diameter} • {p.length}m</span>
                            </div>
                        );
                    })}
                </div>
            ) : (
                <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>No pipes connected.</div>
            )}

            {/* QR Code Tag */}
            <hr style={{ borderColor: "var(--border-color)", margin: "0" }} />
            <button onClick={() => {
                const data = `NeerAI Node|ID:${node.id}|Type:${node.type}|Label:${node.label}|${JSON.stringify(node.props)}`;
                const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(data)}`;
                const win = window.open("", "_blank", "width=300,height=350");
                if (win) { win.document.write(`<html><body style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;margin:0;background:#0B1120;color:white;font-family:Inter,sans-serif"><img src="${qrUrl}" style="border-radius:8px;margin-bottom:12px" /><div style="font-weight:700;font-size:14px">${node.label}</div><div style="font-size:11px;color:#9CA3AF">${node.id} / ${node.type.toUpperCase()}</div><div style="font-size:10px;color:#6B7280;margin-top:4px">Scan for live sensor data</div></body></html>`); }
            }} className="btn btn-dark" style={{ fontSize: "0.72rem", gap: "0.3rem" }}>
                <QrCode size={14} /> Generate QR Tag
            </button>
        </div>
    );
}

// ═══════════════════════════════════════════
// PIPE INSPECTOR
// ═══════════════════════════════════════════

function PipeInspector({ pipe, nodes, onUpdateProp, onDelete }: {
    pipe: Pipe; nodes: Node[];
    onUpdateProp: (id: string, key: string, val: any) => void;
    onDelete: (id: string) => void;
}) {
    const fromNode = nodes.find(n => n.id === pipe.from);
    const toNode = nodes.find(n => n.id === pipe.to);
    const matInfo = PIPE_MATERIALS[pipe.material];

    // Compute algorithm values
    const estFlow = fromNode?.props.capacity || fromNode?.props.ratedFlow || 1000;
    const velocity = calcFlowVelocity(estFlow, pipe.diameter);
    const headLoss = calcHeadLoss(pipe.roughness, estFlow, pipe.diameter, pipe.length);
    const waveSpeed = matInfo?.waveSpeed || 400;

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem", overflowY: "auto", flex: 1 }}>
            {/* Header */}
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <div style={{ width: 28, height: 28, borderRadius: "0.3rem", backgroundColor: matInfo?.color || "#06B6D4", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <Ruler size={14} color="white" />
                </div>
                <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: "0.85rem" }}>PIPE</div>
                    <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>{fromNode?.label || pipe.from} → {toNode?.label || pipe.to}</div>
                </div>
                <button onClick={() => onDelete(pipe.id)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--accent-red)", padding: "0.2rem" }}>
                    <Trash2 size={14} />
                </button>
            </div>

            <hr style={{ borderColor: "var(--border-color)", margin: "0" }} />
            <div style={{ fontSize: "0.65rem", fontWeight: 700, color: "var(--text-muted)", letterSpacing: "0.05em" }}>PHYSICAL PROPERTIES</div>

            <FieldSelect label="Material" value={pipe.material}
                options={Object.keys(PIPE_MATERIALS)}
                optionLabels={Object.values(PIPE_MATERIALS).map(m => m.label)}
                onChange={v => onUpdateProp(pipe.id, "material", v)} />

            <FieldSelect label="Diameter" value={String(pipe.diameter)}
                options={PIPE_DIAMETERS.map(String)}
                optionLabels={PIPE_DIAMETERS.map(d => `${d} mm`)}
                onChange={v => onUpdateProp(pipe.id, "diameter", parseInt(v))} />

            <FieldNumber label="Length" value={pipe.length} unit="m" min={1}
                onChange={v => onUpdateProp(pipe.id, "length", v)} />

            <FieldNumber label="Installation Age" value={pipe.age} unit="years" min={0}
                onChange={v => onUpdateProp(pipe.id, "age", v)} />

            <hr style={{ borderColor: "var(--border-color)", margin: "0" }} />
            <div style={{ fontSize: "0.65rem", fontWeight: 700, color: "var(--text-muted)", letterSpacing: "0.05em" }}>ALGORITHM VALUES (Auto)</div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.4rem" }}>
                <ComputedBox label="Hazen-Williams C" value={`${pipe.roughness}`} color="var(--accent-cyan)" />
                <ComputedBox label="NPW Wave Speed" value={`${waveSpeed} m/s`} color="var(--accent-blue)" />
                <ComputedBox label="Flow Velocity" value={`${velocity.toFixed(2)} m/s`}
                    color={velocity > 3.0 ? "var(--accent-red)" : velocity > 2.0 ? "var(--accent-yellow)" : "var(--accent-green)"}
                    warn={velocity > 3.0 ? "⚠ Too high" : velocity > 2.0 ? "⚠ High" : undefined} />
                <ComputedBox label="Head Loss" value={`${headLoss.toFixed(2)} m`}
                    color={headLoss > 10 ? "var(--accent-red)" : "var(--accent-green)"} />
                <ComputedBox label="Max Pressure" value={`${matInfo?.maxPressure || 0} bar`} color="var(--text-primary)" />
                <ComputedBox label="Failure Risk" value={pipe.age > 30 ? "HIGH" : pipe.age > 15 ? "MEDIUM" : "LOW"}
                    color={pipe.age > 30 ? "var(--accent-red)" : pipe.age > 15 ? "var(--accent-yellow)" : "var(--accent-green)"} />
            </div>

            {/* QR Code Tag */}
            <hr style={{ borderColor: "var(--border-color)", margin: "0" }} />
            <button onClick={() => {
                const data = `NeerAI Pipe|ID:${pipe.id}|Mat:${pipe.material}|Dia:${pipe.diameter}mm|Len:${pipe.length}m|Age:${pipe.age}yrs|C:${pipe.roughness}`;
                const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(data)}`;
                const win = window.open("", "_blank", "width=300,height=350");
                if (win) { win.document.write(`<html><body style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;margin:0;background:#0B1120;color:white;font-family:Inter,sans-serif"><img src="${qrUrl}" style="border-radius:8px;margin-bottom:12px" /><div style="font-weight:700;font-size:14px">${fromNode?.label} to ${toNode?.label}</div><div style="font-size:11px;color:#9CA3AF">${pipe.material} / ${pipe.diameter}mm / ${pipe.length}m</div><div style="font-size:10px;color:#6B7280;margin-top:4px">Scan for live sensor data</div></body></html>`); }
            }} className="btn btn-dark" style={{ fontSize: "0.72rem", gap: "0.3rem" }}>
                <QrCode size={14} /> Generate QR Tag
            </button>
        </div>
    );
}

// ═══════════════════════════════════════════
// UI COMPONENTS
// ═══════════════════════════════════════════

function FieldInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
    return (
        <div>
            <div style={{ fontSize: "0.65rem", color: "var(--text-muted)", fontWeight: 600, marginBottom: "0.15rem" }}>{label}</div>
            <input value={value} onChange={e => onChange(e.target.value)}
                style={{
                    width: "100%", padding: "0.35rem 0.5rem", borderRadius: "0.35rem",
                    border: "1px solid var(--border-color)", backgroundColor: "var(--bg-primary)",
                    color: "var(--text-primary)", fontSize: "0.8rem", outline: "none",
                }}
            />
        </div>
    );
}

function FieldNumber({ label, value, unit, step = 1, min, max, onChange }: {
    label: string; value?: number; unit: string; step?: number; min?: number; max?: number;
    onChange: (v: number) => void;
}) {
    return (
        <div>
            <div style={{ fontSize: "0.65rem", color: "var(--text-muted)", fontWeight: 600, marginBottom: "0.15rem" }}>{label}</div>
            <div style={{ display: "flex", gap: "0.3rem", alignItems: "center" }}>
                <input type="number" value={value ?? ""} step={step} min={min} max={max}
                    onChange={e => onChange(parseFloat(e.target.value) || 0)}
                    style={{
                        flex: 1, padding: "0.35rem 0.5rem", borderRadius: "0.35rem",
                        border: "1px solid var(--border-color)", backgroundColor: "var(--bg-primary)",
                        color: "var(--text-primary)", fontSize: "0.8rem", outline: "none",
                    }}
                />
                <span style={{ fontSize: "0.7rem", color: "var(--text-muted)", whiteSpace: "nowrap" }}>{unit}</span>
            </div>
        </div>
    );
}

function FieldSelect({ label, value, options, optionLabels, onChange }: {
    label: string; value: string; options: string[]; optionLabels?: string[];
    onChange: (v: string) => void;
}) {
    return (
        <div>
            <div style={{ fontSize: "0.65rem", color: "var(--text-muted)", fontWeight: 600, marginBottom: "0.15rem" }}>{label}</div>
            <select value={value} onChange={e => onChange(e.target.value)}
                style={{
                    width: "100%", padding: "0.35rem 0.5rem", borderRadius: "0.35rem",
                    border: "1px solid var(--border-color)", backgroundColor: "var(--bg-primary)",
                    color: "var(--text-primary)", fontSize: "0.8rem", outline: "none",
                    cursor: "pointer",
                }}
            >
                {options.map((opt, i) => (
                    <option key={opt} value={opt}>{optionLabels ? optionLabels[i] : opt}</option>
                ))}
            </select>
        </div>
    );
}

function ComputedBox({ label, value, color, warn }: { label: string; value: string; color: string; warn?: string }) {
    return (
        <div style={{ padding: "0.4rem", backgroundColor: "var(--bg-primary)", borderRadius: "0.35rem" }}>
            <div style={{ fontSize: "0.6rem", color: "var(--text-muted)", fontWeight: 600, marginBottom: "0.1rem" }}>{label}</div>
            <div style={{ fontSize: "0.85rem", fontWeight: 700, color }}>{value}</div>
            {warn && <div style={{ fontSize: "0.6rem", color: "var(--accent-yellow)", fontWeight: 600 }}>{warn}</div>}
        </div>
    );
}
