import { initializeApp } from "firebase/app";
import { getDatabase, ref, set, push, onValue, get, child, update } from "firebase/database";

// ═══════════════════════════════════════════
// NeerAI Firebase Configuration
// ═══════════════════════════════════════════
// 
// To use this, create a Firebase project at https://console.firebase.google.com
// then enable "Realtime Database" and paste your config below.
//
// Steps:
// 1. Go to Firebase Console → Create Project → "NeerAI"
// 2. Go to "Build" → "Realtime Database" → "Create Database" → Start in Test Mode
// 3. Go to Project Settings (gear icon) → "General" → "Your apps" → Add Web App
// 4. Copy the firebaseConfig object and paste it below
// ═══════════════════════════════════════════

const firebaseConfig = {
    apiKey: process.env.FIREBASE_API_KEY || "YOUR_API_KEY",
    authDomain: process.env.FIREBASE_AUTH_DOMAIN || "YOUR_PROJECT.firebaseapp.com",
    databaseURL: process.env.FIREBASE_DB_URL || "https://YOUR_PROJECT-default-rtdb.firebaseio.com",
    projectId: process.env.FIREBASE_PROJECT_ID || "YOUR_PROJECT_ID",
    storageBucket: process.env.FIREBASE_STORAGE_BUCKET || "YOUR_PROJECT.appspot.com",
    messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID || "000000000000",
    appId: process.env.FIREBASE_APP_ID || "YOUR_APP_ID",
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

// ═══ Push Functions (ESP32 → Cloud) ═══

/** Push a single sensor reading to Firebase */
export async function pushTelemetry(nodeId: string, data: any) {
    const telRef = ref(db, `telemetry/${nodeId}`);
    await set(telRef, { ...data, timestamp: Date.now() });

    // Also push to history (last 100 entries)
    const histRef = ref(db, `history/${nodeId}`);
    await push(histRef, { ...data, timestamp: Date.now() });
}

/** Push the full system state to Firebase */
export async function pushSystemState(state: any) {
    const stateRef = ref(db, "system/state");
    await set(stateRef, { ...state, lastUpdated: Date.now() });
}

/** Push an event/alert to Firebase */
export async function pushEvent(event: any) {
    const eventsRef = ref(db, "events");
    await push(eventsRef, { ...event, timestamp: Date.now() });
}

// ═══ Fetch Functions (Cloud → Dashboard) ═══

/** Get current system state from Firebase */
export async function fetchSystemState() {
    const snapshot = await get(child(ref(db), "system/state"));
    return snapshot.exists() ? snapshot.val() : null;
}

/** Get latest telemetry for a node */
export async function fetchNodeTelemetry(nodeId: string) {
    const snapshot = await get(child(ref(db), `telemetry/${nodeId}`));
    return snapshot.exists() ? snapshot.val() : null;
}

/** Subscribe to real-time state changes */
export function onStateChange(callback: (state: any) => void) {
    const stateRef = ref(db, "system/state");
    return onValue(stateRef, (snapshot) => {
        if (snapshot.exists()) callback(snapshot.val());
    });
}

/** Subscribe to real-time events */
export function onNewEvent(callback: (event: any) => void) {
    const eventsRef = ref(db, "events");
    return onValue(eventsRef, (snapshot) => {
        if (snapshot.exists()) {
            const events = snapshot.val();
            const keys = Object.keys(events);
            const lastKey = keys[keys.length - 1];
            if (lastKey) {
                const latest = events[lastKey];
                callback(latest);
            }
        }
    });
}

export { db, ref, set, get, update };
