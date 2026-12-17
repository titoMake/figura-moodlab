/**
 * Editor-Route: oeffnet den echten Animations-Editor (BLOCKER 03) auf den
 * realen Mood-Daten aus `source-model.json` (21 Animationen).
 *
 *  - `/editor` — Gesamtdokument, erste Animation aktiv
 *  - `/editor/:animationName` — Gesamtdokument, genannte Animation aktiv
 *  - `?project=…` — setzt nur den angezeigten Projekttitel (Speicherstand
 *    aus dem Projekt-Store)
 */
import { useMemo } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { AnimationEditor } from '../components/AnimationEditor';
import { ButtonLink } from '../components/Button';
import { Icon } from '../components/Icon';
import { MOOD_LIBRARY, findMoodEntry } from '../data/library';
import { peekAssistantClip } from '../lib/assistantGen';
import { collectBones, documentFromClips, moodAnimationToClip } from '../lib/editorModel';
import { listProjects } from '../lib/projectStore';

export function EditorPage() {
  const { animationName } = useParams<{ animationName?: string }>();
  const [searchParams] = useSearchParams();
  const projectId = searchParams.get('project');
  const project = projectId ? listProjects().find((p) => p.id === projectId) : undefined;
  // Assistenten-Uebergabe (Mission 2, Abschnitt 7): ?clip=<uuid> haengt den
  // im Assistenten erzeugten Kern-Clip an das Dokument an und macht ihn aktiv.
  const assistantClipId = searchParams.get('clip');
  const assistantClip = assistantClipId ? peekAssistantClip(assistantClipId) : null;

  const { document, bones, activeClipId } = useMemo(() => {
    const clips = MOOD_LIBRARY.map((entry) => moodAnimationToClip(entry.source));
    if (assistantClip) clips.push(assistantClip);
    const doc = documentFromClips(clips, project?.name ?? 'moodlab-editor');
    const entry = animationName ? findMoodEntry(animationName) : undefined;
    return {
      document: doc,
      bones: collectBones(doc),
      activeClipId: assistantClip ? assistantClip.uuid : entry ? entry.source.uuid : clips[0]?.uuid,
    };
  }, [animationName, project?.name, assistantClip]);

  const entry = animationName ? findMoodEntry(animationName) : undefined;

  if (animationName && !entry) {
    return (
      <div className="ml-page">
        <div className="ml-empty">
          <Icon name="alert" size={20} />
          <strong>Unbekannte Animation „{animationName}“</strong>
          <span>Der Katalog kennt nur die 21 Mood-Einträge aus source-model.json.</span>
          <ButtonLink to="/editor" variant="secondary" size="sm">
            Zum Editor
          </ButtonLink>
        </div>
      </div>
    );
  }

  return (
    <AnimationEditor
      document={document}
      bones={bones}
      activeClipId={activeClipId}
      title={project ? project.name : 'MoodLab Studio'}
      subtitle={entry ? `${entry.categoryLabel} · ${entry.variantLabel}` : 'alle 21 Mood-Animationen'}
    />
  );
}
