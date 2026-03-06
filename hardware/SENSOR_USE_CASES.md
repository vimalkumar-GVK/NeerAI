# 🧠 NeerAI Sensor Use Cases & Hackathon Strategy

When presenting the NeerAI Edge hardware to judges, it is critical to explain **why** each sensor is there and how it feeds into the AI models. 

Here is the exact breakdown of your prototype's sensors and what you should say they do.

---

## 1. The Water Sensors (The Core Problem)

### 🌊 YF-S401 Water Flow Sensor (GPIO 4)
* **What it measures:** The velocity and volume of water flowing through the pipe.
* **Why we need it:** To detect massive water loss. If the flow rate out of a reservoir is 100 L/min, but the destination node only receives 60 L/min, the system instantly flags a 40% Non-Revenue Water (NRW) loss.
* **AI Connection:** This data is fed into the **LSTM model**. The AI learns the diurnal (daily) pattern of flow (e.g., high flow in the morning, low flow at night). If high flow happens at 3 AM, the LSTM flags it as an anomaly/burst.

### 🎛️ Relay Module (GPIO 27)
* **What it does:** Acts as an automated isolation valve or pump shut-off.
* **Why we need it:** Hackathon judges love *actionable* solutions. We don't just detect leaks; we isolate them.
* **AI Connection:** The **Constitutional AI (PPO Agent)** triggers this relay to shut off water to a leaking zone, *unless* that zone contains a hospital, in which case it keeps it open and sends an emergency alert instead.

---

## 2. The Power/Energy Sensors (The Water-Energy Nexus)

*One of NeerAI's biggest selling points is SDG 7 and SDG 13 (saving electricity by not pumping water through leaking pipes).*

### ⚡ ZMPT101B (Voltage) & ACS712 (Current)
* **What they measure:** The total AC power consumption of the main water pump.
* **Why we need them:** To prove the "Water-Energy Nexus." If a pipe is leaking, the pump has to work 30% harder to maintain pressure, drawing massive excess current. 
* **AI Connection:** The **Temporal Fusion Transformer (TFT)** correlates sudden spikes in pump current (watts) with drops in water flow. This proves to municipal bodies that fixing leaks saves them millions in electricity bills.

---

## 3. The Environmental / Transmission Sensors

### 🌡️ MAX6675 Thermocouple (Temperature)
* **What it measures:** The physical temperature of the water pump motor.
* **Why we need it:** Predictive maintenance. If a pump runs dry (because a valve is closed or a reservoir is empty), the motor will overheat and burn out. The MAX6675 detects this heat spike and shuts the relay off before the hardware is destroyed.

### 📡 LoRa SX1276 (Long Range Radio)
* **What it does:** Transmits sensor data over 5-10 kilometers without needing Wi-Fi or Cellular networks.
* **Why we need it:** Water pipes are often underground or in remote rural areas with zero internet.
* **AI Connection:** Proves that NeerAI can be deployed anywhere in Tamil Nadu at a fraction of the cost of traditional cellular SCADA systems.

---

## 🛑 How to Handle The Missing "Pressure Sensor"

In our Pitch Document, we talk heavily about "Negative Pressure Waves" (NPW) and Bernoulli's equation to pinpoint leaks. However, high-speed 1000Hz analog pressure transducers (like the HK1100C) are expensive and hard to source quickly. 

**Since you DO NOT have a pressure sensor, here are 3 ways to handle this in your presentation:**

### Approach 1: The "Mathematical Proxy" (Best for Judges)
Tell the judges: *"For this MVP prototype, we are using the YF-S401 Flow Sensor as a proxy for pressure. According to Bernoulli's principle and the Pipe Friction formulas, Flow Velocity and Pressure are mathematically correlated. In our prototype, a sudden spike in flow velocity combined with a total volume mismatch simulates the pressure drop data that our AI expects."*

### Approach 2: Software Simulation (The Digital Twin)
You can inject realistic pressure data via software to trigger the NeerLLM AI. 
* You actually have this ready! The 597,000 row pitch datasets (`sensor_telemetry.csv`) we generated earlier contain highly realistic, mathematically simulated pressure readings. 
* **Action:** Demonstrate the physical hardware working for *Flow and Pump Energy*, but show the *Pressure and Leak Pinpointing* taking place on the web dashboard using the synthetic dataset.

### Approach 3: Add an I2C Potentiometer (Physical Fake)
If you want to physically turn a knob during the demo to simulate a pressure drop:
1. Connect a simple 10k Rotary Potentiometer to **GPIO 32** (or any free analog pin).
2. Write 3 lines of code in the ESP32 to map the analog read (0-4095) to a pressure value (0.0 to 5.0 bar).
3. During the pitch, say *"This dial simulates the analog output of an industrial HK1100C pressure transducer. When I turn it down, watch the Edge AI instantly trigger a structural integrity alert."* 

*(If you want to do Approach 3, let me know and I will add the code to `NeerAI_SensorNode.ino` right now!)*
