"""
NeerAI — Pitch Dataset Generator
Generates 127,000+ realistic records across 9 CSV files
All data simulates Tamil Nadu water infrastructure
"""

import csv
import random
import math
import os
from datetime import datetime, timedelta

random.seed(42)

# Output directory
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "datasets", "pitch-data")
os.makedirs(OUT, exist_ok=True)

# ============ TAMIL NADU REFERENCE DATA ============

DISTRICTS = [
    "Chennai", "Coimbatore", "Madurai", "Tiruchirappalli", "Salem",
    "Tirunelveli", "Thanjavur", "Erode", "Vellore", "Thoothukudi"
]

ZONES = {
    "Chennai": ["T.Nagar", "Adyar", "Anna Nagar", "Mylapore", "Perambur", "Tondiarpet", "Guindy", "Velachery"],
    "Coimbatore": ["RS Puram", "Gandhipuram", "Peelamedu", "Singanallur", "Saibaba Colony"],
    "Madurai": ["Anna Nagar", "KK Nagar", "Sellur", "Vilangudi", "Thirupparankundram"],
    "Tiruchirappalli": ["Cantonment", "Srirangam", "Woraiyur", "Thillai Nagar"],
    "Salem": ["Fairlands", "Hasthampatti", "Suramangalam", "Ammapet"],
    "Tirunelveli": ["Palayamkottai", "Melapalayam", "Tirunelveli Town"],
    "Thanjavur": ["Medical College", "Railway Station", "Big Temple Area"],
    "Erode": ["Perundurai", "Bhavani", "Gobichettipalayam"],
    "Vellore": ["Katpadi", "Sathuvachari", "Town Area"],
    "Thoothukudi": ["Harbour Area", "Millerpuram", "Bryant Nagar"],
}

PIPE_MATERIALS = ["CI", "DI", "PVC", "HDPE", "GI", "AC"]
CROP_TYPES = ["Rice (Paddy)", "Sugarcane", "Banana", "Groundnut", "Cotton", "Coconut", "Millets", "Tomato", "Onion", "Brinjal"]
GROWTH_STAGES = ["Germination", "Vegetative", "Flowering", "Fruiting", "Harvest"]
ALERT_TYPES = ["leak_detected", "pressure_anomaly", "quality_failure", "temperature_high", "flow_anomaly", "power_failure", "sensor_offline", "night_flow_excess"]
SEVERITIES = ["low", "medium", "high", "critical"]

# Generate node IDs
NODES = []
for dist in DISTRICTS:
    for zone in ZONES[dist]:
        for i in range(1, random.randint(3, 6)):
            node_id = f"NEER-{dist[:3].upper()}-{zone[:3].upper()}-{i:02d}"
            NODES.append({
                "node_id": node_id,
                "district": dist,
                "zone": zone,
                "lat": round(random.uniform(8.0, 13.5), 6),
                "lng": round(random.uniform(76.5, 80.5), 6),
            })

print(f"Total nodes: {len(NODES)}")


def diurnal_factor(hour):
    """Simulate daily water usage pattern - peaks at 6-9AM and 5-8PM"""
    if 6 <= hour <= 9:
        return 1.4 + random.uniform(0, 0.3)  # Morning peak
    elif 17 <= hour <= 20:
        return 1.3 + random.uniform(0, 0.2)  # Evening peak
    elif 0 <= hour <= 4:
        return 0.15 + random.uniform(0, 0.1)  # Night minimum
    elif 10 <= hour <= 16:
        return 0.8 + random.uniform(0, 0.2)  # Daytime
    else:
        return 0.6 + random.uniform(0, 0.15)  # Transition


# ============ 1. SENSOR TELEMETRY (100K+ rows) ============
def generate_sensor_telemetry():
    print("Generating sensor_telemetry.csv...")
    filepath = os.path.join(OUT, "sensor_telemetry.csv")
    
    start_date = datetime(2025, 10, 1)
    rows_written = 0
    
    with open(filepath, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow([
            "timestamp", "node_id", "district", "zone", "lat", "lng",
            "flow_rate_lpm", "pressure_bar", "voltage_v", "current_a",
            "temperature_c", "power_w", "bus_voltage_v", "bus_current_ma",
            "health_score", "anomaly_flag", "status"
        ])
        
        # 30 days of data, readings every 10 minutes for each node
        for day in range(30):
            for hour in range(24):
                for minute in [0, 10, 20, 30, 40, 50]:
                    ts = start_date + timedelta(days=day, hours=hour, minutes=minute)
                    ts_str = ts.strftime("%Y-%m-%d %H:%M:%S")
                    factor = diurnal_factor(hour)
                    
                    for node in NODES:
                        # Base values with diurnal pattern
                        base_flow = 25.0 * factor
                        flow = round(base_flow + random.gauss(0, 2.5), 2)
                        flow = max(0.1, flow)
                        
                        pressure = round(3.5 + random.gauss(0, 0.3) - (0.5 if factor > 1.2 else 0), 2)
                        pressure = max(0.5, min(6.0, pressure))
                        
                        voltage = round(230 + random.gauss(0, 5), 1)
                        current = round(2.0 * factor + random.gauss(0, 0.3), 2)
                        current = max(0, current)
                        
                        temp = round(28 + random.gauss(0, 3) + (4 if 12 <= hour <= 15 else 0), 1)
                        power = round(voltage * current / 1000, 2)
                        
                        bus_v = round(12.0 + random.gauss(0, 0.3), 2)
                        bus_ma = round(150 + random.gauss(0, 20), 1)
                        
                        # Inject anomalies (2% of readings)
                        anomaly = False
                        status = "normal"
                        if random.random() < 0.02:
                            anomaly_type = random.choice(["leak", "pressure", "temp", "power"])
                            anomaly = True
                            if anomaly_type == "leak":
                                flow = round(flow * random.uniform(1.5, 3.0), 2)
                                pressure = round(pressure * random.uniform(0.4, 0.7), 2)
                                status = "leak_suspected"
                            elif anomaly_type == "pressure":
                                pressure = round(random.uniform(0.5, 1.5), 2)
                                status = "low_pressure"
                            elif anomaly_type == "temp":
                                temp = round(temp + random.uniform(15, 30), 1)
                                status = "temperature_warning"
                            elif anomaly_type == "power":
                                voltage = round(random.uniform(180, 200), 1)
                                status = "power_anomaly"
                        
                        health = round(100 - (10 if anomaly else 0) - random.uniform(0, 15), 1)
                        health = max(0, min(100, health))
                        
                        writer.writerow([
                            ts_str, node.get("node_id"), node.get("district"), node.get("zone"),
                            node.get("lat"), node.get("lng"),
                            flow, pressure, voltage, current, temp, power,
                            bus_v, bus_ma, health, anomaly, status
                        ])
                        rows_written += 1
    
    print(f"  → {rows_written:,} rows written")
    return rows_written


# ============ 2. WATER QUALITY (5K rows) ============
def generate_water_quality():
    print("Generating water_quality.csv...")
    filepath = os.path.join(OUT, "water_quality.csv")
    rows = 0
    
    with open(filepath, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow([
            "timestamp", "sample_id", "district", "zone", "node_id",
            "ph", "turbidity_ntu", "tds_mg_l", "chlorine_mg_l",
            "iron_mg_l", "fluoride_mg_l", "hardness_mg_l",
            "ecoli_per_100ml", "coliform_per_100ml",
            "is10500_compliant", "risk_level"
        ])
        
        start = datetime(2025, 10, 1)
        for day in range(180):  # 6 months
            for _ in range(random.randint(20, 35)):
                node = random.choice(NODES)
                ts = start + timedelta(days=day, hours=random.randint(6, 20), minutes=random.randint(0, 59))
                
                ph = round(random.gauss(7.2, 0.4), 2)
                turbidity = round(abs(random.gauss(0.8, 0.6)), 2)
                tds = round(random.gauss(380, 80), 0)
                chlorine = round(max(0, random.gauss(0.5, 0.15)), 2)
                iron = round(max(0, random.gauss(0.15, 0.08)), 3)
                fluoride = round(max(0, random.gauss(0.8, 0.2)), 2)
                hardness = round(max(0, random.gauss(180, 50)), 0)
                ecoli = 0
                coliform = 0
                
                # 3% contamination events
                if random.random() < 0.03:
                    if random.random() < 0.5:
                        ph = round(random.uniform(5.5, 6.3), 2)
                        turbidity = round(random.uniform(5, 15), 2)
                    else:
                        ecoli = random.randint(1, 50)
                        coliform = random.randint(5, 200)
                
                compliant = (6.5 <= ph <= 8.5 and turbidity <= 5 and tds <= 2000 and 
                           0.2 <= chlorine <= 1.0 and ecoli == 0 and coliform == 0)
                
                risk = "safe"
                if not compliant:
                    risk = "critical" if ecoli > 0 else "warning"
                
                sid = f"WQ-{ts.strftime('%Y%m%d')}-{rows+1:05d}"
                writer.writerow([
                    ts.strftime("%Y-%m-%d %H:%M:%S"), sid,
                    node["district"], node["zone"], node["node_id"],
                    ph, turbidity, tds, chlorine, iron, fluoride, hardness,
                    ecoli, coliform, compliant, risk
                ])
                rows += 1
    
    print(f"  → {rows:,} rows written")
    return rows


# ============ 3. ALERTS HISTORY (2K rows) ============
def generate_alerts():
    print("Generating alerts_history.csv...")
    filepath = os.path.join(OUT, "alerts_history.csv")
    rows = 0
    
    with open(filepath, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow([
            "alert_id", "timestamp", "node_id", "district", "zone",
            "alert_type", "severity", "message",
            "flow_rate", "pressure", "temperature",
            "ai_confidence", "resolved", "resolved_at", "resolved_by",
            "response_time_min"
        ])
        
        start = datetime(2025, 10, 1)
        for i in range(2000):
            node = random.choice(NODES)
            ts = start + timedelta(days=random.randint(0, 180), hours=random.randint(0, 23), minutes=random.randint(0, 59))
            atype = random.choice(ALERT_TYPES)
            sev = random.choices(SEVERITIES, weights=[30, 35, 25, 10])[0]
            
            flow = round(random.uniform(5, 65), 2)
            pressure = round(random.uniform(0.5, 5.5), 2)
            temp = round(random.uniform(20, 55), 1)
            confidence = round(random.uniform(0.72, 0.99), 3)
            
            messages = {
                "leak_detected": f"Leak detected: flow {flow} L/min with pressure drop to {pressure} bar",
                "pressure_anomaly": f"Pressure anomaly: {pressure} bar (expected 3.2-4.5 bar)",
                "quality_failure": f"Water quality parameters outside IS 10500 limits",
                "temperature_high": f"Temperature {temp}°C exceeds threshold (max 45°C)",
                "flow_anomaly": f"Flow rate {flow} L/min deviates >40% from baseline",
                "power_failure": f"Power supply voltage dropped below 200V",
                "sensor_offline": f"Node {node['node_id']} not responding for >5 minutes",
                "night_flow_excess": f"Night flow {flow} L/min exceeds baseline (expected <5 L/min)",
            }
            
            resolved = random.random() < 0.85
            resolved_at = ""
            resolved_by = ""
            response_time = ""
            if resolved:
                rt = random.randint(5, 480)
                resolved_at = (ts + timedelta(minutes=rt)).strftime("%Y-%m-%d %H:%M:%S")
                resolved_by = random.choice(["operator_ravi", "operator_kumar", "operator_priya", "operator_senthil", "auto_system"])
                response_time = rt
            
            writer.writerow([
                f"ALT-{i+1:05d}", ts.strftime("%Y-%m-%d %H:%M:%S"),
                node["node_id"], node["district"], node["zone"],
                atype, sev, messages[atype],
                flow, pressure, temp, confidence,
                resolved, resolved_at, resolved_by, response_time
            ])
            rows += 1
    
    print(f"  → {rows:,} rows written")
    return rows


# ============ 4. LEAK EVENTS (500 rows) ============
def generate_leak_events():
    print("Generating leak_events.csv...")
    filepath = os.path.join(OUT, "leak_events.csv")
    rows = 0
    
    with open(filepath, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow([
            "leak_id", "detected_at", "district", "zone",
            "sensor_a_id", "sensor_b_id", "pipe_id",
            "pipe_material", "pipe_age_years", "pipe_diameter_mm",
            "distance_from_a_m", "pipe_length_m",
            "detection_method", "npw_delta_t_ms", "wave_speed_ms",
            "flow_before", "flow_after", "pressure_before", "pressure_after",
            "estimated_loss_lpm", "severity",
            "ai_confidence", "lstm_score", "gnn_score",
            "repair_cost_inr", "water_saved_liters", "time_to_repair_hrs"
        ])
        
        start = datetime(2025, 10, 1)
        methods = ["npw_analysis", "flow_differential", "acoustic", "night_scan", "lstm_prediction", "multi_node_triangulation"]
        
        for i in range(500):
            node_a = random.choice(NODES)
            node_b = random.choice([n for n in NODES if n["district"] == node_a["district"] and n != node_a] or [random.choice(NODES)])
            ts = start + timedelta(days=random.randint(0, 180), hours=random.randint(0, 23))
            
            material = random.choice(PIPE_MATERIALS)
            age = random.randint(2, 45)
            diameter = random.choice([50, 75, 100, 150, 200, 300, 450])
            pipe_len = random.randint(50, 800)
            dist_from_a = random.randint(5, pipe_len - 5)
            
            wave_speeds = {"CI": 1100, "DI": 1200, "PVC": 400, "HDPE": 350, "GI": 1000, "AC": 900}
            ws = wave_speeds[material]
            t_a = dist_from_a / ws
            t_b = (pipe_len - dist_from_a) / ws
            delta_t = round(abs(t_b - t_a) * 1000, 2)
            
            method = random.choice(methods)
            flow_before = round(random.uniform(20, 40), 2)
            flow_after = round(flow_before * random.uniform(1.3, 2.5), 2)
            press_before = round(random.uniform(3.0, 4.5), 2)
            press_after = round(press_before * random.uniform(0.3, 0.7), 2)
            loss = round(flow_after - flow_before, 2)
            sev = "critical" if loss > 20 else "high" if loss > 10 else "medium" if loss > 5 else "low"
            
            conf = round(random.uniform(0.82, 0.99), 3)
            lstm = round(random.uniform(0.80, 0.99), 3)
            gnn = round(random.uniform(0.75, 0.98), 3)
            
            repair_cost = random.randint(5000, 250000)
            water_saved = round(loss * 60 * random.randint(1, 72), 0)
            repair_hrs = round(random.uniform(1, 48), 1)
            
            writer.writerow([
                f"LEAK-{i+1:04d}", ts.strftime("%Y-%m-%d %H:%M:%S"),
                node_a["district"], node_a["zone"],
                node_a["node_id"], node_b["node_id"],
                f"P-{node_a['district'][:3].upper()}-{random.randint(1,999):03d}",
                material, age, diameter, dist_from_a, pipe_len,
                method, delta_t, ws,
                flow_before, flow_after, press_before, press_after,
                loss, sev, conf, lstm, gnn,
                repair_cost, water_saved, repair_hrs
            ])
            rows += 1
    
    print(f"  → {rows:,} rows written")
    return rows


# ============ 5. IRRIGATION SCHEDULES (3K rows) ============
def generate_irrigation():
    print("Generating irrigation_schedules.csv...")
    filepath = os.path.join(OUT, "irrigation_schedules.csv")
    rows = 0
    
    with open(filepath, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow([
            "schedule_id", "timestamp", "district", "zone", "field_id",
            "crop_type", "growth_stage", "soil_type",
            "soil_moisture_pct", "field_capacity_pct", "wilting_point_pct",
            "temperature_c", "humidity_pct", "rain_forecast_mm",
            "et0_mm", "kc", "etc_mm",
            "ai_recommended_duration_min", "ai_recommended_volume_mm",
            "traditional_duration_min", "water_saved_pct",
            "ppo_reward", "action_taken"
        ])
        
        start = datetime(2025, 10, 1)
        soil_types = ["Clay Loam", "Sandy Loam", "Red Soil", "Black Cotton", "Alluvial"]
        
        for i in range(3000):
            dist = random.choice(["Thanjavur", "Erode", "Tiruchirappalli", "Salem", "Madurai", "Tirunelveli"])
            zone = random.choice(ZONES[dist])
            ts = start + timedelta(days=random.randint(0, 180), hours=random.choice([5, 6, 7, 16, 17, 18]))
            
            crop = random.choice(CROP_TYPES)
            stage = random.choice(GROWTH_STAGES)
            soil = random.choice(soil_types)
            
            fc = random.uniform(40, 55)
            wp = random.uniform(12, 20)
            moisture = round(random.uniform(wp + 5, fc + 5), 1)
            
            temp = round(random.uniform(24, 38), 1)
            humidity = round(random.uniform(40, 85), 1)
            rain = round(random.choice([0, 0, 0, 0, 0, 5, 10, 15, 25, 40]), 1)
            
            et0 = round(random.uniform(3.5, 7.0), 2)
            kc_vals = {"Germination": 0.4, "Vegetative": 0.8, "Flowering": 1.1, "Fruiting": 1.05, "Harvest": 0.6}
            kc = kc_vals.get(stage, 0.8) + random.uniform(-0.1, 0.1)
            etc = round(et0 * kc, 2)
            
            traditional = random.randint(30, 90)
            
            # AI optimizes based on moisture, rain, etc
            deficit = max(0, fc - moisture)
            effective_need = max(0, deficit * 3 - rain * 0.8)
            ai_duration = max(0, round(effective_need * 1.5, 0))
            ai_volume = round(effective_need, 1)
            
            saved = round(max(0, (1 - ai_duration / max(traditional, 1)) * 100), 1) if traditional > 0 else 0
            reward = round(saved / 100 * 2 - 0.5, 3)
            action = "irrigate" if ai_duration > 0 else "skip"
            
            writer.writerow([
                f"IRR-{i+1:05d}", ts.strftime("%Y-%m-%d %H:%M:%S"),
                dist, zone, f"FLD-{dist[:3].upper()}-{random.randint(1,500):03d}",
                crop, stage, soil,
                moisture, round(fc, 1), round(wp, 1),
                temp, humidity, rain,
                et0, round(kc, 2), etc,
                int(ai_duration), ai_volume, traditional, saved,
                reward, action
            ])
            rows += 1
    
    print(f"  → {rows:,} rows written")
    return rows


# ============ 6. ENERGY CONSUMPTION (10K rows) ============
def generate_energy():
    print("Generating energy_consumption.csv...")
    filepath = os.path.join(OUT, "energy_consumption.csv")
    rows = 0
    
    with open(filepath, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow([
            "timestamp", "node_id", "district", "zone",
            "pump_station", "voltage_v", "current_a", "power_kw",
            "energy_kwh", "flow_delivered_kl", "specific_energy_kwh_per_kl",
            "pump_efficiency_pct", "operating_hours",
            "co2_kg", "energy_cost_inr",
            "optimization_applied", "energy_saved_pct"
        ])
        
        start = datetime(2025, 10, 1)
        pump_stations = [f"PS-{d[:3].upper()}-{i:02d}" for d in DISTRICTS for i in range(1, 4)]
        
        for day in range(180):
            for ps in pump_stations:
                ts = start + timedelta(days=day)
                dist = [d for d in DISTRICTS if d[:3].upper() in ps][0]
                zone = random.choice(ZONES[dist])
                node = random.choice([n for n in NODES if n["district"] == dist] or NODES[:1])
                
                voltage = round(random.gauss(415, 10), 1)  # 3-phase
                current = round(random.gauss(45, 8), 1)
                power = round(voltage * current * 1.732 * 0.85 / 1000, 2)  # 3-phase power
                
                op_hours = round(random.uniform(12, 22), 1)
                energy = round(power * op_hours, 1)
                flow = round(random.uniform(200, 900), 1)
                spec_energy = round(energy / max(flow, 1), 3)
                
                efficiency = round(random.gauss(72, 8), 1)
                co2 = round(energy * 0.82, 1)
                cost = round(energy * 7.5, 0)
                
                optimized = random.random() < 0.6
                saved = round(random.uniform(5, 22), 1) if optimized else 0
                
                writer.writerow([
                    ts.strftime("%Y-%m-%d"), node["node_id"], dist, zone,
                    ps, voltage, current, power, energy, flow, spec_energy,
                    efficiency, op_hours, co2, cost,
                    optimized, saved
                ])
                rows += 1
    
    print(f"  → {rows:,} rows written")
    return rows


# ============ 7. NIGHT SCAN RESULTS (1K rows) ============
def generate_night_scans():
    print("Generating night_scan_results.csv...")
    filepath = os.path.join(OUT, "night_scan_results.csv")
    rows = 0
    
    with open(filepath, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow([
            "scan_id", "scan_date", "scan_time_start", "scan_time_end",
            "district", "zone", "node_id",
            "baseline_flow_lpm", "measured_flow_lpm", "excess_flow_lpm",
            "baseline_pressure_bar", "measured_pressure_bar",
            "leak_probability", "estimated_loss_liters_per_day",
            "estimated_annual_loss_kl", "estimated_cost_inr_per_year",
            "action_recommended"
        ])
        
        start = datetime(2025, 10, 1)
        for i in range(1000):
            node = random.choice(NODES)
            day = start + timedelta(days=random.randint(0, 180))
            
            baseline_flow = round(random.uniform(1.0, 4.0), 2)
            measured = round(baseline_flow + random.expovariate(0.3), 2)
            excess = round(max(0, measured - baseline_flow), 2)
            
            bp = round(random.uniform(3.5, 4.5), 2)
            mp = round(bp - random.uniform(0, 0.5), 2)
            
            prob = round(min(0.99, excess / 15.0), 3) if excess > 1 else round(random.uniform(0.01, 0.15), 3)
            daily_loss = round(excess * 60 * 8, 0)  # 8 hours assumed night
            annual_kl = round(daily_loss * 365 / 1000, 1)
            cost = round(annual_kl * 40, 0)  # ₹40/kL
            
            action = "investigate" if prob > 0.5 else "monitor" if prob > 0.2 else "no_action"
            
            writer.writerow([
                f"NS-{i+1:04d}", day.strftime("%Y-%m-%d"), "02:00:00", "04:00:00",
                node["district"], node["zone"], node["node_id"],
                baseline_flow, measured, excess, bp, mp,
                prob, daily_loss, annual_kl, cost, action
            ])
            rows += 1
    
    print(f"  → {rows:,} rows written")
    return rows


# ============ 8. MAINTENANCE ORDERS (800 rows) ============
def generate_maintenance():
    print("Generating maintenance_orders.csv...")
    filepath = os.path.join(OUT, "maintenance_orders.csv")
    rows = 0
    
    with open(filepath, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow([
            "work_order_id", "created_at", "district", "zone",
            "pipe_id", "pipe_material", "pipe_age_years",
            "maintenance_type", "priority", "ai_predicted",
            "description", "assigned_to",
            "status", "completed_at", "cost_estimate_inr", "actual_cost_inr",
            "downtime_hours", "water_saved_kl"
        ])
        
        start = datetime(2025, 10, 1)
        m_types = ["pipe_repair", "joint_replacement", "valve_service", "meter_calibration", "pipe_replacement", "leak_seal", "flushing", "pressure_regulation"]
        priorities = ["routine", "scheduled", "urgent", "emergency"]
        statuses = ["completed", "completed", "completed", "in_progress", "pending", "cancelled"]
        technicians = ["Ravi K.", "Senthil M.", "Priya S.", "Kumar R.", "Lakshmi N.", "Murugan P.", "Anitha V."]
        
        for i in range(800):
            node = random.choice(NODES)
            ts = start + timedelta(days=random.randint(0, 180))
            mat = random.choice(PIPE_MATERIALS)
            age = random.randint(1, 50)
            mtype = random.choice(m_types)
            priority = random.choices(priorities, weights=[35, 30, 25, 10])[0]
            ai_pred = random.random() < 0.65
            status = random.choice(statuses)
            
            cost_est = random.randint(2000, 300000)
            actual = round(cost_est * random.uniform(0.7, 1.4), 0) if status == "completed" else ""
            completed = (ts + timedelta(days=random.randint(1, 30))).strftime("%Y-%m-%d") if status == "completed" else ""
            downtime = round(random.uniform(0.5, 48), 1) if status == "completed" else ""
            saved = round(random.uniform(0.5, 50), 1) if status == "completed" else ""
            
            desc_map = {
                "pipe_repair": f"Repair {mat} pipe segment, {age} years old, diameter {random.choice([50,100,150,200])}mm",
                "joint_replacement": f"Replace corroded joint on {mat} pipe, Zone {node['zone']}",
                "valve_service": f"Service isolation valve, Zone {node['zone']}",
                "meter_calibration": f"Calibrate flow meter at node {node['node_id']}",
                "pipe_replacement": f"Replace {age}-year-old {mat} pipe section ({random.randint(10,100)}m)",
                "leak_seal": f"Seal leak detected by LSTM model (confidence {round(random.uniform(0.85,0.99),2)})",
                "flushing": f"Pipeline flushing for sediment removal, Zone {node['zone']}",
                "pressure_regulation": f"Adjust PRV settings for Zone {node['zone']}",
            }
            
            writer.writerow([
                f"WO-{i+1:04d}", ts.strftime("%Y-%m-%d"),
                node["district"], node["zone"],
                f"P-{node['district'][:3].upper()}-{random.randint(1,999):03d}",
                mat, age, mtype, priority, ai_pred,
                desc_map[mtype], random.choice(technicians),
                status, completed, cost_est, actual, downtime, saved
            ])
            rows += 1
    
    print(f"  → {rows:,} rows written")
    return rows


# ============ 9. NODE HEALTH (5K rows) ============
def generate_node_health():
    print("Generating node_health.csv...")
    filepath = os.path.join(OUT, "node_health.csv")
    rows = 0
    
    with open(filepath, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow([
            "timestamp", "node_id", "district", "zone",
            "uptime_hours", "wifi_rssi_dbm", "lora_rssi_dbm",
            "battery_pct", "memory_free_kb", "cpu_temp_c",
            "readings_sent", "readings_failed", "success_rate_pct",
            "firmware_version", "last_ota_update", "status"
        ])
        
        start = datetime(2025, 10, 1)
        for day in range(180):
            for node in random.sample(NODES, min(28, len(NODES))):
                ts = start + timedelta(days=day, hours=random.randint(0, 23))
                
                uptime = round(random.uniform(1, 720), 1)
                wifi = -random.randint(30, 85)
                lora = -random.randint(40, 120)
                battery = round(random.uniform(20, 100), 1)
                mem = random.randint(20, 180)
                cpu_temp = round(random.uniform(35, 65), 1)
                
                sent = random.randint(100, 4320)
                failed = random.randint(0, int(sent * 0.05))
                rate = round((sent - failed) / sent * 100, 2)
                
                fw = random.choice(["2.0.0", "2.0.1", "2.1.0", "2.1.1"])
                ota = (ts - timedelta(days=random.randint(1, 60))).strftime("%Y-%m-%d")
                
                status = "online"
                if battery < 25:
                    status = "low_battery"
                elif wifi > -40 and lora > -60:
                    status = "weak_signal"
                elif random.random() < 0.03:
                    status = "offline"
                
                writer.writerow([
                    ts.strftime("%Y-%m-%d %H:%M:%S"), node["node_id"],
                    node["district"], node["zone"],
                    uptime, wifi, lora, battery, mem, cpu_temp,
                    sent, failed, rate, fw, ota, status
                ])
                rows += 1
    
    print(f"  → {rows:,} rows written")
    return rows


# ============ MAIN ============
if __name__ == "__main__":
    print("=" * 60)
    print("NeerAI — Pitch Dataset Generator")
    print("=" * 60)
    
    totals = {}
    totals["sensor_telemetry"] = generate_sensor_telemetry()
    totals["water_quality"] = generate_water_quality()
    totals["alerts_history"] = generate_alerts()
    totals["leak_events"] = generate_leak_events()
    totals["irrigation_schedules"] = generate_irrigation()
    totals["energy_consumption"] = generate_energy()
    totals["night_scan_results"] = generate_night_scans()
    totals["maintenance_orders"] = generate_maintenance()
    totals["node_health"] = generate_node_health()
    
    print("\n" + "=" * 60)
    print("SUMMARY")
    print("=" * 60)
    grand = 0
    for name, count in totals.items():
        print(f"  {name:30s} → {count:>10,} rows")
        grand += count
    print(f"  {'TOTAL':30s} → {grand:>10,} rows")
    print("=" * 60)
    print(f"\nAll files saved to: {OUT}")
