export interface Portrait {
  id: string;
  name: string;
  model: string;
  /** Paths relative to model3.json. Use only with the same UV layout. */
  textures?: string[];
  turn?: Turn;
  nose?: {
    anchor:[number,number]; radius:[number,number];
    left:{file:string;center:[number,number]};
    right:{file:string;center:[number,number]};
  };
  aliases?: Record<string, string>;
  /** Quad-based portrait with independently painted irises, sclerae and closed lids. */
  eyes?: { left: string; right: string; };
  /** Response multipliers relative to the performance reference. */
  gain?: Partial<Record<'yaw'|'up'|'down'|'roll'|'bodyX'|'bodyZ'|'counterRoll'|'breathLift'|'blush',number>>;
  /** Optional anchor IDs for other models, screen order. */
  anchors?: { whites: [string,string]; lips: [string,string] };
}

const profiles = import.meta.glob<Portrait>('./characters/*.json', { eager: true, import: 'default' });
const cast = Object.values(profiles);
export function selectPortrait(id: string): Portrait {
  const matches = cast.filter(p => p.id === id);
  if (matches.length !== 1) throw new Error('캐릭터 프로필을 하나만 등록하세요 — ' + id);
  return matches[0];
}

const pack = typeof document !== 'undefined' && document.getElementById('portrait-pack');
export const review: {profile:Portrait;settings:Record<string,any>}|undefined =
  pack ? JSON.parse(pack.textContent!) : undefined;

const requested = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('character') : null;
export const portrait = review?.profile ?? selectPortrait(requested || import.meta.env.VITE_CHARACTER || 'seorin');
export const actor = portrait.name;
export function subject(name: string) {
  const n = name.charCodeAt(name.length - 1) - 0xac00;
  return name + (n >= 0 && n < 11172 && n % 28 !== 0 ? '이' : '가');
}
export const actorSubject = subject(actor);

// Face-local coordinates. +X points right and +Y down. One neutral eye span
// is 158 units. Each row specifies the projected X coordinates at both extremes.
export interface Turn {
  x: number[];
  rows: [number,number[],number[]][];
  eye: [[number,number],[number,number]];
  width: [[number,number],[number,number]];
  chinOffset:number;
}
