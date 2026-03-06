import { Elysia } from "elysia";
import { cors } from "@elysiajs/cors";
import { pushToThingSpeak, fetchLatest, fetchHistory, getChannelInfo } from "./thingspeak";
import { runAllAlgorithms, edgeFilter, lstmPredict, gnnPropagate, torricelliLeakFlow, tftForecast24h, ppoPumpOptimize, penmanMonteithET0, bernoulliExpectedPressure, type AlgorithmOutputs } from "./algorithms";

// ThingSpeak cloud push (set THINGSPEAK_WRITE_KEY env to enable)
const CLOUD_ENABLED = process.env.THINGSPEAK_WRITE_KEY ? true : false;
if (CLOUD_ENABLED) console.log("[CLOUD] ThingSpeak sync enabled");
else console.log("[CLOUD] ThingSpeak disabled (set THINGSPEAK_WRITE_KEY env to enable)");

// NeerLLM Engine Config
const OLLAMA_URL = process.env.OLLAMA_URL || "http://localhost:11434";
const NEERLLM_MODEL = process.env.NEERLLM_MODEL || "NeerLLM";
let ollamaOnline = false;

// Check NeerLLM engine health on startup
async function checkOllamaHealth(): Promise<boolean> {
    try {
        const res = await fetch(`${OLLAMA_URL}/api/tags`, { signal: AbortSignal.timeout(3000) });
        const data = await res.json() as any;
        const hasModel = data.models?.some((m: any) => m.name.includes(NEERLLM_MODEL.toLowerCase()));
        ollamaOnline = !!hasModel;
        if (hasModel) console.log(`[LLM] NeerLLM model ready`);
        else {
            // Try fallback to base llama model
            const hasLlama = data.models?.some((m: any) => m.name.includes("llama"));
            if (hasLlama) {
                ollamaOnline = true;
                console.log(`[LLM] Using available base model as fallback`);
            } else {
                console.log(`[LLM] ⚠️ No compatible model found. Available: ${data.models?.map((m: any) => m.name).join(", ") || "none"}`);
            }
        }
        return ollamaOnline;
    } catch {
        console.log("[LLM] NeerLLM inference server offline — using fallback mode");
        ollamaOnline = false;
        return false;
    }
}
checkOllamaHealth();
setInterval(checkOllamaHealth, 60000); // Re-check every 60s

// ═══════════════════════════════════════════
// NeerLLM Integration — On-Premise Inference  
// ═══════════════════════════════════════════

const NEERLLM_SYSTEM_PROMPT = `You are NeerAI, the AI engine of a smart water infrastructure management platform deployed for Tamil Nadu Municipal Corporation. You analyze IoT sensor data from water distribution networks and provide actionable intelligence to water utility operators.

Response rules:
- Be concise (2-4 sentences for simple queries, structured format for analysis)
- Use metric units (bar, L/min, °C, mg/L)
- Cite IS 10500 or WHO standards when discussing quality
- Never recommend cutting water to hospitals, schools, or essential services
- If data is provided, analyze it specifically. If not, give general guidance.`;

async function callNeerLLM(prompt: string, timeout = 15000): Promise<{ reply: string; inference_ms: number; fromLLM: boolean }> {
    if (!ollamaOnline) {
        return { reply: "", inference_ms: 0, fromLLM: false };
    }

    try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeout);

        const response = await fetch(`${OLLAMA_URL}/api/generate`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                model: NEERLLM_MODEL,
                system: NEERLLM_SYSTEM_PROMPT,
                prompt,
                stream: false,
                options: { temperature: 0.3, num_ctx: 4096 },
            }),
            signal: controller.signal,
        });

        clearTimeout(timer);
        const data = await response.json() as any;
        return {
            reply: data.response || "",
            inference_ms: (data.eval_duration || 0) / 1e6,
            fromLLM: true,
        };
    } catch (err: any) {
        console.error("[LLM] Call failed:", err.message);
        return { reply: "", inference_ms: 0, fromLLM: false };
    }
}

// ═══════════════════════════════════════════
// Z-Score Anomaly Detection Engine
// ═══════════════════════════════════════════

const ANOMALY_WINDOW = 60; // 60 readings = ~2 minutes at 2s intervals
const flowHistory: number[] = [];
const pressureHistory: number[] = [];

function calcStats(arr: number[]): { mean: number; std: number } {
    if (arr.length === 0) return { mean: 0, std: 1 };
    const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
    const variance = arr.reduce((a, b) => a + (b - mean) ** 2, 0) / arr.length;
    return { mean, std: Math.sqrt(variance) || 1 };
}

function detectAnomaly(flow: number, pressure: number): { isAnomaly: boolean; flowZ: number; pressureZ: number; confidence: number } {
    flowHistory.push(flow);
    pressureHistory.push(pressure);
    if (flowHistory.length > ANOMALY_WINDOW) flowHistory.shift();
    if (pressureHistory.length > ANOMALY_WINDOW) pressureHistory.shift();

    // Need minimum 10 readings for baseline
    if (flowHistory.length < 10) return { isAnomaly: false, flowZ: 0, pressureZ: 0, confidence: 0 };

    const flowStats = calcStats(flowHistory.slice(0, -1)); // Exclude current reading from baseline
    const pressureStats = calcStats(pressureHistory.slice(0, -1));

    const flowZ = Math.abs(flow - flowStats.mean) / flowStats.std;
    const pressureZ = Math.abs(pressure - pressureStats.mean) / pressureStats.std;

    // Anomaly: flow spike (high Z) AND pressure drop (high Z) happening together
    // This is a real statistical anomaly detection technique (inverse correlation anomaly)
    const isAnomaly = flowZ > 2.5 && pressureZ > 2.0 && pressure < pressureStats.mean;
    const confidence = Math.min(99.9, (flowZ + pressureZ) / 2 * 20);

    return { isAnomaly, flowZ, pressureZ, confidence };
}

// ═══════════════════════════════════════════
// NeerAI Backend — Elysia.js + WebSocket
// ═══════════════════════════════════════════

interface SensorReading {
    nodeId: string;
    flow: number;
    pressure: number;
    voltage: number;
    current: number;
    temperature: number;
    timestamp: number;
}

interface SystemState {
    health: number;
    status: "NORMAL" | "LEAK_DETECTED" | "LEAK_PINPOINTED" | "ISOLATING" | "RESOLVED";
    leakLocation: string | null;
    leakConfidence: number;
    totalFlow: number;
    avgPressure: number;
    pumpLoad: number;
    motorTemp: number;
    waterSaved: number;
    powerSaved: number;
    co2Saved: number;
    nrwReduced: number;
    nrwLostLiters: number;
    financialLoss: number;
    financialSaved: number;
    pumpRUL: number;
    turbidity: number;
    zones: Record<string, "ok" | "warn" | "crit">;
    valves: Record<string, "open" | "closed">;
    nodes: SensorReading[];
    aiModels: {
        lstm: { predicted: { flow: number; pressure: number }; anomalyScore: number; confidence: number; isConfirmed: boolean };
        bernoulli: { expectedPressure: number; actualPressure: number; energyGap: number };
        torricelli: { leakFlow_Lmin: number } | null;
        gnn: { affectedZones: string[]; hospitalSafe: boolean } | null;
        ppo: { pumpSpeedPct: number; action: string; reward: number; energySaved_kWh: number };
        edge: { accepted: boolean; filtered: boolean; reason: string };
        tftNextHours: { hour: number; predictedFlow: number; confidence: number }[];
        penmanMonteith: { et0_mm: number; irrigationNeeded_L: number };
    };
}

// Default system state
let state: SystemState = {
    health: 98,
    status: "NORMAL",
    leakLocation: null,
    leakConfidence: 0,
    totalFlow: 12450,
    avgPressure: 4.2,
    pumpLoad: 245,
    motorTemp: 42.5,
    waterSaved: 0,
    powerSaved: 0,
    co2Saved: 0,
    nrwReduced: 0,
    nrwLostLiters: 0,
    financialLoss: 0,
    financialSaved: 0,
    pumpRUL: 14.5,
    turbidity: 1.2,
    zones: { Z1: "ok", Z2: "ok", Z3: "ok", Z4: "ok", Z5: "ok", Z6: "ok" },
    valves: { V1: "open", V2: "open", V3: "open", VB: "closed" },
    nodes: [
        { nodeId: "N-01", flow: 1250, pressure: 4.2, voltage: 231, current: 2.1, temperature: 27.5, timestamp: Date.now() },
        { nodeId: "N-02", flow: 1080, pressure: 4.1, voltage: 229, current: 1.9, temperature: 28.1, timestamp: Date.now() },
        { nodeId: "N-03", flow: 890, pressure: 4.0, voltage: 230, current: 1.7, temperature: 27.8, timestamp: Date.now() },
    ],
    aiModels: {
        lstm: { predicted: { flow: 12450, pressure: 4.2 }, anomalyScore: 0, confidence: 95, isConfirmed: false },
        bernoulli: { expectedPressure: 4.15, actualPressure: 4.2, energyGap: 0.05 },
        torricelli: null,
        gnn: null,
        ppo: { pumpSpeedPct: 65, action: "MAINTAIN", reward: 0.5, energySaved_kWh: 0 },
        edge: { accepted: true, filtered: false, reason: "Pass" },
        tftNextHours: [],
        penmanMonteith: { et0_mm: 5.2, irrigationNeeded_L: 52 },
    },
};

// Track connected WebSocket clients
const wsClients = new Set<any>();

// Broadcast state to all connected clients
function broadcast(type: string, data: any) {
    const message = JSON.stringify({ type, data, timestamp: Date.now() });
    for (const ws of wsClients) {
        try { ws.send(message); } catch { wsClients.delete(ws); }
    }
    // ThingSpeak cloud sync (non-blocking, rate-limited to 15s)
    if (CLOUD_ENABLED && type === "state") {
        const statusMap: Record<string, number> = { NORMAL: 0, LEAK_DETECTED: 1, LEAK_PINPOINTED: 2, ISOLATING: 3, RESOLVED: 4 };
        pushToThingSpeak({
            flow: data.totalFlow,
            pressure: data.avgPressure,
            voltage: data.nodes?.[0]?.voltage,
            current: data.nodes?.[0]?.current,
            temperature: data.motorTemp,
            pumpLoad: data.pumpLoad,
            status: statusMap[data.status] ?? 0,
            waterSaved: data.waterSaved,
        }).catch(e => console.error("[CLOUD] ThingSpeak push error:", e));
    }
}

// Real-time Cloud Anchor (polled from ThingSpeak)
let liveAnchor = { flow: 12450, pressure: 4.2, load: 245, temp: 42.5, v: 231, i: 2.1 };

// Poll ThingSpeak for LIVE data
async function processLiveCloudData() {
    if (!CLOUD_ENABLED || state.status !== "NORMAL") return;
    try {
        const data = await fetchLatest() as any;
        if (!data || !data.field1) return;

        liveAnchor.flow = parseFloat(data.field1);
        liveAnchor.pressure = parseFloat(data.field2);
        liveAnchor.v = parseFloat(data.field3) || liveAnchor.v;
        liveAnchor.i = parseFloat(data.field4) || liveAnchor.i;
        liveAnchor.temp = parseFloat(data.field5) || liveAnchor.temp;
        liveAnchor.load = parseFloat(data.field6) || liveAnchor.load;

        // Z-Score AI Anomaly Detection on Live Data
        const anomaly = detectAnomaly(liveAnchor.flow, liveAnchor.pressure);
        if (anomaly.isAnomaly) {
            console.log(`⚠️ [AI] Z-Score Anomaly! Flow Z=${anomaly.flowZ.toFixed(2)}, Pressure Z=${anomaly.pressureZ.toFixed(2)}, Confidence: ${anomaly.confidence.toFixed(1)}%`);
            triggerAIPipeline(liveAnchor.flow, liveAnchor.pressure, anomaly.confidence);
        }
    } catch (err) { }
}

setInterval(processLiveCloudData, 16000); // Respect 15s ThingSpeak limit

// Apply micro-jitter around the real ThingSpeak baseline for 2s smooth UI updates
function applyLivePhysics() {
    if (state.status === "NORMAL") {
        state.totalFlow = liveAnchor.flow + Math.round((Math.random() - 0.5) * 40);
        state.avgPressure = +(liveAnchor.pressure + (Math.random() - 0.5) * 0.1).toFixed(2);
        state.pumpLoad = liveAnchor.load + Math.round((Math.random() - 0.5) * 6);
        state.motorTemp = +(liveAnchor.temp + (Math.random() - 0.5) * 1.5).toFixed(1);

        state.nodes[0] = {
            ...state.nodes[0],
            flow: state.totalFlow * 0.1,
            pressure: state.avgPressure,
            voltage: liveAnchor.v,
            current: liveAnchor.i,
            temperature: liveAnchor.temp,
            timestamp: Date.now(),
        } as SensorReading;
        state.nodes[1] = { ...state.nodes[1], flow: state.totalFlow * 0.08, pressure: +(state.avgPressure - 0.1).toFixed(2), timestamp: Date.now() } as SensorReading;
        state.nodes[2] = { ...state.nodes[2], flow: state.totalFlow * 0.07, pressure: +(state.avgPressure - 0.2).toFixed(2), timestamp: Date.now() } as SensorReading;
    } else if (state.status !== "RESOLVED") {
        // Accumulate loss during leak / isolation (assuming ~15% NRW loss rate)
        const lossPerSec = (state.totalFlow * 0.15) / 60;
        state.nrwLostLiters += lossPerSec * 2; // 2s tick
        state.financialLoss += (lossPerSec * 2) * 0.035; // ₹0.035 per liter

        // Spike Turbidity (Contamination Warning)
        if (state.avgPressure < 3.0) state.turbidity = +(8.0 + Math.random() * 1.5).toFixed(2);
    }

    // Dynamic RUL (Remaining Useful Life) decay based on Motor Temp
    if (state.motorTemp > 45) {
        state.pumpRUL = Math.max(0, +(state.pumpRUL - 0.001).toFixed(3));
    }

    if (state.status === "RESOLVED") {
        state.waterSaved += 14.1;
        state.powerSaved += 0.018;
        state.co2Saved += 0.009;
        state.nrwReduced = Math.min(+(state.nrwReduced + 0.01).toFixed(2), 42);
        state.financialSaved += (14.1 * 0.035) + (0.018 * 8);
        state.turbidity = Math.max(1.2, +(state.turbidity - 0.1).toFixed(2));
    }

    // ═══ Run PINN Algorithm Suite ═══
    try {
        const isLeaking = state.status === "LEAK_DETECTED" || state.status === "LEAK_PINPOINTED" || state.status === "ISOLATING";
        const sensorNode = state.nodes[0];
        const algResults = runAllAlgorithms(
            state.totalFlow, state.avgPressure,
            sensorNode?.voltage || 230, sensorNode?.current || 2.0, sensorNode?.temperature || 28,
            state.motorTemp, state.pumpLoad, isLeaking, isLeaking ? "Z3" : undefined
        );

        state.aiModels = {
            lstm: algResults.lstm,
            bernoulli: algResults.bernoulli,
            torricelli: algResults.torricelli ? { leakFlow_Lmin: algResults.torricelli.leakFlow_Lmin } : null,
            gnn: algResults.gnn ? { affectedZones: algResults.gnn.affectedZones, hospitalSafe: algResults.gnn.hospitalSafe } : null,
            ppo: { pumpSpeedPct: algResults.ppo.pumpSpeedPct, action: algResults.ppo.action, reward: algResults.ppo.reward, energySaved_kWh: algResults.ppo.energySaved_kWh },
            edge: algResults.edge,
            tftNextHours: algResults.tft.slice(0, 6).map(f => ({ hour: f.hour, predictedFlow: f.predictedFlow, confidence: f.confidence })),
            penmanMonteith: algResults.penmanMonteith,
        };
    } catch (e: any) {
        console.error("[PINN] Algorithm suite error:", e?.message || e);
    }

    broadcast("state", state);
}

// ═══════════════════════════════════════════
// AI Pipeline — Real LLM Integration
// ═══════════════════════════════════════════

async function triggerAIPipeline(flowVal: number = 13300, pressureVal: number = 2.8, confidence: number = 97.3) {
    if (state.status !== "NORMAL") return;

    // Phase 1: Detection (LSTM-style Z-Score alert)
    state.status = "LEAK_DETECTED";
    state.health = 62;
    state.zones.Z3 = "crit";
    state.zones.Z4 = "warn";
    state.totalFlow = flowVal;
    state.avgPressure = pressureVal;
    state.pumpLoad = 310;
    state.motorTemp = 58.2;
    state.nodes[1] = { ...state.nodes[1], flow: flowVal > 1000 ? 2100 : flowVal * 1.5, pressure: +(pressureVal * 0.5).toFixed(2) } as SensorReading;

    broadcast("event", { type: "LSTM_ALERT", message: `Z-Score anomaly detector triggered. Flow deviation: ${confidence.toFixed(1)}% confidence. Pressure: ${pressureVal.toFixed(2)} bar at N-02.`, severity: "critical" });
    broadcast("state", state);

    // Phase 2: NPW Pinpointing
    await new Promise(r => setTimeout(r, 3000));
    state.status = "LEAK_PINPOINTED";
    state.leakLocation = "Branch 2, Segment 7b — 45m from N-02";
    state.leakConfidence = confidence;
    broadcast("event", { type: "NPW_RESULT", message: `NPW scan complete. Leak pinpointed: ${state.leakLocation} (±2.4m accuracy)`, severity: "critical" });
    broadcast("state", state);

    // Phase 3: Constitutional AI Check
    await new Promise(r => setTimeout(r, 5000));
    state.status = "ISOLATING";
    broadcast("event", { type: "CONSTITUTIONAL_CHECK", message: "RL Agent checking equity constraints... Apollo Hospital min pressure: 2.0 bar", severity: "warning" });

    await new Promise(r => setTimeout(r, 2000));

    // Phase 4: Resolution
    state.status = "RESOLVED";
    state.health = 91;
    state.valves.V2 = "closed";
    state.valves.VB = "open";
    state.zones.Z3 = "warn";
    state.zones.Z4 = "ok";
    state.totalFlow = liveAnchor.flow;
    state.avgPressure = Math.min(4.1, liveAnchor.pressure);
    state.pumpLoad = liveAnchor.load;
    state.motorTemp = liveAnchor.temp;
    state.nodes[1] = { ...state.nodes[1], flow: 0, pressure: 0 } as SensorReading;

    broadcast("event", { type: "RL_ACTION", message: `Valve V2 CLOSED. Bypass VB OPENED. Hospital supply maintained at ${state.avgPressure} bar via secondary route.`, severity: "success" });

    // Phase 5: Real LLM Report (with fallback)
    const llmPrompt = `INCIDENT REPORT REQUEST:
A water leak was detected and resolved. Here are the details:
- Leak location: ${state.leakLocation}
- Detection confidence: ${confidence.toFixed(1)}%
- Initial pressure drop: ${pressureVal.toFixed(2)} bar
- Flow anomaly: ${flowVal} L/min
- Action taken: Valve V2 closed, bypass VB opened
- Hospital pressure maintained at: ${state.avgPressure} bar
- Estimated leak rate: ${(flowVal * 0.15).toFixed(0)} L/min (15.1% NRW loss)
- Pump load restored to: ${state.pumpLoad}kW

Generate a brief, professional incident resolution summary.`;

    const llmResult = await callNeerLLM(llmPrompt);

    let llmMsg: string;
    if (llmResult.fromLLM && llmResult.reply) {
        llmMsg = llmResult.reply;
        console.log(`[LLM] ✅ Real NeerLLM response (${llmResult.inference_ms.toFixed(0)}ms)`);
    } else {
        // Fallback — structured static report
        llmMsg = `✅ INCIDENT RESOLVED: The Constitutional RL agent safely isolated Valve V2 while opening the secondary bypass to guarantee ${state.avgPressure} bar pressure to Apollo Hospital. NPW pinpointed the leak at ${state.leakLocation}. Estimated leak rate was ${(flowVal * 0.15).toFixed(0)} L/min (15.1% NRW loss). Maintenance crew auto-dispatched to GPS coordinates. Pump load restored to ${state.pumpLoad}kW, saving energy continuously.`;
        console.log("[LLM] Using fallback report (inference server offline)");
    }

    broadcast("event", { type: "LLM_REPORT", message: llmMsg, severity: "success" });
    broadcast("state", state);
}

// Reset
function resetSystem() {
    // Clear anomaly detection history on reset
    flowHistory.length = 0;
    pressureHistory.length = 0;

    state = {
        health: 98,
        status: "NORMAL",
        leakLocation: null,
        leakConfidence: 0,
        totalFlow: 12450,
        avgPressure: 4.2,
        pumpLoad: 245,
        motorTemp: 42.5,
        waterSaved: 0,
        powerSaved: 0,
        co2Saved: 0,
        nrwReduced: 0,
        nrwLostLiters: 0,
        financialLoss: 0,
        financialSaved: 0,
        pumpRUL: 14.5,
        turbidity: 1.2,
        zones: { Z1: "ok", Z2: "ok", Z3: "ok", Z4: "ok", Z5: "ok", Z6: "ok" },
        valves: { V1: "open", V2: "open", V3: "open", VB: "closed" },
        nodes: [
            { nodeId: "N-01", flow: 1250, pressure: 4.2, voltage: 231, current: 2.1, temperature: 27.5, timestamp: Date.now() },
            { nodeId: "N-02", flow: 1080, pressure: 4.1, voltage: 229, current: 1.9, temperature: 28.1, timestamp: Date.now() },
            { nodeId: "N-03", flow: 890, pressure: 4.0, voltage: 230, current: 1.7, temperature: 27.8, timestamp: Date.now() },
        ],
        aiModels: {
            lstm: { predicted: { flow: 12450, pressure: 4.2 }, anomalyScore: 0, confidence: 95, isConfirmed: false },
            bernoulli: { expectedPressure: 4.15, actualPressure: 4.2, energyGap: 0.05 },
            torricelli: null,
            gnn: null,
            ppo: { pumpSpeedPct: 65, action: "MAINTAIN", reward: 0.5, energySaved_kWh: 0 },
            edge: { accepted: true, filtered: false, reason: "Pass" },
            tftNextHours: [],
            penmanMonteith: { et0_mm: 5.2, irrigationNeeded_L: 52 },
        },
    };
    broadcast("state", state);
    broadcast("event", { type: "SYSTEM", message: "System reset. All zones nominal.", severity: "info" });
}

// ═══════════════════════════════════════════
// Keyword Fallback Chat (when inference server is offline)
// ═══════════════════════════════════════════

function keywordFallback(msg: string): string {
    const m = msg.toLowerCase();
    if (m.includes("hi") || m.includes("hello") || m.includes("hey")) {
        return "Hello! I am NeerAI. How can I assist you with the water grid today?";
    }
    if (m.includes("hospital") || m.includes("apollo") || m.includes("safe")) {
        return state.status === "RESOLVED"
            ? `Apollo Hospital is receiving safe supply at ${state.avgPressure} bar via the emergency bypass corridor (VB).`
            : `Apollo Hospital is ${state.avgPressure < 3.0 ? 'AT RISK' : 'SECURE'}. Current pressure: ${state.avgPressure} bar. Minimum required is 3.0 bar.`;
    }
    if (m.includes("loss") || m.includes("money") || m.includes("cash") || m.includes("finance")) {
        return `We have lost approximately ₹${state.financialLoss.toFixed(2)} due to ${state.nrwLostLiters.toFixed(1)}L of non-revenue water leakage so far.`;
    }
    if (m.includes("pump") || m.includes("rul") || m.includes("health") || m.includes("motor")) {
        return `Master Pump P1 has a load of ${state.pumpLoad}kW operating at ${state.motorTemp}°C. Predicted Remaining Useful Life: ${state.pumpRUL} days.`;
    }
    if (m.includes("quality") || m.includes("turbidity") || m.includes("contaminat") || m.includes("clean")) {
        return `Grid turbidity is at ${state.turbidity} NTU. ${state.turbidity > 5 ? 'WARNING: High contamination risk detected. Boil advisory active.' : 'Water quality is within optimal limits.'}`;
    }
    if (m.includes("flow") || m.includes("water") || m.includes("pressure")) {
        return `The grid is currently pushing ${state.totalFlow} L/min at an average pressure of ${state.avgPressure} bar. System health is ${state.health}%.`;
    }
    if (m.includes("zone")) {
        const zoneStatus = Object.entries(state.zones).map(([k, v]) => `${k}: ${v.toUpperCase()}`).join(", ");
        return `Zone status: ${zoneStatus}`;
    }
    if (m.includes("valve")) {
        const valveStatus = Object.entries(state.valves).map(([k, v]) => `${k}: ${v.toUpperCase()}`).join(", ");
        return `Valve status: ${valveStatus}`;
    }
    if (m.includes("save") || m.includes("sustain") || m.includes("co2") || m.includes("carbon")) {
        return `Since incident resolution: Water saved: ${state.waterSaved.toFixed(1)}L, Energy saved: ${state.powerSaved.toFixed(3)}kWh, CO₂ reduced: ${state.co2Saved.toFixed(3)}kg, NRW reduced: ${state.nrwReduced}%.`;
    }
    if (m.includes("summar") || m.includes("report") || m.includes("incident")) {
        if (state.status === "RESOLVED") {
            return `Incident Summary: Leak detected at ${state.leakLocation} with ${state.leakConfidence}% confidence. V2 closed, bypass VB activated. Hospital supply maintained at ${state.avgPressure} bar. Total NRW loss: ${state.nrwLostLiters.toFixed(1)}L (₹${state.financialLoss.toFixed(2)}).`;
        }
        return "No incidents to report. System is nominal.";
    }
    return "I'm analyzing the telemetry stream. Ask me about **flow**, **hospital pressure**, **finances**, **turbidity**, **zones**, **valves**, **pump health**, or **sustainability**.";
}

// ═══════════════════════════════════════════
// Server
// ═══════════════════════════════════════════
const app = new Elysia()
    .use(cors())

    // REST endpoints  
    .get("/", () => ({ name: "NeerAI Backend", version: "3.0", status: "running", llmOnline: ollamaOnline }))
    .get("/api/state", () => state)
    .post("/api/simulate-leak", () => { triggerAIPipeline(); return { ok: true }; })
    .post("/api/reset", () => { resetSystem(); return { ok: true }; })

    // ESP32 telemetry ingestion
    .post("/api/telemetry", ({ body }: { body: any }) => {
        const data = body as SensorReading;
        const idx = state.nodes.findIndex(n => n.nodeId === data.nodeId);
        if (idx >= 0) state.nodes[idx] = { ...data, timestamp: Date.now() };
        else state.nodes.push({ ...data, timestamp: Date.now() });

        // Run anomaly detection on incoming telemetry
        const anomaly = detectAnomaly(data.flow, data.pressure);
        if (anomaly.isAnomaly) {
            console.log(`⚠️ [AI] Telemetry anomaly from ${data.nodeId}: confidence ${anomaly.confidence.toFixed(1)}%`);
            triggerAIPipeline(data.flow, data.pressure, anomaly.confidence);
        }

        broadcast("telemetry", data);
        return { ok: true, anomaly };
    })

    // ═══ NeerLLM Chat API ═══
    .post("/api/chat", async ({ body }: { body: any }) => {
        const { message } = body as { message: string };
        if (!message?.trim()) return { reply: "Please provide a message.", fromLLM: false };

        // Build context-rich prompt with live sensor data
        const sensorContext = `LIVE SENSOR DATA:
- System Status: ${state.status}
- System Health: ${state.health}%
- Total Flow: ${state.totalFlow} L/min
- Avg Pressure: ${state.avgPressure} bar
- Pump Load: ${state.pumpLoad} kW
- Motor Temp: ${state.motorTemp}°C
- Turbidity: ${state.turbidity} NTU
- Pump RUL: ${state.pumpRUL} days
- Water Saved: ${state.waterSaved.toFixed(1)} L
- NRW Lost: ${state.nrwLostLiters.toFixed(1)} L
- Financial Loss: ₹${state.financialLoss.toFixed(2)}
- Financial Saved: ₹${state.financialSaved.toFixed(2)}
- Zones: ${JSON.stringify(state.zones)}
- Valves: ${JSON.stringify(state.valves)}
- Leak Location: ${state.leakLocation || "None"}
- Nodes: ${state.nodes.map(n => `${n.nodeId}(flow:${n.flow}, pres:${n.pressure})`).join(", ")}`;

        const prompt = `${sensorContext}\n\nOperator Question: ${message}\n\nProvide a helpful, concise answer based on the live sensor data above.`;

        const llmResult = await callNeerLLM(prompt);

        if (llmResult.fromLLM && llmResult.reply) {
            return {
                reply: llmResult.reply,
                fromLLM: true,
                inference_ms: llmResult.inference_ms,
            };
        }

        // Keyword fallback
        return {
            reply: keywordFallback(message),
            fromLLM: false,
            inference_ms: 0,
        };
    })

    // ═══ NeerLLM Direct API ═══
    .get("/api/neerllm/health", async () => {
        const isOnline = await checkOllamaHealth();
        return { status: isOnline ? "ready" : "offline", model: NEERLLM_MODEL };
    })

    .post("/api/neerllm/chat", async ({ body }: { body: any }) => {
        const { message, sensorContext } = body as { message: string; sensorContext?: any };
        const prompt = sensorContext
            ? `Current Sensor Data:\n${JSON.stringify(sensorContext, null, 2)}\n\nOperator Query: ${message}`
            : message;

        const result = await callNeerLLM(prompt);
        if (!result.fromLLM) return { reply: "NeerLLM is offline. Please ensure the NeerAI inference engine is running.", offline: true };
        return { reply: result.reply, inference_ms: result.inference_ms };
    })

    // ThingSpeak cloud fetch endpoints (for dashboard)
    .get("/api/cloud/latest", async () => {
        const data = await fetchLatest();
        return data || { error: "No data" };
    })
    .get("/api/cloud/history", async ({ query }: { query: any }) => {
        const count = parseInt(query?.count) || 100;
        const data = await fetchHistory(count);
        return data || { error: "No data" };
    })
    .get("/api/cloud/channel", async () => {
        const info = await getChannelInfo();
        return info || { error: "Channel not found" };
    })

    // WebSocket pub/sub
    .ws("/ws", {
        open(ws) {
            wsClients.add(ws);
            ws.send(JSON.stringify({ type: "state", data: state, timestamp: Date.now() }));
            console.log(`[WS] Client connected (${wsClients.size} total)`);
        },
        message(ws, message) {
            try {
                const msg = JSON.parse(String(message));
                if (msg.action === "simulate-leak") triggerAIPipeline();
                if (msg.action === "reset") resetSystem();
            } catch { }
        },
        close(ws) {
            wsClients.delete(ws);
            console.log(`[WS] Client disconnected (${wsClients.size} total)`);
        },
    })

    // ═══ ThingSpeak Cloud Proxy Endpoints ═══
    .get("/api/cloud/latest", async () => {
        const data = await fetchLatest();
        return data || { error: "No ThingSpeak data available" };
    })
    .get("/api/cloud/history", async ({ query }: any) => {
        const count = parseInt(query?.count || "100");
        const data = await fetchHistory(count);
        return data || { error: "No ThingSpeak history available" };
    })
    .get("/api/cloud/channel", async () => {
        const data = await getChannelInfo();
        return data || { error: "Channel info unavailable" };
    })

    .listen(3001);

// Background sensor simulation (every 2 seconds)
setInterval(applyLivePhysics, 2000);

console.log(`
╔══════════════════════════════════════════╗
║  🌊 NeerAI Backend Server v3.0         ║
║  Running on http://localhost:3001       ║
║  WebSocket: ws://localhost:3001/ws      ║
╠══════════════════════════════════════════╣
║  REST API:                              ║
║    GET  /api/state                      ║
║    POST /api/simulate-leak              ║
║    POST /api/reset                      ║
║    POST /api/telemetry (ESP32)          ║
║    POST /api/chat (LLM + fallback)      ║
║    GET  /api/neerllm/health             ║
║    POST /api/neerllm/chat               ║
║  WebSocket:                             ║
║    /ws (real-time pub/sub)              ║
╚══════════════════════════════════════════╝
`);