export interface CodeSnippet {
  id: string;
  label: string;
  language: "cpp" | "python" | "javascript";
  code: string;
}

export const ARDUINO_COMPLETIONS = [
  { label: "pinMode", type: "function", detail: "pinMode(pin, mode)" },
  { label: "digitalWrite", type: "function", detail: "digitalWrite(pin, value)" },
  { label: "digitalRead", type: "function", detail: "digitalRead(pin)" },
  { label: "analogRead", type: "function", detail: "analogRead(pin)" },
  { label: "analogWrite", type: "function", detail: "analogWrite(pin, value)" },
  { label: "Serial.begin", type: "function", detail: "Serial.begin(baud)" },
  { label: "Serial.println", type: "function", detail: "Serial.println(val)" },
  { label: "delay", type: "function", detail: "delay(ms)" },
  { label: "millis", type: "function", detail: "millis()" },
  { label: "pulseIn", type: "function", detail: "pulseIn(pin, value)" },
  { label: "Wire.begin", type: "function", detail: "I2C Wire.begin()" },
  { label: "Servo.attach", type: "function", detail: "servo.attach(pin)" },
];

export const CODE_SNIPPETS: CodeSnippet[] = [
  {
    id: "blink",
    label: "Blink LED (Arduino C++)",
    language: "cpp",
    code: `void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
}

void loop() {
  digitalWrite(LED_BUILTIN, HIGH);
  delay(500);
  digitalWrite(LED_BUILTIN, LOW);
  delay(500);
}
`,
  },
  {
    id: "hcsr04",
    label: "HC-SR04 Ultrasonic Distance",
    language: "cpp",
    code: `const int TRIG_PIN = 9;
const int ECHO_PIN = 10;

void setup() {
  Serial.begin(9600);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
}

void loop() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);
  long duration = pulseIn(ECHO_PIN, HIGH, 30000);
  float cm = duration * 0.0343f / 2.0f;
  Serial.println(cm);
  delay(200);
}
`,
  },
  {
    id: "servo-sweep",
    label: "Servo Sweep",
    language: "cpp",
    code: `#include <Servo.h>

Servo myServo;

void setup() {
  myServo.attach(9);
}

void loop() {
  for (int pos = 0; pos <= 180; pos += 1) {
    myServo.write(pos);
    delay(15);
  }
  for (int pos = 180; pos >= 0; pos -= 1) {
    myServo.write(pos);
    delay(15);
  }
}
`,
  },
  {
    id: "micropython-blink",
    label: "Blink LED (MicroPython)",
    language: "python",
    code: `from machine import Pin
import time

led = Pin(25, Pin.OUT)

while True:
    led.toggle()
    time.sleep(0.5)
`,
  },
];
