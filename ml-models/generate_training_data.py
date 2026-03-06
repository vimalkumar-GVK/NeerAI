"""
NeerAI — Expanded Training Data Generator
==========================================
Generates 500+ JSONL training pairs for NeerLLM fine-tuning.
Categories: Anomaly Analysis, Pump Health, Water Quality, Zone Status, Irrigation.
"""

import json
import os
import random
from datetime import datetime

# ═══════════════════════════════════════════
# Template Generators
# ═══════════════════════════════════════════

def gen_anomaly_pair():
    flow = random.randint(8000, 16000)
    pressure = round(random.uniform(1.5, 5.0), 2)
    temp = round(random.uniform(25, 65), 1)
    turbidity = round(random.uniform(0.5, 12), 1)
    zone = f"Z{random.randint(1, 6)}"

    # Determine scenario
    if pressure < 2.5 and flow > 12000:
        status = "LEAK_DETECTED"
        leak_rate = round(flow * 0.15, 0)
        analysis = f"Pressure drop to {pressure} bar with elevated flow ({flow} L/min) indicates a distribution leak. Estimated NRW loss: {leak_rate} L/min."
        actions = [f"Isolate {zone} via nearest SRV valve", "Open bypass corridor", "Dispatch maintenance team with GPS coordinates"]
    elif temp > 55:
        status = "PUMP_OVERHEAT"
        analysis = f"Motor temperature at {temp}°C exceeds safe operating threshold (50°C). Pump bearing degradation likely if sustained."
        actions = ["Reduce pump load by 20%", "Enable cooling bypass", "Schedule predictive maintenance within 48 hours"]
    elif turbidity > 5:
        status = "CONTAMINATION_WARNING"
        analysis = f"Turbidity at {turbidity} NTU exceeds IS 10500 limit (5 NTU). Possible backflow contamination from pressure collapse."
        actions = ["Issue boil water advisory to affected zone", "Increase chlorine dosing at treatment plant", "Sample water for lab analysis"]
    else:
        status = "NORMAL"
        analysis = f"All parameters within operational limits. Flow: {flow} L/min, Pressure: {pressure} bar, Turbidity: {turbidity} NTU."
        actions = ["Continue monitoring", "No action required"]

    return {
        "instruction": "Analyze the following water distribution sensor data and provide a status assessment with recommended actions.",
        "input": json.dumps({"flow_lpm": flow, "pressure_bar": pressure, "motor_temp_c": temp, "turbidity_ntu": turbidity, "zone": zone}),
        "output": json.dumps({"Status": status, "Analysis": analysis, "Actions": actions, "Reference": "IS 10500 / WHO Guidelines"})
    }

def gen_pump_health_pair():
    load = random.randint(180, 350)
    temp = round(random.uniform(30, 70), 1)
    voltage = round(random.uniform(220, 240), 0)
    current = round(random.uniform(1.5, 4.0), 1)
    vibration = round(random.uniform(0.5, 5.0), 2)

    if temp > 55 and vibration > 3:
        rul = random.randint(1, 7)
        diagnosis = f"Critical: Motor temp ({temp}°C) and vibration ({vibration} mm/s) indicate imminent bearing failure. RUL: {rul} days."
        priority = "EMERGENCY"
    elif temp > 45 or load > 300:
        rul = random.randint(7, 30)
        diagnosis = f"Warning: Elevated operating conditions. Load: {load}kW, Temp: {temp}°C. Predictive maintenance recommended within {rul} days."
        priority = "HIGH"
    else:
        rul = random.randint(30, 180)
        diagnosis = f"Pump operating within normal parameters. Load: {load}kW, Temp: {temp}°C. Estimated RUL: {rul} days."
        priority = "ROUTINE"

    return {
        "instruction": "Assess pump health from the sensor readings and estimate remaining useful life (RUL).",
        "input": json.dumps({"pump_load_kw": load, "motor_temp_c": temp, "voltage_v": voltage, "current_a": current, "vibration_mm_s": vibration}),
        "output": json.dumps({"Diagnosis": diagnosis, "RUL_days": rul, "Priority": priority, "Maintenance_Action": "Replace bearings" if priority == "EMERGENCY" else "Schedule inspection"})
    }

def gen_quality_pair():
    ph = round(random.uniform(5.5, 9.0), 1)
    tds = random.randint(100, 800)
    chlorine = round(random.uniform(0, 2.0), 2)
    turbidity = round(random.uniform(0.3, 15), 1)
    temp = round(random.uniform(20, 35), 1)

    violations = []
    if ph < 6.5 or ph > 8.5: violations.append(f"pH {ph} outside IS 10500 range (6.5-8.5)")
    if tds > 500: violations.append(f"TDS {tds} mg/L exceeds desirable limit (500 mg/L)")
    if turbidity > 5: violations.append(f"Turbidity {turbidity} NTU exceeds limit (5 NTU)")
    if chlorine < 0.2: violations.append(f"Residual chlorine {chlorine} mg/L below minimum (0.2 mg/L)")

    return {
        "instruction": "Evaluate water quality parameters against IS 10500 and WHO drinking water standards.",
        "input": json.dumps({"ph": ph, "tds_mg_l": tds, "residual_chlorine_mg_l": chlorine, "turbidity_ntu": turbidity, "temperature_c": temp}),
        "output": json.dumps({
            "Compliant": len(violations) == 0,
            "Violations": violations if violations else ["None — all parameters within acceptable limits"],
            "Risk_Level": "HIGH" if len(violations) >= 2 else "MODERATE" if len(violations) == 1 else "LOW",
            "Advisory": "Boil water advisory recommended" if turbidity > 5 else "No advisory needed",
            "Standard": "IS 10500:2012 / WHO Guidelines for Drinking Water Quality"
        })
    }

def gen_zone_status_pair():
    zones = {}
    for z in range(1, 7):
        status = random.choice(["ok", "ok", "ok", "ok", "warn", "crit"])
        flow = random.randint(800, 2500)
        pressure = round(random.uniform(1.5, 4.5), 2)
        zones[f"Z{z}"] = {"status": status, "flow_lpm": flow, "pressure_bar": pressure}

    crit_zones = [k for k, v in zones.items() if v["status"] == "crit"]
    warn_zones = [k for k, v in zones.items() if v["status"] == "warn"]

    return {
        "instruction": "Analyze zone-wise water distribution status and identify areas needing attention.",
        "input": json.dumps(zones),
        "output": json.dumps({
            "Summary": f"{len(crit_zones)} critical, {len(warn_zones)} warning, {6 - len(crit_zones) - len(warn_zones)} normal zones.",
            "Critical_Zones": crit_zones or ["None"],
            "Warning_Zones": warn_zones or ["None"],
            "Equity_Score": round(random.uniform(0.7, 1.0), 2),
            "Recommendation": f"Immediate attention needed for {', '.join(crit_zones)}" if crit_zones else "All zones operating within acceptable parameters."
        })
    }

def gen_irrigation_pair():
    soil_moisture = round(random.uniform(10, 80), 1)
    weather_temp = round(random.uniform(20, 42), 1)
    humidity = round(random.uniform(30, 90), 1)
    crop = random.choice(["paddy", "sugarcane", "groundnut", "vegetables", "millet"])
    rainfall_forecast = round(random.uniform(0, 30), 1)

    # Penman-Monteith simplified ET0
    et0 = round(0.0023 * (weather_temp + 17.8) * (weather_temp) ** 0.5 * 0.8, 2)

    if soil_moisture < 25 and rainfall_forecast < 5:
        action = "IRRIGATE"
        duration = random.randint(15, 60)
        recommendation = f"Soil moisture critically low ({soil_moisture}%). Irrigate for {duration} min. No rain expected."
    elif soil_moisture > 60:
        action = "SKIP"
        duration = 0
        recommendation = f"Soil moisture adequate ({soil_moisture}%). Skip irrigation to conserve water."
    else:
        action = "MONITOR"
        duration = 0
        recommendation = f"Soil moisture at {soil_moisture}%. Monitor conditions. Rain forecast: {rainfall_forecast}mm."

    return {
        "instruction": "Recommend irrigation action based on sensor data, weather forecast, and crop type.",
        "input": json.dumps({"soil_moisture_pct": soil_moisture, "temperature_c": weather_temp, "humidity_pct": humidity, "crop_type": crop, "rainfall_forecast_mm": rainfall_forecast}),
        "output": json.dumps({
            "Action": action,
            "Duration_minutes": duration,
            "ET0_mm_day": et0,
            "Recommendation": recommendation,
            "Water_Savings_pct": random.randint(25, 55) if action == "SKIP" else 0,
            "Crop_Stress_Risk": "HIGH" if soil_moisture < 20 else "LOW"
        })
    }


# ═══════════════════════════════════════════
# Generator
# ═══════════════════════════════════════════

def generate_all(output_dir="datasets/training-data", total=600):
    os.makedirs(output_dir, exist_ok=True)

    generators = {
        "anomaly_analysis": gen_anomaly_pair,
        "pump_health": gen_pump_health_pair,
        "water_quality": gen_quality_pair,
        "zone_status": gen_zone_status_pair,
        "irrigation": gen_irrigation_pair,
    }

    per_category = total // len(generators)

    print("=" * 60)
    print("  NeerAI Training Data Generator")
    print("=" * 60)

    total_generated = 0
    for category, generator in generators.items():
        filepath = os.path.join(output_dir, f"{category}_training.jsonl")
        with open(filepath, "w") as f:
            for _ in range(per_category):
                pair = generator()
                f.write(json.dumps(pair) + "\n")
                total_generated += 1
        print(f"  ✅ {category}: {per_category} pairs → {filepath}")

    # Merge all into one combined file
    combined_path = os.path.join(output_dir, "combined_training.jsonl")
    with open(combined_path, "w") as out:
        for category in generators:
            filepath = os.path.join(output_dir, f"{category}_training.jsonl")
            with open(filepath) as f:
                out.write(f.read())
    print(f"\n  📦 Combined: {total_generated} pairs → {combined_path}")

    # Stats
    print(f"\n  Total training pairs: {total_generated}")
    print(f"  Categories: {len(generators)}")
    print(f"  Timestamp: {datetime.now().isoformat()}")
    print("\n✅ Training data generation complete!")

    return total_generated


if __name__ == "__main__":
    generate_all(
        output_dir=os.path.join(os.path.dirname(__file__), "..", "datasets", "training-data"),
        total=600
    )
