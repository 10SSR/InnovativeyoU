# MINI_PHASE_1_REPORT.md — Engineering Calculators

## Shipped
- Pure deterministic formulas (`src/lib/mini/calculators.ts`) covering all 6 categories (12 calculators): Drive Torque, Wheel Speed, Battery Runtime, Regulator Heat, Wire Voltage Drop + Fuse, Drone TWR & Hover, 2-Link Arm Torque, LED Resistor, Voltage Divider, RC Time Constant, ADC Counts to Volts, PWM Average Voltage.
- Interactive mobile-friendly UI (`src/components/mini/calculators-client.tsx`, `/workspace/tools/calculators`) with `Estimate` labels, visible formulas, assumptions, plain-language meaning, range warnings, Reset, and Copy.
- Unit tests (`tests/unit/mini-calculators.test.ts`) verifying both exact worked examples (`2200 mAh @ 600 mA = 3.67 h ideal / 2.93 h @ 80%`, `2-link arm = 0.2354 N·m / 2.40 kg·cm`).
