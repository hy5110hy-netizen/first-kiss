// Positive angles lean towards screen right. Camera and manual input use the
// player's point of view. Only Seorin's head tilts in the opposite direction.
export const CUE_ANGLE = 17;
export const BLINK_TIME = 0.228;

export function smoothStep(x: number) {
  const u = Math.max(0, Math.min(1, x));
  return u*u*(3 - 2*u);
}

export function blinkOpen(remaining: number, side: 'L' | 'R') {
  const t = BLINK_TIME - remaining - (side === 'R' ? 0.006 : 0);
  if (t < 0.072) return 1 - smoothStep(t / 0.072);
  return smoothStep((t - 0.096) / 0.126);
}

export function oppositeRoll(player: number) {
  // Keep small tracking errors still, then ease into the lean.
  const size = Math.abs(player);
  if (size <= 3) return 0;
  return -Math.sign(player) * Math.min(CUE_ANGLE, size) * smoothStep((size - 3) / 7);
}

export function pairedTilt(player: number, seorin: number) {
  return Math.abs(player) > 8 && Math.abs(seorin) > 6 && player * seorin < 0;
}

// Exact critically damped step for a constant target over dt. Carry velocity
// through a change of direction instead of snapping to the new speed.
export class Motion {
  private velocity: Record<string, number> = {};
  readonly value: Record<string, number> = {};
  constructor(initial: Record<string, number>) {
    this.reset(initial);
  }
  reset(initial: Record<string, number>) {
    Object.assign(this.value, initial);
    this.velocity = {};
  }
  move(key: string, target: number, dt: number, rate: number) {
    const offset = this.value[key] - target;
    const v = this.velocity[key] ?? 0;
    const impulse = (v + rate * offset) * dt;
    const decay = Math.exp(-rate * dt);
    this.velocity[key] = (v - rate * impulse) * decay;
    return this.value[key] = target + (offset + impulse) * decay;
  }
}

export function poseRate(key: string, turning: boolean, kissing: boolean) {
  if (key.startsWith('ParamEyeBall')) return 37;
  if (key === 'ParamEyeOpen') return 19;
  if (key.startsWith('ParamBrow')) return 14;
  if (key === 'ParamMouthForm') return 12;
  if (key === 'ParamEyeSmile') return 9;
  if (key === 'ParamAngleZ' && kissing) return 16;
  if (key.startsWith('ParamAngle')) return turning ? 13 : 9;
  if (key.startsWith('ParamBody')) return turning ? 8 : 5.6;
  if (key === 'ParamTere') return 4;
  return 8;
}
