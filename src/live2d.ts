import type { Cubism4InternalModel } from 'pixi-live2d-display/cubism4';
import * as PIXI from 'pixi.js';
import type { Character, Pose } from './character';

// The game's blush parameter has a different ID in the Cubism model.
const ALIAS: Readonly<Record<string, string>> = { ParamTere: 'ParamCheek' };
// Same face scale as the code rig: h is 400 px for an eye distance of 158 px.
const FACE_PER_EYE = 400 / 158;

// Only included in an opt-in build with an exported Seorin Cubism 4 model.
export async function loadCubism(path: string): Promise<Character> {
  (window as any).PIXI = PIXI;
  const { Live2DModel } = await import('pixi-live2d-display/cubism4');
  Live2DModel.registerTicker(PIXI.Ticker);
  const model = await Live2DModel.from(path, { autoInteract: false });
  const internal = model.internalModel as Cubism4InternalModel;
  const head = internal.hitAreas.Head;
  if (!head) throw new Error('서린 모델에 Head 히트 영역이 필요합니다.');
  internal.coreModel.update();
  const ids = internal.getDrawableIDs();
  const bounds = (id: string | number) => {
    const index = typeof id === 'number' ? id : ids.indexOf(id);
    return index < 0 ? undefined : internal.getDrawableBounds(index, new PIXI.Rectangle());
  };
  type Box = { x: number; y: number; width: number; height: number };
  const centre = (r: Box) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
  const hb = bounds(head.index)!;
  if (!(hb.height > 0)) throw new Error('Head 히트 영역의 높이를 확인하세요.');
  // Prefer the eye-white and lip meshes. Fall back to proportions of the Head area.
  // The whites leave out the lashes, so both eyes measure the same.
  const eyeL = bounds('WhiteL') ?? bounds('EyeL'), eyeR = bounds('WhiteR') ?? bounds('EyeR');
  const upper = bounds('UpperLip'), lower = bounds('LowerLip');
  let face = { x: hb.x + hb.width / 2, y: hb.y + hb.height * 0.52, h: hb.height };
  let lip = new PIXI.Point(face.x, face.y + face.h * 0.328);
  if (eyeL && eyeR) {
    const a = centre(eyeL), b = centre(eyeR);
    face = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, h: Math.hypot(b.x - a.x, b.y - a.y) * FACE_PER_EYE };
  }
  if (upper && lower) {
    const x0 = Math.min(upper.x, lower.x), x1 = Math.max(upper.x + upper.width, lower.x + lower.width);
    const y0 = Math.min(upper.y, lower.y), y1 = Math.max(upper.y + upper.height, lower.y + lower.height);
    lip = new PIXI.Point((x0 + x1) / 2, (y0 + y1) / 2);
  }
  internal.eyeBlink = undefined;
  // Override automatic breathing with the game signal during afterMotionUpdate.
  Object.assign(internal, { breath: undefined });
  let params: Pose = {};
  internal.on('afterMotionUpdate', () => {
    for (const id of Object.keys(params)) internal.coreModel.setParameterValueById(ALIAS[id] ?? id, params[id]);
  });
  return { view: model, face, mouth: () => model.toGlobal(lip), apply(p) { params = p; } };
}
