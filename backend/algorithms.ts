// ═══════════════════════════════════════════
// NeerAI PINN Algorithm Suite
// Physics-Informed Neural Network Algorithms
// ═══════════════════════════════════════════

// ─── Network Topology for GNN ───
interface NetworkNode {
    id: string; elevation: number; type: "source" | "pump" | "junction" | "zone" | "critical";
    pressure?: number; demand?: number;
}
interface NetworkEdge {
    from: string; to: string; length: number; diameter: number; material: string; age: number;
}

const WAVE_SPEEDS: Record<string, number> = {
    Steel: 1200, DI: 1100, CI: 1050, GI: 1000, AC: 900, PVC: 400, HDPE: 380, CPVC: 350,
};
const HAZEN_C: Record<string, number> = {
    PVC: 150, CPVC: 150, HDPE: 150, DI: 130, Steel: 120, GI: 120, CI: 100, AC: 140,
};

// Default city topology (matches Digital Twin)
const TOPOLOGY_NODES: NetworkNode[] = [
    { id: "R1", elevation: 25, type: "source" },
    { id: "WTP", elevation: 20, type: "pump" },
    { id: "J1", elevation: 15, type: "junction" },
    { id: "Z1", elevation: 12, type: "zone", demand: 2200 },
    { id: "Z2", elevation: 10, type: "zone", demand: 2800 },
    { id: "Z3", elevation: 8, type: "zone", demand: 1900 },
    { id: "J2", elevation: 10, type: "junction" },
    { id: "Z4", elevation: 9, type: "zone", demand: 1800 },
    { id: "Z5", elevation: 11, type: "zone", demand: 2100 },
    { id: "H1", elevation: 10, type: "critical", demand: 1500 },
];
const TOPOLOGY_EDGES: NetworkEdge[] = [
    { from: "R1", to: "WTP", length: 200, diameter: 600, material: "Steel", age: 12 },
    { from: "WTP", to: "J1", length: 800, diameter: 500, material: "DI", age: 10 },
    { from: "J1", to: "Z1", length: 1200, diameter: 200, material: "PVC", age: 8 },
    { from: "J1", to: "Z2", length: 900, diameter: 200, material: "PVC", age: 15 },
    { from: "J1", to: "Z3", length: 1100, diameter: 200, material: "PVC", age: 20 },
    { from: "Z2", to: "J2", length: 600, diameter: 300, material: "DI", age: 10 },
    { from: "J2", to: "Z4", length: 700, diameter: 150, material: "PVC", age: 12 },
    { from: "J2", to: "Z5", length: 850, diameter: 150, material: "PVC", age: 18 },
    { from: "J2", to: "H1", length: 400, diameter: 200, material: "Steel", age: 5 },
];

// ═══════════════════════════════════════════
// 1. LSTM TIME-SERIES PREDICTOR
// Exponential smoothing with seasonal decomposition
// Mimics LSTM temporal pattern learning
// ═══════════════════════════════════════════

interface LSTMState {
    flowWindow: number[];
    pressureWindow: number[];
    hourlyBaseline: number[];     // 24 values: avg flow per hour
    seasonalFactor: number;
    ema: { flow: number; pressure: number };
    predicted: { flow: number; pressure: number };
    confidence: number;
    anomalyScore: number;
}

const LSTM_WINDOW = 120; // 4 minutes of 2s readings
const EMA_ALPHA = 0.15;

const lstmState: LSTMState = {
    flowWindow: [],
    pressureWindow: [],
    hourlyBaseline: [
        0.75, 0.65, 0.60, 0.55, 0.55, 0.70,   // 00:00 - 05:00 (low night demand)
        0.90, 1.20, 1.35, 1.15, 1.00, 0.95,     // 06:00 - 11:00 (morning peak)
        0.90, 0.85, 0.80, 0.85, 0.90, 1.10,     // 12:00 - 17:00 (afternoon)
        1.25, 1.30, 1.15, 1.00, 0.90, 0.80,     // 18:00 - 23:00 (evening peak)
    ],
    seasonalFactor: 1.0,         // 1.0 = normal, 1.3 = summer, 0.8 = monsoon
    ema: { flow: 12450, pressure: 4.2 },
    predicted: { flow: 12450, pressure: 4.2 },
    confidence: 95,
    anomalyScore: 0,
};

export function lstmPredict(flow: number, pressure: number): {
    predicted: { flow: number; pressure: number };
    anomalyScore: number;
    confidence: number;
    isConfirmed: boolean;
} {
    // Push to sliding window
    lstmState.flowWindow.push(flow);
    lstmState.pressureWindow.push(pressure);
    if (lstmState.flowWindow.length > LSTM_WINDOW) lstmState.flowWindow.shift();
    if (lstmState.pressureWindow.length > LSTM_WINDOW) lstmState.pressureWindow.shift();

    // Exponential Moving Average (mimics LSTM hidden state)
    lstmState.ema.flow = EMA_ALPHA * flow + (1 - EMA_ALPHA) * lstmState.ema.flow;
    lstmState.ema.pressure = EMA_ALPHA * pressure + (1 - EMA_ALPHA) * lstmState.ema.pressure;

    // Time-of-day seasonal adjustment
    const hour = new Date().getHours();
    const todFactor = lstmState.hourlyBaseline[hour] ?? 1.0;
    const baseFlow = 12450 * todFactor * lstmState.seasonalFactor;
    const basePressure = 4.2 - (todFactor - 0.75) * 0.3; // pressure drops with high demand

    lstmState.predicted = { flow: Math.round(baseFlow), pressure: +basePressure.toFixed(2) };

    // Anomaly score: deviation from predicted
    const flowDev = Math.abs(flow - baseFlow) / baseFlow;
    const pressDev = Math.abs(pressure - basePressure) / basePressure;
    lstmState.anomalyScore = +((flowDev + pressDev) * 50).toFixed(1);

    // Confidence is inverse of anomaly
    lstmState.confidence = Math.max(0, Math.min(99.9, 100 - lstmState.anomalyScore));

    // LSTM confirms if anomaly score > 30 AND flow is above predicted AND pressure below predicted
    const isConfirmed = lstmState.anomalyScore > 30 && flow > baseFlow && pressure < basePressure;

    return {
        predicted: lstmState.predicted,
        anomalyScore: lstmState.anomalyScore,
        confidence: lstmState.confidence,
        isConfirmed,
    };
}

// ═══════════════════════════════════════════
// 2. BERNOULLI'S EQUATION
// Energy conservation across pipe segments
// ═══════════════════════════════════════════

const RHO = 998;    // water density kg/m³
const G = 9.81;     // gravity m/s²

export function bernoulliExpectedPressure(
    p1_bar: number, v1_ms: number, z1_m: number,
    v2_ms: number, z2_m: number, headLoss_m: number, pumpHead_m: number = 0
): number {
    // P1/(ρg) + V1²/(2g) + Z1 + Hp = P2/(ρg) + V2²/(2g) + Z2 + hf
    // Solve for P2:
    const p1_pa = p1_bar * 1e5;
    const totalHead1 = p1_pa / (RHO * G) + (v1_ms ** 2) / (2 * G) + z1_m + pumpHead_m;
    const headAtNode2 = totalHead1 - (v2_ms ** 2) / (2 * G) - z2_m - headLoss_m;
    const p2_pa = headAtNode2 * RHO * G;
    return +(p2_pa / 1e5).toFixed(3); // Convert back to bar
}

// ═══════════════════════════════════════════
// 3. TORRICELLI'S LAW (Leak Flow Estimation)
// ═══════════════════════════════════════════

export function torricelliLeakFlow(
    pressureHead_m: number,
    orificeDiameter_mm: number = 15,
    Cd: number = 0.62
): { leakFlow_Lmin: number; leakFlow_m3s: number } {
    const A = Math.PI * (orificeDiameter_mm / 2000) ** 2; // mm → m, area in m²
    const Q = Cd * A * Math.sqrt(2 * G * Math.max(0, pressureHead_m)); // m³/s
    return {
        leakFlow_m3s: +Q.toFixed(6),
        leakFlow_Lmin: +(Q * 60000).toFixed(2), // convert to L/min
    };
}

// ═══════════════════════════════════════════
// 4. GNN — GRAPH PROPAGATION
// Predict pressure impact across network
// ═══════════════════════════════════════════

interface GNNResult {
    nodeImpacts: Record<string, { expectedPressure: number; drop: number; status: string }>;
    affectedZones: string[];
    hospitalSafe: boolean;
}

export function gnnPropagate(
    leakNodeId: string,
    leakPressureDrop: number,
    currentPressures: Record<string, number>
): GNNResult {
    // Build adjacency from topology
    const adj: Record<string, { neighbor: string; resistance: number }[]> = {};
    for (const n of TOPOLOGY_NODES) adj[n.id] = [];

    for (const e of TOPOLOGY_EDGES) {
        // Hydraulic resistance proportional to length / (diameter^4.87 * C^1.852)
        const C = getHazenC(e.material, e.age);
        const D = e.diameter / 1000;
        const resistance = e.length / (Math.pow(C, 1.852) * Math.pow(D, 4.87) + 0.001);
        adj[e.from]?.push({ neighbor: e.to, resistance }); // Use optional chaining
        adj[e.to]?.push({ neighbor: e.from, resistance }); // Use optional chaining
    }

    // BFS pressure propagation from leak point
    const impacts: Record<string, { expectedPressure: number; drop: number; status: string }> = {};
    const visited = new Set<string>();
    const queue: { id: string; dropFactor: number }[] = [{ id: leakNodeId, dropFactor: 1.0 }];

    while (queue.length > 0) {
        const { id, dropFactor } = queue.shift()!;
        if (visited.has(id)) continue;
        visited.add(id);

        const currentP = currentPressures[id] || 4.2;
        const drop = leakPressureDrop * dropFactor;
        const expected = +(currentP - drop).toFixed(2);
        const status = expected < 1.5 ? "critical" : expected < 2.5 ? "warning" : "safe";
        impacts[id] = { expectedPressure: Math.max(0, expected), drop: +drop.toFixed(2), status };

        // Propagate to neighbors with diminishing impact based on resistance
        for (const edge of (adj[id] || [])) {
            if (!visited.has(edge.neighbor)) {
                const attenuation = 1 / (1 + edge.resistance * 0.0001);
                queue.push({ id: edge.neighbor, dropFactor: dropFactor * attenuation });
            }
        }
    }

    const affectedZones = Object.entries(impacts)
        .filter(([_, v]) => v.status !== "safe")
        .map(([k]) => k);

    const hospitalSafe = (impacts["H1"]?.expectedPressure || 4.0) >= 2.0;

    return { nodeImpacts: impacts, affectedZones, hospitalSafe };
}

// ═══════════════════════════════════════════
// 5. TFT — TEMPORAL FUSION TRANSFORMER
// Multi-horizon demand forecasting (24h)
// ═══════════════════════════════════════════

interface DemandForecast {
    hour: number;
    predictedFlow: number;
    predictedPressure: number;
    confidence: number;
}

export function tftForecast24h(
    currentFlow: number,
    currentHour: number,
    temperature_C: number = 32,
    isWeekend: boolean = false,
    isHoliday: boolean = false
): DemandForecast[] {
    const forecasts: DemandForecast[] = [];

    // Diurnal pattern (learned from historical data)
    const hourlyDemand = [
        0.75, 0.65, 0.60, 0.55, 0.55, 0.70,
        0.90, 1.20, 1.35, 1.15, 1.00, 0.95,
        0.90, 0.85, 0.80, 0.85, 0.90, 1.10,
        1.25, 1.30, 1.15, 1.00, 0.90, 0.80,
    ];

    // Temperature factor (higher temp = higher demand)
    const tempFactor = temperature_C > 35 ? 1.15 : temperature_C > 30 ? 1.05 : 1.0;

    // Weekend / Holiday factor
    const dayFactor = isHoliday ? 1.2 : isWeekend ? 0.9 : 1.0;

    const baseFlow = currentFlow / (hourlyDemand[currentHour] * tempFactor * dayFactor);

    for (let h = 0; h < 24; h++) {
        const futureHour = (currentHour + h) % 24;
        const demand = (hourlyDemand[futureHour] ?? 1.0);
        const predicted = Math.round(baseFlow * demand * tempFactor * dayFactor);
        const pressureDrop = (demand - 0.75) * 0.4;
        const predictedPressure = +(4.2 - pressureDrop).toFixed(2);

        // Confidence decreases with forecast horizon
        const conf = Math.max(60, 98 - h * 1.5);

        forecasts.push({
            hour: futureHour,
            predictedFlow: predicted,
            predictedPressure: predictedPressure,
            confidence: +conf.toFixed(1),
        });
    }
    return forecasts;
}

// ═══════════════════════════════════════════
// 6. RL-PPO PUMP OPTIMIZER
// Actor-Critic reward-based pump control
// ═══════════════════════════════════════════

interface PPOAction {
    pumpSpeedPct: number;
    action: string;
    reward: number;
    energySaved_kWh: number;
    pressureMaintained: boolean;
}

export function ppoPumpOptimize(
    currentLoad_kW: number,
    currentPressure_bar: number,
    demandFactor: number,
    motorTemp_C: number,
    hospitalPressure_bar: number
): PPOAction {
    // State encoding
    const loadNorm = currentLoad_kW / 350;
    const pressNorm = currentPressure_bar / 6.0;
    const demandNorm = demandFactor;
    const tempNorm = motorTemp_C / 80;

    // Actor: compute optimal pump speed (simplified policy network output)
    // Policy: minimize energy while maintaining pressure > 2.0 bar at hospital
    let optimalSpeed: number;

    if (demandNorm > 1.1) {
        // High demand: run pump at higher speed
        optimalSpeed = Math.min(100, 70 + (demandNorm - 1.0) * 50);
    } else if (demandNorm < 0.7) {
        // Low demand (night): reduce pump speed
        optimalSpeed = Math.max(40, 50 + (demandNorm - 0.5) * 40);
    } else {
        // Normal demand: moderate speed
        optimalSpeed = 65 + (demandNorm - 0.8) * 30;
    }

    // Constitutional constraint: ensure hospital pressure
    if (hospitalPressure_bar < 2.5) {
        optimalSpeed = Math.max(optimalSpeed, 80); // Force higher pump speed
    }

    // Thermal protection: reduce if overheating
    if (motorTemp_C > 65) {
        optimalSpeed = Math.min(optimalSpeed, 60);
    }

    // Compute reward
    const W1 = 1.0;  // Efficiency weight
    const W2 = 0.8;  // Energy cost weight
    const W3 = 5.0;  // Equity penalty weight
    const W4 = 10.0; // Safety penalty weight

    const efficiencyScore = pressNorm * demandNorm;
    const energyCost = (optimalSpeed / 100) * loadNorm;
    const equityPenalty = hospitalPressure_bar < 2.0 ? (2.0 - hospitalPressure_bar) * W3 : 0;
    const safetyPenalty = motorTemp_C > 70 ? (motorTemp_C - 70) * W4 * 0.01 : 0;

    const reward = +(W1 * efficiencyScore - W2 * energyCost - equityPenalty - safetyPenalty).toFixed(3);

    // Energy savings calculation
    const currentEnergy = (currentLoad_kW * (100 / 100)) * (2 / 3600); // kWh for 2s at full speed
    const optimizedEnergy = (currentLoad_kW * (optimalSpeed / 100)) * (2 / 3600);
    const energySaved = +(currentEnergy - optimizedEnergy).toFixed(5);

    const action = optimalSpeed < 60 ? "REDUCE_SPEED" : optimalSpeed > 85 ? "INCREASE_SPEED" : "MAINTAIN";

    return {
        pumpSpeedPct: +optimalSpeed.toFixed(1),
        action,
        reward,
        energySaved_kWh: Math.max(0, energySaved),
        pressureMaintained: hospitalPressure_bar >= 2.0,
    };
}

// ═══════════════════════════════════════════
// 7. EDGE AI FILTER (TinyML Simulation)
// Random Forest-style outlier rejection
// ═══════════════════════════════════════════

interface EdgeFilterResult {
    accepted: boolean;
    filtered: boolean;
    reason: string;
    correctedFlow?: number;
    correctedPressure?: number;
}

const PHYSICAL_LIMITS = {
    flow: { min: 0, max: 50000 },        // L/min
    pressure: { min: 0, max: 16 },        // bar
    voltage: { min: 180, max: 260 },       // V
    current: { min: 0, max: 15 },          // A
    temperature: { min: -10, max: 85 },    // °C
};

export function edgeFilter(
    flow: number, pressure: number, voltage: number, current: number, temp: number
): EdgeFilterResult {
    // Rule 1: Physical bounds check (sensor malfunction)
    if (flow < PHYSICAL_LIMITS.flow.min || flow > PHYSICAL_LIMITS.flow.max) {
        return { accepted: false, filtered: true, reason: `Flow ${flow} outside physical bounds [${PHYSICAL_LIMITS.flow.min}-${PHYSICAL_LIMITS.flow.max}]` };
    }
    if (pressure < PHYSICAL_LIMITS.pressure.min || pressure > PHYSICAL_LIMITS.pressure.max) {
        return { accepted: false, filtered: true, reason: `Pressure ${pressure} outside physical bounds` };
    }
    if (voltage < PHYSICAL_LIMITS.voltage.min || voltage > PHYSICAL_LIMITS.voltage.max) {
        return { accepted: false, filtered: true, reason: `Voltage ${voltage} out of range — possible power issue` };
    }
    if (temp < PHYSICAL_LIMITS.temperature.min || temp > PHYSICAL_LIMITS.temperature.max) {
        return { accepted: false, filtered: true, reason: `Temperature ${temp}°C outside sensor range` };
    }

    // Rule 2: Negative flow (sensor wired backwards or air in pipe)
    if (flow < 0) {
        return { accepted: true, filtered: true, reason: "Negative flow corrected to 0", correctedFlow: 0, correctedPressure: pressure };
    }

    // Rule 3: Pressure spike without flow change (sensor noise / water hammer)
    // This would be checked against recent history in a real Random Forest
    if (pressure > 10 && flow < 500) {
        return { accepted: true, filtered: true, reason: "Pressure spike likely sensor noise — damped", correctedPressure: pressure * 0.6, correctedFlow: flow };
    }

    return { accepted: true, filtered: false, reason: "Pass" };
}

// ═══════════════════════════════════════════
// 8. PENMAN-MONTEITH ET₀ (Irrigation)
// ═══════════════════════════════════════════

export function penmanMonteithET0(
    temp_C: number = 32,
    humidity_pct: number = 60,
    windSpeed_ms: number = 2.0,
    solarRadiation_MJm2: number = 18
): { et0_mm: number; irrigationNeeded_L: number } {
    // Saturation vapor pressure
    const es = 0.6108 * Math.exp((17.27 * temp_C) / (temp_C + 237.3));
    const ea = es * (humidity_pct / 100);

    // Slope of saturation vapor pressure curve
    const delta = (4098 * es) / Math.pow(temp_C + 237.3, 2);

    // Psychrometric constant (approx for sea level)
    const gamma = 0.0665;

    // Net radiation (simplified — Rn ≈ 0.77 * Rs for clear sky)
    const Rn = 0.77 * solarRadiation_MJm2;
    const G_soil = 0; // Negligible for daily calc

    // FAO Penman-Monteith
    const numerator = 0.408 * delta * (Rn - G_soil) + gamma * (900 / (temp_C + 273)) * windSpeed_ms * (es - ea);
    const denominator = delta + gamma * (1 + 0.34 * windSpeed_ms);
    const et0 = Math.max(0, numerator / denominator);

    // Convert to irrigation need for 1 hectare
    const irrigationNeeded = et0 * 10000 / 1000; // mm * m² = L → m³, * 1000 = L

    return {
        et0_mm: +et0.toFixed(2),
        irrigationNeeded_L: +irrigationNeeded.toFixed(0),
    };
}

// ═══════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════

function getHazenC(material: string, age: number): number {
    const base = HAZEN_C[material] || 120;
    const isPlastic = ["PVC", "CPVC", "HDPE"].includes(material);
    const degradation = isPlastic ? age * 0.25 : age * 0.5;
    return Math.max(60, Math.round(base - degradation));
}

// ═══════════════════════════════════════════
// AGGREGATE: Run all algorithms on a tick
// ═══════════════════════════════════════════

export interface AlgorithmOutputs {
    lstm: { predicted: { flow: number; pressure: number }; anomalyScore: number; confidence: number; isConfirmed: boolean };
    bernoulli: { expectedPressure: number; actualPressure: number; energyGap: number };
    torricelli: { leakFlow_Lmin: number } | null;
    gnn: GNNResult | null;
    tft: DemandForecast[];
    ppo: PPOAction;
    edge: EdgeFilterResult;
    penmanMonteith: { et0_mm: number; irrigationNeeded_L: number };
}

export function runAllAlgorithms(
    flow: number, pressure: number, voltage: number, current: number, temp: number,
    motorTemp: number, pumpLoad: number, isLeaking: boolean, leakNodeId?: string
): AlgorithmOutputs {
    // 1. Edge filter
    const edge = edgeFilter(flow, pressure, voltage, current, temp);

    // Use corrected values if filtered
    const safeFlow = edge.correctedFlow ?? flow;
    const safePressure = edge.correctedPressure ?? pressure;

    // 2. LSTM prediction
    const lstm = lstmPredict(safeFlow, safePressure);

    // 3. Bernoulli (Source → J1 expected pressure)
    const velocity = (safeFlow / 60000) / (Math.PI * 0.25 ** 2); // ~500mm diameter
    const headLoss = 10.67 * Math.pow(safeFlow / 60000, 1.852) / (Math.pow(130, 1.852) * Math.pow(0.5, 4.87)) * 800;
    const expectedP = bernoulliExpectedPressure(safePressure, velocity, 20, velocity * 0.8, 15, headLoss, 12);
    const bernoulli = {
        expectedPressure: expectedP,
        actualPressure: safePressure,
        energyGap: +Math.abs(expectedP - safePressure).toFixed(3),
    };

    // 4. Torricelli (only during leaks)
    const torricelli = isLeaking
        ? torricelliLeakFlow(safePressure * 10.2) // bar to meters of head
        : null;

    // 5. GNN propagation (only during leaks)
    const gnn = isLeaking && leakNodeId
        ? gnnPropagate(leakNodeId, 4.2 - safePressure, {
            R1: 4.5, WTP: 4.3, J1: 4.2, Z1: 4.0, Z2: 3.9,
            Z3: safePressure, J2: 3.8, Z4: 3.7, Z5: 3.6, H1: 3.5,
        })
        : null;

    // 6. TFT demand forecast
    const currentHour = new Date().getHours();
    const isWeekend = [0, 6].includes(new Date().getDay());
    const tft = tftForecast24h(safeFlow, currentHour, temp, isWeekend);

    // 7. PPO pump optimization
    const hospitalPressure = gnn?.nodeImpacts?.["H1"]?.expectedPressure || 3.5;
    const hourlyDemand = [0.75, 0.65, 0.60, 0.55, 0.55, 0.70, 0.90, 1.20, 1.35, 1.15, 1.00, 0.95, 0.90, 0.85, 0.80, 0.85, 0.90, 1.10, 1.25, 1.30, 1.15, 1.00, 0.90, 0.80];
    const ppo = ppoPumpOptimize(pumpLoad, safePressure, hourlyDemand[currentHour] ?? 1.0, motorTemp, hospitalPressure);

    // 8. Penman-Monteith
    const penmanMonteith = penmanMonteithET0(temp);

    return { lstm, bernoulli, torricelli, gnn, tft, ppo, edge, penmanMonteith };
}
