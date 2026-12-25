import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * AssetRegistry gives Pawshift a zero-bottleneck procedural-first pipeline
 * while supporting drop-in `.glb` model overrides by logical key (e.g. "cat:pip").
 */
export class AssetRegistry {
  private readonly glbOverrides = new Map<string, string>();
  private readonly glbCache = new Map<string, THREE.Object3D>();
  private readonly loader = new GLTFLoader();

  registerGlbOverride(assetKey: string, url: string): void {
    this.glbOverrides.set(assetKey, url);
  }

  hasOverride(assetKey: string): boolean {
    return this.glbOverrides.has(assetKey);
  }

  /**
   * Returns a procedural fallback synchronously and optionally swaps in
   * a loaded `.glb` clone if an override URL was registered for `assetKey`.
   */
  resolveOrProcedural(
    assetKey: string,
    buildProcedural: () => THREE.Group,
    onUpgrade?: (replacement: THREE.Object3D) => void
  ): THREE.Group {
    const fallback = buildProcedural();
    const overrideUrl = this.glbOverrides.get(assetKey);
    if (!overrideUrl) return fallback;

    const cached = this.glbCache.get(assetKey);
    if (cached && onUpgrade) {
      onUpgrade(cached.clone(true));
      return fallback;
    }

    this.loader.load(
      overrideUrl,
      (gltf) => {
        this.glbCache.set(assetKey, gltf.scene);
        if (onUpgrade) onUpgrade(gltf.scene.clone(true));
      },
      undefined,
      () => {
        // Silently keep procedural asset if override fails
      }
    );

    return fallback;
  }
}

export const assetRegistry = new AssetRegistry();
