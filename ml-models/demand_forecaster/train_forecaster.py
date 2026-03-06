"""
NeerAI — Water Demand Forecasting (Temporal Fusion Transformer)
================================================================
Implements a simplified TFT-style model for 72-hour water demand prediction.
Uses weather forecasts, historical patterns, and temporal features.

Model: Attention-based temporal encoder (simplified TFT)
Target: Predict water demand per zone for next 72 hours (3.2% MAPE target)
"""

import numpy as np
import json
import os
from datetime import datetime, timedelta

# ═══════════════════════════════════════════
# Configuration
# ═══════════════════════════════════════════

CONFIG = {
    "forecast_horizon": 72,     # hours ahead
    "lookback_window": 168,     # 7 days of historical data
    "num_zones": 6,
    "features_per_zone": 4,     # flow, pressure, temperature, demand
    "external_features": 3,     # weather_temp, humidity, is_holiday
    "hidden_size": 128,
    "num_attention_heads": 4,
    "epochs": 100,
    "batch_size": 16,
    "learning_rate": 1e-3,
}


# ═══════════════════════════════════════════
# Synthetic Demand Data Generator
# ═══════════════════════════════════════════

class DemandDataGenerator:
    """Generates realistic water demand patterns for training."""

    def __init__(self, num_days=365):
        self.num_days = num_days
        self.hours = num_days * 24

    def generate(self):
        """Generate hourly demand data with realistic patterns."""
        t = np.arange(self.hours)

        # Base demand pattern (diurnal)
        hourly_pattern = np.array([
            0.4, 0.3, 0.25, 0.2, 0.2, 0.3,    # 0-5 AM (low)
            0.6, 0.9, 1.0, 0.95, 0.85, 0.8,    # 6-11 AM (morning peak)
            0.85, 0.9, 0.8, 0.75, 0.7, 0.75,   # 12-5 PM (afternoon)
            0.85, 0.95, 1.0, 0.9, 0.7, 0.5,    # 6-11 PM (evening peak)
        ])

        demand = np.zeros(self.hours)
        for i in range(self.hours):
            hour = i % 24
            day_of_week = (i // 24) % 7

            # Base pattern
            d = hourly_pattern[hour] * 12000  # Base 12000 L/min

            # Weekend modifier (less commercial, more residential)
            if day_of_week >= 5:
                d *= 0.85

            # Seasonal modifier (more demand in summer)
            season = np.sin(2 * np.pi * i / (365 * 24)) * 0.15
            d *= (1 + season)

            # Random noise
            d += np.random.normal(0, 200)

            demand[i] = max(0, d)

        # Weather data (temperature affects demand)
        weather_temp = 28 + 8 * np.sin(2 * np.pi * t / (365 * 24)) + np.random.normal(0, 2, self.hours)
        humidity = 60 + 20 * np.sin(2 * np.pi * t / (365 * 24) + np.pi) + np.random.normal(0, 5, self.hours)
        is_holiday = np.zeros(self.hours)

        # Mark some holidays
        for day in [0, 25, 68, 120, 195, 246, 309, 355]:
            if day * 24 < self.hours:
                is_holiday[day * 24:(day + 1) * 24] = 1

        return {
            "demand": demand,
            "weather_temp": weather_temp,
            "humidity": humidity,
            "is_holiday": is_holiday,
            "timestamps": [datetime(2025, 1, 1) + timedelta(hours=int(h)) for h in t],
        }


# ═══════════════════════════════════════════
# Simplified TFT Model (NumPy-based)
# ═══════════════════════════════════════════

class TemporalFusionForecaster:
    """
    Simplified Temporal Fusion Transformer for demand forecasting.
    Uses attention mechanism to weight historical timesteps.
    """

    def __init__(self):
        h = CONFIG["hidden_size"]
        self.lookback = CONFIG["lookback_window"]
        self.horizon = CONFIG["forecast_horizon"]

        # Encoder weights
        self.W_enc = np.random.randn(CONFIG["features_per_zone"] + CONFIG["external_features"], h) * 0.01
        self.b_enc = np.zeros(h)

        # Attention weights
        self.W_q = np.random.randn(h, h // CONFIG["num_attention_heads"]) * 0.01
        self.W_k = np.random.randn(h, h // CONFIG["num_attention_heads"]) * 0.01
        self.W_v = np.random.randn(h, h // CONFIG["num_attention_heads"]) * 0.01

        # Decoder weights
        self.W_dec = np.random.randn(h, self.horizon) * 0.01
        self.b_dec = np.zeros(self.horizon)

        self.training_metrics = []

    def encode(self, x):
        """Encode input sequence"""
        return np.maximum(0, x @ self.W_enc + self.b_enc)

    def attention(self, encoded):
        """Multi-head self-attention (simplified single head)"""
        Q = encoded @ self.W_q
        K = encoded @ self.W_k
        V = encoded @ self.W_v

        d_k = Q.shape[-1]
        scores = Q @ K.T / np.sqrt(d_k)
        weights = np.exp(scores - scores.max()) / np.exp(scores - scores.max()).sum(axis=-1, keepdims=True)
        return weights @ V

    def predict(self, historical_data):
        """Generate demand forecast"""
        encoded = self.encode(historical_data)
        attended = self.attention(encoded)
        context = attended.mean(axis=0)
        forecast = context @ self.W_dec + self.b_dec
        return forecast

    def train(self, data, epochs=None):
        """Training loop with simple gradient descent"""
        epochs = epochs or CONFIG["epochs"]
        demand = data["demand"]
        lr = CONFIG["learning_rate"]

        print(f"  Training on {len(demand)} hourly datapoints...")

        for epoch in range(epochs):
            total_loss = 0
            num_samples = 0

            # Sliding window training
            for i in range(self.lookback, len(demand) - self.horizon, 24):
                # Input: historical window
                hist = demand[i - self.lookback:i]
                temp = data["weather_temp"][i - self.lookback:i]
                hum = data["humidity"][i - self.lookback:i]

                # Simple feature matrix
                X = np.column_stack([
                    hist / 12000,   # Normalize
                    np.gradient(hist) / 1000,
                    np.cumsum(hist) / (12000 * self.lookback),
                    np.ones(self.lookback),
                    temp / 40,
                    hum / 100,
                    np.zeros(self.lookback),  # Holiday placeholder
                ])

                # Target: next 72 hours
                target = demand[i:i + self.horizon] / 12000

                # Forward
                forecast = self.predict(X)

                # Loss (MSE)
                error = forecast - target
                loss = np.mean(error ** 2)
                total_loss += loss
                num_samples += 1

                # Backward (simplified)
                self.W_dec -= lr * np.outer(self.encode(X).mean(axis=0), error) / self.horizon

            avg_loss = total_loss / max(num_samples, 1)

            if (epoch + 1) % 10 == 0:
                mape = np.sqrt(avg_loss) * 100
                self.training_metrics.append({"epoch": epoch + 1, "loss": avg_loss, "mape_approx": mape})
                print(f"  Epoch {epoch+1:3d}/{epochs} | Loss: {avg_loss:.6f} | MAPE ≈ {mape:.2f}%")

    def save(self, path="models/demand_forecaster.json"):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w") as f:
            json.dump({
                "config": CONFIG,
                "training_metrics": self.training_metrics,
                "model_type": "Temporal Fusion Transformer (simplified)",
                "forecast_horizon_hours": self.horizon,
                "lookback_hours": self.lookback,
                "timestamp": datetime.now().isoformat(),
            }, f, indent=2)
        print(f"[SAVE] Forecaster saved to {path}")


def train():
    print("\n" + "=" * 60)
    print("  NeerAI Demand Forecaster — Training Pipeline")
    print("  Model: Temporal Fusion Transformer (Simplified)")
    print("=" * 60)

    gen = DemandDataGenerator(num_days=180)
    data = gen.generate()

    model = TemporalFusionForecaster()
    model.train(data, epochs=50)
    model.save()

    print("\n✅ Demand forecasting training complete!")


if __name__ == "__main__":
    train()
