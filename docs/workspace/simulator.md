# Workspace Simulator Architecture & Licences

## CPU Core
- **avr8js** (`avr8js` v0.21.1) — **MIT Licence** (by Uri Shaked / Wokwi).
- Simulates ATmega328P (Arduino Uno, Arduino Nano) and ATmega2560 (Arduino Mega) in-browser: CPU instructions, GPIO ports (B/C/D), Timers 0/1/2, USART0 serial, and ADC.
- Boards without an active in-browser WASM/JS core (e.g. ESP32, ESP8266) are hidden from the simulator board selector until a backend worker or WASM build is integrated.

## Virtual Parts & Analog Solver
- Modular virtual parts in `src/lib/workspace/sim/parts-library.ts` (20 modules including LED, RGB LED, Button, Switch, Potentiometer, Buzzer, SG90 Servo, DC Motor + Driver, Stepper, 7-Segment, LCD 16x2, OLED SSD1306, HC-SR04 Ultrasonic, PIR, IR, DHT11/22, LDR, Relay, Shift Register, I2C/SPI Sensor).
- Pure TypeScript transient & DC solver in `src/lib/workspace/sim/analog-solver.ts` solving RC charging curves (`τ = R × C`).
