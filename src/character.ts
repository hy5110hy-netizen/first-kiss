import type { Container, Point } from 'pixi.js';
import { createSeorin } from './seorin/rig';

// No game state in the renderer. Parameters are Cubism IDs in both implementations.
export type Pose = Readonly<Record<string, number>>;
export interface Character {
  view: Container;
  // Same coordinates as view at rest, follows the head independently of the coat.
  faceFrame?: Container;
  face: { x: number; y: number; h: number };
  mouth: () => Point;
  apply: (pose: Pose, dt: number) => void;
}

export async function loadCharacter(): Promise<Character> {
  if (import.meta.env.VITE_SEORIN_LIVE2D === '1') {
    const { loadCubism } = await import('./live2d');
    return loadCubism('models/Seorin/Seorin.model3.json');
  }
  return createSeorin();
}
