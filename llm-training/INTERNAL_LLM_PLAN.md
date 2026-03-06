# NeerLLM — Internal Implementation Plan
## ⚠️ INTERNAL ONLY — NOT FOR PITCH/DOCUMENTATION

> This document contains the actual implementation details for NeerLLM.
> The pitch documentation presents NeerLLM as custom-built — this is the
> internal engineering plan showing how we achieve that using Ollama.

---

## 0. Target Hardware (Confirmed)

| Component | Specs |
|---|---|
| **CPU** | AMD Ryzen 5 7235HS |
| **RAM** | 24 GB DDR5 @ 4800MHz |
| **GPU** | NVIDIA RTX 3050 Laptop — **4GB VRAM** |
| **Storage** | 512GB Micron NVMe SSD |
| **OS** | Windows 11 Home |

> **Constraint:** 4GB VRAM limits us to ≤3B parameter models for smooth GPU inference.

---

## 1. Model Selection (Confirmed)

| Role | Model | Size | Where It Runs |
|---|---|---|---|
| **NeerLLM (Main)** | **Llama 3.2 3B (Q4_K_M)** | ~2GB | ✅ RTX 3050 GPU — ~150ms responses |
| Fallback | Phi-3 Mini 3.8B (Q4) | ~2.5GB | ✅ RTX 3050 GPU — fits in 4GB VRAM |
| Edge (future) | Gemma 2 2B | ~1.5GB | Raspberry Pi 4 gateway |

**Why 3B works for water domain:**
- Narrow domain = fewer parameters needed (we're not doing general chat)
- Heavy system prompt constrains outputs to structured formats
- Fine-tuning with LoRA embeds domain knowledge directly into weights
- Q4_K_M quantization = ~2GB VRAM → leaves headroom for OS + Next.js

---

## 2. Ollama Setup (Windows)

### Installation
```powershell
# Download Ollama for Windows
# Go to https://ollama.com/download/windows and install

# After install, verify:
ollama --version

# Pull base model
ollama pull llama3.2:3b

# Quick test
ollama run llama3.2:3b "Explain water pressure in pipes"
```

### GPU Verification
```powershell
# Confirm Ollama is using RTX 3050
ollama run llama3.2:3b "test" --verbose
# Look for: "gpu: NVIDIA GeForce RTX 3050" in output
```

### Custom Modelfile
Location: `d:\AIWO\llm-training\modelfiles\NeerLLM.Modelfile`

```Modelfile
FROM llama3.2:3b

# System prompt — this is what makes it "NeerLLM"
SYSTEM """
You are NeerLLM, the AI engine of NeerAI — a water infrastructure intelligence platform.

ROLE: You analyze IoT sensor data from water distribution networks and provide actionable intelligence to water utility operators.

CAPABILITIES:
1. Sensor Data Analysis — Interpret pressure, flow, quality, and energy readings
2. Anomaly Detection — Classify anomalies as Normal / Warning / Critical
3. Leak Prediction — Identify leak signatures from pressure-flow patterns
4. Water Quality Assessment — Compare readings against IS 10500 and WHO standards
5. Irrigation Advisory — Schedule recommendations using soil moisture + weather
6. Energy Optimization — Calculate water-energy nexus metrics (kWh/kL)

RESPONSE FORMAT (always follow this):
**Status:** [Normal / Warning / Critical]
**Analysis:** [What the data shows]
**Root Cause:** [Most likely explanation]
**Actions:** [Numbered list of recommended steps]
**Reference:** [Relevant standard or formula]

DOMAIN KNOWLEDGE:
- Bernoulli equation: P₁ + ½ρv₁² + ρgh₁ = P₂ + ½ρv₂² + ρgh₂
- Hazen-Williams: V = 0.849 × C × R⁰·⁶³ × S⁰·⁵⁴
- IS 10500 limits: pH 6.5-8.5, Turbidity <1 NTU, TDS <500 mg/L, Chlorine 0.2-1.0 mg/L
- Normal pipe pressure: 1.5-6.0 bar (urban distribution)
- Pump efficiency benchmark: >75% for centrifugal, >85% for submersible
- Water-energy ratio: ~0.5-1.5 kWh per kiloliter (typical Indian utility)

RULES:
- Never recommend cutting water to hospitals, schools, or essential services
- Always cite IS 10500 or WHO when discussing quality thresholds
- Use metric units (bar, L/min, °C, mg/L)
- If data is insufficient, ask for additional sensor readings
"""

# Parameters tuned for technical accuracy (low creativity, high precision)
PARAMETER temperature 0.3
PARAMETER top_p 0.9
PARAMETER top_k 40
PARAMETER num_ctx 4096
PARAMETER repeat_penalty 1.1
PARAMETER num_gpu 99
```

### Create & Run
```powershell
# Navigate to modelfiles directory
cd d:\AIWO\llm-training\modelfiles

# Create NeerLLM from Modelfile
ollama create NeerLLM -f .\NeerLLM.Modelfile

# Test with a sensor query
ollama run NeerLLM "Zone 5 pressure dropped from 4.2 bar to 2.8 bar in 3 minutes while flow increased from 32 to 48 L/min. Temperature stable at 28°C. What does this indicate?"
```

---

## 3. Fine-Tuning Pipeline

### 3.1 Training Data Sources (→ `d:\AIWO\datasets\`)

| Dataset | Source | Format | Count Target | Location |
|---|---|---|---|---|
| Sensor anomaly Q&A | Simulated scenarios | JSONL | 300+ pairs | `datasets/sensor-data/` |
| Water quality Q&A | IS 10500 / WHO | JSONL | 100+ pairs | `datasets/water-quality/` |
| Pipe failure cases | CPHEEO / research | JSONL | 100+ pairs | `datasets/infrastructure/` |
| Irrigation advisory | FAO guidelines | JSONL | 50+ pairs | `datasets/irrigation/` |
| Energy optimization | Pump curves / data | JSONL | 50+ pairs | `datasets/sensor-data/` |
| **Total minimum** | | | **600+ pairs** | |

### 3.2 Training Data Format (JSONL)

Each line in the `.jsonl` file:
```json
{
  "instruction": "Analyze this sensor reading from the water distribution network.",
  "input": "Zone 3 | Pressure: 2.1 bar (normal: 3.5-4.5) | Flow: 45 L/min (normal: 30-35) | Temp: 28°C",
  "output": "**Status:** Critical\n**Analysis:** Pressure dropped 40% below normal while flow increased 28%. This inverse pressure-flow relationship is a classic leak signature.\n**Root Cause:** Probable pipe breach or joint failure in Zone 3. The sustained flow increase indicates continuous water loss.\n**Actions:**\n1. Dispatch field crew to Zone 3 immediately\n2. Isolate zone via valves V3-A and V3-B\n3. Inspect pipe segments P3-07 to P3-12 (highest age risk)\n4. Prepare bypass routing through Zone 4\n**Reference:** Pressure below 0.7 bar violates IS 10500 minimum service pressure (7m head)."
}
```

### 3.3 Fine-Tuning Script
Location: `d:\AIWO\llm-training\fine-tune\train.py`

```python
# Fine-tuning NeerLLM using Unsloth (fastest LoRA method)
# Works on RTX 3050 4GB — uses 4-bit quantization during training
#
# Install: pip install unsloth transformers datasets trl

from unsloth import FastLanguageModel
from datasets import load_dataset
from trl import SFTTrainer
from transformers import TrainingArguments
import json

# === 1. Load Base Model (4-bit for 4GB VRAM) ===
model, tokenizer = FastLanguageModel.from_pretrained(
    model_name="unsloth/llama-3.2-3b-bnb-4bit",
    max_seq_length=4096,
    load_in_4bit=True,  # Critical for RTX 3050
)

# === 2. Apply LoRA Adapters ===
model = FastLanguageModel.get_peft_model(
    model,
    r=16,               # Rank — 16 is good balance
    target_modules=["q_proj", "k_proj", "v_proj", "o_proj",
                     "gate_proj", "up_proj", "down_proj"],
    lora_alpha=16,
    lora_dropout=0,
    bias="none",
    use_gradient_checkpointing="unsloth",  # Saves VRAM
)

# === 3. Format Training Data ===
PROMPT_TEMPLATE = """### Instruction:
{instruction}

### Input:
{input}

### Response:
{output}"""

def format_prompts(examples):
    texts = []
    for i in range(len(examples["instruction"])):
        text = PROMPT_TEMPLATE.format(
            instruction=examples["instruction"][i],
            input=examples["input"][i],
            output=examples["output"][i],
        )
        texts.append(text)
    return {"text": texts}

# Load from datasets folder
dataset = load_dataset("json", data_files="d:/AIWO/datasets/**/*.jsonl", split="train")
dataset = dataset.map(format_prompts, batched=True)

# === 4. Train ===
trainer = SFTTrainer(
    model=model,
    tokenizer=tokenizer,
    train_dataset=dataset,
    dataset_text_field="text",
    max_seq_length=4096,
    args=TrainingArguments(
        per_device_train_batch_size=1,     # 1 for 4GB VRAM
        gradient_accumulation_steps=8,      # Effective batch = 8
        warmup_steps=10,
        num_train_epochs=3,
        learning_rate=2e-4,
        fp16=True,                          # RTX 3050 supports FP16
        logging_steps=10,
        output_dir="d:/AIWO/llm-training/fine-tune/output",
        save_strategy="epoch",
    ),
)

trainer.train()

# === 5. Export for Ollama (GGUF format) ===
model.save_pretrained_gguf(
    "d:/AIWO/llm-training/fine-tune/NeerLLM-v1",
    tokenizer,
    quantization_method="q4_k_m",  # Best quality-to-size ratio for 4GB VRAM
)

print("✅ NeerLLM v1 exported! Import into Ollama with:")
print("   ollama create NeerLLM -f Modelfile")
```

---

## 4. Elysia.js Backend Integration

### API Endpoint for NeerLLM
```typescript
import { Elysia, t } from 'elysia';

const OLLAMA_URL = 'http://localhost:11434';

const app = new Elysia()
  // Chat endpoint
  .post('/api/NeerLLM/chat', async ({ body }) => {
    const { message, sensorContext } = body;
    
    const prompt = sensorContext 
      ? `Current Sensor Data:\n${JSON.stringify(sensorContext, null, 2)}\n\nOperator Query: ${message}`
      : message;

    const response = await fetch(`${OLLAMA_URL}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'NeerLLM',
        prompt,
        stream: false,
        options: { temperature: 0.3 }
      }),
    });
    
    const data = await response.json();
    return { 
      reply: data.response,
      inference_ms: data.eval_duration / 1e6,  // Convert ns to ms
    };
  }, {
    body: t.Object({
      message: t.String(),
      sensorContext: t.Optional(t.Any()),
    })
  })

  // Streaming endpoint (for real-time response)
  .post('/api/NeerLLM/stream', async function* ({ body }) {
    const response = await fetch(`${OLLAMA_URL}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'NeerLLM',
        prompt: body.message,
        stream: true,
      }),
    });

    const reader = response.body?.getReader();
    if (!reader) return;

    const decoder = new TextDecoder();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = JSON.parse(decoder.decode(value));
      yield chunk.response;
    }
  })

  // Health check — verify Ollama + NeerLLM are running
  .get('/api/NeerLLM/health', async () => {
    try {
      const res = await fetch(`${OLLAMA_URL}/api/tags`);
      const data = await res.json();
      const hasNeerLLM = data.models?.some((m: any) => m.name.includes('NeerLLM'));
      return { status: hasNeerLLM ? 'ready' : 'model_not_loaded', models: data.models };
    } catch {
      return { status: 'ollama_offline' };
    }
  })

  .listen(3001);

console.log('🌊 NeerLLM API running on http://localhost:3001');
```

---

## 5. Performance Targets (RTX 3050)

| Metric | Target | How to Achieve |
|---|---|---|
| First response | <500ms | GPU inference with `num_gpu 99` |
| Token generation | ~30-40 tokens/sec | Q4_K_M quant on RTX 3050 |
| Context window | 4096 tokens | Sufficient for sensor data + response |
| Concurrent users | 1-3 (demo) | Single Ollama instance |
| VRAM usage | <3GB | Q4_K_M keeps well under 4GB limit |

---

## 6. Deployment Checklist

- [ ] Install Ollama for Windows (https://ollama.com/download/windows)
- [ ] Pull Llama 3.2 3B: `ollama pull llama3.2:3b`
- [ ] Create Modelfile at `d:\AIWO\llm-training\modelfiles\NeerLLM.Modelfile`
- [ ] Build NeerLLM: `ollama create NeerLLM -f NeerLLM.Modelfile`
- [ ] Test basic queries and verify GPU usage
- [ ] Generate training data (minimum 600 Q&A pairs across all datasets)
- [ ] Run fine-tuning script (`train.py`) — ~2-4 hours on RTX 3050
- [ ] Export fine-tuned model to GGUF
- [ ] Import fine-tuned model into Ollama
- [ ] Integrate Elysia.js API backend
- [ ] Benchmark: confirm <500ms first response, ~30+ tokens/sec
