// 서린 목소리 (TTS)
// iOS 앱: 기기의 한국어 여성 음성 중 최고 품질(프리미엄 > 향상됨 > 기본)을 네이티브로 사용
// 웹: 브라우저 speechSynthesis 의 한국어 음성
import { Capacitor, registerPlugin } from '@capacitor/core';

import { SpeechMotion } from './speechMotion';

const mouth = new SpeechMotion();
interface CharacterVoicePlugin {
  addListener(name: 'speech', cb: (event: { token: number; index: number }) => void): Promise<unknown>;
  speak(o: { text: string; token: number; rate?: number; pitch?: number; volume?: number }): Promise<void>;
  stop(): Promise<void>;
  info(): Promise<{ name: string; quality: string }>;
}
const Native = registerPlugin<CharacterVoicePlugin>('CharacterVoice');
const native = Capacitor.isNativePlatform();

let webVoice: SpeechSynthesisVoice | null = null;
function pickWebVoice() {
  if (native || typeof speechSynthesis === 'undefined') return;
  const ko = speechSynthesis.getVoices().filter(v => v.lang.toLowerCase().startsWith('ko'));
  const score = (v: SpeechSynthesisVoice) => (/yuna|유나|sora|female|여/i.test(v.name) ? 2 : 0) + (/premium|enhanced|natural|neural/i.test(v.name) ? 3 : 0);
  webVoice = ko.sort((a, b) => score(b) - score(a))[0] || null;
}
if (!native && typeof speechSynthesis !== 'undefined') { pickWebVoice(); speechSynthesis.onvoiceschanged = pickWebVoice; }

/** 자막을 읽을 문장으로: 괄호 지문·웃음 표시 제거, 말줄임은 쉼으로 */
export function speakable(text: string) {
  let t = text.replace(/\([^)]*\)/g, ' ').replace(/[~♥♡💗]/g, '');
  t = t.replace(/…+|\.{2,}/g, ', ').replace(/\s+/g, ' ').replace(/^[\s,.!?]+/, '').trim();
  t = t.replace(/,\s*([.!?])/g, '$1').replace(/,\s*$/, '');
  return /[가-힣A-Za-z0-9]/.test(t) ? t : '';
}

export const voice = {
  enabled: (() => { try { return localStorage.getItem('fk_voice') !== '0'; } catch { return true; } })(),
  muted: false,
  quality: '',
  setEnabled(on: boolean) { this.enabled = on; try { localStorage.setItem('fk_voice', on ? '1' : '0'); } catch { /* 무시 */ } if (!on) this.stop(); },
  mouthOpen() { return mouth.sample(performance.now()); },
  async init() {
    if (!native) return;
    try {
      await Native.addListener('speech', ({ token, index }) => {
        if (index < 0) mouth.finish(token);
        else mouth.mark(token, index, performance.now());
      });
      this.quality = (await Native.info()).quality;
    } catch { /* 음성 기능이 없는 빌드에서는 자막을 유지 */ }
  },
  /** soft: 속삭이듯 (가까울 때·키스 중) */
  speak(text: string, soft = false) {
    if (!this.enabled || this.muted) return;
    const t = speakable(text);
    if (!t) { this.stop(); return; }
    const token = mouth.prepare(t, soft);
    const rate = soft ? 0.42 : 0.46, pitch = soft ? 0.97 : 1.01, volume = soft ? 0.8 : 0.95;
    if (native) { Native.speak({ text: t, token, rate, pitch, volume }).catch(() => mouth.finish(token)); return; }
    if (typeof speechSynthesis === 'undefined') return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(t);
    u.lang = 'ko-KR'; if (webVoice) u.voice = webVoice;
    u.rate = soft ? 0.88 : 0.95; u.pitch = pitch; u.volume = volume;
    u.onstart = () => mouth.mark(token, 0, performance.now());
    u.onboundary = e => mouth.mark(token, e.charIndex, performance.now());
    u.onend = u.onerror = () => mouth.finish(token);
    speechSynthesis.speak(u);
  },
  stop() {
    mouth.finish();
    if (native) { Native.stop().catch(() => { /* 무시 */ }); return; }
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  },
};
