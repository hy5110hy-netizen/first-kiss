// 방의 평균 색으로 캐릭터에게 줄 빛을 정한다. 화면을 가로 3칸, 세로 4칸으로 나눈 RGB 36개를 받는다.
export type RGB = [number, number, number];
export interface Light { left: RGB; right: RGB; black: number; sat: number; grain: number }

export const neutral = (): Light => ({ left: [1, 1, 1], right: [1, 1, 1], black: 0, sat: 1, grain: 0 });

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const luma = (c: RGB) => c[0] * .299 + c[1] * .587 + c[2] * .114;

function mean(grid: number[], cells: number[]): RGB {
  const out: RGB = [0, 0, 0];
  for (const c of cells) for (let k = 0; k < 3; k++) out[k] += grid[c * 3 + k] / cells.length;
  return out;
}

export function roomLight(grid: number[]): Light {
  if (grid.length !== 36 || !grid.every(Number.isFinite)) return neutral();
  // 맨 아래 줄은 대개 테이블 면이라 뺀다.
  const all = mean(grid, [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  const y = Math.max(.02, luma(all));
  const level = clamp(.38 + 1.12 * y, .46, 1.04);
  const side = (cells: number[]): RGB => {
    const c = mean(grid, cells), cy = Math.max(.02, luma(c));
    const amount = level * clamp(Math.pow(cy / y, .5), .8, 1.18);
    // 색은 절반쯤만 따라간다. 전부 따라가면 피부색이 무너진다.
    return c.map(v => amount * clamp(1 + (v / cy - 1) * .5, .72, 1.3)) as RGB;
  };
  const dark = clamp((.42 - y) / .3, 0, 1);
  return { left: side([0, 3, 6]), right: side([2, 5, 8]), black: .02 + dark * .025, sat: 1 - .06 - dark * .16, grain: .012 + dark * .035 };
}

export function easeLight(now: Light, to: Light, k: number) {
  for (let i = 0; i < 3; i++) { now.left[i] += (to.left[i] - now.left[i]) * k; now.right[i] += (to.right[i] - now.right[i]) * k; }
  now.black += (to.black - now.black) * k;
  now.sat += (to.sat - now.sat) * k;
  now.grain += (to.grain - now.grain) * k;
}

/** 캐릭터에 방의 빛을 입히고, 테이블 끝 선 아래를 가린다. */
export const fragment = `
precision mediump float;
varying vec2 vTextureCoord;
uniform sampler2D uSampler;
uniform highp vec4 inputSize;
uniform highp vec4 outputFrame;
uniform vec3 uLeft;
uniform vec3 uRight;
uniform vec4 uBody;    // 얼굴 중심 x, 몸 반폭, 검은색 띄우기, 채도
uniform highp vec4 uEdge;    // 테이블 끝 선의 두 점 (화면 px)
uniform vec4 uMisc;    // 전체 투명도, 노이즈, 시간, 1m의 px
uniform float uFree;   // 1: 테이블 없이 앉힘. 자르는 대신 허리 아래를 서서히 흐린다
float noise(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uMisc.z) * 43758.5453) - .5; }
void main(void){
  vec4 c = texture2D(uSampler, vTextureCoord);
  if (c.a < .003) discard;
  highp vec2 p = vTextureCoord * inputSize.xy + outputFrame.xy;
  highp vec2 d = uEdge.zw - uEdge.xy;
  highp float above = -(d.x * (p.y - uEdge.y) - d.y * (p.x - uEdge.x)) / max(length(d), .001);
  vec3 rgb = c.rgb / c.a;
  float t = smoothstep(-1., 1., (p.x - uBody.x) / uBody.y);
  rgb *= mix(uLeft, uRight, t);
  rgb = mix(vec3(dot(rgb, vec3(.299, .587, .114))), rgb, uBody.w);
  rgb *= mix(mix(.7, 1., uFree), 1., smoothstep(0., uMisc.w * .12, above));
  rgb = uBody.z + rgb * (1. - uBody.z);
  rgb += noise(floor(p)) * uMisc.y;
  float a = c.a * uMisc.x * mix(smoothstep(-.8, .8, above), smoothstep(0., uMisc.w * .2, above), uFree);
  gl_FragColor = vec4(clamp(rgb, 0., 1.) * a, a);
}`;
