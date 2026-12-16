/**
 * Textur-Materialien (verifizierter Look des Standalone-Viewers):
 * MeshBasicMaterial + NearestFilter (Pixel-Look) + SRGB-Farbraum,
 * transparent mit alphaTest, doppelseitig.
 */

import * as THREE from 'three';
import type { TextureInfo } from '@moodlab/figura-format';
import type { ElementKind } from './types.js';

export interface TextureMaterialCache {
  resolve: (textureIndex: number | null, kind: ElementKind) => THREE.Material;
  /** Laedt die Textur eines TextureInfo (data:-URL oder Pfad). */
  loadTexture: (texture: TextureInfo) => THREE.Texture;
  dispose: () => void;
}

export interface TextureMaterialOptions {
  /** Loader-Injektion fuer Tests/Sonderfaelle; Default THREE.TextureLoader. */
  loader?: THREE.TextureLoader;
  /** Farbe fuer Elemente ohne Textur-Index (Default 0x8899aa). */
  fallbackColor?: number;
}

export function createTextureMaterialCache(
  textures: readonly TextureInfo[],
  options: TextureMaterialOptions = {},
): TextureMaterialCache {
  const loader = options.loader ?? new THREE.TextureLoader();
  const textureCache = new Map<number, THREE.Texture>();
  const materialCache = new Map<number, THREE.Material>();
  let fallback: THREE.Material | null = null;

  const loadTexture = (texture: TextureInfo): THREE.Texture => {
    const tex = loader.load(texture.source);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    if ('colorSpace' in tex && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  const resolve = (textureIndex: number | null, _kind: ElementKind): THREE.Material => {
    if (textureIndex === null || !textures[textureIndex]) {
      if (!fallback) {
        fallback = new THREE.MeshBasicMaterial({ color: options.fallbackColor ?? 0x8899aa });
      }
      return fallback;
    }
    const cached = materialCache.get(textureIndex);
    if (cached) return cached;
    let tex = textureCache.get(textureIndex);
    if (!tex) {
      tex = loadTexture(textures[textureIndex]);
      textureCache.set(textureIndex, tex);
    }
    const material = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.02,
      side: THREE.DoubleSide,
    });
    materialCache.set(textureIndex, material);
    return material;
  };

  return {
    resolve,
    loadTexture,
    dispose(): void {
      for (const material of materialCache.values()) material.dispose();
      for (const tex of textureCache.values()) tex.dispose();
      fallback?.dispose();
    },
  };
}
