"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
    Droplet, LayoutDashboard, Activity, Zap, BrainCircuit,
    Settings, Leaf, FlaskConical, Waves, Box, Cloud, Wrench,
    HeartPulse, ShieldAlert, SlidersHorizontal, History
} from "lucide-react";

export default function Sidebar() {
    const pathname = usePathname();

    const navItems = [
        { name: "Command Center", path: "/", icon: LayoutDashboard },
        { name: "IoT Cloud Live", path: "/thingspeak", icon: Cloud },
        { name: "Digital Twin", path: "/digital-twin", icon: Box },
        { name: "System Builder", path: "/system-builder", icon: Wrench },
        { name: "Leak Detection", path: "/leak-detection", icon: Activity },
        { name: "Predictive Maint.", path: "/predictive", icon: HeartPulse },
        { name: "Water Quality", path: "/water-quality", icon: FlaskConical },
        { name: "Energy Nexus", path: "/energy-nexus", icon: Zap },
        { name: "What-If Simulator", path: "/what-if", icon: SlidersHorizontal },
        { name: "Emergency SOS", path: "/emergency", icon: ShieldAlert },
        { name: "Anomaly Replay", path: "/replay", icon: History },
        { name: "Irrigation", path: "/irrigation", icon: Waves },
        { name: "NeerLLM Chat", path: "/ai", icon: BrainCircuit },
        { name: "SDG Impact", path: "/sustainability", icon: Leaf },
    ];

    return (
        <aside className="sidebar">
            <div className="logo">
                <Droplet size={28} />
                <div>
                    <div>NeerAI</div>
                    <div style={{ fontSize: '0.65rem', color: '#64748B', fontWeight: 500, marginTop: '-2px' }}>Water Intelligence Platform</div>
                </div>
            </div>

            <nav className="nav-links">
                {navItems.map((item) => {
                    const isActive = pathname === item.path;
                    return (
                        <Link
                            key={item.path}
                            href={item.path}
                            className={`nav-link ${isActive ? 'active' : ''}`}
                        >
                            <item.icon size={18} /> {item.name}
                        </Link>
                    );
                })}
            </nav>

            <div className="sidebar-footer">
                <div className="sidebar-footer-row">
                    <div className="status-dot green"></div>
                    ThingSpeak Cloud Sync
                </div>
                <div className="sidebar-footer-row">
                    <div className="status-dot green"></div>
                    NeerLLM
                </div>
                <div style={{ fontSize: '0.7rem', marginTop: '0.25rem', opacity: 0.7 }}>v3.0 • Bun + Elysia.js</div>
            </div>
        </aside>
    );
}
