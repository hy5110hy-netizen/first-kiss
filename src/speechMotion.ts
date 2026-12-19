// 재생 시각과 TTS의 UTF-16 단어 경계를 기준으로 모음별 입 모양을 근사한다.
// 경계 이벤트가 없는 브라우저도 start/end 사이에서만 움직인다.
export class SpeechMotion {
  private token = 0;
  private text = '';
  private index = 0;
  private start = -1;
  private ms = 170;

  prepare(text: string, soft: boolean) {
    this.text = text;
    this.ms = soft ? 200 : 170;
    this.start = -1;
    return ++this.token;
  }
  mark(token: number, index: number, now: number) {
    if (token !== this.token || !this.text) return;
    this.start = now;
    this.index = index;
  }
  finish(token = this.token) {
    if (token === this.token) { this.text = ''; this.start = -1; }
  }
  sample(now: number) {
    if (this.start < 0) return 0;
    const pos = (now - this.start) / this.ms;
    const unit = this.text.charCodeAt(this.index + Math.floor(pos));
    if (!Number.isFinite(unit) || unit <= 64) return 0;
    const syllable = unit - 0xac00;
    const korean = syllable >= 0 && syllable < 11172;
    const initial = Math.floor(syllable / 588);
    const vowel = Math.floor(syllable / 28) % 21;
    const closed = korean && [6, 7, 8, 17].includes(initial);
    const openness = !korean ? 0.45 : [0, 2, 4, 6].includes(vowel) ? 0.74
      : [13, 17, 18, 19, 20].includes(vowel) ? 0.32 : 0.51;
    const f = pos % 1;
    const attack = closed ? (f - 0.23) * 4.2 : 0.28 + f * 3.2;
    return openness * Math.max(0, Math.min(1, attack, (1 - f) * 1.9 + 0.16));
  }
}
