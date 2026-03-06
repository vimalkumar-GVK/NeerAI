"use client";

import { useState, useEffect } from "react";
import {
    ShieldAlert, AlertTriangle, Phone, Radio, Users, Droplet,
    MapPin, Clock, CheckCircle2, XCircle, Bell, Siren,
    FileText, MessageSquare, ChevronRight, Activity
} from "lucide-react";

type SOSLevel = "none" | "level1" | "level2" | "level3";

interface SOSAction {
    id: string;
    action: string;
    responsible: string;
    contact?: string;
    status: "pending" | "active" | "done";
    eta?: string;
    time?: string;
}

const SOS_PROTOCOLS: Record<string, { level: SOSLevel; title: string; actions: Omit<SOSAction, "id" | "status">[]; color: string }> = {
    contamination: {
        level: "level3", title: "Water Contamination Emergency", color: "#EF4444",
        actions: [
            { action: "STOP all pumps in affected zone", responsible: "Control Room Operator", eta: "Immediate" },
            { action: "Close isolation valves V2, V3", responsible: "Field Crew Alpha", contact: "+91 98765 43210", eta: "< 2 min" },
            { action: "Issue public 'Do Not Drink' advisory", responsible: "Communications Officer", eta: "< 5 min" },
            { action: "Notify TWAD Board Emergency Line", responsible: "Shift Supervisor", contact: "1800-425-1155", eta: "< 5 min" },
            { action: "Activate backup water supply from Reservoir R2", responsible: "Pump Station B", eta: "10-15 min" },
            { action: "Deploy water tankers to affected zones", responsible: "Logistics Dept", contact: "ext. 302", eta: "30-45 min" },
            { action: "Collect samples for lab verification", responsible: "Quality Control Team", eta: "15-20 min" },
            { action: "Generate incident report via NeerLLM", responsible: "NeerAI System", eta: "Auto" },
        ],
    },
    pipeBurst: {
        level: "level2", title: "Major Pipe Burst", color: "#F59E0B",
        actions: [
            { action: "Isolate burst segment (close upstream/downstream valves)", responsible: "Field Crew Alpha", eta: "< 5 min" },
            { action: "Reduce pump pressure to 60%", responsible: "Control Room", eta: "Immediate" },
            { action: "Reroute water via bypass pipeline", responsible: "Network Engineer", eta: "5-10 min" },
            { action: "Dispatch repair crew with DI clamp kit", responsible: "Maintenance Team", contact: "ext. 204", eta: "30-60 min" },
            { action: "Notify hospitals and schools in affected area", responsible: "Communications", eta: "< 10 min" },
            { action: "Monitor pressure at downstream critical nodes", responsible: "NeerAI System", eta: "Continuous" },
        ],
    },
    pumpFailure: {
        level: "level1", title: "Pump Station Failure", color: "#6366F1",
        actions: [
            { action: "Switch to standby pump", responsible: "Control Room", eta: "Immediate" },
            { action: "Assess motor damage", responsible: "Electrical Team", contact: "ext. 207", eta: "15 min" },
            { action: "Adjust distribution valves for reduced capacity", responsible: "Network Engineer", eta: "5-10 min" },
            { action: "Order replacement parts", responsible: "Procurement", eta: "24 hr" },
        ],
    },
};

export default function EmergencyPage() {
    const [activeScenario, setActiveScenario] = useState<string>("contamination");
    const [actions, setActions] = useState<SOSAction[]>([]);
    const [sosActive, setSosActive] = useState(false);
    const [elapsed, setElapsed] = useState(0);

    useEffect(() => {
        const protocol = SOS_PROTOCOLS[activeScenario];
        setActions(protocol.actions.map((a, i) => ({ ...a, id: `a${i}`, status: "pending" })));
        setSosActive(false);
        setElapsed(0);
    }, [activeScenario]);

    useEffect(() => {
        if (!sosActive) return;
        const timer = setInterval(() => setElapsed(e => e + 1), 1000);
        return () => clearInterval(timer);
    }, [sosActive]);

    const activateProtocol = () => {
        setSosActive(true);
        // Auto-advance first action
        setActions(prev => prev.map((a, i) => i === 0 ? { ...a, status: "active", time: new Date().toLocaleTimeString() } : a));
    };

    const advanceAction = (id: string) => {
        setActions(prev => {
            const updated = prev.map(a => a.id === id ? { ...a, status: "done" as const, time: new Date().toLocaleTimeString() } : a);
            const nextPending = updated.find(a => a.status === "pending");
            if (nextPending) {
                return updated.map(a => a.id === nextPending.id ? { ...a, status: "active" as const, time: new Date().toLocaleTimeString() } : a);
            }
            return updated;
        });
    };

    const protocol = SOS_PROTOCOLS[activeScenario];
    const completedCount = actions.filter(a => a.status === "done").length;
    const progress = actions.length > 0 ? (completedCount / actions.length) * 100 : 0;

    return (
        <>
            <header className="header">
                <h1 className="header-title">Emergency SOS — Response Protocol</h1>
                <div className="header-status">
                    {sosActive && (
                        <div className="status-badge critical">
                            <Siren size={14} /> ACTIVE — {Math.floor(elapsed / 60)}:{(elapsed % 60).toString().padStart(2, "0")}
                        </div>
                    )}
                    <div className={`status-badge ${sosActive ? "critical" : "normal"}`}>
                        <ShieldAlert size={14} /> {sosActive ? "EMERGENCY MODE" : "STANDBY"}
                    </div>
                </div>
            </header>

            <div className="page-grid">
                {/* Scenario Selector */}
                <div className="span-12" style={{ display: "flex", gap: "0.5rem" }}>
                    {Object.entries(SOS_PROTOCOLS).map(([key, val]) => (
                        <button key={key} onClick={() => setActiveScenario(key)}
                            className={`btn ${activeScenario === key ? "btn-primary" : "btn-dark"}`}
                            style={{ flex: 1, borderLeft: `4px solid ${val.color}` }}>
                            <ShieldAlert size={16} /> {val.title}
                        </button>
                    ))}
                </div>

                {/* Activation Panel */}
                <div className="card span-12" style={{
                    background: sosActive
                        ? `linear-gradient(135deg, ${protocol.color}10, ${protocol.color}05)`
                        : "linear-gradient(135deg, rgba(55,65,81,0.3), rgba(55,65,81,0.1))",
                    borderColor: sosActive ? `${protocol.color}40` : undefined,
                }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <div>
                            <div style={{ fontSize: "1.1rem", fontWeight: 800, color: sosActive ? protocol.color : "var(--text-primary)", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                                <Siren size={20} /> {protocol.title}
                            </div>
                            <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: "0.25rem" }}>
                                {protocol.actions.length} response actions • Priority Level: {protocol.level.toUpperCase()}
                            </div>
                        </div>
                        {!sosActive ? (
                            <button onClick={activateProtocol} className="btn btn-danger" style={{ width: "auto", padding: "0.6rem 1.5rem", fontSize: "0.9rem", animation: "pulse 2s infinite" }}>
                                <Siren size={18} /> ACTIVATE PROTOCOL
                            </button>
                        ) : (
                            <div style={{ textAlign: "right" }}>
                                <div style={{ fontSize: "1.5rem", fontWeight: 800, color: protocol.color }}>{completedCount}/{actions.length}</div>
                                <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>Actions Complete</div>
                            </div>
                        )}
                    </div>

                    {/* Progress Bar */}
                    {sosActive && (
                        <div style={{ marginTop: "0.75rem", height: 6, backgroundColor: "var(--bg-primary)", borderRadius: 3, overflow: "hidden" }}>
                            <div style={{ width: `${progress}%`, height: "100%", borderRadius: 3, backgroundColor: protocol.color, transition: "width 0.5s ease" }} />
                        </div>
                    )}
                </div>

                {/* Action Checklist */}
                <div className="card span-8">
                    <div className="card-title"><CheckCircle2 size={14} /> Response Actions Checklist</div>
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                        {actions.map((action, i) => (
                            <div key={action.id} style={{
                                display: "flex", gap: "0.75rem", padding: "0.75rem", borderRadius: "0.5rem",
                                backgroundColor: action.status === "active" ? `${protocol.color}10` : "var(--bg-primary)",
                                border: `1px solid ${action.status === "active" ? `${protocol.color}30` : "transparent"}`,
                                opacity: action.status === "pending" && sosActive ? 0.5 : 1,
                                transition: "all 0.3s ease",
                            }}>
                                <div style={{
                                    width: 28, height: 28, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
                                    backgroundColor: action.status === "done" ? "var(--accent-green)" : action.status === "active" ? protocol.color : "var(--bg-card)",
                                    color: action.status !== "pending" ? "white" : "var(--text-muted)", fontSize: "0.75rem", fontWeight: 700,
                                }}>
                                    {action.status === "done" ? <CheckCircle2 size={14} /> : i + 1}
                                </div>
                                <div style={{ flex: 1 }}>
                                    <div style={{ fontSize: "0.82rem", fontWeight: 600 }}>{action.action}</div>
                                    <div style={{ display: "flex", gap: "0.75rem", marginTop: "0.2rem", fontSize: "0.72rem", color: "var(--text-muted)" }}>
                                        <span><Users size={10} /> {action.responsible}</span>
                                        {action.eta && <span><Clock size={10} /> {action.eta}</span>}
                                        {action.time && <span style={{ color: "var(--accent-green)" }}>@ {action.time}</span>}
                                    </div>
                                    {action.contact && (
                                        <div style={{ display: "flex", alignItems: "center", gap: "0.3rem", marginTop: "0.2rem", fontSize: "0.72rem", color: "var(--accent-yellow)", fontWeight: 600 }}>
                                            <Phone size={10} /> {action.contact}
                                        </div>
                                    )}
                                </div>
                                {action.status === "active" && sosActive && (
                                    <button onClick={() => advanceAction(action.id)}
                                        style={{
                                            background: "var(--accent-green)", color: "white", border: "none", borderRadius: "0.35rem",
                                            padding: "0.3rem 0.6rem", fontSize: "0.72rem", fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap",
                                        }}>
                                        Mark Done
                                    </button>
                                )}
                            </div>
                        ))}
                    </div>
                </div>

                {/* Emergency Contacts & Auto-Alerts */}
                <div className="card span-4" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                    <div>
                        <div className="card-title"><Phone size={14} /> Emergency Contacts</div>
                        {[
                            { name: "TWAD Emergency", number: "1800-425-1155", type: "Helpline" },
                            { name: "District Engineer", number: "+91 98765 43210", type: "Direct" },
                            { name: "Fire & Rescue", number: "101", type: "Emergency" },
                            { name: "Municipal Commissioner", number: "+91 98765 11111", type: "Escalation" },
                            { name: "Hospital (Apollo)", number: "+91 44 2829 3333", type: "Critical Facility" },
                        ].map((c, i) => (
                            <div key={i} style={{
                                display: "flex", justifyContent: "space-between", alignItems: "center",
                                padding: "0.5rem 0", borderBottom: "1px solid var(--border-color)",
                                fontSize: "0.8rem",
                            }}>
                                <div>
                                    <div style={{ fontWeight: 600 }}>{c.name}</div>
                                    <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>{c.type}</div>
                                </div>
                                <div style={{ color: "var(--accent-cyan)", fontWeight: 600, fontSize: "0.78rem" }}>{c.number}</div>
                            </div>
                        ))}
                    </div>

                    <div>
                        <div className="card-title"><Bell size={14} /> Auto-Generated Alerts</div>
                        <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                            {[
                                { channel: "SMS to Field Crew", status: sosActive ? "Sent" : "Ready", icon: MessageSquare },
                                { channel: "WhatsApp Group Alert", status: sosActive ? "Sent" : "Ready", icon: Phone },
                                { channel: "Public Advisory (Web)", status: sosActive ? "Published" : "Draft", icon: Radio },
                                { channel: "NeerLLM Incident Report", status: sosActive ? "Generating..." : "Standby", icon: FileText },
                            ].map((alert, i) => (
                                <div key={i} style={{
                                    display: "flex", alignItems: "center", gap: "0.5rem",
                                    padding: "0.5rem", backgroundColor: "var(--bg-primary)", borderRadius: "0.35rem", fontSize: "0.78rem",
                                }}>
                                    <alert.icon size={14} color="var(--text-muted)" />
                                    <span style={{ flex: 1 }}>{alert.channel}</span>
                                    <span style={{
                                        fontSize: "0.65rem", fontWeight: 700, padding: "0.1rem 0.35rem", borderRadius: "0.2rem",
                                        backgroundColor: alert.status === "Sent" || alert.status === "Published" ? "rgba(16,185,129,0.15)" : "rgba(99,102,241,0.1)",
                                        color: alert.status === "Sent" || alert.status === "Published" ? "var(--accent-green)" : "var(--accent-indigo)",
                                    }}>{alert.status}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
}
