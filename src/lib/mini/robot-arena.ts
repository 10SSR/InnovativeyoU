export type ArenaPresetKey = "maze" | "line" | "sumo" | "obstacles";

export interface ArenaWall {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface RobotState {
  x: number;
  y: number;
  theta: number; // radians
  leftVel: number;
  rightVel: number;
  timeS: number;
  collisions: number;
  ultrasonicCm: number;
  lineError: number;
  bumped: boolean;
}

export interface ArenaDef {
  key: ArenaPresetKey;
  name: string;
  width: number;
  height: number;
  walls: ArenaWall[];
  rule: string;
  start: { x: number; y: number; theta: number };
}

export const ARENA_PRESETS: ArenaDef[] = [
  {
    key: "maze",
    name: "Simple Maze",
    width: 560,
    height: 360,
    start: { x: 60, y: 300, theta: 0 },
    rule: "Navigate from start toward the top-right exit without hitting walls.",
    walls: [
      { x1: 10, y1: 10, x2: 550, y2: 10 },
      { x1: 550, y1: 10, x2: 550, y2: 350 },
      { x1: 550, y1: 350, x2: 10, y2: 350 },
      { x1: 10, y1: 350, x2: 10, y2: 10 },
      { x1: 160, y1: 350, x2: 160, y2: 120 },
      { x1: 320, y1: 10, x2: 320, y2: 240 },
      { x1: 440, y1: 120, x2: 440, y2: 350 },
    ],
  },
  {
    key: "line",
    name: "Line Track",
    width: 560,
    height: 360,
    start: { x: 140, y: 180, theta: -Math.PI / 2 },
    rule: "Follow the dark oval track; minimize lateral line error.",
    walls: [
      { x1: 10, y1: 10, x2: 550, y2: 10 },
      { x1: 550, y1: 10, x2: 550, y2: 350 },
      { x1: 550, y1: 350, x2: 10, y2: 350 },
      { x1: 10, y1: 350, x2: 10, y2: 10 },
    ],
  },
  {
    key: "sumo",
    name: "Sumo Ring",
    width: 560,
    height: 360,
    start: { x: 220, y: 180, theta: 0 },
    rule: "Stay inside the circular boundary ring.",
    walls: [
      { x1: 10, y1: 10, x2: 550, y2: 10 },
      { x1: 550, y1: 10, x2: 550, y2: 350 },
      { x1: 550, y1: 350, x2: 10, y2: 350 },
      { x1: 10, y1: 350, x2: 10, y2: 10 },
    ],
  },
  {
    key: "obstacles",
    name: "Obstacle Field",
    width: 560,
    height: 360,
    start: { x: 60, y: 180, theta: 0 },
    rule: "Avoid the central pillars using ultrasonic ray-casting.",
    walls: [
      { x1: 10, y1: 10, x2: 550, y2: 10 },
      { x1: 550, y1: 10, x2: 550, y2: 350 },
      { x1: 550, y1: 350, x2: 10, y2: 350 },
      { x1: 10, y1: 350, x2: 10, y2: 10 },
      { x1: 200, y1: 120, x2: 260, y2: 120 },
      { x1: 200, y1: 120, x2: 200, y2: 180 },
      { x1: 340, y1: 200, x2: 400, y2: 200 },
      { x1: 340, y1: 200, x2: 340, y2: 260 },
    ],
  },
];

export function raycastDistance(
  x: number,
  y: number,
  angle: number,
  walls: ArenaWall[],
  maxRange = 220
): number {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let minT = maxRange;

  for (const w of walls) {
    const sx = w.x2 - w.x1;
    const sy = w.y2 - w.y1;
    const denom = dx * sy - dy * sx;
    if (Math.abs(denom) < 1e-6) continue;
    const qpx = w.x1 - x;
    const qpy = w.y1 - y;
    const t = (qpx * sy - qpy * sx) / denom;
    const u = (qpx * dy - qpy * dx) / denom;
    if (t >= 0 && t < minT && u >= 0 && u <= 1) {
      minT = t;
    }
  }
  return minT;
}

export function stepRobot(
  state: RobotState,
  arena: ArenaDef,
  cmdLeft: number,
  cmdRight: number,
  dt: number
): RobotState {
  const maxSpeed = 120; // px/s
  const trackWidth = 34;
  const lag = 0.25;
  const targetL = Math.max(-1, Math.min(1, cmdLeft)) * maxSpeed;
  const targetR = Math.max(-1, Math.min(1, cmdRight)) * maxSpeed;

  const leftVel = state.leftVel + (targetL - state.leftVel) * lag;
  const rightVel = state.rightVel + (targetR - state.rightVel) * lag;
  const v = (leftVel + rightVel) / 2;
  const omega = (rightVel - leftVel) / trackWidth;

  const nextTheta = state.theta + omega * dt;
  const nextX = state.x + v * Math.cos(nextTheta) * dt;
  const nextY = state.y + v * Math.sin(nextTheta) * dt;

  const frontDist = raycastDistance(nextX, nextY, nextTheta, arena.walls, 220);
  const bumped = frontDist < 16;

  const clampedX = Math.max(24, Math.min(arena.width - 24, bumped ? state.x : nextX));
  const clampedY = Math.max(24, Math.min(arena.height - 24, bumped ? state.y : nextY));

  // Simple oval line error metric relative to arena center
  const cx = arena.width / 2;
  const cy = arena.height / 2;
  const rx = 180;
  const ry = 105;
  const normR = Math.hypot((clampedX - cx) / rx, (clampedY - cy) / ry);
  const lineError = Number(((normR - 1) * 100).toFixed(1));

  return {
    x: clampedX,
    y: clampedY,
    theta: nextTheta,
    leftVel: bumped ? 0 : leftVel,
    rightVel: bumped ? 0 : rightVel,
    timeS: Number((state.timeS + dt).toFixed(3)),
    collisions: state.collisions + (bumped && !state.bumped ? 1 : 0),
    ultrasonicCm: Number((frontDist * 0.5).toFixed(1)),
    lineError,
    bumped,
  };
}
