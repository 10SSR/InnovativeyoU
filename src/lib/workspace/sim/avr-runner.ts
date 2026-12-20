import {
  AVRADC,
  AVRIOPort,
  AVRTimer,
  AVRUSART,
  CPU,
  adcConfig,
  avrInstruction,
  portBConfig,
  portCConfig,
  portDConfig,
  timer0Config,
  timer1Config,
  timer2Config,
  usart0Config,
} from "avr8js";
import { parseIntelHex } from "./intel-hex";

export type SimBoardId = "uno" | "nano" | "mega";

export const SIM_BOARDS: { id: SimBoardId; label: string; mhz: number }[] = [
  { id: "uno", label: "Arduino Uno (ATmega328P)", mhz: 16 },
  { id: "nano", label: "Arduino Nano (ATmega328P)", mhz: 16 },
  { id: "mega", label: "Arduino Mega (ATmega2560)", mhz: 16 },
];

export interface PinMapEntry {
  label: string;
  port: "B" | "C" | "D";
  bit: number;
}

const UNO_PIN_MAP: PinMapEntry[] = [
  { label: "D0", port: "D", bit: 0 },
  { label: "D1", port: "D", bit: 1 },
  { label: "D2", port: "D", bit: 2 },
  { label: "D3", port: "D", bit: 3 },
  { label: "D4", port: "D", bit: 4 },
  { label: "D5", port: "D", bit: 5 },
  { label: "D6", port: "D", bit: 6 },
  { label: "D7", port: "D", bit: 7 },
  { label: "D8", port: "B", bit: 0 },
  { label: "D9", port: "B", bit: 1 },
  { label: "D10", port: "B", bit: 2 },
  { label: "D11", port: "B", bit: 3 },
  { label: "D12", port: "B", bit: 4 },
  { label: "D13", port: "B", bit: 5 },
  { label: "A0", port: "C", bit: 0 },
  { label: "A1", port: "C", bit: 1 },
  { label: "A2", port: "C", bit: 2 },
  { label: "A3", port: "C", bit: 3 },
  { label: "A4", port: "C", bit: 4 },
  { label: "A5", port: "C", bit: 5 },
];

export class AvrSimRunner {
  public cpu: CPU;
  public portB: AVRIOPort;
  public portC: AVRIOPort;
  public portD: AVRIOPort;
  public usart: AVRUSART;
  public adc: AVRADC;
  public breakpoints = new Set<number>();
  private serialBuffer = "";

  constructor(hexCode?: string) {
    const flash = hexCode ? parseIntelHex(hexCode, 32768) : new Uint8Array(32768);
    this.cpu = new CPU(new Uint16Array(flash.buffer));
    this.portB = new AVRIOPort(this.cpu, portBConfig);
    this.portC = new AVRIOPort(this.cpu, portCConfig);
    this.portD = new AVRIOPort(this.cpu, portDConfig);
    new AVRTimer(this.cpu, timer0Config);
    new AVRTimer(this.cpu, timer1Config);
    new AVRTimer(this.cpu, timer2Config);
    this.usart = new AVRUSART(this.cpu, usart0Config, 16_000_000);
    this.adc = new AVRADC(this.cpu, adcConfig);

    this.usart.onByteTransmit = (value) => {
      this.serialBuffer += String.fromCharCode(value);
      if (this.serialBuffer.length > 4000) {
        this.serialBuffer = this.serialBuffer.slice(-4000);
      }
    };
  }

  public stepCycles(maxCycles: number): { hitBreakpoint: boolean } {
    const target = this.cpu.cycles + maxCycles;
    while (this.cpu.cycles < target) {
      if (this.breakpoints.has(this.cpu.pc)) {
        return { hitBreakpoint: true };
      }
      avrInstruction(this.cpu);
      this.cpu.tick();
    }
    return { hitBreakpoint: false };
  }

  public getPinSnapshot(): Record<string, boolean> {
    const out: Record<string, boolean> = {};
    for (const p of UNO_PIN_MAP) {
      const portObj = p.port === "B" ? this.portB : p.port === "C" ? this.portC : this.portD;
      out[p.label] = portObj.pinState(p.bit) === 1;
    }
    return out;
  }

  public setPinInput(pinLabel: string, high: boolean) {
    const entry = UNO_PIN_MAP.find((p) => p.label === pinLabel);
    if (!entry) return;
    const portObj = entry.port === "B" ? this.portB : entry.port === "C" ? this.portC : this.portD;
    portObj.setPin(entry.bit, high);
  }

  public setAnalogVoltage(channel: number, voltage: number) {
    this.adc.channelValues[channel] = Math.min(5, Math.max(0, voltage));
  }

  public getSerialOutput(): string {
    return this.serialBuffer;
  }
}
