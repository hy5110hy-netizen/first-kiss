import { actor, actorSubject } from './portrait';
// 챕터 · 돌발 상황 · 추억 카드 데이터와 저장
import type { Theme } from './bg';

export interface Opt { label: string; bond?: number; comfort?: number; who: string; line: string; card?: string; mood?: number; tension?: number }
export interface Chapter {
  id: number; title: string; sub: string; theme: Theme; weather: 'none' | 'rain' | 'snow';
  intro: string[]; hello: string;
  c1: Opt[];                       // 첫 선택지 (mood 변화)
  q2: string; c2: Opt[];           // 두 번째 선택지 (세 번째는 '말없이' 계열: mood 높으면 성공)
  surprises: string[]; tempo: number; bye: string; kissCard: string;
}

export const CHAPTERS: Chapter[] = [
  {
    id: 1, title: '한강의 밤', sub: '첫 데이트가 끝나가는 밤', theme: 'han', weather: 'none',
    intro: ['첫 데이트가 끝나가는 밤, 한강.', `${actorSubject} 걸음을 멈추고 당신을 바라본다.`], hello: '오늘… 진짜 즐거웠어요.',
    c1: [
      { label: '저도요. 시간 가는 줄 몰랐어요.', mood: 0.12, who: actor, line: '…다행이다.' },
      { label: '벌써 헤어지는 게 아쉬워요.', mood: 0.18, who: actor, line: '(작게 웃으며) …저도요.' },
      { label: '배부르니까 졸리네요, 하하.', mood: -0.14, who: actor, line: '아… 하하. 그쵸.' },
    ],
    q2: '…왜 그렇게 봐요?',
    c2: [
      { label: '예뻐서요.', mood: 0.15, who: actor, line: '…그런 말, 갑자기 하면 반칙이에요.' },
      { label: '아, 아니에요. 그냥.', mood: -0.05, who: actor, line: '…그래요?' },
      { label: '(말없이 눈을 바라본다)', mood: 0.12, who: '', line: `(${actor}도 피하지 않고 당신을 바라본다)` },
    ],
    surprises: ['phone', 'passerby', 'fireworks'], tempo: 0.42, bye: '…다음에도, 또 만나요.', kissCard: 'han_kiss',
  },
  {
    id: 2, title: '비 오는 날', sub: '우산 하나, 두 사람', theme: 'rain', weather: 'rain',
    intro: ['두 번째 데이트. 갑자기 비가 쏟아졌다.', '우산 하나 아래, 어깨가 자꾸 닿는다.'], hello: '…비 오는 거, 싫지 않네요.',
    c1: [
      { label: '비 냄새 좋네요.', mood: 0.12, who: actor, line: '그쵸. 저 이 냄새 좋아해요.' },
      { label: '우산이 작아서 다행이에요.', mood: 0.18, who: actor, line: '…그런 말 하면, 더 붙어야 하잖아요.' },
      { label: '빨리 택시 잡을까요?', mood: -0.14, who: actor, line: '아… 네. 그럴까요.' },
    ],
    q2: '…어깨 다 젖었잖아요.',
    c2: [
      { label: `괜찮아요, ${actor} 씨만 안 젖으면.`, mood: 0.15, who: actor, line: '…진짜, 반칙이에요.' },
      { label: '아, 그러네요.', mood: -0.05, who: actor, line: '…감기 걸려요.' },
      { label: '(우산을 그녀 쪽으로 더 기울인다)', mood: 0.12, who: '', line: `(${actorSubject} 우산 손잡이 위로 당신 손을 감싼다)` },
    ],
    surprises: ['umbrella', 'thunder', 'passerby'], tempo: 0.46, bye: '…비 그쳐도, 조금만 더 있다 가요.', kissCard: 'rain_kiss',
  },
  {
    id: 3, title: '빛의 거리', sub: '크리스마스 이브', theme: 'winter', weather: 'snow',
    intro: ['크리스마스 이브. 빛으로 가득한 거리.', `${actorSubject} 입김을 호 불며 당신을 올려다본다.`], hello: '…올해 마지막 데이트네요.',
    c1: [
      { label: '손 시리죠? (손을 내민다)', mood: 0.12, who: '', line: `(${actorSubject} 장갑 낀 손을 살며시 잡는다)` },
      { label: '내년에도 같이 보고 싶어요.', mood: 0.18, who: actor, line: '…약속한 거예요.' },
      { label: '사람 진짜 많네요.', mood: -0.14, who: actor, line: '…그러게요.' },
    ],
    q2: '…입김 봐요. 하얗다.',
    c2: [
      { label: `${actor} 씨 볼도 빨개요.`, mood: 0.15, who: actor, line: '…추워서 그래요. 추워서.' },
      { label: '진짜 춥네요.', mood: -0.05, who: actor, line: '…그쵸.' },
      { label: '(목도리를 풀어 둘러 준다)', mood: 0.12, who: '', line: `(${actorSubject} 목도리에 얼굴을 묻고 웃는다)` },
    ],
    surprises: ['snow', 'bell', 'phone'], tempo: 0.48, bye: '…메리 크리스마스.', kissCard: 'winter_kiss',
  },
];

export interface Surprise { cue: string; sfx: string; opts: Opt[] }
export const SURPRISES: Record<string, Surprise> = {
  phone: { cue: `(${actor}의 주머니에서 휴대폰이 진동한다)`, sfx: 'phone', opts: [
    { label: '신경 쓰지 않는다', bond: 0.06, who: '', line: `(${actorSubject} 휴대폰을 꾹 눌러 끄고, 다시 눈을 감는다)`, card: 'phone' },
    { label: '잠깐 멈춘다', comfort: 0.06, bond: -0.01, who: actor, line: '…엄마네요. 이따 걸게요. (웃음)' } ] },
  passerby: { cue: '(발소리가 가까워진다… 누군가 지나간다)', sfx: 'steps', opts: [
    { label: '살짝 떨어진다', comfort: 0.1, bond: 0.03, who: actor, line: '(작게 웃으며) …들켰을까요?', card: 'passerby' },
    { label: '못 들은 척 계속한다', comfort: -0.12, who: actor, line: '…잠, 잠깐만요. 사람 있어요.' } ] },
  fireworks: { cue: '(펑— 강 건너에서 불꽃이 터진다)', sfx: 'fireworks', opts: [
    { label: '함께 하늘을 본다', bond: 0.08, who: actor, line: '…예쁘다. 오늘, 평생 기억할 것 같아요.', card: 'fireworks' },
    { label: '키스를 이어 간다', bond: 0.05, who: '', line: '(불꽃 소리가 멀어지고, 그녀의 숨소리만 남는다)' } ] },
  umbrella: { cue: '(바람에 우산이 기울어 빗방울이 쏟아진다)', sfx: 'wind', opts: [
    { label: '우산을 고쳐 든다', comfort: 0.08, bond: 0.03, who: '', line: `(${actorSubject} 우산 손잡이 위로 손을 겹친다)` },
    { label: '그대로 비를 맞는다', bond: 0.08, comfort: -0.04, who: actor, line: '(웃음) …우리 둘 다 바보 같아요.', card: 'rain' } ] },
  thunder: { cue: '(우르릉— 천둥이 친다)', sfx: 'thunder', opts: [
    { label: '꼭 안아 준다', bond: 0.08, who: '', line: `(${actorSubject} 당신 품에 얼굴을 묻는다)`, card: 'thunder' },
    { label: '괜찮냐고 묻는다', comfort: 0.08, who: actor, line: '…네. 조금 놀랐어요.' } ] },
  snow: { cue: '(어깨 위로 하얀 것이 내려앉는다… 첫눈이다)', sfx: 'chime', opts: [
    { label: '같이 하늘을 본다', bond: 0.08, who: actor, line: '…첫눈 올 때 같이 있으면, 이루어진대요.', card: 'snow' },
    { label: '눈송이를 털어 준다', comfort: 0.08, who: actor, line: '(작게 웃는다) …간지러워요.' } ] },
  bell: { cue: '(멀리서 자정을 알리는 종소리가 울린다)', sfx: 'bell', opts: [
    { label: '소원을 빈다', bond: 0.07, who: actor, line: '…무슨 소원 빌었어요? 아, 말하지 마요.', card: 'bell' },
    { label: '그녀 이름을 부른다', bond: 0.05, comfort: 0.04, who: actor, line: '…네.' } ] },
};

export const CARDS: { id: string; title: string; desc: string }[] = [
  { id: 'han_kiss', title: '한강의 첫 키스', desc: '1장 · 키스 성공' },
  { id: 'rain_kiss', title: '우산 아래', desc: '2장 · 키스 성공' },
  { id: 'winter_kiss', title: '빛의 거리에서', desc: '3장 · 키스 성공' },
  { id: 'smile', title: '마주 보는 미소', desc: '키스 후 미소로 답하기' },
  { id: 'peek_ok', title: '같은 마음', desc: '그녀가 실눈 뜰 때 눈 감고 있기' },
  { id: 'peek_fail', title: '들켜 버린 눈', desc: '실눈 뜬 그녀와 눈이 마주침' },
  { id: 'tilt_ok', title: '완벽한 각도', desc: '고개 기울이기 4번 연속 성공' },
  { id: 'bump', title: '코끝 콩', desc: '같은 쪽으로 기울여 버렸다' },
  { id: 'tease', title: `${actor}의 장난`, desc: '빠져나간 그녀를 기다려 주기' },
  { id: 'phone', title: '꺼 버린 전화', desc: '1·3장 돌발 상황' },
  { id: 'passerby', title: '지나가던 사람', desc: '1·2장 돌발 상황' },
  { id: 'fireworks', title: '불꽃 아래', desc: '1장 돌발 상황' },
  { id: 'rain', title: '빗속의 키스', desc: '2장 돌발 상황' },
  { id: 'thunder', title: '천둥과 포옹', desc: '2장 돌발 상황' },
  { id: 'snow', title: '첫눈', desc: '3장 돌발 상황' },
  { id: 'bell', title: '종소리의 소원', desc: '3장 돌발 상황' },
  { id: 'rushed', title: '서두른 키스', desc: '키스 도중 그녀가 몸을 뗐다' },
  { id: 'push', title: '밀려난 밤', desc: '너무 서둘렀다' },
  { id: 'cold', title: '식어 버린 밤', desc: '망설이다 놓쳤다' },
];

const ls = {
  get(k: string) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem(k, v); return true; } catch { return false; } },
};
const albumKey = 'fk_album_seorin';
type CardRecord = { t: number; img: string };

// 이전 앨범은 기기에 그대로 두고, 획득 시각만 이어받는다.
export function readAlbum(current: string | null, legacy: string | null) {
  const data: Record<string, CardRecord> = {};
  for (const [raw, copyImages] of [[legacy, false], [current, true]] as const) {
    if (!raw) continue;
    try {
      const entries = JSON.parse(raw);
      for (const { id } of CARDS) {
        const card = entries?.[id];
        if (!Number.isFinite(card?.t)) continue;
        const img = copyImages && typeof card.img === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(card.img) ? card.img : '';
        data[id] = { t: card.t, img };
      }
    } catch { /* 손상된 저장 데이터 때문에 게임 시작이 막히지 않도록 한다. */ }
  }
  return data;
}
export const album = {
  data: readAlbum(ls.get(albumKey), ls.get('fk_album')),
  has(id: string) { return !!this.data[id]; },
  add(id: string, img: string) {
    this.data[id] = { t: this.data[id]?.t ?? Date.now(), img };
    if (!ls.set(albumKey, JSON.stringify(this.data))) { this.data[id].img = ''; ls.set(albumKey, JSON.stringify(this.data)); }
  },
  count() { return Object.keys(this.data).length; },
};
export const progress = {
  get unlocked() {
    const n = Number(ls.get('fk_ch'));
    return Number.isInteger(n) ? Math.max(1, Math.min(CHAPTERS.length, n)) : 1;
  },
  unlock(n: number) {
    if (!Number.isInteger(n) || n < 1 || n > CHAPTERS.length || n <= this.unlocked) return false;
    return ls.set('fk_ch', String(n));
  },
};
