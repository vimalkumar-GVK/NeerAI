// ═══════════════════════════════════════════
// NeerAI — ThingSpeak Cloud Integration
// ═══════════════════════════════════════════
//
// ThingSpeak Channel Field Mapping:
//   Field 1 = Flow Rate (L/min)
//   Field 2 = Pressure (bar)
//   Field 3 = Voltage (V)
//   Field 4 = Current (A)
//   Field 5 = Temperature (°C)
//   Field 6 = Pump Load (kW)
//   Field 7 = System Status (0=Normal, 1=Leak, 2=Resolved)
//   Field 8 = Water Saved (Liters)
//
// Setup:
// 1. Go to https://thingspeak.com → Sign Up / Log In
// 2. Create a New Channel → Name: "NeerAI Sensor Grid"
// 3. Enable Fields 1-8 with the names above
// 4. Copy the "Write API Key" and "Channel ID"
// 5. Set them in your .env file
// ═══════════════════════════════════════════

const THINGSPEAK_WRITE_KEY = (process.env.THINGSPEAK_WRITE_KEY || "").trim();
const THINGSPEAK_READ_KEY = (process.env.THINGSPEAK_READ_KEY || "").trim();
const THINGSPEAK_CHANNEL_ID = (process.env.THINGSPEAK_CHANNEL_ID || "").trim();
const THINGSPEAK_BASE = "https://api.thingspeak.com";

if (!THINGSPEAK_WRITE_KEY) console.log("[THINGSPEAK] ⚠️ No THINGSPEAK_WRITE_KEY set in .env — cloud push disabled");
if (!THINGSPEAK_READ_KEY) console.log("[THINGSPEAK] ⚠️ No THINGSPEAK_READ_KEY set in .env — cloud read disabled");

// Rate limiter: ThingSpeak free tier allows 1 update per 15 seconds
let lastPushTime = 0;
const MIN_INTERVAL_MS = 16000; // 16 seconds to be safe

// ═══ Push to ThingSpeak ═══

/** Push sensor data to ThingSpeak (respects 15-sec rate limit) */
export async function pushToThingSpeak(data: {
    flow?: number;
    pressure?: number;
    voltage?: number;
    current?: number;
    temperature?: number;
    pumpLoad?: number;
    status?: number;
    waterSaved?: number;
}) {
    if (!THINGSPEAK_WRITE_KEY) return { skipped: true, reason: "no_key" };

    const now = Date.now();
    if (now - lastPushTime < MIN_INTERVAL_MS) {
        return { skipped: true, nextAllowedIn: MIN_INTERVAL_MS - (now - lastPushTime) };
    }

    const params = new URLSearchParams();
    params.set("api_key", THINGSPEAK_WRITE_KEY);
    if (data.flow !== undefined) params.set("field1", String(data.flow));
    if (data.pressure !== undefined) params.set("field2", String(data.pressure));
    if (data.voltage !== undefined) params.set("field3", String(data.voltage));
    if (data.current !== undefined) params.set("field4", String(data.current));
    if (data.temperature !== undefined) params.set("field5", String(data.temperature));
    if (data.pumpLoad !== undefined) params.set("field6", String(data.pumpLoad));
    if (data.status !== undefined) params.set("field7", String(data.status));
    if (data.waterSaved !== undefined) params.set("field8", String(data.waterSaved));

    try {
        const res = await fetch(`${THINGSPEAK_BASE}/update?${params.toString()}`);
        const entryId = await res.text();
        lastPushTime = now;
        console.log(`[THINGSPEAK] Pushed entry #${entryId}`);
        return { ok: true, entryId: parseInt(entryId) };
    } catch (err: any) {
        console.error("[THINGSPEAK] Push failed:", err.message);
        return { ok: false, error: err.message };
    }
}

// ═══ Fetch from ThingSpeak ═══

/** Fetch the latest entry from ThingSpeak */
export async function fetchLatest() {
    if (!THINGSPEAK_READ_KEY || !THINGSPEAK_CHANNEL_ID) return null;
    try {
        const res = await fetch(
            `${THINGSPEAK_BASE}/channels/${THINGSPEAK_CHANNEL_ID}/feeds/last.json?api_key=${THINGSPEAK_READ_KEY}`
        );
        return await res.json();
    } catch (err: any) {
        console.error("[THINGSPEAK] Fetch failed:", err.message);
        return null;
    }
}

/** Fetch the last N entries from ThingSpeak */
export async function fetchHistory(count: number = 100) {
    if (!THINGSPEAK_READ_KEY || !THINGSPEAK_CHANNEL_ID) return null;
    try {
        const res = await fetch(
            `${THINGSPEAK_BASE}/channels/${THINGSPEAK_CHANNEL_ID}/feeds.json?api_key=${THINGSPEAK_READ_KEY}&results=${count}`
        );
        return await res.json();
    } catch (err: any) {
        console.error("[THINGSPEAK] History fetch failed:", err.message);
        return null;
    }
}

/** Get ThingSpeak channel info */
export async function getChannelInfo() {
    if (!THINGSPEAK_READ_KEY || !THINGSPEAK_CHANNEL_ID) return null;
    try {
        const res = await fetch(
            `${THINGSPEAK_BASE}/channels/${THINGSPEAK_CHANNEL_ID}/feeds.json?api_key=${THINGSPEAK_READ_KEY}&results=1`
        );
        const data: any = await res.json();
        return data.channel || null;
    } catch (err: any) {
        return null;
    }
}

export { THINGSPEAK_CHANNEL_ID, THINGSPEAK_READ_KEY };
