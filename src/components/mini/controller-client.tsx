"use client";

import { useState } from "react";
import { OctagonX, Radio, RotateCcw } from "lucide-react";
import { MiniToolFrame } from "./tool-frame";

export function ControllerToolClient() {
  const [connected, setConnected] = useState(true); // Loopback mock ready by default
  const [throttle, setThrottle] = useState(0);
  const [steer, setSteer] = useState(0);
  const [logs, setLogs] = useState<string[]>(["[mock] Loopback device connected"]);
  const [stopMsg, setStopMsg] = useState("STOP");

  const sendCmd = (msg: string) => {
    if (!connected) {
      setLogs((prev) => [`[offline] Not connected — "${msg}" was not sent`, ...prev].slice(0, 14));
      return;
    }
    setLogs((prev) => [`TX: ${msg}`, `RX (loopback): OK ${msg}`, ...prev].slice(0, 14));
  };

  const handleStop = () => {
    setThrottle(0);
    setSteer(0);
    sendCmd(stopMsg);
  };

  const arduinoParser = `// Arduino serial parser starter — matches Controller format
void loop() {
  if (Serial.available()) {
    String cmd = Serial.readStringUntil('\\n');
    cmd.trim();
    if (cmd == "${stopMsg}") { stopMotors(); }
    else if (cmd.startsWith("J:")) { /* parse J:throttle,steer */ }
  }
}`;

  return (
    <MiniToolFrame
      toolKey="controller"
      title="Controller & Telemetry"
      honestNote="Works in Chrome and Edge; needs a real device to test (loopback mock active)."
      mobileSupport="Works on phone"
      toolbarExtras={
        <>
          <button
            type="button"
            data-testid="mini-ctrl-stop"
            onClick={handleStop}
            className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-red-500"
          >
            <OctagonX className="h-4 w-4" /> STOP
          </button>
          <button
            type="button"
            onClick={() => setConnected((v) => !v)}
            className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-xs"
          >
            <Radio className="h-3.5 w-3.5" /> {connected ? "Mock ON" : "Disconnected"}
          </button>
        </>
      }
      rightPanel={
        <div className="rounded-2xl border border-border bg-surface p-4 space-y-3 text-xs">
          <div className="font-semibold">Protocol &amp; Safety</div>
          <label className="block space-y-1">
            <span className="text-muted">Emergency stop command</span>
            <input value={stopMsg} onChange={(e) => setStopMsg(e.target.value)} className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono" />
          </label>
          <div className="space-y-1">
            <div className="flex justify-between">
              <span className="font-semibold">Telemetry Log</span>
              <button type="button" onClick={() => setLogs([])} className="text-muted hover:text-foreground">
                <RotateCcw className="h-3 w-3" />
              </button>
            </div>
            <div data-testid="mini-ctrl-log" className="h-48 overflow-y-auto rounded-xl border border-border bg-background p-2.5 font-mono text-[10px] space-y-1">
              {logs.length === 0 ? <span className="text-muted">No messages yet.</span> : logs.map((l, i) => <div key={i}>{l}</div>)}
            </div>
          </div>
        </div>
      }
      bottomPanel={
        <div className="rounded-2xl border border-border bg-surface p-4 space-y-1.5 text-xs">
          <div className="font-semibold">Arduino Serial Parser Snippet</div>
          <pre className="overflow-x-auto rounded-xl border border-border bg-background p-3 font-mono text-[11px]">
            {arduinoParser}
          </pre>
        </div>
      }
      howItWorks={[
        "Provides a touch-friendly drive pad, sliders, emergency STOP button, and loopback mock device.",
        "Commands follow simple newline-delimited text format (e.g. J:50,-20 or STOP).",
      ]}
      whatItCantDo={[
        "Web Serial & Web Bluetooth require Chrome/Edge over HTTPS or localhost and a real paired device.",
        "Mock mode echoes commands locally so you can test layouts safely without hardware.",
      ]}
    >
      <div className="rounded-2xl border border-border bg-surface p-5 space-y-5 text-xs">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1.5">
            <div className="flex justify-between font-mono"><span>Throttle</span><span>{throttle}</span></div>
            <input
              type="range"
              data-testid="mini-ctrl-throttle"
              min={-100}
              max={100}
              value={throttle}
              onChange={(e) => {
                const v = Number(e.target.value);
                setThrottle(v);
                sendCmd(`J:${v},${steer}`);
              }}
              className="w-full"
            />
          </label>
          <label className="space-y-1.5">
            <div className="flex justify-between font-mono"><span>Steering</span><span>{steer}</span></div>
            <input
              type="range"
              data-testid="mini-ctrl-steer"
              min={-100}
              max={100}
              value={steer}
              onChange={(e) => {
                const v = Number(e.target.value);
                setSteer(v);
                sendCmd(`J:${throttle},${v}`);
              }}
              className="w-full"
            />
          </label>
        </div>

        <div className="grid grid-cols-3 gap-2 max-w-[260px] mx-auto">
          <div />
          <button type="button" onClick={() => sendCmd("FWD")} className="rounded-xl border border-border bg-background py-3 font-semibold hover:bg-muted/10">FWD</button>
          <div />
          <button type="button" onClick={() => sendCmd("LEFT")} className="rounded-xl border border-border bg-background py-3 font-semibold hover:bg-muted/10">LEFT</button>
          <button type="button" onClick={handleStop} className="rounded-xl bg-red-600/90 py-3 font-bold text-white hover:bg-red-500">STOP</button>
          <button type="button" onClick={() => sendCmd("RIGHT")} className="rounded-xl border border-border bg-background py-3 font-semibold hover:bg-muted/10">RIGHT</button>
          <div />
          <button type="button" onClick={() => sendCmd("REV")} className="rounded-xl border border-border bg-background py-3 font-semibold hover:bg-muted/10">REV</button>
          <div />
        </div>
      </div>
    </MiniToolFrame>
  );
}
