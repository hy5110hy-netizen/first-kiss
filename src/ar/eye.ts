// 방을 보는 눈. iPhone 앱에서는 ARKit, 그 밖에서는 방 사진이나 웹캠 위에 같은 형식의 데이터를 만든다.
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import type { Seat } from './track';

export interface Frame { time: number; track: string; seat?: Seat; face?: boolean; smile?: number; grid?: number[] }
export type Placed = 'table' | 'free' | 'none';
export interface Eye {
  kind: 'ar' | 'photo';
  face: boolean;
  start(onFrame: (f: Frame) => void, onError: (code: string) => void): Promise<void>;
  /** 테이블 끝을 누른 자리에 앉힌다. free: 테이블 없이 앉힘, none: 못 앉힘 */
  place(x: number, y: number, force?: boolean): Promise<Placed>;
  stop(): Promise<void>;
}

interface ARDatePlugin {
  info(): Promise<{ supported: boolean; face: boolean }>;
  start(): Promise<{ face: boolean }>;
  place(o: { x: number; y: number; force: boolean; eyeHeight: number }): Promise<{ table: boolean }>;
  stop(): Promise<void>;
  addListener(name: 'frame', fn: (f: Frame) => void): Promise<PluginListenerHandle>;
  addListener(name: 'arError', fn: (e: { code: string }) => void): Promise<PluginListenerHandle>;
}
const Native = registerPlugin<ARDatePlugin>('ARDate');
export const EYE_HEIGHT = .43;

export async function arSupported() {
  if (!Capacitor.isNativePlatform()) return false;
  try { return (await Native.info()).supported; } catch { return false; }
}

export function arEye(): Eye {
  let handles: PluginListenerHandle[] = [];
  return {
    kind: 'ar', face: false,
    async start(onFrame, onError) {
      handles = [await Native.addListener('frame', onFrame), await Native.addListener('arError', e => onError(e.code))];
      try { this.face = (await Native.start()).face; } catch (e) { await this.stop(); throw e; }
    },
    async place(x, y, force = false) {
      try { return (await Native.place({ x, y, force, eyeHeight: EYE_HEIGHT })).table ? 'table' : 'free'; }
      catch (e: any) { if (e?.code === 'NO_TABLE' || e?.code === 'NOT_READY') return 'none'; throw e; }
    },
    async stop() {
      for (const h of handles) await h.remove().catch(() => { /* 무시 */ });
      handles = [];
      await Native.stop().catch(() => { /* 무시 */ });
    },
  };
}

// 연습용 방을 그린 카메라: 테이블 면에서 40cm 위, 9도 아래를 본다.
const CAM = { y: .4, pitch: -9 * Math.PI / 180, fov: 62 * Math.PI / 180 };

/** 멈춘 방 사진 위에 자리를 계산한다. view: 폰을 움직인 것처럼 화면을 민 양 */
export function photoEye(box: HTMLElement, view = { x: 0, y: 0, size: 1 }): Eye {
  let timer = 0, seat: { x: number; z: number } | undefined, grid: number[] | undefined;
  const project = (x: number, y: number, z: number) => {
    const W = box.clientWidth, H = box.clientHeight, f = H / 2 / Math.tan(CAM.fov / 2), dy = y - CAM.y;
    const up = dy * Math.cos(CAM.pitch) - z * Math.sin(CAM.pitch), depth = dy * Math.sin(CAM.pitch) + z * Math.cos(CAM.pitch);
    return { x: W / 2 + x / depth * f + view.x, y: H / 2 - up / depth * f + view.y, k: f / depth };
  };
  const source = () => box.querySelector<HTMLImageElement | HTMLVideoElement>('img,video');
  const sample = () => {
    const el = source(); if (!el) return;
    const w = 'videoWidth' in el ? el.videoWidth : el.naturalWidth, h = 'videoHeight' in el ? el.videoHeight : el.naturalHeight;
    if (!w || !h) return;
    const s = Math.max(box.clientWidth / w, box.clientHeight / h), cw = box.clientWidth / s, ch = box.clientHeight / s;
    const c = document.createElement('canvas'); c.width = 30; c.height = 40;
    const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(el, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, 30, 40);
    const d = x.getImageData(0, 0, 30, 40).data, out = new Array(36).fill(0);
    for (let j = 0; j < 40; j++) for (let i = 0; i < 30; i++) for (let k = 0; k < 3; k++)
      out[(Math.floor(j / 10) * 3 + Math.floor(i / 10)) * 3 + k] += d[(j * 30 + i) * 4 + k] / 255 / 100;
    grid = out;
  };
  return {
    kind: 'photo', face: false,
    async start(onFrame) {
      let last = -1e9;
      const tick = (now: number) => {
        const frame: Frame = { time: now, track: 'normal' };
        if (now - last > 300) { last = now; sample(); frame.grid = grid; }
        if (seat) {
          const face = project(seat.x, EYE_HEIGHT * view.size, seat.z + .12), low = project(seat.x, EYE_HEIGHT * view.size - .1, seat.z + .12);
          const a = project(seat.x - .25, 0, seat.z), b = project(seat.x + .25, 0, seat.z);
          frame.seat = { x: face.x, y: face.y, perMeter: face.k * view.size, upPerMeter: Math.hypot(low.x - face.x, low.y - face.y) * 10 * view.size, roll: 0, edge: [a.x, a.y, b.x, b.y], angle: 0, dist: seat.z };
        }
        onFrame(frame);
        timer = requestAnimationFrame(tick);
      };
      timer = requestAnimationFrame(tick);
    },
    async place(px, py) {
      const W = box.clientWidth, H = box.clientHeight, f = H / 2 / Math.tan(CAM.fov / 2);
      const u = (px - view.x - W / 2) / f, v = -(py - view.y - H / 2) / f;
      const dy = v * Math.cos(CAM.pitch) + Math.sin(CAM.pitch), dz = Math.cos(CAM.pitch) - v * Math.sin(CAM.pitch);
      if (dy > -.12) return 'none';
      const t = -CAM.y / dy, z = dz * t;
      if (z < .3 || z > 2.2) return 'none';
      seat = { x: u * t, z };
      return 'table';
    },
    async stop() { cancelAnimationFrame(timer); },
  };
}
