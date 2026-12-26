# MINI_PHASE_2_REPORT.md — PID Lab

## Shipped
- Fixed-step deterministic PID simulator (`src/lib/mini/pid.ts`) supporting 5 plants (DC speed, DC position, line follower, self-balancing robot, temperature control).
- Live SVG plot, step-response metrics (rise time, overshoot, settling time, steady-state error), presets ("Too slow", "Oscillating", "Well tuned"), waveform selector, disturbance bump, anti-windup, saturation, noise, and Arduino/MicroPython code generator.
- Page: `/workspace/tools/pid-lab`.
- Unit tests: `tests/unit/mini-pid.test.ts`.
