import { G, KG_CM_PER_NM } from "./calculators";

export interface ArmLink {
  lengthMm: number;
  massG: number;
  angleDeg: number;
  servoKey: string;
}

export interface ArmJointResult {
  jointIndex: number;
  xMm: number;
  yMm: number;
  torqueNm: number;
  torqueKgCm: number;
}

export interface ArmSolveResult {
  joints: ArmJointResult[];
  endEffector: { xMm: number; yMm: number };
  totalReachMm: number;
}

export function solvePlanarArm(links: ArmLink[], payloadG: number): ArmSolveResult {
  const joints: ArmJointResult[] = [];
  let x = 0;
  let y = 0;
  let cumAngleRad = 0;

  // Forward kinematics positions
  const pos: Array<{ x: number; y: number; comX: number; comY: number; massKg: number }> = [];
  for (const link of links) {
    cumAngleRad += (link.angleDeg * Math.PI) / 180;
    const nx = x + link.lengthMm * Math.cos(cumAngleRad);
    const ny = y + link.lengthMm * Math.sin(cumAngleRad);
    pos.push({
      x,
      y,
      comX: (x + nx) / 2,
      comY: (y + ny) / 2,
      massKg: link.massG / 1000,
    });
    x = nx;
    y = ny;
  }

  const payloadKg = payloadG / 1000;
  for (let i = 0; i < links.length; i++) {
    const jx = pos[i]!.x;
    const jy = pos[i]!.y;
    let torqueNm = 0;
    for (let j = i; j < links.length; j++) {
      const dxM = (pos[j]!.comX - jx) / 1000;
      torqueNm += pos[j]!.massKg * G * dxM;
    }
    torqueNm += payloadKg * G * ((x - jx) / 1000);
    const absNm = Math.abs(torqueNm);
    joints.push({
      jointIndex: i,
      xMm: jx,
      yMm: jy,
      torqueNm: Number(absNm.toFixed(4)),
      torqueKgCm: Number((absNm * KG_CM_PER_NM).toFixed(2)),
    });
  }

  return {
    joints,
    endEffector: { xMm: Number(x.toFixed(1)), yMm: Number(y.toFixed(1)) },
    totalReachMm: links.reduce((sum, l) => sum + l.lengthMm, 0),
  };
}

export function solveTwoLinkIK(
  l1Mm: number,
  l2Mm: number,
  targetX: number,
  targetY: number
): { reachable: true; theta1Deg: number; theta2Deg: number } | { reachable: false } {
  const dist = Math.hypot(targetX, targetY);
  if (dist > l1Mm + l2Mm || dist < Math.abs(l1Mm - l2Mm) || dist < 1e-6) {
    return { reachable: false };
  }
  const cosT2 = Math.max(-1, Math.min(1, (dist * dist - l1Mm * l1Mm - l2Mm * l2Mm) / (2 * l1Mm * l2Mm)));
  const t2 = Math.acos(cosT2);
  const t1 = Math.atan2(targetY, targetX) - Math.atan2(l2Mm * Math.sin(t2), l1Mm + l2Mm * Math.cos(t2));
  return {
    reachable: true,
    theta1Deg: Number(((t1 * 180) / Math.PI).toFixed(1)),
    theta2Deg: Number(((t2 * 180) / Math.PI).toFixed(1)),
  };
}
