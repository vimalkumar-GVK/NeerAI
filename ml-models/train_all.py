# NeerAI — ML Model Training Pipeline
# =====================================
# 
# This directory contains all AI/ML model training code for NeerAI:
#
# 1. lstm_anomaly/       — Physics-Informed LSTM for pressure-flow anomaly detection
# 2. rl_valve_agent/     — DQN RL agent with Constitutional AI safety constraints
# 3. npw_localizer/      — Negative Pressure Wave leak pinpointing algorithm
# 4. demand_forecaster/  — Temporal Fusion Transformer for 72-hour demand prediction
#
# Hardware Requirements:
# - NVIDIA RTX 3050 (4GB VRAM) or equivalent
# - 16GB+ RAM
# - Python 3.10+
#
# Quick Start:
#   pip install torch numpy
#   python lstm_anomaly/train_lstm.py
#   python rl_valve_agent/train_rl_agent.py
#   python npw_localizer/npw_leak_locator.py
#   python demand_forecaster/train_forecaster.py
#
# Model outputs are saved to ml-models/models/

import subprocess
import sys
import os

def run_all():
    """Run all training pipelines sequentially."""
    scripts = [
        ("LSTM Anomaly Detector", "lstm_anomaly/train_lstm.py"),
        ("RL Valve Agent", "rl_valve_agent/train_rl_agent.py"),
        ("NPW Leak Localizer", "npw_localizer/npw_leak_locator.py"),
        ("Demand Forecaster", "demand_forecaster/train_forecaster.py"),
    ]

    print("=" * 60)
    print("  NeerAI — Full ML Pipeline Training")
    print("=" * 60)

    for name, script in scripts:
        print(f"\n{'─' * 60}")
        print(f"  Starting: {name}")
        print(f"{'─' * 60}")
        
        script_path = os.path.join(os.path.dirname(__file__), script)
        if os.path.exists(script_path):
            subprocess.run([sys.executable, script_path], check=True)
        else:
            print(f"  ⚠️ Script not found: {script_path}")

    print("\n" + "=" * 60)
    print("  ✅ All models trained successfully!")
    print("=" * 60)

if __name__ == "__main__":
    run_all()
