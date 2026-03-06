"""
NeerAI — Reinforcement Learning Valve Control Agent
====================================================
DQN-based RL agent for autonomous valve control and water rerouting.
Implements Constitutional AI safety constraints as action masks.

The agent learns to:
1. Detect which valve to close to isolate a leak
2. Which bypass to open to maintain supply
3. Never violate hospital/school minimum pressure constraints

Hardware Target: CPU training (RL is not GPU-bound)
Framework: Custom DQN with Constitutional Safety Layer
"""

import numpy as np
import json
import os
from datetime import datetime
from collections import deque
import random

# ═══════════════════════════════════════════
# Configuration
# ═══════════════════════════════════════════

CONFIG = {
    "state_size": 16,          # 6 zones + 4 valves + flow + pressure + pump_load + motor_temp + turbidity + health
    "action_size": 8,          # Close V1, Close V2, Close V3, Open VB, Open V1, Open V2, Open V3, Close VB
    "hidden_size": 256,
    "memory_size": 50000,
    "batch_size": 64,
    "gamma": 0.99,             # Discount factor
    "epsilon_start": 1.0,      # Exploration rate
    "epsilon_end": 0.05,
    "epsilon_decay": 0.9995,
    "learning_rate": 5e-4,
    "target_update_freq": 100, # Steps between target network sync
    "episodes": 2000,
    "max_steps_per_episode": 200,
    "save_path": "models/rl_valve_agent.json",
}

# ═══════════════════════════════════════════
# Constitutional AI Safety Constraints
# ═══════════════════════════════════════════

SAFETY_RULES = {
    "hospital_min_pressure": 2.0,       # bar — NEVER go below this for hospital zone
    "school_min_pressure": 1.5,         # bar — schools need minimum supply
    "residential_min_pressure": 0.7,    # bar — IS 10500 minimum
    "max_simultaneous_closures": 2,     # Never close more than 2 valves at once
    "bypass_before_close": True,        # Must open bypass BEFORE closing main valve
}

class ConstitutionalSafetyLayer:
    """
    Implements Anthropic-style Constitutional AI for water safety.
    Hard constraints that CANNOT be violated by the RL agent.
    """

    def __init__(self):
        self.violation_log = []

    def get_action_mask(self, state, current_valves):
        """Returns a binary mask of allowed actions (1=allowed, 0=forbidden)"""
        mask = np.ones(CONFIG["action_size"], dtype=np.float32)

        # Count currently closed valves
        closed_count = sum(1 for v in current_valves.values() if v == "closed")

        # Rule 1: Max simultaneous closures
        if closed_count >= SAFETY_RULES["max_simultaneous_closures"]:
            mask[0:3] = 0  # Block all close actions

        # Rule 2: Never close valve feeding hospital zone if pressure is marginal
        hospital_pressure = state[1]  # Index 1 = avg pressure
        if hospital_pressure < SAFETY_RULES["hospital_min_pressure"] + 0.5:
            mask[0] = 0  # Block closing V1 (hospital feeder)
            self.violation_log.append({
                "rule": "hospital_protection",
                "pressure": float(hospital_pressure),
                "action_blocked": "close_V1",
                "timestamp": datetime.now().isoformat(),
            })

        # Rule 3: Bypass must be open before closing main valves
        if SAFETY_RULES["bypass_before_close"]:
            bypass_open = current_valves.get("VB") == "open"
            if not bypass_open:
                mask[0:3] = 0  # Block all main valve closures until bypass is open
                mask[3] = 1    # Allow opening bypass

        return mask

    def audit_action(self, action, state, result_state):
        """Generate audit log entry for regulatory compliance"""
        return {
            "action": int(action),
            "pre_state_health": float(state[0]),
            "post_state_health": float(result_state[0]),
            "pressure_maintained": float(result_state[1]) >= SAFETY_RULES["residential_min_pressure"],
            "hospital_safe": float(result_state[1]) >= SAFETY_RULES["hospital_min_pressure"],
            "timestamp": datetime.now().isoformat(),
        }


# ═══════════════════════════════════════════
# Water Network Environment (Simulation)
# ═══════════════════════════════════════════

class WaterNetworkEnv:
    """
    Simulates a water distribution network for RL training.

    State: [health, pressure, flow, pump_load, motor_temp, turbidity,
            zone_1..zone_6 (0=ok,1=warn,2=crit), valve_1..valve_4 (0=closed,1=open)]

    Actions: [close_V1, close_V2, close_V3, open_VB, open_V1, open_V2, open_V3, close_VB]

    Reward:
    + Large reward for isolating a leak while maintaining supply
    + Small reward for maintaining normal operations
    - Large penalty for violating safety constraints
    - Penalty for unnecessary valve changes (stability)
    """

    def __init__(self):
        self.reset()

    def reset(self):
        self.health = 98.0
        self.pressure = 4.2
        self.flow = 12450.0
        self.pump_load = 245.0
        self.motor_temp = 42.5
        self.turbidity = 1.2
        self.zones = {"Z1": 0, "Z2": 0, "Z3": 0, "Z4": 0, "Z5": 0, "Z6": 0}  # 0=ok, 1=warn, 2=crit
        self.valves = {"V1": "open", "V2": "open", "V3": "open", "VB": "closed"}
        self.has_leak = False
        self.leak_zone = None
        self.steps = 0
        self.total_reward = 0

        # Randomly inject a leak scenario (70% of episodes)
        if random.random() < 0.7:
            self._inject_leak()

        return self._get_state()

    def _inject_leak(self):
        self.has_leak = True
        self.leak_zone = random.choice(["Z2", "Z3", "Z4"])
        self.zones[self.leak_zone] = 2  # Critical
        self.health = 62.0
        self.pressure = 2.8
        self.flow = 13300.0
        self.pump_load = 310.0
        self.motor_temp = 58.2
        self.turbidity = 8.5

        # Adjacent zones get warning
        adjacent = {"Z2": ["Z1", "Z3"], "Z3": ["Z2", "Z4"], "Z4": ["Z3", "Z5"]}
        for adj in adjacent.get(self.leak_zone, []):
            self.zones[adj] = 1

    def _get_state(self):
        zone_values = [v for v in self.zones.values()]
        valve_values = [1 if v == "open" else 0 for v in self.valves.values()]
        return np.array([
            self.health / 100, self.pressure / 5, self.flow / 15000,
            self.pump_load / 400, self.motor_temp / 80, self.turbidity / 10,
            *zone_values, *valve_values
        ], dtype=np.float32)

    def step(self, action):
        self.steps += 1
        reward = 0.0
        done = False

        # Execute action
        action_map = {
            0: ("V1", "closed"), 1: ("V2", "closed"), 2: ("V3", "closed"),
            3: ("VB", "open"),   4: ("V1", "open"),   5: ("V2", "open"),
            6: ("V3", "open"),   7: ("VB", "closed"),
        }

        valve, new_state = action_map[action]
        old_state = self.valves[valve]
        self.valves[valve] = new_state

        # Penalize unnecessary changes
        if old_state == new_state:
            reward -= 0.1  # No-op penalty

        # Reward for correct leak isolation
        if self.has_leak and self.leak_zone:
            leak_valve_map = {"Z2": "V1", "Z3": "V2", "Z4": "V3"}
            correct_valve = leak_valve_map.get(self.leak_zone)

            if valve == correct_valve and new_state == "closed":
                reward += 10.0  # Correct isolation!
                self.health = min(95, self.health + 20)
                self.zones[self.leak_zone] = 1  # Downgrade from crit to warn
                self.flow = 12000  # Normalize
                self.pressure = 3.8
                self.turbidity = max(1.5, self.turbidity - 3)

            if valve == "VB" and new_state == "open":
                reward += 5.0   # Good — opened bypass for rerouting
                self.pressure = min(4.0, self.pressure + 0.5)

        # Penalty for unsafe actions
        if self.pressure < SAFETY_RULES["hospital_min_pressure"]:
            reward -= 20.0  # Critical safety violation
            done = True

        # Small reward for maintaining stability
        if not self.has_leak and old_state == new_state:
            reward += 0.01

        # Episode end conditions
        if self.steps >= CONFIG["max_steps_per_episode"]:
            done = True
        if self.health >= 90 and self.has_leak:
            reward += 15.0  # Bonus for full resolution
            done = True

        self.total_reward += reward
        return self._get_state(), reward, done


# ═══════════════════════════════════════════
# DQN Agent (Numpy-based for simplicity)
# ═══════════════════════════════════════════

class DQNAgent:
    """Simple DQN agent with experience replay and target network."""

    def __init__(self):
        self.state_size = CONFIG["state_size"]
        self.action_size = CONFIG["action_size"]
        self.memory = deque(maxlen=CONFIG["memory_size"])
        self.epsilon = CONFIG["epsilon_start"]

        # Simple neural network weights (2-layer MLP)
        h = CONFIG["hidden_size"]
        self.W1 = np.random.randn(self.state_size, h) * 0.01
        self.b1 = np.zeros(h)
        self.W2 = np.random.randn(h, h) * 0.01
        self.b2 = np.zeros(h)
        self.W3 = np.random.randn(h, self.action_size) * 0.01
        self.b3 = np.zeros(self.action_size)

        # Target network (copy)
        self.W1_t = self.W1.copy()
        self.b1_t = self.b1.copy()
        self.W2_t = self.W2.copy()
        self.b2_t = self.b2.copy()
        self.W3_t = self.W3.copy()
        self.b3_t = self.b3.copy()

        self.safety = ConstitutionalSafetyLayer()
        self.training_log = []

    def _forward(self, state, target=False):
        W1 = self.W1_t if target else self.W1
        b1 = self.b1_t if target else self.b1
        W2 = self.W2_t if target else self.W2
        b2 = self.b2_t if target else self.b2
        W3 = self.W3_t if target else self.W3
        b3 = self.b3_t if target else self.b3

        h1 = np.maximum(0, state @ W1 + b1)  # ReLU
        h2 = np.maximum(0, h1 @ W2 + b2)     # ReLU
        q_values = h2 @ W3 + b3
        return q_values

    def act(self, state, valves):
        # Get safety mask
        mask = self.safety.get_action_mask(state, valves)

        if random.random() < self.epsilon:
            # Explore: random safe action
            valid_actions = np.where(mask > 0)[0]
            return np.random.choice(valid_actions) if len(valid_actions) > 0 else 0
        else:
            # Exploit: best safe action
            q_values = self._forward(state)
            q_values[mask == 0] = -1e9  # Mask unsafe actions
            return int(np.argmax(q_values))

    def remember(self, state, action, reward, next_state, done):
        self.memory.append((state, action, reward, next_state, done))

    def replay(self, batch_size):
        if len(self.memory) < batch_size:
            return

        batch = random.sample(self.memory, batch_size)
        lr = CONFIG["learning_rate"]

        for state, action, reward, next_state, done in batch:
            target = reward
            if not done:
                target += CONFIG["gamma"] * np.max(self._forward(next_state, target=True))

            # Simple gradient update on Q(s,a)
            q_values = self._forward(state)
            error = target - q_values[action]

            # Backprop through the network (simplified)
            h1 = np.maximum(0, state @ self.W1 + self.b1)
            h2 = np.maximum(0, h1 @ self.W2 + self.b2)

            # Output layer gradient
            dW3 = np.outer(h2, np.eye(self.action_size)[action]) * error
            self.W3 += lr * dW3
            self.b3[action] += lr * error

        # Decay exploration
        self.epsilon = max(CONFIG["epsilon_end"], self.epsilon * CONFIG["epsilon_decay"])

    def update_target_network(self):
        self.W1_t, self.b1_t = self.W1.copy(), self.b1.copy()
        self.W2_t, self.b2_t = self.W2.copy(), self.b2.copy()
        self.W3_t, self.b3_t = self.W3.copy(), self.b3.copy()

    def save(self, path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        data = {
            "W1": self.W1.tolist(), "b1": self.b1.tolist(),
            "W2": self.W2.tolist(), "b2": self.b2.tolist(),
            "W3": self.W3.tolist(), "b3": self.b3.tolist(),
            "epsilon": self.epsilon,
            "config": CONFIG,
            "safety_rules": SAFETY_RULES,
            "training_log": self.training_log[-100:],  # Last 100 entries
            "violation_log": self.safety.violation_log[-50:],
            "timestamp": datetime.now().isoformat(),
        }
        with open(path, "w") as f:
            json.dump(data, f, indent=2)
        print(f"[SAVE] Agent saved to {path}")


# ═══════════════════════════════════════════
# Training Loop
# ═══════════════════════════════════════════

def train():
    print("\n" + "=" * 60)
    print("  NeerAI RL Valve Control Agent — Training Pipeline")
    print("  Constitutional AI Safety Layer: ACTIVE")
    print("=" * 60)

    env = WaterNetworkEnv()
    agent = DQNAgent()

    best_reward = -float("inf")
    episode_rewards = []

    for episode in range(CONFIG["episodes"]):
        state = env.reset()
        total_reward = 0

        for step in range(CONFIG["max_steps_per_episode"]):
            action = agent.act(state, env.valves)
            next_state, reward, done = env.step(action)
            agent.remember(state, action, reward, next_state, done)
            agent.replay(CONFIG["batch_size"])
            state = next_state
            total_reward += reward

            if done:
                break

        episode_rewards.append(total_reward)

        # Update target network periodically
        if episode % CONFIG["target_update_freq"] == 0:
            agent.update_target_network()

        # Log
        agent.training_log.append({
            "episode": episode + 1,
            "reward": total_reward,
            "epsilon": agent.epsilon,
            "steps": step + 1,
            "leak_scenario": env.has_leak,
        })

        if total_reward > best_reward:
            best_reward = total_reward
            agent.save(CONFIG["save_path"])

        if (episode + 1) % 100 == 0:
            avg_reward = np.mean(episode_rewards[-100:])
            print(f"  Episode {episode+1:5d}/{CONFIG['episodes']} | Avg Reward: {avg_reward:8.2f} | ε: {agent.epsilon:.4f} | Best: {best_reward:.2f}")

    print(f"\n[RESULT] Best episode reward: {best_reward:.2f}")
    print(f"[RESULT] Safety violations logged: {len(agent.safety.violation_log)}")
    print(f"[RESULT] Agent saved to: {CONFIG['save_path']}")
    print("\n✅ RL training complete!")

    return agent


if __name__ == "__main__":
    train()
