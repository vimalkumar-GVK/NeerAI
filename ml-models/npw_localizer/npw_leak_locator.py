"""
NeerAI — NPW (Negative Pressure Wave) Leak Pinpointing
========================================================
Calculates exact leak location using pressure wave arrival times
from two sensor nodes. Uses pipe material-specific wave velocities.

Formula: Distance from Sensor A = (D - V × Δt) / 2
  Where:
    D = Distance between sensor A and sensor B (meters)
    V = Pressure wave velocity (m/s, material-dependent)
    Δt = Time difference of wave arrival at A vs B (seconds)

Accuracy: ±5-10m for well-calibrated systems
"""

import numpy as np
import json
from datetime import datetime

# ═══════════════════════════════════════════
# Pipe Material Wave Velocities
# ═══════════════════════════════════════════

WAVE_VELOCITIES = {
    "steel": 1200,          # m/s — fastest
    "ductile_iron": 1100,
    "cast_iron": 1000,
    "concrete": 900,
    "asbestos_cement": 800,
    "pvc": 400,             # m/s — slowest (most common in Indian cities)
    "hdpe": 350,
    "default": 600,         # Conservative estimate for mixed networks
}

# ═══════════════════════════════════════════
# NPW Leak Localization Engine
# ═══════════════════════════════════════════

class NPWLeakLocalizer:
    """
    Negative Pressure Wave based leak pinpointing.

    When a pipe leaks, a pressure drop propagates as a wave in both directions.
    Two pressure sensors at known positions measure the wave arrival times.
    The time difference determines the leak location.
    """

    def __init__(self, pipe_material="pvc", sampling_rate_hz=1000):
        self.wave_velocity = WAVE_VELOCITIES.get(pipe_material, WAVE_VELOCITIES["default"])
        self.pipe_material = pipe_material
        self.sampling_rate = sampling_rate_hz
        self.detection_log = []

    def locate_leak(self, sensor_a_pos: float, sensor_b_pos: float,
                    arrival_time_a: float, arrival_time_b: float,
                    confidence_factor: float = 1.0) -> dict:
        """
        Calculate leak position between two sensors.

        Args:
            sensor_a_pos: Position of sensor A along pipe (meters from origin)
            sensor_b_pos: Position of sensor B along pipe (meters from origin)
            arrival_time_a: Time wave arrived at sensor A (seconds)
            arrival_time_b: Time wave arrived at sensor B (seconds)
            confidence_factor: 0-1, reduces accuracy estimate for noisy data

        Returns:
            dict with leak position, accuracy, and metadata
        """
        D = abs(sensor_b_pos - sensor_a_pos)  # Distance between sensors
        delta_t = arrival_time_a - arrival_time_b  # Δt

        # Core NPW equation
        distance_from_a = (D - self.wave_velocity * delta_t) / 2

        # Clamp to valid range
        distance_from_a = max(0, min(D, distance_from_a))

        # Absolute position
        leak_position = sensor_a_pos + distance_from_a

        # Accuracy estimate (based on sampling rate and wave velocity)
        time_resolution = 1.0 / self.sampling_rate
        position_uncertainty = self.wave_velocity * time_resolution / 2
        accuracy_m = position_uncertainty / confidence_factor

        result = {
            "leak_position_m": round(leak_position, 2),
            "distance_from_sensor_a_m": round(distance_from_a, 2),
            "distance_from_sensor_b_m": round(D - distance_from_a, 2),
            "accuracy_m": round(accuracy_m, 2),
            "pipe_material": self.pipe_material,
            "wave_velocity_ms": self.wave_velocity,
            "delta_t_ms": round(delta_t * 1000, 3),
            "sensor_distance_m": D,
            "confidence": round(confidence_factor * 100, 1),
            "timestamp": datetime.now().isoformat(),
        }

        self.detection_log.append(result)
        return result

    def night_scan(self, sensors: list, readings: list, baseline_flow: float = 3.0) -> list:
        """
        Night Scan Mode: Analyze minimum night flow (2-4 AM) to detect background leaks.

        During night hours, legitimate consumption drops to near-zero.
        Any significant flow indicates a leak.

        Args:
            sensors: List of sensor positions [m]
            readings: List of flow readings per sensor [L/min]
            baseline_flow: Expected legitimate night flow [L/min]

        Returns:
            List of suspected leak zones
        """
        suspects = []
        for i, (pos, flow) in enumerate(zip(sensors, readings)):
            excess = flow - baseline_flow
            if excess > 2.0:  # More than 2 L/min above baseline = suspicious
                severity = "critical" if excess > 10 else "warning" if excess > 5 else "minor"
                suspects.append({
                    "sensor_position_m": pos,
                    "sensor_index": i,
                    "flow_rate": flow,
                    "excess_flow": round(excess, 2),
                    "estimated_loss_liters_per_day": round(excess * 60 * 24, 0),
                    "estimated_cost_per_day_inr": round(excess * 60 * 24 * 0.035, 2),
                    "severity": severity,
                })

        return suspects

    def multi_sensor_triangulation(self, sensor_positions: list,
                                   arrival_times: list,
                                   pipe_material: str = None) -> dict:
        """
        Advanced: Use 3+ sensors for triangulation (error reduction).
        Averages multiple NPW calculations to improve accuracy.
        """
        if pipe_material:
            self.wave_velocity = WAVE_VELOCITIES.get(pipe_material, self.wave_velocity)

        if len(sensor_positions) < 2:
            return {"error": "Need at least 2 sensors for localization"}

        estimates = []
        for i in range(len(sensor_positions) - 1):
            result = self.locate_leak(
                sensor_positions[i], sensor_positions[i + 1],
                arrival_times[i], arrival_times[i + 1]
            )
            estimates.append(result["leak_position_m"])

        avg_position = np.mean(estimates)
        std_position = np.std(estimates)

        return {
            "leak_position_m": round(avg_position, 2),
            "std_deviation_m": round(std_position, 2),
            "num_sensor_pairs": len(estimates),
            "individual_estimates": estimates,
            "confidence": round(max(0, 100 - std_position * 10), 1),
        }


# ═══════════════════════════════════════════
# Demo / Test
# ═══════════════════════════════════════════

def demo():
    print("\n" + "=" * 60)
    print("  NeerAI NPW Leak Localization — Demo")
    print("=" * 60)

    localizer = NPWLeakLocalizer(pipe_material="pvc", sampling_rate_hz=1000)

    # Scenario: Leak between two sensors
    print("\n--- Scenario 1: Single Pair Localization ---")
    result = localizer.locate_leak(
        sensor_a_pos=0,        # Sensor A at 0m
        sensor_b_pos=500,      # Sensor B at 500m
        arrival_time_a=0.325,  # Wave arrives at A at 0.325s
        arrival_time_b=0.200,  # Wave arrives at B at 0.200s
    )
    print(f"  Leak detected at: {result['leak_position_m']}m from origin")
    print(f"  Distance from Sensor A: {result['distance_from_sensor_a_m']}m")
    print(f"  Distance from Sensor B: {result['distance_from_sensor_b_m']}m")
    print(f"  Accuracy: ±{result['accuracy_m']}m")

    # Night scan
    print("\n--- Scenario 2: Night Scan Analysis ---")
    suspects = localizer.night_scan(
        sensors=[0, 100, 200, 300, 400, 500],
        readings=[2.5, 3.1, 12.8, 14.2, 3.5, 2.8],
        baseline_flow=3.0,
    )
    for s in suspects:
        print(f"  ⚠️ Suspect at {s['sensor_position_m']}m: {s['excess_flow']} L/min excess ({s['severity']})")
        print(f"     Est. loss: {s['estimated_loss_liters_per_day']} L/day = ₹{s['estimated_cost_per_day_inr']}/day")

    # Multi-sensor triangulation
    print("\n--- Scenario 3: 4-Sensor Triangulation ---")
    tri_result = localizer.multi_sensor_triangulation(
        sensor_positions=[0, 150, 300, 500],
        arrival_times=[0.450, 0.325, 0.200, 0.325],
    )
    print(f"  Triangulated position: {tri_result['leak_position_m']}m (±{tri_result['std_deviation_m']}m)")
    print(f"  Confidence: {tri_result['confidence']}%")

    # Save results
    os.makedirs("models", exist_ok=True)
    with open("models/npw_demo_results.json", "w") as f:
        json.dump({
            "single_pair": result,
            "night_scan": suspects,
            "triangulation": tri_result,
            "timestamp": datetime.now().isoformat(),
        }, f, indent=2)

    print("\n✅ NPW demo complete!")


if __name__ == "__main__":
    demo()
