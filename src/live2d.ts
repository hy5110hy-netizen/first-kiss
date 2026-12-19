import type { Cubism4InternalModel } from 'pixi-live2d-display/cubism4';
import * as PIXI from 'pixi.js';
import type { Character, Pose } from './character';

// Only included in an opt-in build with an exported Seorin Cubism 4 model.
export async function loadCubism(path: string): Promise<Character> {
  (window as any).PIXI = PIXI;
  const { Live2DModel } = await import('pixi-live2d-display/cubism4');
  Live2DModel.registerTicker(PIXI.Ticker);
  const model = await Live2DModel.from(path, { autoInteract: false });
  const internal = model.internalModel as Cubism4InternalModel;
  const head = internal.hitAreas.Head;
  if (!head) throw new Error('서린 모델에 Head 히트 영역이 필요합니다.');
  const bounds = internal.getDrawableBounds(head.index, new PIXI.Rectangle());
  if (!(bounds.height > 0)) throw new Error('Head 히트 영역의 높이를 확인하세요.');
  const face = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height * 0.52, h: bounds.height };
  internal.eyeBlink = undefined;
  // Override automatic breathing with the game signal during afterMotionUpdate.
  Object.assign(internal, { breath: undefined });
  let params: Pose = {};
  internal.on('afterMotionUpdate', () => {
    for (const id of Object.keys(params)) internal.coreModel.setParameterValueById(id, params[id]);
  });
  const lip = new PIXI.Point(face.x, face.y + face.h * 0.328);
  return { view: model, face, mouth: () => model.toGlobal(lip), apply(p) { params = p; } };
}
