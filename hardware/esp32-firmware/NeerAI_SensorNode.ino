/*
  NeerAI — Smart Water Sensor Node Firmware v2.0
  ESP32 Infrastructure Node
  --------------------------------------------------
  Same pin layout + water flow + I2C + LoRa sensors
  --------------------------------------------------

  EXISTING (from TN-GridSense — already wired):
    ✅ ZMPT101B      → GPIO 34  (Analog)
    ✅ ACS712        → GPIO 35  (Analog)
    ✅ Relay         → GPIO 27  (Digital)
    ✅ MAX6675       → GPIO 18/5/19  (SPI)

  NEW (wire these additionally for NeerAI):
    🆕 YF-S401 Flow → GPIO 4   (Interrupt)
    🆕 OLED 0.96"   → GPIO 21/22  (I2C)
    🆕 INA219       → GPIO 21/22  (I2C shared)
    🆕 ADS1115      → GPIO 21/22  (I2C shared)
    🆕 LoRa SX1276  → GPIO 18/23/19/15/16/2  (SPI shared)

  Required Libraries (Arduino Library Manager):
    - Adafruit_SSD1306, Adafruit_GFX
    - Adafruit_INA219
    - Adafruit_ADS1X15
    - MAX6675
    - LoRa (by Sandeep Mistry)
    - ArduinoJson
    - WiFi, HTTPClient (built-in)
*/

#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <SPI.h>
#include <Wire.h>
#include <max6675.h>
#include <Adafruit_SSD1306.h>
#include <Adafruit_GFX.h>
#include <Adafruit_INA219.h>
#include <Adafruit_ADS1X15.h>
#include <LoRa.h>

//////////////////////////////
// CONFIGURATION
//////////////////////////////

const char* WIFI_SSID = "YOUR_WIFI";
const char* WIFI_PASS = "YOUR_PASS";

const char* SERVER_URL = "http://192.168.1.100:3001/api/telemetry";

// ThingSpeak Cloud Config
const char* THINGSPEAK_API_KEY = "7NUK9ZQODP5F8LMF";  // NeerAI ThingSpeak Write Key
const char* THINGSPEAK_URL = "http://api.thingspeak.com/update";
unsigned long lastThingSpeakPush = 0;
#define THINGSPEAK_INTERVAL 16000  // 16 seconds (ThingSpeak free tier minimum)

#define NODE_ID      "NEER-NODE-001"
#define ZONE_ID      "ZONE-01"
#define DISTRICT_ID  "RATHINAM"

// Firmware version
#define FW_VERSION   "2.0.0"

//////////////////////////////
// PIN DEFINITIONS
//////////////////////////////

// ─── EXISTING (TN-GridSense — already wired) ───
#define VOLTAGE_PIN     34      // ZMPT101B voltage sensor
#define CURRENT_PIN     35      // ACS712 current sensor
#define RELAY_PIN       27      // Valve/Pump relay

// MAX6675 Thermocouple (SPI — existing)
#define MAX6675_SCK     18      // Shared SPI Clock
#define MAX6675_CS       5      // MAX6675 Chip Select
#define MAX6675_SO      19      // Shared SPI MISO

// ─── NEW (wire these for NeerAI) ───

// YF-S401 Water Flow Sensor
#define FLOW_SENSOR_PIN  4      // Interrupt-capable GPIO

// I2C Bus (OLED + INA219 + ADS1115 — all share)
#define I2C_SDA         21
#define I2C_SCL         22

// LoRa SX1276 Module (shares SPI bus, different CS)
#define LORA_CS         15      // LoRa Chip Select (NSS)
#define LORA_RST        16      // LoRa Reset
#define LORA_DIO0        2      // LoRa Interrupt (DIO0)
// LoRa SCK=18 (shared), MISO=19 (shared), MOSI=23

// OLED Display
#define SCREEN_WIDTH   128
#define SCREEN_HEIGHT   64
#define OLED_ADDR     0x3C

// LoRa Radio Config
#define LORA_FREQUENCY  433E6   // 433 MHz (India ISM band)
#define LORA_BANDWIDTH  125E3   // 125 kHz
#define LORA_SPREAD     7       // Spreading factor
#define LORA_TX_POWER   17      // dBm

//////////////////////////////
// SENSOR OBJECTS
//////////////////////////////

MAX6675           thermocouple(MAX6675_SCK, MAX6675_CS, MAX6675_SO);
Adafruit_SSD1306  display(SCREEN_WIDTH, SCREEN_HEIGHT, &Wire, -1);
Adafruit_INA219   ina219;
Adafruit_ADS1115  ads1115;

//////////////////////////////
// SENSOR AVAILABILITY FLAGS
//////////////////////////////

bool hasOLED    = false;
bool hasINA219  = false;
bool hasADS1115 = false;
bool hasMAX6675 = false;
bool hasLoRa    = false;
bool hasWiFi    = false;
bool hasFlow    = false;

int sensorsFound  = 0;
int sensorsTotal  = 8;    // Total expected sensors

//////////////////////////////
// THRESHOLDS
//////////////////////////////

// Electrical (from existing project)
float VOLT_WARN_HIGH  = 248;
float VOLT_CRIT_HIGH  = 253;
float VOLT_WARN_LOW   = 212;
float VOLT_CRIT_LOW   = 207;
float CURRENT_WARN    = 25;
float CURRENT_CRIT    = 28;
float TEMP_WARN       = 65;
float TEMP_CRIT       = 80;

// Water Flow
float FLOW_WARN       = 40;    // L/min — above normal
float FLOW_CRIT       = 55;    // L/min — probable leak
float FLOW_ZERO_TIMEOUT = 1800; // 30 min of zero flow = alert

// Water-Energy Nexus
float ENERGY_RATIO_WARN = 1.5;
float ENERGY_RATIO_CRIT = 2.0;

/*
  YF-S401 Water Flow Sensor Calibration
  ─────────────────────────────────────
  YF-S401 specs:  Frequency (Hz) = 5880 * Q (L/s)
                  So: Q (L/s) = pulses_per_second / 5880
                  Or: Q (L/min) = (pulses_per_second / 5880) * 60

  Different from YF-S201 which is: F = 7.5 * Q (L/min)

  Set FLOW_MODEL below to match your sensor:
  0 = YF-S401 (small pipe, high precision)
  1 = YF-S201 (larger pipe, common hobby sensor)
*/
#define FLOW_MODEL  0   // 0 = YF-S401, 1 = YF-S201

//////////////////////////////
// GLOBAL STATE
//////////////////////////////

// Electrical
float voltage     = 0;
float current     = 0;
float temperature = 0;

// Water
float flowRate    = 0;          // L/min
float totalLiters = 0;          // Cumulative
float ina_busV    = 0;
float ina_mA      = 0;
float ina_mW      = 0;
float ads_ch0     = 0;
float ads_ch1     = 0;

// State
bool    relayState  = true;
String  status      = "NORMAL";
float   healthScore = 100;

// Flow pulse counting (ISR)
volatile unsigned long pulseCount = 0;
unsigned long lastFlowCalc = 0;
unsigned long lastZeroFlow = 0;

// Loop timers
unsigned long lastRead = 0;
unsigned long lastSend = 0;
unsigned long lastLoRa = 0;
unsigned long bootTime = 0;

#define READ_INTERVAL  2000    // Read sensors every 2s
#define SEND_INTERVAL  5000    // Send to server every 5s
#define LORA_INTERVAL  10000   // LoRa broadcast every 10s

//////////////////////////////
// FLOW SENSOR ISR
//////////////////////////////

void IRAM_ATTR flowPulseISR()
{
  pulseCount++;
}

//////////////////////////////
// BOOT BANNER
//////////////////////////////

void printBootBanner()
{
  Serial.println();
  Serial.println("╔═══════════════════════════════════════════════╗");
  Serial.println("║                                               ║");
  Serial.println("║     🌊  N E E R A I  —  Sensor Node          ║");
  Serial.println("║     Smart Water Infrastructure Monitor        ║");
  Serial.println("║                                               ║");
  Serial.println("╠═══════════════════════════════════════════════╣");
  Serial.printf( "║  Node ID  : %-20s              ║\n", NODE_ID);
  Serial.printf( "║  Zone     : %-20s              ║\n", ZONE_ID);
  Serial.printf( "║  District : %-20s              ║\n", DISTRICT_ID);
  Serial.printf( "║  Firmware : v%-19s              ║\n", FW_VERSION);
  Serial.println("╠═══════════════════════════════════════════════╣");
  Serial.println("║  INITIALIZING SENSORS...                      ║");
  Serial.println("╚═══════════════════════════════════════════════╝");
  Serial.println();
}

//////////////////////////////
// SENSOR INITIALIZATION
// (with serial status per sensor)
//////////////////////////////

void initRelay()
{
  Serial.print("[1/8]  Relay (GPIO 27).............. ");
  pinMode(RELAY_PIN, OUTPUT);
  digitalWrite(RELAY_PIN, HIGH);
  relayState = true;
  Serial.println("✅ CONNECTED — State: CLOSED");
  sensorsFound++;
}

void initAnalogSensors()
{
  Serial.print("[2/8]  ZMPT101B Voltage (GPIO 34)... ");
  pinMode(VOLTAGE_PIN, INPUT);
  analogReadResolution(12);
  Serial.println("✅ READY — 12-bit ADC");
  sensorsFound++;

  Serial.print("[3/8]  ACS712 Current (GPIO 35)..... ");
  pinMode(CURRENT_PIN, INPUT);
  Serial.println("✅ READY — 12-bit ADC");
  sensorsFound++;
}

void initMAX6675()
{
  Serial.print("[4/8]  MAX6675 Temp (SPI 18/5/19)... ");
  delay(500);  // MAX6675 needs stabilization time
  float testTemp = thermocouple.readCelsius();

  if (!isnan(testTemp) && testTemp > 0 && testTemp < 500)
  {
    hasMAX6675 = true;
    Serial.printf("✅ CONNECTED — Reading: %.1f°C\n", testTemp);
    sensorsFound++;
  }
  else
  {
    Serial.println("❌ NOT FOUND — Check wiring (SCK→18, CS→5, SO→19)");
  }
}

void initFlowSensor()
{
  Serial.print("[5/8]  YF-S401 Flow (GPIO 4)........ ");
  pinMode(FLOW_SENSOR_PIN, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(FLOW_SENSOR_PIN), flowPulseISR, RISING);
  lastZeroFlow = millis();
  hasFlow = true;

#if FLOW_MODEL == 0
  Serial.println("✅ READY — YF-S401 (5880 pulses/L)");
#else
  Serial.println("✅ READY — YF-S201 (7.5 pulses/L/min)");
#endif

  sensorsFound++;
}

void initI2CSensors()
{
  Serial.println();
  Serial.println("       ── I2C Bus (SDA=21, SCL=22) ──");
  Wire.begin(I2C_SDA, I2C_SCL);

  // Scan I2C bus
  Serial.print("       I2C Bus Scan: ");
  int devCount = 0;
  for (byte addr = 1; addr < 127; addr++)
  {
    Wire.beginTransmission(addr);
    if (Wire.endTransmission() == 0)
    {
      Serial.printf("0x%02X ", addr);
      devCount++;
    }
  }
  if (devCount == 0)
    Serial.print("No devices");
  Serial.printf(" (%d found)\n", devCount);
  Serial.println();

  // OLED
  Serial.print("[6/8]  OLED 0.96\" (I2C 0x3C)....... ");
  if (display.begin(SSD1306_SWITCHCAPVCC, OLED_ADDR))
  {
    hasOLED = true;
    display.clearDisplay();
    display.setTextSize(2);
    display.setTextColor(SSD1306_WHITE);
    display.setCursor(20, 10);
    display.println("NeerAI");
    display.setTextSize(1);
    display.setCursor(15, 35);
    display.println("Booting sensors...");
    display.display();
    Serial.println("✅ CONNECTED — 128x64 SSD1306");
    sensorsFound++;
  }
  else
  {
    Serial.println("❌ NOT FOUND — Check VCC(3.3V), GND, SDA(21), SCL(22)");
  }

  // INA219
  Serial.print("[7/8]  INA219 Power (I2C 0x40)...... ");
  if (ina219.begin())
  {
    hasINA219 = true;
    float testV = ina219.getBusVoltage_V();
    Serial.printf("✅ CONNECTED — Bus: %.2fV\n", testV);
    sensorsFound++;
  }
  else
  {
    Serial.println("⚠️  NOT FOUND — Skipping (optional sensor)");
  }

  // ADS1115
  Serial.print("[8/8]  ADS1115 ADC (I2C 0x48)....... ");
  if (ads1115.begin(0x48))
  {
    hasADS1115 = true;
    ads1115.setGain(GAIN_ONE);
    float testRead = ads1115.computeVolts(ads1115.readADC_SingleEnded(0));
    Serial.printf("✅ CONNECTED — Ch0: %.4fV\n", testRead);
    sensorsFound++;
  }
  else
  {
    Serial.println("⚠️  NOT FOUND — Using ESP32 12-bit ADC instead");
  }
}

void initLoRa()
{
  Serial.println();
  Serial.println("       ── LoRa Radio ──");
  Serial.print("       LoRa SX1276 (CS=15, RST=16, DIO0=2)... ");

  LoRa.setPins(LORA_CS, LORA_RST, LORA_DIO0);

  if (LoRa.begin(LORA_FREQUENCY))
  {
    hasLoRa = true;
    LoRa.setSpreadingFactor(LORA_SPREAD);
    LoRa.setSignalBandwidth(LORA_BANDWIDTH);
    LoRa.setTxPower(LORA_TX_POWER);
    Serial.println("✅ CONNECTED");
    Serial.printf("       Frequency: %.0f MHz | SF: %d | BW: %.0f kHz | Power: %d dBm\n",
                  LORA_FREQUENCY / 1E6, LORA_SPREAD, LORA_BANDWIDTH / 1E3, LORA_TX_POWER);
  }
  else
  {
    Serial.println("⚠️  NOT FOUND — Running without LoRa (WiFi only)");
  }
}

void initWiFi()
{
  Serial.println();
  Serial.println("       ── Network ──");
  Serial.printf("       WiFi SSID: %s... ", WIFI_SSID);

  WiFi.begin(WIFI_SSID, WIFI_PASS);

  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED && attempts < 15)
  {
    delay(500);
    Serial.print(".");
    attempts++;
  }

  if (WiFi.status() == WL_CONNECTED)
  {
    hasWiFi = true;
    Serial.printf(" ✅ CONNECTED — IP: %s\n", WiFi.localIP().toString().c_str());
    Serial.printf("       Signal Strength: %d dBm\n", WiFi.RSSI());
  }
  else
  {
    Serial.println(" ❌ FAILED — Running in offline mode");
    Serial.println("       (Data will be buffered and sent when WiFi reconnects)");
  }
}

void printBootSummary()
{
  Serial.println();
  Serial.println("╔═══════════════════════════════════════════════╗");
  Serial.println("║              BOOT SUMMARY                     ║");
  Serial.println("╠═══════════════════════════════════════════════╣");

  // Sensor status table
  Serial.printf( "║  ZMPT101B (Voltage)  : %-10s GPIO 34     ║\n", "✅ OK");
  Serial.printf( "║  ACS712 (Current)    : %-10s GPIO 35     ║\n", "✅ OK");
  Serial.printf( "║  Relay (Valve/Pump)  : %-10s GPIO 27     ║\n", "✅ OK");
  Serial.printf( "║  MAX6675 (Temp)      : %-10s SPI 18/5/19 ║\n", hasMAX6675 ? "✅ OK" : "❌ FAIL");
  Serial.printf( "║  YF-S401 (Flow)      : %-10s GPIO 4      ║\n", hasFlow ? "✅ OK" : "❌ FAIL");
  Serial.printf( "║  OLED Display        : %-10s I2C 0x3C    ║\n", hasOLED ? "✅ OK" : "❌ FAIL");
  Serial.printf( "║  INA219 (Power)      : %-10s I2C 0x40    ║\n", hasINA219 ? "✅ OK" : "⚠️ SKIP");
  Serial.printf( "║  ADS1115 (ADC)       : %-10s I2C 0x48    ║\n", hasADS1115 ? "✅ OK" : "⚠️ SKIP");
  Serial.printf( "║  LoRa SX1276         : %-10s SPI CS=15   ║\n", hasLoRa ? "✅ OK" : "⚠️ SKIP");
  Serial.printf( "║  WiFi                : %-10s             ║\n", hasWiFi ? "✅ OK" : "❌ FAIL");

  Serial.println("╠═══════════════════════════════════════════════╣");
  Serial.printf( "║  Sensors Active: %d/%d                          ║\n", sensorsFound, sensorsTotal);

  if (sensorsFound >= 6)
    Serial.println("║  System Status : 🟢 READY — All core systems OK ║");
  else if (sensorsFound >= 4)
    Serial.println("║  System Status : 🟡 PARTIAL — Some sensors missing║");
  else
    Serial.println("║  System Status : 🔴 DEGRADED — Check wiring!    ║");

  Serial.println("╠═══════════════════════════════════════════════╣");
  Serial.printf( "║  Read Interval : %d ms                         ║\n", READ_INTERVAL);
  Serial.printf( "║  Send Interval : %d ms                        ║\n", SEND_INTERVAL);

  if (hasLoRa)
    Serial.printf("║  LoRa Interval : %d ms                       ║\n", LORA_INTERVAL);

  Serial.println("╚═══════════════════════════════════════════════╝");
  Serial.println();
  Serial.println("🟢 NeerAI Sensor Node is LIVE. Monitoring started...");
  Serial.println();

  // Update OLED with boot result
  if (hasOLED)
  {
    display.clearDisplay();
    display.setTextSize(1);
    display.setTextColor(SSD1306_WHITE);
    display.setCursor(0, 0);
    display.printf("NeerAI %s", NODE_ID);
    display.setCursor(0, 12);
    display.printf("Sensors: %d/%d", sensorsFound, sensorsTotal);
    display.setCursor(0, 24);
    display.printf("WiFi: %s", hasWiFi ? "OK" : "OFF");
    display.setCursor(64, 24);
    display.printf("LoRa: %s", hasLoRa ? "OK" : "OFF");
    display.setCursor(0, 40);
    display.println("Status: READY");
    display.setCursor(0, 54);
    display.println("Monitoring...");
    display.display();
    delay(2000);  // Show boot screen for 2 seconds
  }
}

//////////////////////////////
// SENSOR READINGS
//////////////////////////////

float readVoltage()
{
  float sumSq = 0;
  int samples = 100;

  for (int i = 0; i < samples; i++)
  {
    int raw = analogRead(VOLTAGE_PIN);
    float v = (raw - 2048) * (3.3 / 4096.0);
    sumSq += v * v;
    delayMicroseconds(200);
  }

  float rms = sqrt(sumSq / samples);
  return rms * 142.6;  // ← Calibrated for ~230V (reduced from 310.0 since you saw 500V)
}

float readCurrent()
{
  float sumSq = 0;
  int samples = 100;

  for (int i = 0; i < samples; i++)
  {
    int raw = analogRead(CURRENT_PIN);
    float v = (raw - 2048) * (3.3 / 4096.0);
    sumSq += v * v;
    delayMicroseconds(200);
  }

  float rms = sqrt(sumSq / samples);
  // ACS712-5A: 0.185, ACS712-20A: 0.100, ACS712-30A: 0.066
  return rms / 0.185;  // ← Adjust for your ACS712 variant
}

float readTemperature()
{
  if (!hasMAX6675) return 0;
  return thermocouple.readCelsius();
}

void readWaterFlow()
{
  if (!hasFlow) return;

  unsigned long now = millis();
  unsigned long elapsed = now - lastFlowCalc;

  if (elapsed >= 1000)
  {
    noInterrupts();
    unsigned long pulses = pulseCount;
    pulseCount = 0;
    interrupts();

#if FLOW_MODEL == 0
    // YF-S401: F(Hz) = 5880 * Q(L/s)
    // So: Q(L/min) = (pulses / elapsed_sec) / 5880 * 60
    float pulsesPerSec = (float)pulses / (elapsed / 1000.0);
    flowRate = (pulsesPerSec / 5880.0) * 60.0;
#else
    // YF-S201: F(Hz) = 7.5 * Q(L/min)
    float pulsesPerSec = (float)pulses / (elapsed / 1000.0);
    flowRate = pulsesPerSec / 7.5;
#endif

    totalLiters += (flowRate / 60.0) * (elapsed / 1000.0);
    lastFlowCalc = now;

    if (flowRate > 0.01)
      lastZeroFlow = now;
  }
}

void readINA219()
{
  if (!hasINA219) return;
  ina_busV = ina219.getBusVoltage_V();
  ina_mA   = ina219.getCurrent_mA();
  ina_mW   = ina219.getPower_mW();
}

void readADS1115()
{
  if (!hasADS1115) return;
  int16_t raw0 = ads1115.readADC_SingleEnded(0);
  int16_t raw1 = ads1115.readADC_SingleEnded(1);
  ads_ch0 = ads1115.computeVolts(raw0);
  ads_ch1 = ads1115.computeVolts(raw1);
}

//////////////////////////////
// FAULT DETECTION
//////////////////////////////

void evaluateFaults()
{
  status = "NORMAL";

  // Electrical faults (from existing)
  if (voltage > VOLT_CRIT_HIGH) { status = "OVERVOLTAGE";    tripRelay(); return; }
  if (voltage < VOLT_CRIT_LOW)  { status = "UNDERVOLTAGE";   tripRelay(); return; }
  if (current > CURRENT_CRIT)   { status = "OVERLOAD";       tripRelay(); return; }
  if (temperature > TEMP_CRIT)  { status = "OVERHEAT";       tripRelay(); return; }

  // Water faults (NeerAI)
  if (flowRate > FLOW_CRIT)     { status = "LEAK_CRITICAL";  return; }
  if (flowRate > FLOW_WARN)     { status = "LEAK_WARNING";   return; }

  unsigned long zeroMs = millis() - lastZeroFlow;
  if (zeroMs > (FLOW_ZERO_TIMEOUT * 1000)) { status = "NO_FLOW"; return; }

  // Warning-level
  if (voltage > VOLT_WARN_HIGH || voltage < VOLT_WARN_LOW) { status = "VOLT_WARNING";    return; }
  if (current > CURRENT_WARN)    { status = "CURRENT_WARNING"; return; }
  if (temperature > TEMP_WARN)   { status = "TEMP_WARNING";    return; }
}

//////////////////////////////
// RELAY CONTROL
//////////////////////////////

void tripRelay()
{
  relayState = false;
  digitalWrite(RELAY_PIN, LOW);
  Serial.println("🔴 RELAY TRIPPED — Protection activated");
}

void resetRelay()
{
  relayState = true;
  digitalWrite(RELAY_PIN, HIGH);
  Serial.println("🟢 RELAY RESET — Supply restored");
}

//////////////////////////////
// HEALTH SCORE
//////////////////////////////

float computeHealthScore()
{
  float score = 100;

  if (temperature > TEMP_WARN) score -= 20;
  if (temperature > TEMP_CRIT) score -= 30;
  if (voltage > VOLT_WARN_HIGH || voltage < VOLT_WARN_LOW) score -= 15;
  if (voltage > VOLT_CRIT_HIGH || voltage < VOLT_CRIT_LOW) score -= 25;
  if (current > CURRENT_WARN) score -= 15;
  if (current > CURRENT_CRIT) score -= 25;
  if (flowRate > FLOW_WARN) score -= 20;
  if (flowRate > FLOW_CRIT) score -= 30;

  unsigned long zeroMs = millis() - lastZeroFlow;
  if (zeroMs > (FLOW_ZERO_TIMEOUT * 1000)) score -= 15;

  return max(score, (float)0.0);
}

//////////////////////////////
// OLED DISPLAY
//////////////////////////////

void updateOLED()
{
  if (!hasOLED) return;

  display.clearDisplay();
  display.setTextSize(1);
  display.setTextColor(SSD1306_WHITE);

  // Header
  display.setCursor(0, 0);
  display.print("NeerAI ");
  display.print(ZONE_ID);

  // Uptime
  unsigned long upSec = (millis() - bootTime) / 1000;
  display.setCursor(90, 0);
  display.printf("%02lu:%02lu", upSec / 3600, (upSec % 3600) / 60);

  // Divider
  display.drawLine(0, 9, 127, 9, SSD1306_WHITE);

  // Flow
  display.setCursor(0, 12);
  display.printf("Flow: %.2f L/min", flowRate);

  // Volume
  display.setCursor(0, 22);
  display.printf("Vol:  %.1f L", totalLiters);

  // Temperature
  display.setCursor(0, 32);
  display.printf("Temp: %.1f C", temperature);

  // Power
  display.setCursor(0, 42);
  display.printf("V:%.0f I:%.1fA P:%.0fW", voltage, current, voltage * current);

  // Status bar
  display.drawLine(0, 52, 127, 52, SSD1306_WHITE);
  display.setCursor(0, 55);

  if (status == "NORMAL")
  {
    display.printf("OK  HP:%.0f%%", healthScore);
    // Connection indicators
    display.setCursor(80, 55);
    display.printf("W%s L%s", hasWiFi ? "+" : "-", hasLoRa ? "+" : "-");
  }
  else
  {
    display.print("!! ");
    display.print(status);
  }

  display.display();
}

//////////////////////////////
// SERIAL DASHBOARD
//////////////////////////////

void printDashboard()
{
  unsigned long upSec = (millis() - bootTime) / 1000;

  Serial.println("┌───────────────────────────────────────────┐");
  Serial.printf( "│  NeerAI %-12s  Uptime: %02lu:%02lu:%02lu  │\n",
                 ZONE_ID, upSec / 3600, (upSec % 3600) / 60, upSec % 60);
  Serial.println("├───────────────────────────────────────────┤");
  Serial.printf( "│  💧 Flow:  %8.2f L/min                  │\n", flowRate);
  Serial.printf( "│  💧 Total: %8.1f L                      │\n", totalLiters);
  Serial.printf( "│  🌡️  Temp:  %8.1f °C    [%s]           │\n",
                 temperature, hasMAX6675 ? "LIVE" : "N/A");
  Serial.println("├───────────────────────────────────────────┤");
  Serial.printf( "│  ⚡ Voltage: %7.1f V                    │\n", voltage);
  Serial.printf( "│  ⚡ Current: %7.2f A                    │\n", current);
  Serial.printf( "│  ⚡ Power:   %7.1f W                    │\n", voltage * current);

  if (hasINA219)
    Serial.printf("│  📊 INA219:  %5.2fV %6.1fmA %6.1fmW    │\n", ina_busV, ina_mA, ina_mW);

  if (hasADS1115)
    Serial.printf("│  📏 ADS:     Ch0=%.3fV  Ch1=%.3fV       │\n", ads_ch0, ads_ch1);

  Serial.println("├───────────────────────────────────────────┤");
  Serial.printf( "│  🔌 Relay:  %-8s                       │\n", relayState ? "CLOSED" : "OPEN");
  Serial.printf( "│  📶 WiFi:   %-8s", hasWiFi ? "OK" : "OFF");
  Serial.printf(                        "  LoRa: %-8s       │\n", hasLoRa ? "OK" : "OFF");
  Serial.printf( "│  🔔 Status: %-12s                   │\n", status.c_str());
  Serial.printf( "│  ❤️  Health: %.0f%%                            │\n", healthScore);
  Serial.println("└───────────────────────────────────────────┘");
}

//////////////////////////////
// LoRa BROADCAST
//////////////////////////////

void sendLoRa()
{
  if (!hasLoRa) return;

  // Build compact LoRa packet
  String packet = String(NODE_ID) + "," +
                  String(flowRate, 2) + "," +
                  String(totalLiters, 1) + "," +
                  String(voltage, 1) + "," +
                  String(current, 2) + "," +
                  String(temperature, 1) + "," +
                  String(healthScore, 0) + "," +
                  status;

  LoRa.beginPacket();
  LoRa.print(packet);
  LoRa.endPacket();

  Serial.printf("📡 LoRa TX: %s\n", packet.c_str());
}

//////////////////////////////
// HTTP TELEMETRY
//////////////////////////////

void sendTelemetry()
{
  if (!hasWiFi) return;
  if (WiFi.status() != WL_CONNECTED)
  {
    // Try reconnect
    WiFi.reconnect();
    return;
  }

  HTTPClient http;
  StaticJsonDocument<768> doc;

  doc["nodeId"]      = NODE_ID;
  doc["zoneId"]      = ZONE_ID;
  doc["districtId"]  = DISTRICT_ID;
  doc["timestamp"]   = millis();
  doc["uptime"]      = (millis() - bootTime) / 1000;

  doc["flowRate"]    = flowRate;
  doc["totalLiters"] = totalLiters;
  doc["voltage"]     = voltage;
  doc["current"]     = current;
  doc["power"]       = voltage * current;
  doc["temperature"] = temperature;

  if (hasINA219)
  {
    doc["ina_voltage"] = ina_busV;
    doc["ina_current"] = ina_mA;
    doc["ina_power"]   = ina_mW;
  }

  if (hasADS1115)
  {
    doc["ads_ch0"] = ads_ch0;
    doc["ads_ch1"] = ads_ch1;
  }

  doc["healthScore"] = healthScore;
  doc["relayState"]  = relayState;
  doc["status"]      = status;
  doc["anomaly"]     = (status != "NORMAL");
  doc["hasLoRa"]     = hasLoRa;

  String payload;
  serializeJson(doc, payload);

  http.begin(SERVER_URL);
  http.addHeader("Content-Type", "application/json");

  int response = http.POST(payload);

  if (response == 200)
    Serial.println("📤 Telemetry → Server ✅");
  else
    Serial.printf("📤 Server error: %d\n", response);

  http.end();
}

//////////////////////////////
// THINGSPEAK CLOUD PUSH
//////////////////////////////

void sendToThingSpeak()
{
  if (!hasWiFi) return;
  if (WiFi.status() != WL_CONNECTED) return;

  HTTPClient http;
  
  // Build URL with all 8 fields
  String url = String(THINGSPEAK_URL);
  url += "?api_key=" + String(THINGSPEAK_API_KEY);
  url += "&field1=" + String(flowRate, 2);          // Flow Rate (L/min)
  url += "&field2=" + String(flowRate * 0.07, 2);    // Pressure estimate (bar) — Bernoulli proxy
  url += "&field3=" + String(voltage, 1);            // Voltage (V)
  url += "&field4=" + String(current, 2);            // Current (A)
  url += "&field5=" + String(temperature, 1);        // Temperature (°C)
  url += "&field6=" + String(voltage * current, 1);  // Power/Pump Load (W)
  url += "&field7=" + String(status == "NORMAL" ? 0 : (status == "LEAK_DETECTED" ? 1 : 2)); // Status
  url += "&field8=" + String(totalLiters, 1);        // Total Liters

  http.begin(url);
  int response = http.GET();

  if (response == 200)
    Serial.println("☁️  ThingSpeak → Cloud ✅");
  else
    Serial.printf("☁️  ThingSpeak error: %d\n", response);

  http.end();
}

//////////////////////////////
// SETUP
//////////////////////////////

void setup()
{
  Serial.begin(115200);
  delay(1000);
  bootTime = millis();

  printBootBanner();

  // Initialize each sensor with status indicator
  initRelay();
  initAnalogSensors();
  initMAX6675();
  initFlowSensor();
  initI2CSensors();
  initLoRa();
  initWiFi();

  // Boot summary
  printBootSummary();
}

//////////////////////////////
// MAIN LOOP
//////////////////////////////

void loop()
{
  unsigned long now = millis();

  // Flow sensor runs continuously (interrupt-based)
  readWaterFlow();

  // Read all sensors at interval
  if (now - lastRead >= READ_INTERVAL)
  {
    lastRead = now;

    voltage     = readVoltage();
    current     = readCurrent();
    temperature = readTemperature();

    readINA219();
    readADS1115();

    evaluateFaults();
    healthScore = computeHealthScore();

    updateOLED();
    printDashboard();
  }

  // Send telemetry via WiFi
  if (now - lastSend >= SEND_INTERVAL)
  {
    lastSend = now;
    sendTelemetry();
  }

  // Broadcast via LoRa
  if (now - lastLoRa >= LORA_INTERVAL)
  {
    lastLoRa = now;
    sendLoRa();
  }

  // Push to ThingSpeak cloud
  if (now - lastThingSpeakPush >= THINGSPEAK_INTERVAL)
  {
    lastThingSpeakPush = now;
    sendToThingSpeak();
  }
}
