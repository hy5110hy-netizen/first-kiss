type HeadMark = [chinX:number, chinY:number, lipX:number, lipY:number];
export interface PaperRig {
  atlas?:string;
  neckOverlap?:number;
  neckExtension?:number;
  eye:[number,number];
  span:number;
  hairResponse:number;
  front:HeadMark;
  glance:HeadMark;
  blink:HeadMark;
  neck:[number,number,number];
  irises:[number[],number[]];
  blinkEyes:number[];
  lipWidth:number;
  mouth:string;
}
export interface Portrait {
  id: string;
  name: string;
  model: string;
  outfit?: string;
  rig?: PaperRig;
  picker?: { order:number; image:string; line:string };
  /** Paths relative to model3.json. Use only with the same UV layout. */
  textures?: string[];
  aliases?: Record<string, string>;
  /** Response multipliers relative to the performance reference. */
  gain?: Partial<Record<'yaw'|'up'|'down'|'roll'|'bodyX'|'bodyZ'|'counterRoll'|'breathLift'|'blush'|'gazeFollow',number>>;
  /** Optional anchor IDs for other models, screen order. */
  anchors?: { whites: [string,string]; lips: [string,string] };
}

const profiles = import.meta.glob<Portrait>('./characters/*.json', { eager: true, import: 'default' });
const cast = Object.values(profiles);
export const lineup = cast.filter((p):p is Portrait & {picker:NonNullable<Portrait['picker']>} => !!p.picker)
  .sort((a,b)=>a.picker.order-b.picker.order);
export function selectPortrait(id: string): Portrait {
  const matches = cast.filter(p => p.id === id);
  if (matches.length !== 1) throw new Error('캐릭터 프로필을 하나만 등록하세요 — ' + id);
  return matches[0];
}

const pack = typeof document !== 'undefined' && document.getElementById('portrait-pack');
export const review: {profile:Portrait;settings:Record<string,any>; images?:Record<string,string>}|undefined =
  pack ? JSON.parse(pack.textContent!) : undefined;

const requested = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('character') : null;
export const asset = (path:string) => review?.images?.[path] ?? path;
export const hasChoice = (review?.images ? lineup : cast).some(p => p.id === requested);
export const portrait = hasChoice && (!review || review.images)
  ? selectPortrait(requested!)
  : review?.profile ?? selectPortrait(import.meta.env.VITE_CHARACTER || 'seorin');
export const actor = portrait.name;
export function subject(name: string) {
  const n = name.charCodeAt(name.length - 1) - 0xac00;
  return name + (n >= 0 && n < 11172 && n % 28 !== 0 ? '이' : '가');
}
export const actorSubject = subject(actor);
