// 자리 추적: 네이티브가 보낸 위치를 화면에 그릴 순간까지 조금 앞서 내다본다.
export interface Seat {
  x: number; y: number;          // 눈 사이 중심 (px)
  perMeter: number;              // 그 거리에서 가로 1m의 px
  upPerMeter: number;            // 세로 1m의 px (위에서 내려다보면 짧아진다)
  roll: number;                  // 화면 기울기 (rad)
  edge: [number, number, number, number];
  angle: number;                 // 처음 앉은 방향에서 옆으로 돌아간 각도
  dist: number;                  // 폰에서 얼굴까지 (m)
}

const flat = (s: Seat) => [s.x, s.y, s.perMeter, s.upPerMeter, s.roll, ...s.edge, s.angle, s.dist];
const build = (v: number[]): Seat => ({ x: v[0], y: v[1], perMeter: v[2], upPerMeter: v[3], roll: v[4], edge: [v[5], v[6], v[7], v[8]], angle: v[9], dist: v[10] });

export class SeatTrack {
  private last?: number[];
  private rate: number[] = [];
  private stamp = 0;
  private seenAt = -1e9;
  private lead: number;
  private lost: number;
  constructor(lead = 35, lost = 400) { this.lead = lead; this.lost = lost; }

  reset() { this.last = undefined; this.rate = []; }

  /** time: 카메라 시각(ms), now: 받은 시각(ms) */
  push(seat: Seat, time: number, now: number) {
    const next = flat(seat);
    if (!next.every(Number.isFinite)) return;
    const dt = time - this.stamp;
    if (this.last && dt > 0 && dt < 120) {
      const k = 1 - Math.exp(-dt / 45);
      this.rate = next.map((v, i) => { const r = (v - this.last![i]) / dt, p = this.rate[i] ?? 0; return p + (r - p) * k; });
    } else this.rate = next.map(() => 0);
    this.last = next; this.stamp = time; this.seenAt = now;
  }

  visible(now: number) { return !!this.last && now - this.seenAt < this.lost; }

  sample(now: number): Seat | undefined {
    if (!this.last) return;
    const ahead = Math.min(this.lead + Math.max(0, now - this.seenAt), 70);
    // 손떨림 수준의 느린 움직임에는 예측을 줄여 화면이 떨리지 않게 한다.
    const speed = Math.hypot(this.rate[0] ?? 0, this.rate[1] ?? 0);
    const trust = Math.min(1, speed / .08);
    return build(this.last.map((v, i) => v + (this.rate[i] ?? 0) * ahead * trust));
  }
}
