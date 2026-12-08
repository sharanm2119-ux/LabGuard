/*
  LabGuard smoke sensor for ESP32 (Arduino IDE, board "ESP32 Dev Module").

  Wiring (see README):
    MQ-2 VCC -> VIN (5V)     MQ-2 GND -> GND
    MQ-2 AO  -> 10k -> GPIO34, and GPIO34 -> 20k -> GND   (divider keeps the pin under 3.3V)
    Buzzer + -> GPIO25       Red LED -> 220 ohm -> GPIO26  Green LED -> 220 ohm -> GPIO27
    Push button: GPIO14 to GND (backup trigger, sends 100%)

  Every 2 s it sends the smoke level (0-100 %) to the laptop. The server decides when to
  raise the alert; the board only shows red and beeps while the level is above the threshold.
*/
#include <WiFi.h>
#include <HTTPClient.h>

// ---- change these three lines for your hotspot and laptop ----
const char* WIFI_NAME     = "LabGuard";
const char* WIFI_PASSWORD = "labguard123";
const char* SERVER_URL    = "http://192.168.137.1:3000/api/sensors/1/reading";
// ---------------------------------------------------------------
const char* DEVICE_KEY = "labguard-demo-key";  // must match LABGUARD_DEVICE_KEY on the server

const int PIN_SENSOR = 34, PIN_BUZZER = 25, PIN_RED = 26, PIN_GREEN = 27, PIN_BUTTON = 14;
const int THRESHOLD = 40;             // percent, same as the server's sensor threshold
const unsigned long PERIOD_MS = 2000;
const unsigned long WARMUP_MS = 120000; // MQ-2 needs about 2 minutes after power-on

// Readings in clean air vary between sensors. After warm-up, note the raw value in clean
// air from the Serial Monitor and set CLEAN_AIR_RAW to it; FULL_SCALE_RAW is "very smoky".
int CLEAN_AIR_RAW = 600;
int FULL_SCALE_RAW = 3000;

unsigned long lastSend = 0;

void setup() {
  Serial.begin(115200);
  pinMode(PIN_BUZZER, OUTPUT);
  pinMode(PIN_RED, OUTPUT);
  pinMode(PIN_GREEN, OUTPUT);
  pinMode(PIN_BUTTON, INPUT_PULLUP);
  analogReadResolution(12);  // 0-4095
  connectWifi();
}

void connectWifi() {
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_NAME, WIFI_PASSWORD);
  Serial.print("Joining Wi-Fi");
  while (WiFi.status() != WL_CONNECTED) {
    digitalWrite(PIN_GREEN, !digitalRead(PIN_GREEN));  // blink green while connecting
    delay(300);
    Serial.print(".");
  }
  digitalWrite(PIN_GREEN, HIGH);
  Serial.printf("\nConnected, ESP32 IP %s\n", WiFi.localIP().toString().c_str());
}

int readPercent() {
  long sum = 0;
  for (int i = 0; i < 16; i++) { sum += analogRead(PIN_SENSOR); delay(2); }
  int raw = sum / 16;
  int pct = map(raw, CLEAN_AIR_RAW, FULL_SCALE_RAW, 0, 100);
  Serial.printf("raw %d -> %d%%\n", raw, constrain(pct, 0, 100));
  return constrain(pct, 0, 100);
}

void send(int pct) {
  if (WiFi.status() != WL_CONNECTED) connectWifi();
  HTTPClient http;
  http.begin(SERVER_URL);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-device-key", DEVICE_KEY);
  int code = http.POST(String("{\"value\":") + pct + "}");
  if (code != 200) Serial.printf("Server answered %d. Check SERVER_URL and that the laptop is running LabGuard.\n", code);
  http.end();
}

void loop() {
  bool button = digitalRead(PIN_BUTTON) == LOW;
  if (millis() - lastSend >= PERIOD_MS || button) {
    lastSend = millis();
    int pct = button ? 100 : readPercent();
    if (!button && millis() < WARMUP_MS) pct = min(pct, THRESHOLD - 1);  // ignore warm-up spikes
    bool over = pct >= THRESHOLD;
    digitalWrite(PIN_RED, over);
    digitalWrite(PIN_GREEN, !over);
    digitalWrite(PIN_BUZZER, over);
    send(pct);
    if (button) delay(400);  // simple debounce
  }
}
