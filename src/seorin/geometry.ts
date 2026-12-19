import regions from './regions.json';

function center(region: number[]) {
  const [, , , , x, y, width, height] = region;
  return { x: x + width / 2, y: y + height / 2 };
}

// The artwork already contains a head tilt. Level the eye line once around
// the neck joint. Preserve both irises and the original, asymmetric features.
const left = center(regions.IrisL), right = center(regions.IrisR);
export const bindAngle = Math.atan2(left.y - right.y, right.x - left.x);
export const neck = { x: 548, y: 531 };
export const lip = { x: 548, y: 490 };
export function toRest(x: number, y: number) {
  const c = Math.cos(bindAngle), s = Math.sin(bindAngle);
  return { x: neck.x + (x-neck.x)*c - (y-neck.y)*s, y: neck.y + (x-neck.x)*s + (y-neck.y)*c };
}

const eyes = toRest((left.x + right.x) / 2, (left.y + right.y) / 2);
export const portraitFace = { ...eyes, h: 400 };
