// 사운드: 앰비언트(밤의 강변) + 로파이 음악 + 심장박동 + 숨소리 + 효과음. 전부 WebAudio 합성.
import { BeatJudge } from './beat';
export class Sound {
  readonly beats = new BeatJudge();
  ctx!: AudioContext; master!: GainNode; music!: GainNode; amb!: GainNode; sfx!: GainNode; verb!: ConvolverNode; verbIn!: GainNode;
  heart!: GainNode; breath!: GainNode; breathFilt!: BiquadFilterNode;
  noise!: AudioBuffer; started = false; muted = false; rain?: GainNode; weather = 'none';
  bpm = 72; heartLevel = 0.2; nextBeat = 0; nextBar = 0; bar = 0; timer: any;
  onBeat?: () => void;

  start() {
    if (this.started) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    const c = this.ctx = new AC();
    this.started = true;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3;
    this.master = c.createGain(); this.master.gain.value = 0.9;
    this.master.connect(comp); comp.connect(c.destination);
    // 리버브 (합성 임펄스)
    this.verb = c.createConvolver();
    const len = c.sampleRate * 3, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    this.verb.buffer = ir; this.verbIn = c.createGain(); this.verbIn.gain.value = 0.5;
    this.verbIn.connect(this.verb); this.verb.connect(this.master);
    this.music = c.createGain(); this.music.gain.value = 0.32; this.music.connect(this.master); this.music.connect(this.verbIn);
    this.amb = c.createGain(); this.amb.gain.value = 0.5; this.amb.connect(this.master);
    this.sfx = c.createGain(); this.sfx.gain.value = 0.8; this.sfx.connect(this.master); this.sfx.connect(this.verbIn);
    this.heart = c.createGain(); this.heart.gain.value = 0.2; this.heart.connect(this.master);
    // 노이즈 버퍼 (브라운)
    this.noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate);
    const nd = this.noise.getChannelData(0); let last = 0;
    for (let i = 0; i < nd.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; nd[i] = last * 3.5; }
    // 강변 바람 + 멀리 도시 소음
    const loop = (freq: number, q: number, g: number, type: BiquadFilterType = 'lowpass') => {
      const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true;
      const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const gg = c.createGain(); gg.gain.value = g; s.connect(f); f.connect(gg); gg.connect(this.amb); s.start();
      return { f, gg };
    };
    const wind = loop(380, 0.5, 0.35);
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 160; lfo.connect(lg); lg.connect(wind.f.frequency); lfo.start();
    loop(1200, 0.7, 0.05, 'bandpass');
    // 숨소리 (근접 시)
    const bs = c.createBufferSource(); bs.buffer = this.noise; bs.loop = true;
    this.breathFilt = c.createBiquadFilter(); this.breathFilt.type = 'bandpass'; this.breathFilt.frequency.value = 1100; this.breathFilt.Q.value = 0.8;
    this.breath = c.createGain(); this.breath.gain.value = 0;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 500;
    bs.connect(hp); hp.connect(this.breathFilt); this.breathFilt.connect(this.breath); this.breath.connect(this.master); bs.start();
    this.nextBeat = c.currentTime + 0.3; this.nextBar = c.currentTime + 0.2;
    this.timer = setInterval(() => this.tick(), 50);
    document.addEventListener('visibilitychange', () => { if (document.hidden) c.suspend(); else c.resume(); });
  }
  setMuted(m: boolean) { this.muted = m; if (this.started) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.05); }

  // 일렉트릭 피아노 톤
  ep(t: number, midi: number, vel: number, dur = 2.6) {
    const c = this.ctx, f = 440 * Math.pow(2, (midi - 69) / 12);
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
    for (const [mul, a, det] of [[1, 1, -4], [1, 0.9, 5], [2, 0.18, 0], [3, 0.05, 0]] as number[][]) {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f * mul; o.detune.value = det;
      const og = c.createGain(); og.gain.value = a * 0.5; o.connect(og); og.connect(lp); o.start(t); o.stop(t + dur + 0.05);
    }
    // 트레몰로
    const tr = c.createOscillator(), tg = c.createGain(); tr.frequency.value = 4.2; tg.gain.value = vel * 0.18; tr.connect(tg); tg.connect(g.gain); tr.start(t); tr.stop(t + dur);
    lp.connect(g); g.connect(this.music);
  }
  bass(t: number, midi: number) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.5, t + 0.03); g.gain.exponentialRampToValueAtTime(0.001, t + 3);
    o.connect(g); g.connect(this.music); o.start(t); o.stop(t + 3.1);
  }
  tick() {
    const c = this.ctx, now = c.currentTime;
    // 음악: 72BPM, 4마디 루프 (Fmaj7 - Em7 - Dm7 - Cmaj7(9))
    const CH = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59, 62]], BASS = [41, 40, 38, 36];
    const barLen = 60 / 72 * 4;
    while (this.nextBar < now + 0.3) {
      const t = this.nextBar, ch = CH[this.bar % 4];
      this.bass(t, BASS[this.bar % 4]);
      ch.forEach((m, i) => this.ep(t + i * 0.035, m + 12, 0.07));
      this.ep(t + barLen * 0.5 + 0.02, ch[1] + 12, 0.045, 1.8); this.ep(t + barLen * 0.5 + 0.06, ch[3] + 12, 0.04, 1.8);
      const pent = [72, 74, 76, 79, 81, 84];
      for (let k = 0; k < 2; k++) if (Math.random() < 0.55) this.ep(t + barLen * (0.25 + k * 0.5 + Math.random() * 0.12), pent[Math.floor(Math.random() * pent.length)], 0.05, 2.2);
      this.nextBar += barLen; this.bar++;
    }
    // 심장박동
    while (this.nextBeat < now + 0.30) {
      const t = this.nextBeat;
      this.beats.schedule(t);
      this.thump(t, 1); this.thump(t + 0.24 * Math.min(1, 72 / this.bpm) + 0.04, 0.62);
      const d = (t - now) * 1000;
      setTimeout(() => this.onBeat?.(), Math.max(0, d));
      this.nextBeat += 60 / this.bpm;
    }
  }
  thump(t: number, v: number) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter();
    o.type = 'sine'; o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.14);
    lp.type = 'lowpass'; lp.frequency.value = 180;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o.connect(lp); lp.connect(g); g.connect(this.heart); o.start(t); o.stop(t + 0.22);
  }
  // 근접도/긴장에 따른 믹스
  mix(dist: number, tension: number, mood: number, breathPhase: number) {
    if (!this.started) return;
    const c = this.ctx, t = c.currentTime;
    this.bpm = 70 + dist * 46 + tension * 34 + mood * 8;
    this.heart.gain.setTargetAtTime(0.12 + dist * 0.75 + tension * 0.25, t, 0.3);
    this.music.gain.setTargetAtTime(0.32 * (1 - dist * 0.65), t, 0.5);
    this.amb.gain.setTargetAtTime(0.5 * (1 - dist * 0.6), t, 0.5);
    const b = Math.max(0, dist - 0.45) / 0.55;
    this.breath.gain.setTargetAtTime(b * 0.05 * (0.35 + 0.65 * Math.max(0, Math.sin(breathPhase))), t, 0.08);
  }
  push() {
    if (!this.started) return;
    const c = this.ctx, t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.noise; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(2000, t); f.frequency.exponentialRampToValueAtTime(200, t + 0.4);
    const g = c.createGain(); g.gain.setValueAtTime(1.2, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    s.connect(f); f.connect(g); g.connect(this.sfx); s.start(t, 1); s.stop(t + 0.55);
    const o = c.createOscillator(), og = c.createGain(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.3);
    og.gain.setValueAtTime(0.7, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.35); o.connect(og); og.connect(this.sfx); o.start(t); o.stop(t + 0.4);
    // 멀어지는 발소리
    for (let i = 0; i < 6; i++) {
      const tt = t + 0.7 + i * 0.32, n = c.createBufferSource(); n.buffer = this.noise;
      const ff = c.createBiquadFilter(); ff.type = 'bandpass'; ff.frequency.value = 900; ff.Q.value = 2;
      const gg = c.createGain(); gg.gain.setValueAtTime(0.5 * (1 - i / 7), tt); gg.gain.exponentialRampToValueAtTime(0.001, tt + 0.08);
      n.connect(ff); ff.connect(gg); gg.connect(this.sfx); n.start(tt, Math.random() * 2); n.stop(tt + 0.1);
    }
    this.music.gain.setTargetAtTime(0.0001, t, 0.6);
  }
  // ── 키스 단계 사운드 ──
  burst(t: number, dur: number, type: BiquadFilterType, freq: number, q: number, vol: number, verb = true) {
    const c = this.ctx, n = c.createBufferSource(); n.buffer = this.noise;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 400;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    n.connect(hp); hp.connect(f); f.connect(g); g.connect(this.master); if (verb) g.connect(this.verbIn);
    n.start(t, Math.random() * 3); n.stop(t + dur + 0.02);
  }
  // 입술 소리: 강도가 높을수록 길고 부드럽고 촉촉하게
  smack(intensity: number, vol = 1) {
    if (!this.started) return;
    const c = this.ctx, t = c.currentTime + 0.01;
    this.burst(t, 0.035 + intensity * 0.03, 'bandpass', 2600 - intensity * 900, 1.4, 0.55 * vol, false);
    const o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(1100 - intensity * 300, t); o.frequency.exponentialRampToValueAtTime(380, t + 0.04);
    g.gain.setValueAtTime(0.09 * vol, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.05);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.06);
    if (intensity > 0.35) this.burst(t + 0.05 + Math.random() * 0.03, 0.07 + intensity * 0.06, 'lowpass', 1500, 0.7, 0.25 * vol * intensity, false);
  }
  // 들숨/날숨 (그녀 = 높은 포먼트, 나 = 낮은 포먼트)
  breathe(inhale: boolean, level: number, hers = true, dur = 0.9) {
    if (!this.started) return;
    const c = this.ctx, t = c.currentTime + 0.01, n = c.createBufferSource(); n.buffer = this.noise;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = hers ? 650 : 380;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.9;
    const base = hers ? 1250 : 850;
    f.frequency.setValueAtTime(inhale ? base * 0.75 : base * 1.15, t); f.frequency.linearRampToValueAtTime(inhale ? base * 1.2 : base * 0.7, t + dur);
    const g = c.createGain(), v = 0.05 + level * 0.12;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + dur * (inhale ? 0.7 : 0.25)); g.gain.linearRampToValueAtTime(0, t + dur);
    const pan = c.createStereoPanner ? c.createStereoPanner() : null;
    n.connect(hp); hp.connect(f); f.connect(g);
    if (pan) { pan.pan.value = hers ? 0.15 : -0.1; g.connect(pan); pan.connect(this.master); } else g.connect(this.master);
    n.start(t, Math.random() * 3); n.stop(t + dur + 0.05);
  }
  // 작은 한숨 (만족/설렘)
  sigh(level = 0.6) {
    if (!this.started) return;
    this.breathe(false, level, true, 1.3);
    const c = this.ctx, t = c.currentTime + 0.05, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(260, t); o.frequency.linearRampToValueAtTime(205, t + 0.9);
    f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 3;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.012 * level, t + 0.15); g.gain.linearRampToValueAtTime(0, t + 0.9);
    o.connect(f); f.connect(g); g.connect(this.master); g.connect(this.verbIn); o.start(t); o.stop(t + 1);
  }
  kissMix(intensity: number, bond: number) {
    if (!this.started) return;
    const t = this.ctx.currentTime;
    this.music.gain.setTargetAtTime(0.1 + bond * 0.18, t, 0.6);
    this.amb.gain.setTargetAtTime(0.08, t, 0.6);
    this.heart.gain.setTargetAtTime(0.35 + intensity * 0.4, t, 0.4);
    this.bpm = 92 + intensity * 40 + bond * 10;
    this.breath.gain.setTargetAtTime(0.012 + intensity * 0.03, t, 0.2);
  }
  chime(kind: 'ok' | 'soft' | 'kiss' | 'cold') {
    if (!this.started) return;
    const t = this.ctx.currentTime;
    const seq = kind === 'kiss' ? [65, 69, 72, 76, 79, 84, 88] : kind === 'ok' ? [76, 81] : kind === 'cold' ? [64, 60, 57] : [79];
    seq.forEach((m, i) => this.ep(t + i * (kind === 'kiss' ? 0.11 : 0.09), m, kind === 'kiss' ? 0.11 : 0.06, kind === 'kiss' ? 4 : 2));
    if (kind === 'kiss') { this.music.gain.setTargetAtTime(0.45, t, 0.8); this.heart.gain.setTargetAtTime(0.0001, t, 0.4); }
  }

  // ── 날씨 · 이벤트 사운드 ──
  setWeather(w: 'none' | 'rain' | 'snow') {
    this.weather = w;
    if (!this.started) return;
    const c = this.ctx;
    if (!this.rain) {
      const n = c.createBufferSource(); n.buffer = this.noise; n.loop = true;
      // 흰 잡음 대용: 브라운 노이즈를 고역 강조
      const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
      const pk = c.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 4200; pk.gain.value = 10;
      this.rain = c.createGain(); this.rain.gain.value = 0;
      n.connect(hp); hp.connect(pk); pk.connect(this.rain); this.rain.connect(this.amb); n.start();
    }
    this.rain.gain.setTargetAtTime(w === 'rain' ? 0.9 : 0, c.currentTime, 0.8);
  }
  phone() {
    if (!this.started) return;
    const c = this.ctx;
    for (let k = 0; k < 3; k++) for (let j = 0; j < 2; j++) {
      const t = c.currentTime + 0.05 + k * 1.1 + j * 0.28, o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.value = 160; f.type = 'lowpass'; f.frequency.value = 500;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09, t + 0.02); g.gain.setValueAtTime(0.09, t + 0.2); g.gain.linearRampToValueAtTime(0, t + 0.23);
      o.connect(f); f.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + 0.25);
    }
  }
  thunder() {
    if (!this.started) return;
    const c = this.ctx, t = c.currentTime + 0.05;
    this.burst(t, 0.25, 'lowpass', 2500, 0.5, 0.5);
    const n = c.createBufferSource(); n.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(80, t + 3.5);
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1.1, t + 0.3); g.gain.exponentialRampToValueAtTime(0.001, t + 4);
    n.connect(f); f.connect(g); g.connect(this.master); g.connect(this.verbIn); n.start(t, Math.random()); n.stop(t + 4.1);
  }
  firework(delay = 0) {
    if (!this.started) return;
    const c = this.ctx, t = c.currentTime + 0.05 + delay;
    this.burst(t, 0.6, 'lowpass', 260, 0.7, 1.2);
    for (let i = 0; i < 14; i++) this.burst(t + 0.15 + Math.random() * 0.9, 0.03, 'highpass', 3000 + Math.random() * 3000, 0.7, 0.06 + Math.random() * 0.05);
  }
  bell() {
    if (!this.started) return;
    const t = this.ctx.currentTime;
    [84, 91, 88, 96].forEach((m, i) => this.ep(t + i * 0.9, m, 0.07, 5));
  }
  steps() {
    if (!this.started) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 6; i++) this.burst(t + 0.1 + i * 0.42, 0.06, 'lowpass', 500 + (i % 2) * 120, 0.8, 0.12 + i * 0.03, false);
  }
  bump() {
    if (!this.started) return;
    const c = this.ctx, t = c.currentTime + 0.01, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(180, t + 0.12);
    g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + 0.18);
  }
  giggle() {
    if (!this.started) return;
    const c = this.ctx;
    for (let i = 0; i < 4; i++) {
      const t = c.currentTime + 0.05 + i * 0.13, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(330 - i * 12, t); o.frequency.linearRampToValueAtTime(290 - i * 12, t + 0.09);
      f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 2.5;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.02, t + 0.02); g.gain.linearRampToValueAtTime(0, t + 0.1);
      o.connect(f); f.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.12);
      this.breathe(false, 0.35, true, 0.12);
    }
  }
}
