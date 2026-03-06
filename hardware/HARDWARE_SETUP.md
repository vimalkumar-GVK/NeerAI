# 🔧 NeerAI — Hardware Setup Guide
## ESP32 Dev Board — What's Existing vs What's New

---

## 1. What You Already Have (TN-GridSense — No Changes Needed)

These sensors are **already wired** from your existing project. **Don't touch them.**

| Sensor | ESP32 Pin | Status |
|---|---|---|
| ✅ ZMPT101B (Voltage) | **GPIO 34** (Analog) | Already wired |
| ✅ ACS712 (Current) | **GPIO 35** (Analog) | Already wired |
| ✅ Relay (Valve/Pump) | **GPIO 27** (Digital) | Already wired |
| ✅ MAX6675 SCK | **GPIO 18** (SPI Clock) | Already wired |
| ✅ MAX6675 CS | **GPIO 5** (SPI Select) | Already wired |
| ✅ MAX6675 SO | **GPIO 19** (SPI MISO) | Already wired |

---

## 2. What You Need to Add (NEW for NeerAI)

### 🆕 Priority 1 — Wire These First (Core Demo)

| # | Sensor | ESP32 Pin | Wires | How to Connect |
|---|---|---|---|---|
| 1 | **YF-S401 Water Flow** | **GPIO 4** | 3 wires | Red→5V(VIN), Black→GND, Yellow→GPIO 4 |
| 2 | **OLED 0.96" SSD1306** | **GPIO 21, 22** | 4 wires | VCC→3.3V, GND→GND, SDA→21, SCL→22 |

### 🆕 Priority 2 — Wire These If Available (Enhanced Data)

| # | Sensor | ESP32 Pin | Wires | How to Connect |
|---|---|---|---|---|
| 3 | **INA219 Power Monitor** | **GPIO 21, 22** (I2C shared) | 4 wires | VCC→3.3V, GND→GND, SDA→21, SCL→22 |
| 4 | **ADS1115 16-bit ADC** | **GPIO 21, 22** (I2C shared) | 4+2 wires | VCC→3.3V, GND→GND, SDA→21, SCL→22, A0←ZMPT, A1←ACS |

### 🆕 Priority 3 — Wire If You Have 2 ESP32 Boards (Range Demo)

| # | Sensor | ESP32 Pin | Wires | How to Connect |
|---|---|---|---|---|
| 5 | **LoRa SX1276** | **GPIO 15, 16, 2** + SPI | 7 wires | See LoRa section below |

---

## 3. Quick Wiring Guide — Priority 1

### YF-S401 Water Flow Sensor

```
YF-S401         ESP32
────────        ──────
Red   ─────→   VIN (5V)
Black ─────→   GND
Yellow ────→   GPIO 4
```

> **Note:** YF-S401 is the small-pipe version (1-5 L/min range, high precision).
> If you have YF-S201 instead (larger, 1-30 L/min), change `FLOW_MODEL` to `1` in code.

### OLED 0.96" Display (I2C)

```
OLED            ESP32
────────        ──────
VCC   ─────→   3V3 (3.3V)
GND   ─────→   GND
SDA   ─────→   GPIO 21
SCL   ─────→   GPIO 22
```

---

## 4. I2C Bus Sharing (3 Devices, 1 Bus)

All three I2C devices share GPIO 21 (SDA) and GPIO 22 (SCL) — **no conflicts:**

```
GPIO 21 (SDA) ──┬── OLED (0x3C)
                ├── INA219 (0x40)
                └── ADS1115 (0x48)

GPIO 22 (SCL) ──┬── OLED (0x3C)
                ├── INA219 (0x40)
                └── ADS1115 (0x48)

3V3 ────────────┬── OLED VCC
                ├── INA219 VCC
                └── ADS1115 VCC

GND ────────────┬── OLED GND
                ├── INA219 GND
                └── ADS1115 GND
```

> **Tip:** If using a breadboard, run 3.3V and GND as power rails.
> Add 4.7kΩ pull-ups on SDA/SCL if you see I2C errors.

---

## 5. LoRa Wiring (Optional — Priority 3)

LoRa shares the same SPI bus (GPIO 18/19) as MAX6675 but uses a **different CS pin:**

```
LoRa SX1276     ESP32
────────────    ──────
VCC   ─────→   3V3 (3.3V)
GND   ─────→   GND
SCK   ─────→   GPIO 18  (shared with MAX6675)
MISO  ─────→   GPIO 19  (shared with MAX6675)
MOSI  ─────→   GPIO 23  (NEW — LoRa only)
NSS   ─────→   GPIO 15  (NEW — LoRa CS)
RST   ─────→   GPIO 16  (NEW — LoRa Reset)
DIO0  ─────→   GPIO 2   (NEW — LoRa Interrupt)
```

> **Important:** MAX6675 and LoRa share SCK(18) and MISO(19) but have
> different CS pins (MAX=5, LoRa=15). The firmware handles SPI switching automatically.

---

## 6. Complete Pin Map (After All Wiring)

```
ESP32 GPIO    │  Sensor            │  Bus      │  Status
──────────────┼────────────────────┼───────────┼─────────
GPIO 2        │  LoRa DIO0         │  Digital  │  🆕 NEW
GPIO 4        │  YF-S401 Flow      │  Interrupt│  🆕 NEW
GPIO 5        │  MAX6675 CS        │  SPI      │  ✅ EXISTING
GPIO 15       │  LoRa CS (NSS)     │  SPI      │  🆕 NEW
GPIO 16       │  LoRa RST          │  Digital  │  🆕 NEW
GPIO 18       │  MAX6675 SCK       │  SPI      │  ✅ EXISTING (shared)
GPIO 19       │  MAX6675 SO/MISO   │  SPI      │  ✅ EXISTING (shared)
GPIO 21       │  I2C SDA           │  I2C      │  🆕 NEW
GPIO 22       │  I2C SCL           │  I2C      │  🆕 NEW
GPIO 23       │  LoRa MOSI         │  SPI      │  🆕 NEW
GPIO 27       │  Relay             │  Digital  │  ✅ EXISTING
GPIO 34       │  ZMPT101B          │  Analog   │  ✅ EXISTING
GPIO 35       │  ACS712            │  Analog   │  ✅ EXISTING
```

---

## 7. Serial Monitor Output (What You'll See)

When you upload and open Serial Monitor at **115200 baud**, you'll see:

```
╔═══════════════════════════════════════════════╗
║                                               ║
║     🌊  N E E R A I  —  Sensor Node          ║
║     Smart Water Infrastructure Monitor        ║
║                                               ║
╠═══════════════════════════════════════════════╣
║  Node ID  : NEER-NODE-001                     ║
║  Zone     : ZONE-01                           ║
║  District : CHENNAI                           ║
║  Firmware : v2.0.0                            ║
╠═══════════════════════════════════════════════╣
║  INITIALIZING SENSORS...                      ║
╚═══════════════════════════════════════════════╝

[1/8]  Relay (GPIO 27).............. ✅ CONNECTED — State: CLOSED
[2/8]  ZMPT101B Voltage (GPIO 34)... ✅ READY — 12-bit ADC
[3/8]  ACS712 Current (GPIO 35)..... ✅ READY — 12-bit ADC
[4/8]  MAX6675 Temp (SPI 18/5/19)... ✅ CONNECTED — Reading: 27.5°C
[5/8]  YF-S401 Flow (GPIO 4)........ ✅ READY — YF-S401 (5880 pulses/L)

       ── I2C Bus (SDA=21, SCL=22) ──
       I2C Bus Scan: 0x3C 0x40 0x48 (3 found)

[6/8]  OLED 0.96" (I2C 0x3C)....... ✅ CONNECTED — 128x64 SSD1306
[7/8]  INA219 Power (I2C 0x40)...... ✅ CONNECTED — Bus: 4.87V
[8/8]  ADS1115 ADC (I2C 0x48)....... ✅ CONNECTED — Ch0: 1.2340V

       ── LoRa Radio ──
       LoRa SX1276 (CS=15, RST=16, DIO0=2)... ✅ CONNECTED
       Frequency: 433 MHz | SF: 7 | BW: 125 kHz | Power: 17 dBm

       ── Network ──
       WiFi SSID: YOUR_WIFI... ✅ CONNECTED — IP: 192.168.1.42
       Signal Strength: -52 dBm

╔═══════════════════════════════════════════════╗
║              BOOT SUMMARY                     ║
╠═══════════════════════════════════════════════╣
║  ZMPT101B (Voltage)  : ✅ OK      GPIO 34     ║
║  ACS712 (Current)    : ✅ OK      GPIO 35     ║
║  Relay (Valve/Pump)  : ✅ OK      GPIO 27     ║
║  MAX6675 (Temp)      : ✅ OK      SPI 18/5/19 ║
║  YF-S401 (Flow)      : ✅ OK      GPIO 4      ║
║  OLED Display        : ✅ OK      I2C 0x3C    ║
║  INA219 (Power)      : ✅ OK      I2C 0x40    ║
║  ADS1115 (ADC)       : ✅ OK      I2C 0x48    ║
║  LoRa SX1276         : ✅ OK      SPI CS=15   ║
║  WiFi                : ✅ OK                   ║
╠═══════════════════════════════════════════════╣
║  Sensors Active: 8/8                          ║
║  System Status : 🟢 READY — All core systems OK ║
╚═══════════════════════════════════════════════╝

🟢 NeerAI Sensor Node is LIVE. Monitoring started...
```

After boot, the live dashboard updates every 2 seconds:

```
┌───────────────────────────────────────────┐
│  NeerAI ZONE-01      Uptime: 00:05:32    │
├───────────────────────────────────────────┤
│  💧 Flow:      1.23 L/min                │
│  💧 Total:    12.5 L                     │
│  🌡️  Temp:     27.5 °C    [LIVE]         │
├───────────────────────────────────────────┤
│  ⚡ Voltage:   230.4 V                   │
│  ⚡ Current:     2.15 A                  │
│  ⚡ Power:     495.4 W                   │
│  📊 INA219:   4.87V  215.3mA  1048.7mW  │
├───────────────────────────────────────────┤
│  🔌 Relay:  CLOSED                       │
│  📶 WiFi:   OK        LoRa: OK          │
│  🔔 Status: NORMAL                      │
│  ❤️  Health: 100%                        │
└───────────────────────────────────────────┘
📤 Telemetry → Server ✅
📡 LoRa TX: NEER-NODE-001,1.23,12.5,230.4,...
```

---

## 8. Demo Setup Checklist

### Minimum Demo (Wire Priority 1 only):
- [ ] Wire YF-S401 water flow sensor → GPIO 4
- [ ] Wire OLED 0.96" display → GPIO 21/22
- [ ] Change `WIFI_SSID` and `WIFI_PASS` in code
- [ ] Upload firmware via Arduino IDE
- [ ] Open Serial Monitor at 115200 baud
- [ ] Pour water through YF-S401 to test flow reading

### Full Demo (All sensors):
- [ ] Wire INA219 → I2C bus (GPIO 21/22)
- [ ] Wire ADS1115 → I2C bus (GPIO 21/22)
- [ ] Wire LoRa → GPIO 15/16/2 + shared SPI
- [ ] Install Arduino libraries (see firmware header)
- [ ] Test each sensor appears in boot sequence
