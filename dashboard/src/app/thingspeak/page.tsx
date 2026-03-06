"use client";

import { useEffect, useState } from "react";
import { Cloud, Wifi, WifiOff, Activity, Database, Clock, RefreshCw } from "lucide-react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

interface ChannelInfo { id: number; name: string; description: string; updated_at: string; }
interface Feed { created_at: string; entry_id: number; field1: string; field2: string; field3: string; field4: string; field5: string; field6: string; field7: string; field8: string; }

export default function ThingSpeakPage() {
    const [channel, setChannel] = useState<ChannelInfo | null>(null);
    const [history, setHistory] = useState<Feed[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [lastSync, setLastSync] = useState<Date | null>(null);

    const fetchData = async () => {
        setLoading(true);
        try {
            const [chanRes, histRes] = await Promise.all([
                fetch("http://localhost:3001/api/cloud/channel"),
                fetch("http://localhost:3001/api/cloud/history?count=30")
            ]);
            const chanData = await chanRes.json();
            const histData = await histRes.json();

            if (chanData.error || histData.error) {
                const e = chanData.error || histData.error;
                setError(typeof e === "string" ? e : e.message || JSON.stringify(e));
            } else {
                setChannel(chanData);
                setHistory(histData.feeds || []);
                setError(null);
                setLastSync(new Date());
            }
        } catch (err: any) {
            setError(err.message || "Failed to connect to backend proxy. Ensure backend is running.");
        }
        setLoading(false);
    };

    useEffect(() => {
        fetchData();
        const interval = setInterval(fetchData, 15000); // Poll every 15s
        return () => clearInterval(interval);
    }, []);

    const latest = history.length > 0 ? history[history.length - 1] : null;

    // Format chart data
    const chartData = history.map(f => ({
        time: new Date(f.created_at).toLocaleTimeString("en-US", { hour12: false, hour: "2-digit", minute: "2-digit" }),
        flow: parseFloat(f.field1 || "0"),
        pressure: parseFloat(f.field2 || "0"),
        voltage: parseFloat(f.field3 || "0"),
        current: parseFloat(f.field4 || "0"),
        temp: parseFloat(f.field5 || "0"),
        pumpLoad: parseFloat(f.field6 || "0"),
    }));

    return (
        <>
            <header className="header">
                <h1 className="header-title">ThingSpeak IoT Cloud Live Data</h1>
                <div className="header-status">
                    <button onClick={fetchData} className="btn btn-dark" style={{ padding: "0.25rem 0.75rem", fontSize: "0.75rem", width: "auto" }} disabled={loading}>
                        <RefreshCw size={12} className={loading ? "spin" : ""} /> Sync Now
                    </button>
                    <div className={`status-badge ${error ? "critical" : "normal"}`}>
                        {error ? <WifiOff size={14} /> : <Cloud size={14} />}
                        {error ? "Cloud Disconnected" : "Synced via Backend Proxy"}
                    </div>
                </div>
            </header>

            <div className="page-grid">
                {/* Channel Info */}
                <div className="card span-12" style={{ background: "linear-gradient(135deg, rgba(59,130,246,0.06), rgba(139,92,246,0.06))", borderColor: "rgba(59,130,246,0.15)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div>
                        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.25rem" }}>
                            <Database size={20} color="var(--accent-blue)" />
                            <h2 style={{ fontSize: "1.2rem", fontWeight: 700 }}>{channel?.name || "NeerAI Sensor Cloud"}</h2>
                        </div>
                        <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                            Channel ID: <span style={{ fontFamily: "monospace", color: "var(--text-primary)", fontWeight: 600 }}>{channel?.id || "Loading..."}</span> • {channel?.description || "Municipal Water Telemetry"}
                        </div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                        <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", fontWeight: 600, marginBottom: "0.2rem" }}>LAST SYNC CLOCK</div>
                        <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontSize: "0.9rem", fontWeight: 600, color: "var(--accent-cyan)" }}>
                            <Clock size={14} /> {lastSync ? lastSync.toLocaleTimeString("en-US", { hour12: true }) : "--:--:--"}
                        </div>
                    </div>
                </div>

                {/* Latest Entry Values */}
                <div className="span-12" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "1rem" }}>
                    {[
                        { label: "Flow Rate (Field 1)", val: latest?.field1, unit: "L/min", color: "var(--accent-cyan)" },
                        { label: "Pressure (Field 2)", val: latest?.field2, unit: "bar", color: "var(--accent-blue)" },
                        { label: "Voltage (Field 3)", val: latest?.field3, unit: "V", color: "var(--accent-yellow)" },
                        { label: "Current (Field 4)", val: latest?.field4, unit: "A", color: "var(--accent-yellow)" },
                        { label: "Motor Temp (Field 5)", val: latest?.field5, unit: "°C", color: "var(--accent-red)" },
                        { label: "Pump Load (Field 6)", val: latest?.field6, unit: "kW", color: "var(--accent-purple)" },
                        { label: "Sys Status (Field 7)", val: latest?.field7, unit: "code", color: "var(--text-primary)" },
                        { label: "Water Saved (Field 8)", val: latest?.field8, unit: "Liters", color: "var(--accent-green)" },
                    ].map((item, i) => (
                        <div className="card" key={i} style={{ textAlign: "center" }}>
                            <div style={{ fontSize: "0.65rem", color: "var(--text-muted)", fontWeight: 600, letterSpacing: "0.05em", marginBottom: "0.4rem", textTransform: "uppercase" }}>
                                {item.label}
                            </div>
                            <div style={{ fontSize: "1.6rem", fontWeight: 700, color: item.color }}>
                                {item.val ? parseFloat(item.val).toFixed(item.unit === "code" ? 0 : 1) : "—"}
                                <span style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginLeft: "0.25rem" }}>{item.unit}</span>
                            </div>
                        </div>
                    ))}
                </div>

                {/* Chart View */}
                <div className="card span-12" style={{ height: 400, display: "flex", flexDirection: "column" }}>
                    <div className="card-title"><Activity size={16} /> Historical Telemetry (Last 30 Entries)</div>

                    {error ? (
                        <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", color: "var(--text-muted)" }}>
                            <WifiOff size={48} style={{ opacity: 0.3, marginBottom: "1rem" }} />
                            <div style={{ marginBottom: "0.5rem" }}>{error}</div>
                            <div style={{ fontSize: "0.8rem", textAlign: "center", maxWidth: 400 }}>
                                To enable ThingSpeak sync, add <code>THINGSPEAK_WRITE_KEY</code> and <code>THINGSPEAK_CHANNEL_ID</code> to your <code>backend/.env</code> file and restart the backend.
                            </div>
                        </div>
                    ) : (
                        <div style={{ flex: 1, minHeight: 0, marginTop: "1rem" }}>
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={chartData} margin={{ top: 5, right: 30, left: 0, bottom: 0 }}>
                                    <defs>
                                        <linearGradient id="gFlow" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#06B6D4" stopOpacity={0.3} />
                                            <stop offset="95%" stopColor="#06B6D4" stopOpacity={0} />
                                        </linearGradient>
                                        <linearGradient id="gPressure" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.3} />
                                            <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#374151" />
                                    <XAxis dataKey="time" tick={{ fontSize: 11, fill: "#6B7280" }} minTickGap={30} />
                                    <YAxis yAxisId="left" tick={{ fontSize: 11, fill: "#6B7280" }} axisLine={false} tickLine={false} orientation="left" />
                                    <YAxis yAxisId="right" tick={{ fontSize: 11, fill: "#6B7280" }} axisLine={false} tickLine={false} orientation="right" domain={[0, 10]} />
                                    <Tooltip contentStyle={{ backgroundColor: "#1F2937", border: "1px solid #374151", borderRadius: 8, color: "#F9FAFB" }} />
                                    <Area yAxisId="left" type="monotone" dataKey="flow" stroke="#06B6D4" strokeWidth={2} fill="url(#gFlow)" name="Total Flow (L/min)" isAnimationActive={false} />
                                    <Area yAxisId="right" type="monotone" dataKey="pressure" stroke="#3B82F6" strokeWidth={2} fill="url(#gPressure)" name="Avg Pressure (bar)" isAnimationActive={false} />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    )}
                </div>
            </div>
            <style dangerouslySetInnerHTML={{ __html: `.spin { animation: spin 1s linear infinite; } @keyframes spin { 100% { transform: rotate(360deg); } }` }} />
        </>
    );
}
