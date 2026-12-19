// 카메라의 마지막 표정이 멈춘 채 남아 있어도 새 프레임만 판정한다.
export class SmileJudge {
  private held = 0;
  private last: number;
  constructor(startTime: number) { this.last = startTime; }
  sample(seenAt: number, smile: number) {
    if (seenAt <= this.last) return false;
    const elapsed = seenAt - this.last;
    this.last = seenAt;
    if (elapsed > 200 || smile <= 0.4) this.held = 0;
    else this.held += elapsed;
    return this.held >= 500;
  }
}
