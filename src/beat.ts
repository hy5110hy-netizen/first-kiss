// AudioContext 시간(초)을 사용한다. 첫 번째 심음과 두 번째 심음은 한 박자다.
export class BeatJudge {
  private beats: { id: number; time: number }[] = [];
  private serial = 0;
  private consumed = -1;

  schedule(time: number) {
    this.beats.push({ id: ++this.serial, time });
    if (this.beats.length > 4) this.beats.shift();
  }

  tap(now: number) {
    let nearest = -1, offset = Infinity;
    for (const beat of this.beats) {
      const d = Math.abs(now - beat.time);
      if (d < offset) { nearest = beat.id; offset = d; }
    }
    if (offset >= 0.190) return { grade: 0, id: -1 };
    // 먼저 친 탭도 같은 예약 박자를 소비한다. 중복 입력은 점수와 실패 횟수에 모두 무시.
    if (nearest <= this.consumed) return null;
    this.consumed = nearest;
    return { grade: offset < 0.095 ? 2 : 1, id: nearest };
  }
}
