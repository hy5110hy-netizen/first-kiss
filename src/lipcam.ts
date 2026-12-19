// 전면 카메라 입술 인식 (iOS: ARKit TrueDepth 블렌드셰이프)
// 입을 벌리거나 오므리는 정도를 -1..1 의 "입술 위치"로 바꿔 준다.
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

interface LipData { face: boolean; jaw: number; close: number; pucker: number; funnel: number; blinkL?: number; blinkR?: number; smileL?: number; smileR?: number; tilt?: number; yaw?: number; tongue?: number; dist?: number }
export type Perm = 'granted' | 'prompt' | 'denied' | 'restricted';
interface LipTrackerPlugin {
  isSupported(): Promise<{ supported: boolean }>;
  start(): Promise<void>;
  stop(): Promise<void>;
  checkPermission(): Promise<{ camera: Perm; raw?: number }>;
  requestPermission(): Promise<{ camera: Perm }>;
  openSettings(): Promise<void>;
  addListener(ev: 'lip', fn: (d: LipData) => void): Promise<PluginListenerHandle>;
  addListener(ev: 'lipError', fn: (d: { message: string; code?: string }) => void): Promise<PluginListenerHandle>;
}
const LipTracker = registerPlugin<LipTrackerPlugin>('LipTracker');

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));

export const cam = {
  supported: false,
  enabled: false,      // 사용자가 켰는지
  active: false,       // 지금 카메라가 돌고 있는지
  face: false,         // 최근 0.4초 안에 얼굴이 보였는지
  value: 0,            // -1(다문 입) .. 1(벌린 입)
  pucker: 0,           // 0..1 입술 내밀기
  eyes: 0,             // 0..1 눈 감은 정도
  smile: 0,            // 0..1 미소
  tilt: 0,             // 도(°), 사용자가 자기 오른쪽으로 기울이면 +
  yaw: 0,              // 도(°), 사용자가 자기 오른쪽으로 고개를 돌리면 +
  tongue: 0,           // 0..1 혀 내밀기
  dist: 0,             // 카메라-얼굴 거리 (m)
  base: 0,             // 기준 거리 (m)
  lean: 0,             // 0..1 기준보다 얼마나 다가왔는지
  leanV: 0,            // 다가오는 속도 (m/s)
  starting: false,
  stopping: false,
  errCode: '',
  trialing: false,
  lastStatus: '',
  raw: 0,
  lastSeen: 0,
  lo: 0.05, hi: 0.35,  // 자동 보정 범위
  error: '',
  handles: [] as PluginListenerHandle[],

  async init() {
    if (!Capacitor.isNativePlatform()) return;
    try { this.supported = (await LipTracker.isSupported()).supported; } catch { this.supported = false; }
    try { this.enabled = this.supported && localStorage.getItem('lipcam') === '1'; } catch { /* 저장소 없음 */ }
  },
  async permission(): Promise<Perm> {
    try { const r = await LipTracker.checkPermission(); this.lastStatus = `${r.camera}(${r.raw ?? '?'})`; return r.camera; } catch { this.lastStatus = 'check-failed'; return 'denied'; }
  },
  async requestPermission(): Promise<Perm> {
    try { return (await LipTracker.requestPermission()).camera; } catch { return 'denied'; }
  },
  async openSettings() { try { await LipTracker.openSettings(); } catch { /* 무시 */ } },
  onDenied: null as null | (() => void),
  // 실제로 카메라를 잠깐 켜 보고 결과를 돌려준다 (권한 상태 값만으로 판단하지 않음)
  async trial(ms = 2500): Promise<'ok' | 'unauthorized' | 'error'> {
    const was = this.enabled; this.enabled = true; this.trialing = true; this.error = ''; this.errCode = '';
    const t0 = performance.now();
    await this.start();
    if (this.active) {
      while (performance.now() - t0 < ms && !this.errCode && this.lastSeen < t0) await new Promise(r => setTimeout(r, 100));
      await this.stop();
    }
    this.trialing = false; this.enabled = was;
    const code = this.errCode;
    if (code === 'UNAUTHORIZED' || code === 'DENIED') return 'unauthorized';
    if (code) return 'error';
    return 'ok';
  },
  setEnabled(on: boolean) {
    this.enabled = on && this.supported;
    try { localStorage.setItem('lipcam', this.enabled ? '1' : '0'); } catch { /* 무시 */ }
  },
  async start() {
    if (!this.enabled || this.active || this.starting || this.stopping) return;
    this.starting = true;
    this.lastSeen = 0; this.smile = 0; this.eyes = 0; this.tilt = 0;
    this.error = ''; this.errCode = ''; this.face = false; this.lo = 0.05; this.hi = 0.35; this.base = 0; this.dist = 0; this.lean = 0; this.leanV = 0;
    try {
      this.handles.push(await LipTracker.addListener('lip', d => this.onData(d)));
      this.handles.push(await LipTracker.addListener('lipError', e => {
        this.errCode = e.code || 'ARKIT';
        this.error = e.code === 'UNAUTHORIZED' ? '카메라 권한이 꺼져 있어요' : '카메라를 켤 수 없어요';
        if (e.code === 'UNAUTHORIZED' && !this.trialing) { this.stop(); this.onDenied?.(); }
      }));
      await LipTracker.start();
      this.active = true; this.starting = false;
    } catch (e: any) {
      this.starting = false; this.errCode = e?.code || 'ERR';
      this.error = e?.code === 'DENIED' ? '카메라 권한이 꺼져 있어요' : '카메라를 켤 수 없어요';
      if (e?.code === 'DENIED' && !this.trialing) this.onDenied?.();
      await this.stop();
    }
  },
  async stop() {
    if (this.stopping) return;
    this.stopping = true; this.active = false; this.face = false; this.lastSeen = 0; this.smile = 0; this.tilt = 0;
    for (const h of this.handles) { try { await h.remove(); } catch { /* 무시 */ } }
    this.handles = [];
    try { await LipTracker.stop(); } catch { /* 무시 */ } finally { this.stopping = false; }
  },
  onData(d: LipData) {
    if (!d.face) { this.face = false; this.lastSeen = 0; this.smile = 0; this.tilt = 0; return; }
    const now = performance.now();
    const fresh = this.lastSeen > 0 && now - this.lastSeen < 400;
    const dt = this.lastSeen ? Math.min(0.2, (now - this.lastSeen) / 1000) : 0.033;
    this.lastSeen = now;
    // 입 벌림 + 입술 내밀기를 섞어 "입술 움직임" 한 값으로
    const s = d.jaw + d.funnel * 0.5 + d.pucker * 0.3 - d.close * 0.2;
    this.raw = s;
    this.pucker += (Math.min(1, d.pucker + d.funnel * 0.6) - this.pucker) * Math.min(1, dt * 12);
    // 사람마다 입 크기가 달라서 최근 범위로 자동 보정 (범위는 천천히 좁혀짐)
    this.lo = Math.min(s, this.lo + (s - this.lo) * dt * 0.15);
    this.hi = Math.max(s, this.hi + (s - this.hi) * dt * 0.15);
    const range = Math.max(0.12, this.hi - this.lo);
    const n = clamp((s - this.lo) / range);
    this.value = n * 2 - 1;
    const k = Math.min(1, dt * 10);
    this.eyes += (((d.blinkL ?? 0) + (d.blinkR ?? 0)) / 2 - this.eyes) * k;
    this.smile += (((d.smileL ?? 0) + (d.smileR ?? 0)) / 2 - this.smile) * k;
    this.tilt += ((d.tilt ?? 0) - this.tilt) * (fresh ? 1 - Math.exp(-dt * 15) : 1);
    this.yaw += ((d.yaw ?? 0) - this.yaw) * k;
    this.tongue += ((d.tongue ?? 0) - this.tongue) * k;
    const nd = d.dist ?? 0;
    if (nd > 0.08) {
      if (!this.dist) this.dist = nd;
      const prev = this.dist;
      this.dist += (nd - this.dist) * Math.min(1, dt * 8);
      this.leanV += ((prev - this.dist) / Math.max(dt, 0.016) - this.leanV) * Math.min(1, dt * 6);
      // 기준 거리: 처음 값, 이후 멀어지면 따라감 (가까워지는 건 다가감으로 간주)
      if (!this.base || this.dist > this.base) this.base = this.dist;
      else this.base += (this.dist - this.base) * dt * 0.02;
      this.lean = clamp((this.base - this.dist) / 0.07);
    }
  },
  recalib() { this.base = this.dist; this.lean = 0; },
  tick() {
    this.face = this.active && this.lastSeen > 0 && performance.now() - this.lastSeen < 400;
  },
};
