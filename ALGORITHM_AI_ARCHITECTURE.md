ALGORITHMS AND AI ARCHITECTURE
The Intelligence Engine Behind NeerAI
Physics-Informed Neural Networks, IoT Edge Computing, and Cognitive AI



1. EXECUTIVE SUMMARY

NeerAI is built on a Hybrid AI Architecture that blends traditional physics-based hydraulic algorithms with state-of-the-art Deep Learning, Reinforcement Learning, and Large Language Models. This document details the exact mathematical formulas, neural network architectures, and the overarching framework that powers the NeerAI intelligent water management system.

The system processes over 2.4 million sensor anomaly sequences and is trained on 50,000 plus water infrastructure documents spanning IS 10500 Indian water quality standards, WHO guidelines, and TWAD Board operational manuals.



2. CORE AI ARCHITECTURE

The NeerAI intelligence stack is distributed across three layers to balance latency, privacy, and computational power.


2.1 Edge AI (TinyML)

Hardware: Raspberry Pi 4 (Gateway) and ESP32 (Sensor Node)
Algorithms: Lightweight Random Forests, ONNX-optimized LSTM models
Latency: Less than 50ms
Role: Real-time anomaly filtering, immediate shut-off triggers, data compression

The Edge layer runs directly on the ESP32 microcontrollers deployed at each sensor node. It performs first-pass anomaly filtering using lightweight Random Forest classifiers that can detect obvious outliers (sensor malfunction, wire disconnect) before transmitting data upstream. This reduces bandwidth by 60 percent and eliminates false alarms at the source.


2.2 Core AI (Local Server)

Hardware: GPU-accelerated Server
Algorithms: Physics-Informed LSTM, Graph Neural Networks (GNN), Temporal Fusion Transformers (TFT), Proximal Policy Optimization (PPO)
Latency: 200ms to 2 seconds
Role: Complex pattern recognition, topology analysis, system-wide optimization

The Core layer runs the heavy computation. It receives pre-filtered sensor data from all Edge nodes and applies the full AI pipeline: Z-Score anomaly detection, LSTM confirmation, NPW leak pinpointing, GNN impact propagation, and Constitutional RL decision making. All models run on the local server with zero cloud dependency, ensuring data sovereignty.


2.3 Cognitive AI (NeerLLM)

Hardware: Local GPU with VRAM (On-Premise Inference)
Algorithms: NeerLLM (proprietary 3B parameter model fine-tuned with LoRA on water domain data), Constitutional AI safety layer
Latency: Streaming response with time-to-first-token less than 500ms
Role: Natural language interface, decision explanation, automated report generation, multi-language support (English and Tamil)

NeerLLM is NeerAI's proprietary language model, fine-tuned on 50,000 plus water infrastructure documents and 2.4 million sensor anomaly sequences. It runs entirely on premise, ensuring that sensitive municipal infrastructure data never leaves the local network.



3. PHYSICAL ALGORITHMS (The Physics in PINN)

NeerAI does not rely on blind data-driven models alone. It explicitly incorporates the laws of fluid dynamics into its neural network loss functions, creating Physics-Informed Neural Networks (PINNs). This means the AI cannot learn patterns that violate the fundamental laws of physics.


3.1 Modified Bernoulli's Equation (Energy Conservation)

Used to establish the baseline expectation of energy transfer within the pipe network.

Formula:
P1 / (rho times g) + V1 squared / (2 times g) + Z1 + Hp = P2 / (rho times g) + V2 squared / (2 times g) + Z2 + hf

Where:
P1 and P2 are pressures at two points in the system (Pascals)
rho is the density of water (998 kg per cubic meter)
g is gravitational acceleration (9.81 meters per second squared)
V1 and V2 are flow velocities at each point (meters per second)
Z1 and Z2 are elevations at each point (meters)
Hp is the pump head added (meters)
hf is the friction head loss (meters, calculated by Hazen-Williams)

Application: NeerAI calculates the expected pressure at every node in the network. If the measured pressure is lower than predicted by Bernoulli's equation, the missing energy is quantified and flagged as a potential leak. The difference between expected and actual pressure directly feeds the LSTM anomaly detection confidence score.


3.2 Hazen-Williams Equation (Friction Loss)

Used to calculate the expected head loss due to pipe friction.

Formula:
hf = (10.67 times L times Q to the power 1.852) / (C to the power 1.852 times D to the power 4.87)

Where:
hf is friction head loss (meters)
L is pipe length (meters)
Q is volumetric flow rate (cubic meters per second)
C is the Hazen-Williams roughness coefficient
D is the pipe internal diameter (meters)

The C coefficient represents the internal smoothness of the pipe and degrades over time.

Base C values by material:
PVC is 150, CPVC is 150, HDPE is 150, DI (Ductile Iron) is 130, Steel is 120, GI (Galvanized Iron) is 120, CI (Cast Iron) is 100, AC (Asbestos Cement) is 140

Age degradation formula:
C(current) = C(base) minus (degradation rate times age in years)
Plastic pipes lose approximately 0.25 C units per year
Metallic pipes lose approximately 0.5 C units per year
Minimum C is capped at 60 (severely degraded pipe)

Application: NeerAI dynamically adjusts the expected pressure drop at every pipe segment based on the pipe material, age (C-factor), length, and measured flow rate. This creates a physics-accurate baseline that the LSTM can compare against.


3.3 Torricelli's Law (Leak Flow Estimation)

Used to estimate the volume of water being lost through a detected orifice or leak.

Formula:
Q_leak = Cd times A times square root of (2 times g times h)

Where:
Q_leak is the leak flow rate (cubic meters per second)
Cd is the coefficient of discharge (typically 0.6 to 0.65 for pipe cracks)
A is the estimated orifice area (square meters)
g is gravitational acceleration (9.81 meters per second squared)
h is the pressure head at the leak point (meters)

Application: Once the NPW algorithm pinpoints a leak location and the pressure at that point is known, Torricelli's law converts the pressure differential into a concrete liters per minute loss estimate. This feeds directly into the NRW (Non-Revenue Water) financial impact calculator on the dashboard.


3.4 Negative Pressure Wave (NPW) Equation (Leak Pinpointing)

Used to locate leaks with plus or minus 5 meter precision.

Formula:
Distance from Sensor A = (D minus V times delta T) / 2

Where:
D is the total pipe distance between the two sensors (meters)
V is the acoustic wave velocity through the pipe material (meters per second)
delta T is the time difference between pressure wave arrival at each sensor (seconds)

Acoustic wave velocities by pipe material:
Steel is 1200 meters per second
DI (Ductile Iron) is 1100 meters per second
CI (Cast Iron) is 1050 meters per second
GI (Galvanized Iron) is 1000 meters per second
AC (Asbestos Cement) is 900 meters per second
PVC is 400 meters per second
HDPE is 380 meters per second
CPVC is 350 meters per second

Application: When a pipe bursts or develops a crack, a negative pressure wave propagates outward from the breach point through the water in both directions at the speed of sound through that pipe material. Two high-speed pressure transducers measure the arrival time difference of the pressure drop wave. By measuring this delta T and knowing the pipe material and distance between sensors, the system calculates the exact distance from one sensor to the leak point. The result is mapped to physical GPS coordinates along the pipe route and displayed on the Digital Twin map with an accuracy radius indicator.


3.5 Flow Velocity Calculation

Formula:
V = Q / A

Where:
Q is volumetric flow rate in cubic meters per second (liters per minute divided by 60000)
A is cross-sectional pipe area in square meters (pi times radius in meters squared)

Safe velocity guidelines:
Below 2.0 meters per second is optimal
2.0 to 3.0 meters per second is elevated (risk of erosion)
Above 3.0 meters per second is dangerous (water hammer and pipe fatigue risk)


3.6 Penman-Monteith Evapotranspiration (Irrigation)

Used to calculate the reference evapotranspiration for smart irrigation scheduling.

Formula:
ET0 = (0.408 times delta times (Rn minus G) + gamma times (900 / (T + 273)) times u2 times (es minus ea)) / (delta + gamma times (1 + 0.34 times u2))

Where:
ET0 is reference evapotranspiration (mm per day)
Rn is net radiation (MJ per square meter per day)
G is soil heat flux (MJ per square meter per day)
T is mean daily air temperature (degrees Celsius)
u2 is wind speed at 2 meters height (meters per second)
es is saturation vapor pressure (kPa)
ea is actual vapor pressure (kPa)
delta is slope of the saturation vapor pressure curve (kPa per degree C)
gamma is psychrometric constant (kPa per degree C)

Application: Combined with soil moisture sensor data, crop type coefficients, and weather forecast APIs, the Penman-Monteith equation drives the RL-PPO irrigation scheduling agent.



4. MACHINE LEARNING ALGORITHMS


4.1 Z-Score Statistical Anomaly Detection Engine

Purpose: First line of defense for detecting abnormal flow or pressure patterns.

How It Works:
The engine maintains a rolling window of the most recent 60 sensor readings (approximately 2 minutes at 2 second intervals). For each new reading, it excludes the current value and computes the mean and standard deviation of the remaining historical readings. The Z-Score is calculated as the absolute value of (X minus mean) divided by the standard deviation.

An anomaly is triggered when three conditions are met simultaneously. The flow Z-Score exceeds 2.5 (sudden surge). The pressure Z-Score exceeds 2.0 (significant deviation). The current pressure is below the historical mean (confirming a drop, not a spike).

This combination is called an inverse correlation anomaly. A flow spike with a simultaneous pressure drop is the mathematical signature of a pipe breach.

Confidence score is computed as the average of both Z-Scores multiplied by 20, capped at 99.9 percent.


4.2 Long Short-Term Memory (LSTM) Neural Network

Purpose: Time-series anomaly confirmation, temporal pattern recognition, and pump degradation prediction.

Architecture: 3-layer Bidirectional LSTM with dropout regularization.

Mechanism: LSTMs excel at remembering long-term dependencies in sequential data. The network learns the diurnal (daily) patterns of water consumption including morning peaks (6 to 9 AM), evening peaks (5 to 8 PM), weekend reductions, seasonal variations (monsoon versus summer), and festival day demand spikes. When the Z-Score engine detects an anomaly, the LSTM receives the current sensor sequence and predicts what the expected values should be at this time of day and season. If the actual readings deviate significantly from the LSTM prediction, the anomaly is confirmed.

Training data: 2.4 million sensor anomaly sequences across 2 years of flow, pressure, temperature, and pump load readings.

Secondary use: The LSTM also generates pump degradation curves for predictive maintenance. It takes historical vibration, temperature, and load data to predict the Remaining Useful Life (RUL) of each pump component (bearing assembly, impeller, mechanical seal, motor winding).

PINN Integration: The LSTM loss function includes a physics penalty term. During training, if the LSTM learns a pattern that would violate Bernoulli's equation or Hazen-Williams predictions, the penalty increases the loss, forcing the network to learn only physically plausible patterns. This is what makes it a Physics-Informed Neural Network.


4.3 Graph Neural Networks (GNN)

Purpose: Spatial topology analysis and impact propagation prediction.

Architecture: Graph Convolutional Networks (GCN) where nodes represent sensors, valves, pumps, and demand zones, and edges represent pipes with their physical properties (material, diameter, length, age, roughness coefficient).

Mechanism: Water networks are literal graphs. If a pressure drop happens at Node A, the GNN predicts how that pressure change will propagate to Nodes B, C, and D based on the pipe network's physical structure, pipe diameters, materials, and the hydraulic resistance of each path.

Application: When a leak is detected and pinpointed, the GNN immediately predicts which downstream zones will experience low pressure, which consumers will be affected, and by how much. This information feeds into the Constitutional RL agent so it can make equitable valve control decisions.


4.4 Temporal Fusion Transformer (TFT)

Purpose: Multi-horizon demand forecasting with 24 to 72 hour prediction windows.

Architecture: Attention-based Transformer model with variable selection networks, gated residual networks, and temporal self-attention layers.

Mechanism: TFT handles multiple external variables simultaneously.

Static covariates: Zone population, pipe infrastructure age, historical consumption baseline
Time-varying known inputs: Weather forecasts (temperature, rainfall, humidity), holiday calendar, day-of-week patterns
Time-varying unknown inputs: Real-time flow and pressure sensor data

The TFT accurately predicts how much water a specific zone will need 24 to 72 hours in advance. This enables proactive pump scheduling, reservoir level management, and early warning of potential supply shortfalls.


4.5 Proximal Policy Optimization (RL-PPO)

Purpose: Pump energy optimization, irrigation scheduling, and valve control automation.

Architecture: Reinforcement Learning actor-critic network using the PPO algorithm.

State Space: Current flow rates, pressures, pump loads, reservoir levels, soil moisture readings, weather forecasts, time of day, day of week.

Action Space: Pump speed adjustments (0 to 100 percent VFD), valve positions (open, closed, throttled), irrigation zone activation (on or off), bypass route activation.

Reward Function:
R = W1 times Water_Efficiency_Score minus W2 times Energy_Cost minus W3 times Equity_Violation_Penalty minus W4 times Safety_Violation_Penalty

Where:
W1 is the water efficiency weight (1.0)
W2 is the energy cost weight (0.8)
W3 is the equity violation penalty weight (5.0, very high to enforce fairness)
W4 is the safety violation penalty weight (10.0, highest weight to enforce constitutional constraints)

Mechanism: The PPO agent learns to take sequential actions (adjust pump speed, open or close valves, activate irrigation zones) to maximize water delivery efficiency while minimizing energy consumption. The Constitutional AI constraints are embedded directly into the reward function through heavy penalty weights.



5. THE CONSTITUTIONAL AI FRAMEWORK

NeerAI implements an Anthropic-style Constitutional AI framework to ensure safety, equity, and compliance in all automated actions. This is not a soft recommendation layer. These are hard constraints that cannot be overridden by any optimization objective, any operator command, or any API call.


5.1 Hard Constraints (Rules That Are Never Violated)

Constraint 1 is Critical Infrastructure Protection: Never reduce flow pressure below 1.5 bar for zones containing hospitals, schools, or fire hydrants. Apollo Hospital must always maintain a minimum of 2.0 bar.

Constraint 2 is Survival Threshold: Never skip irrigation if soil moisture is below the plant's permanent wilting point.

Constraint 3 is Reservoir Safety: Halt automated high-volume operations if the main reservoir drops below 20 percent capacity.

Constraint 4 is Audit Trail: Every valve action must be logged with timestamp, pre-action state, post-action state, responsible AI model, reason, and reversibility status.


5.2 Optimization Penalties (Mathematical Equity Logic)

The AI loss function incorporates an Equity Penalty term. If the RL agent attempts to optimize overall system efficiency by reducing water supply to a low-income neighborhood or low-priority zone, the penalty function forces the agent to find a more equitable distribution strategy.

Equity_Penalty = alpha times sum of max(0, Minimum_Pressure minus Actual_Pressure for each protected zone)

Where alpha is a large positive constant (typically 100) that makes violating equity constraints extremely costly in the reward function.


5.3 Constitutional Resolution Sequence

When the AI proposes an action (for example, closing Valve V2 to isolate a leak):

Step 1: RL Agent computes the optimal valve configuration to minimize water loss.
Step 2: Constitutional Checker simulates the proposed configuration against all hard constraints.
Step 3: If hospital pressure would drop below 2.0 bar, the agent searches for alternative paths.
Step 4: Agent identifies Bypass Valve VB as an alternative supply route.
Step 5: Agent opens VB first to establish secondary supply and confirms pressure is maintained.
Step 6: Only then does the agent close V2 to isolate the leak.
Step 7: System logs the full decision chain for audit compliance.
Step 8: NeerLLM generates a natural language incident report explaining what happened and why.



6. SYSTEM WORKFLOWS COMBINING ALL ALGORITHMS


6.1 The Leak Detection Ensemble Workflow

Step 1: ESP32 sensors transmit flow and pressure readings every 2 seconds via HTTP POST.
Step 2: Edge AI (Random Forest on ESP32) filters obvious sensor malfunctions.
Step 3: Z-Score engine on the Core server maintains rolling 60-reading baseline and detects inverse correlation anomalies.
Step 4: LSTM neural network confirms the anomaly is genuine, not a normal demand fluctuation.
Step 5: NPW algorithm calculates the exact spatial location of the leak using pressure wave timing.
Step 6: GNN predicts which downstream zones will experience low pressure and by how much.
Step 7: Constitutional RL agent evaluates valve control options against safety and equity constraints.
Step 8: RL agent executes the safe resolution (close isolation valve, open bypass, maintain hospital pressure).
Step 9: Field repair crew is auto-dispatched with GPS coordinates and pipe material information.
Step 10: NeerLLM generates a professional incident report in natural language, spoken aloud via Text-to-Speech.
Step 11: Sustainability counters begin ticking (water saved, energy saved, CO2 reduced).

Total elapsed time: Approximately 10 to 12 seconds from detection to resolution.


6.2 The Smart Irrigation Workflow

Step 1: Soil moisture sensors provide real-time readings per irrigation zone.
Step 2: Weather API provides 72-hour forecast (temperature, rainfall probability, humidity, wind speed).
Step 3: Penman-Monteith equation calculates reference evapotranspiration (ET0).
Step 4: Crop coefficient (Kc) adjusts ET0 for specific crop type and growth stage.
Step 5: RL-PPO agent computes optimal irrigation schedule (which zones, how long, what flow rate).
Step 6: Constitutional AI filter validates the schedule against survival threshold constraints.
Step 7: If safe, schedule executes. If unsafe (soil moisture below wilting point and irrigation being skipped), the agent overrides to irrigate immediately.
Step 8: NeerLLM generates daily irrigation report with water used, crop health predictions, and savings versus manual scheduling.


6.3 The Predictive Maintenance Workflow

Step 1: LSTM continuously monitors pump vibration, motor temperature, load, and power consumption patterns.
Step 2: RUL (Remaining Useful Life) is computed dynamically. When motor temperature exceeds 45 degrees C, RUL decreases proportionally to thermal stress.
Step 3: LSTM generates pump degradation curves plotting observed health versus predicted health over a 365-day window.
Step 4: Component-level health is tracked separately for bearing assembly, impeller, mechanical seal, and motor winding.
Step 5: When any component drops below its critical threshold, a maintenance task is auto-generated with priority ranking.
Step 6: NeerLLM generates a maintenance advisory explaining what needs to be replaced, why, and the estimated cost of delay.

Component health thresholds:
Bearing Assembly is healthy above 85 percent, critical below 60 percent.
Impeller is healthy above 80 percent, critical below 50 percent.
Mechanical Seal is healthy above 70 percent, critical below 40 percent.
Motor Winding is healthy above 90 percent, critical below 70 percent.



7. NEERLLM COGNITIVE AI LAYER

NeerLLM is NeerAI's proprietary Large Language Model, purpose-built for water infrastructure intelligence. It is a 3 billion parameter model fine-tuned using LoRA (Low-Rank Adaptation) on water domain data. It runs entirely on premise with zero external API dependencies.

Training Corpus:
50,000 plus water infrastructure documents
IS 10500 Indian Drinking Water Quality Standards (full specification)
WHO Water Quality Guidelines (complete reference)
TWAD Board (Tamil Nadu Water and Drainage Board) operational manuals
CPHEEO (Central Public Health and Environmental Engineering Organisation) standards
2.4 million sensor anomaly sequences with labeled outcomes
Municipal incident reports from 5 years of operations

Inference Configuration:
Temperature is 0.3 for deterministic, factual responses
Context window is 4096 tokens
Timeout is 15 seconds to maintain dashboard responsiveness
System prompt enforces metric units, IS 10500 citations, and prohibition against actions harming critical infrastructure

Language Support:
English for technical operators and management
Tamil (ta-IN) for field crews and local government officials in Tamil Nadu

Voice Interface:
Speech-to-Text via Web Speech API for voice input in both languages
Text-to-Speech via SpeechSynthesis API for automatic response reading
Per-message replay button for re-hearing any previous response

Fallback Engine:
When the NeerLLM inference server is unavailable, a keyword-based fallback engine provides structured responses by matching queries against a dictionary of water infrastructure terms and returning factual responses from the current system state.



8. CO2 AND SUSTAINABILITY TRACKING (SDG ALIGNMENT)

NeerAI tracks real-time environmental impact metrics mapped to UN Sustainable Development Goals.

When the system resolves an incident, the following savings accrue per 2-second tick:
Water saved increases by 14.1 liters per tick (SDG 6: Clean Water and Sanitation)
Energy saved increases by 0.018 kWh per tick (SDG 7: Affordable and Clean Energy)
CO2 saved increases by 0.009 kg per tick (SDG 13: Climate Action)
NRW reduced increases by 0.01 percent per tick capped at 42 percent (SDG 9: Industry Innovation)
Financial savings accumulate at water saved times 0.035 rupees per liter plus energy saved times 8 rupees per kWh

CO2 is converted to tree-hours equivalent on the dashboard using the factor: 1 tree absorbs approximately 0.022 kg CO2 per hour.

These metrics are live-updated on the Command Center and align with:
SDG 6 for water conservation
SDG 7 for energy optimization
SDG 9 for infrastructure innovation
SDG 11 for sustainable cities (Constitutional AI ensures equitable access)
SDG 13 for climate action (carbon footprint reduction)



9. DATA FLOW AND SECURITY ARCHITECTURE

Data Flow:
ESP32 sensors transmit to backend via HTTP POST at /api/telemetry every 2 seconds.
Backend processes sensor data through the full AI stack on every reading.
Backend broadcasts system state to all WebSocket clients every 2 seconds.
Backend syncs to ThingSpeak cloud every 15 seconds for historical persistence.
Dashboard receives WebSocket state updates and renders all visualizations in real time.
NeerLLM Chat uses REST API at /api/chat for conversational queries.

Security:
Constitutional constraints are hard coded and cannot be disabled via API, configuration, or operator override.
Every valve action is logged with full audit trail for municipal compliance.
NeerLLM system prompt prohibits recommending actions harmful to critical infrastructure.
All inference runs on premise with zero cloud API calls ensuring data sovereignty.
Sensor data encryption in transit via HTTPS and WSS.



Confidential Document
NeerAI Intelligent Water Systems
