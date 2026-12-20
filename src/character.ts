import type { Container, Point } from 'pixi.js';
import { portrait } from './portrait';

export type Pose = Readonly<Record<string, number>>;
export interface Character {
  view: Container;
  faceFrame?: Container;
  face: { x: number; y: number; h: number };
  mouth: () => Point;
  apply: (pose: Pose, dt: number) => void;
}

export async function loadCharacter(): Promise<Character> {
  if (import.meta.env.VITE_SEORIN_LIVE2D === '0') {
    const { createSeorin } = await import('./seorin/rig');
    return createSeorin();
  }
  const { loadCubism } = await import('./live2d');
  return loadCubism(portrait);
}
