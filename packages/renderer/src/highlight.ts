/**
 * Selektions-Hervorhebung: einfacher Highlight-Outline-Start ueber
 * THREE.BoxHelper um das gewaehlte Element. Ausreichend fuer Raycast-
 * Auswahl-Led; kann spaeter (z. B. Kanten/Shader-Outline) erweitert werden.
 */

import * as THREE from 'three';

export class SelectionHighlight {
  private readonly scene: THREE.Scene;
  private readonly color: number;
  private helper: THREE.BoxHelper | null = null;

  constructor(scene: THREE.Scene, color = 0x7c5cff) {
    this.scene = scene;
    this.color = color;
  }

  /** Hebt ein Element-Object3D hervor (null = abwaehlen). */
  set(object: THREE.Object3D | null): void {
    if (this.helper) {
      this.scene.remove(this.helper);
      this.helper.geometry.dispose();
      (this.helper.material as THREE.Material).dispose();
      this.helper = null;
    }
    if (!object) return;
    this.helper = new THREE.BoxHelper(object, this.color);
    this.scene.add(this.helper);
  }

  /** Nach Pose-Aenderungen aufrufen (Box folgt der Bewegung). */
  update(): void {
    this.helper?.update();
  }

  dispose(): void {
    this.set(null);
  }
}
