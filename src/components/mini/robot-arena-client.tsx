"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { MiniToolFrame } from "./tool-frame";
import {
  ARENA_PRESETS,
  stepRobot,
  type ArenaPresetKey,
  type RobotState,
} from "@/lib/mini/robot-arena";

function makeInitialState(key: ArenaPresetKey): RobotState {
  const arena = ARENA_PRESETS.find((a) => a.key === key) ?? ARENA_PRESETS[0]!;
  return {
    x: arena.start.x,
    y: arena.start.y,
    theta: arena.start.theta,
    leftVel: 0,
    rightVel: 0,
    timeS: 0,
    collisions: 0,
    ultrasonicCm: 80,
    lineError: 0,
    bumped: false,
  };
}

export function RobotArenaClient() {
  const [arenaKey, setArenaKey] = useState<ArenaPresetKey>("maze");
  const arena = ARENA_PRESETS.find((a) => a.key === arenaKey) ?? ARENA_PRESETS[0]!;
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [robot, setRobot] = useState<RobotState>(() => makeInitialState("maze"));
  const [trail, setTrail] = useState<Array<[number, number]>>([]);
  const [strategy, setStrategy] = useState<"avoid" | "line" | "spin">("avoid");
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const reset = (nextKey: ArenaPresetKey = arenaKey) => {
    setRunning(false);
    setArenaKey(nextKey);
    const init = makeInitialState(nextKey);
    setRobot(init);
    setTrail([[init.x, init.y]]);
  };

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setRobot((prev) => {
        let l = 0.7;
        let r = 0.7;
        if (strategy === "avoid") {
          if (prev.ultrasonicCm < 24) {
            l = 0.5;
            r = -0.5;
          }
        } else if (strategy === "line") {
          const turn = Math.max(-0.5, Math.min(0.5, prev.lineError * 0.015));
          l = 0.6 + turn;
          r = 0.6 - turn;
        } else {
          l = 0.4;
          r = -0.4;
        }
        const next = stepRobot(prev, arena, l, r, 0.04 * speed);
        setTrail((t) => [...t.slice(-180), [next.x, next.y]]);
        return next;
      });
    }, 40);
    return () => window.clearInterval(id);
  }, [running, arena, speed, strategy]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#0b0e14";
    ctx.fillRect(0, 0, arena.width, arena.height);

    if (arena.key === "line") {
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.ellipse(arena.width / 2, arena.height / 2, 180, 105, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (arena.key === "sumo") {
      ctx.strokeStyle = "#e8b04a";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(arena.width / 2, arena.height / 2, 140, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Walls
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 4;
    for (const w of arena.walls) {
      ctx.beginPath();
      ctx.moveTo(w.x1, w.y1);
      ctx.lineTo(w.x2, w.y2);
      ctx.stroke();
    }

    // Trail
    if (trail.length > 1) {
      ctx.strokeStyle = "rgba(232,176,74,0.5)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(trail[0]![0], trail[0]![1]);
      for (const [tx, ty] of trail.slice(1)) ctx.lineTo(tx, ty);
      ctx.stroke();
    }

    // Ultrasonic ray
    const rayLen = robot.ultrasonicCm * 2;
    ctx.strokeStyle = "rgba(96,165,250,0.7)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(robot.x, robot.y);
    ctx.lineTo(robot.x + Math.cos(robot.theta) * rayLen, robot.y + Math.sin(robot.theta) * rayLen);
    ctx.stroke();

    // Robot body
    ctx.save();
    ctx.translate(robot.x, robot.y);
    ctx.rotate(robot.theta);
    ctx.fillStyle = robot.bumped ? "#ef4444" : "#e8b04a";
    ctx.fillRect(-14, -12, 28, 24);
    ctx.fillStyle = "#0b0e14";
    ctx.fillRect(6, -5, 6, 10);
    ctx.restore();
  }, [arena, robot, trail]);

  const leftPanel = (
    <div className="rounded-2xl border border-border bg-surface p-3 space-y-2 text-xs">
      <div className="px-2 text-[10px] font-semibold uppercase tracking-wide text-muted">Arenas</div>
      {ARENA_PRESETS.map((a) => (
        <button
          key={a.key}
          type="button"
          data-testid={`mini-arena-select-${a.key}`}
          onClick={() => reset(a.key)}
          className={`w-full rounded-xl p-2.5 text-left border ${
            arenaKey === a.key ? "border-primary bg-primary/15" : "border-transparent hover:bg-muted/10"
          }`}
        >
          <div className="font-semibold">{a.name}</div>
          <div className="text-[11px] text-muted">{a.rule}</div>
        </button>
      ))}
    </div>
  );

  const rightPanel = (
    <div className="rounded-2xl border border-border bg-surface p-4 space-y-3 text-xs">
      <div className="font-semibold">Sensors &amp; Run Stats</div>
      <div className="space-y-1.5 font-mono text-[11px]">
        <div className="flex justify-between"><span className="text-muted">Time</span><span>{robot.timeS.toFixed(1)} s</span></div>
        <div className="flex justify-between"><span className="text-muted">Ultrasonic</span><span>{robot.ultrasonicCm.toFixed(1)} cm</span></div>
        <div className="flex justify-between"><span className="text-muted">Line error</span><span>{robot.lineError.toFixed(1)}</span></div>
        <div className="flex justify-between"><span className="text-muted">Collisions</span><span>{robot.collisions}</span></div>
        <div className="flex justify-between"><span className="text-muted">Heading</span><span>{Math.round((robot.theta * 180) / Math.PI)}°</span></div>
      </div>

      <label className="block space-y-1 pt-2 border-t border-border">
        <span className="text-muted">Demo controller</span>
        <select
          data-testid="mini-arena-strategy"
          value={strategy}
          onChange={(e) => setStrategy(e.target.value as "avoid" | "line" | "spin")}
          className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5"
        >
          <option value="avoid">Obstacle avoid (ultrasonic)</option>
          <option value="line">Follow oval track (P-loop)</option>
          <option value="spin">Spin in place</option>
        </select>
      </label>

      <label className="block space-y-1">
        <span className="text-muted">Speed ({speed}×)</span>
        <input type="range" min={0.25} max={4} step={0.25} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="w-full" />
      </label>
    </div>
  );

  return (
    <MiniToolFrame
      toolKey="robot-arena"
      title="Robot Arena"
      honestNote="Simplified physics. Good for testing logic, not for predicting real wheel slip."
      mobileSupport="Best on a laptop"
      leftPanel={leftPanel}
      rightPanel={rightPanel}
      toolbarExtras={
        <>
          <button
            type="button"
            data-testid="mini-arena-play"
            onClick={() => setRunning((v) => !v)}
            className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-primary-fg"
          >
            {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {running ? "Pause" : "Run"}
          </button>
          <button
            type="button"
            data-testid="mini-arena-reset"
            onClick={() => reset()}
            className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-xs hover:bg-muted/10"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
        </>
      }
      howItWorks={[
        "Uses a deterministic 2D differential-drive kinematics model with ray-cast ultrasonic distance sensing.",
        "Motor velocity includes a simple first-order lag factor.",
      ]}
      whatItCantDo={[
        "Does not simulate real tire slip, floor texture, battery sag, or 3D collisions.",
        "Custom user JS code sandbox worker is documented for future expansion; demo strategies run deterministically.",
      ]}
    >
      <div className="rounded-2xl border border-border bg-surface p-3 flex flex-col items-center">
        <canvas
          ref={canvasRef}
          width={arena.width}
          height={arena.height}
          className="w-full max-w-[680px] h-auto rounded-xl border border-border"
        />
      </div>
    </MiniToolFrame>
  );
}
