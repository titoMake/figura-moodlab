/**
 * Modell-Hierarchie: Baum der Bones (Knochen) aus dem geparsten Modell.
 *
 * Reine Darstellung + Auswahl: Klick waehlt einen Bone (und damit das
 * Transform-Gizmo im Viewport). Kein eigener State, keine Animation-Logik.
 * Nutzt `buildViewportBones` aus lib/demoModel (dieselbe Quelle wie der Viewport).
 */
import { useMemo } from 'react';
import type { ParsedBbmodel } from '@moodlab/figura-format';
import { buildViewportBones, type ViewportBone } from '../lib/demoModel';

interface ModelHierarchyProps {
  parsed: ParsedBbmodel;
  selectedBoneUuid: string | null;
  onSelectBone: (boneUuid: string | null) => void;
}

export function ModelHierarchy({ parsed, selectedBoneUuid, onSelectBone }: ModelHierarchyProps) {
  const bones = useMemo<ViewportBone[]>(() => buildViewportBones(parsed.model), [parsed]);
  const elementCount = parsed.model.elements.length;

  return (
    <section className="ml-card ml-hierarchy" data-test="hierarchy">
      <h3 className="ml-card__title ml-hierarchy__title">Modell-Hierarchie</h3>
      <p className="ml-hierarchy__meta" data-test="hierarchy-meta">
        {bones.length} Bones &middot; {elementCount} Elemente
      </p>
      <ul className="ml-hierarchy__list">
        {bones.map((bone) => {
          const selected = bone.uuid === selectedBoneUuid;
          return (
            <li key={bone.uuid}>
              <button
                type="button"
                className={`ml-hierarchy__item${selected ? ' is-selected' : ''}`}
                style={{ paddingLeft: `${8 + bone.depth * 14}px` }}
                data-test="hierarchy-bone"
                data-bone={bone.uuid}
                aria-current={selected ? 'true' : undefined}
                onClick={() => onSelectBone(bone.uuid)}
              >
                <span className="ml-hierarchy__dot" aria-hidden />
                {bone.name}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
