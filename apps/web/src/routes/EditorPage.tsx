/**
 * Editor-Route: oeffnet den echten Animations-Editor (BLOCKER 03).
 *
 * Persistenz (Mission 3, Abschnitt A): wird mit `?project=<id>` geoeffnet,
 * wird das GESAMTE Projekt (Modell-Rohdaten inkl. Texturen + Animationen)
 * aus dem echten IndexedDB-basierten `ProjectStore` geladen und restauriert.
 * Bearbeitungen werden automatisch zurueck in den Store geschrieben
 * (Debounce-Autosave), sodass ein echtes Session-Reload den neuesten Stand
 * wiederherstellt.
 *
 * Szenario D (Datenkonsistenz): die Animationen des Editors bilden jetzt die
 * DOKUMENT-Animationen ab (via `buildEditorProjectClips`) und nicht mehr
 * ausschliesslich die 21 statischen Bibliotheks-Clips. Dadurch stimmen die
 * Zaehler aus Projektdatei (z. B. 22) und Editor-Anzeige ueberein.
 *
 * Ohne `?project=` zeigt der Editor weiterhin die geteilte Mood-Bibliothek.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { AnimationEditor } from '../components/AnimationEditor';
import { ButtonLink } from '../components/Button';
import { Icon } from '../components/Icon';
import { MOOD_LIBRARY, findMoodEntry } from '../data/library';
import { peekAssistantClip } from '../lib/assistantGen';
import { collectBones, documentFromClips, moodAnimationToClip } from '../lib/editorModel';
import type { AnimationDocument, AnimationClip } from '@moodlab/animation-core';
import { parseBbmodel } from '@moodlab/figura-format';
import {
  buildEditorProjectClips,
  getProjectPersistence,
  mergeProjectFromClips,
  type OpenedProject,
} from '../lib/projectPersistence';

export function EditorPage() {
  const { animationName } = useParams<{ animationName?: string }>();
  const [searchParams] = useSearchParams();
  const projectId = searchParams.get('project');

  // Assistenten-Uebergabe (Mission 2, Abschnitt 7): ?clip=<uuid> haengt den
  // im Assistenten erzeugten Kern-Clip an das Dokument an und macht ihn aktiv.
  const assistantClipId = searchParams.get('clip');
  const assistantClip = assistantClipId ? peekAssistantClip(assistantClipId) : null;

  // Echtes Projekt aus dem IndexedDB-Store laden (Task A + Szenario D).
  const [opened, setOpened] = useState<OpenedProject | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(projectId));
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!projectId) {
      setOpened(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    getProjectPersistence()
      .open(projectId)
      .then((project) => {
        if (cancelled) return;
        setOpened(project);
        setLoading(false);
        if (!project) setLoadError(`Projekt „${projectId}“ wurde nicht gefunden.`);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoading(false);
        setLoadError(err instanceof Error ? err.message : 'Projekt konnte nicht geladen werden.');
      });
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const parsedModel = useMemo(() => {
    const raw = opened?.document.modelRef?.raw;
    if (!raw || typeof raw !== 'object' || !('elements' in raw) || !('outliner' in raw)) return null;
    return parseBbmodel(raw);
  }, [opened]);

  const { document, bones, activeClipId } = useMemo(() => {
    // Szenario-D-Reparatur: Editor-Clips = Projekt-Animationen (nicht 21 statische).
    const projectClips: AnimationClip[] | null = opened ? buildEditorProjectClips(opened.document) : null;
    const clips: AnimationClip[] = projectClips ?? MOOD_LIBRARY.map((entry) => moodAnimationToClip(entry.source));
    if (assistantClip) clips.push(assistantClip);
    const doc: AnimationDocument = documentFromClips(clips, opened?.name ?? 'moodlab-editor');
    const entry = animationName ? findMoodEntry(animationName) : undefined;
    const active =
      assistantClip?.uuid ??
      (animationName
        ? (clips.find((c) => c.name.toLowerCase() === animationName.toLowerCase())?.uuid ??
          entry?.source.uuid ??
          clips[0]?.uuid)
        : clips[0]?.uuid);
    return { document: doc, bones: collectBones(doc, parsedModel?.model.bones ?? []), activeClipId: active };
  }, [opened, animationName, assistantClip, parsedModel]);

  // Debounce-Autosave: Aenderungen im Editor zurueck in den echten Store.
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
  }, []);
  const onDocumentChange = useCallback(
    (liveDoc: AnimationDocument) => {
      const base = opened;
      if (!base) return; // nur echte Projekte werden gespeichert
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        void (async () => {
          try {
            const merged = mergeProjectFromClips(base.document, liveDoc.clips);
            await getProjectPersistence().saveDocument(merged, {
              id: base.id,
              source: base.source,
              ...(base.fileName ? { fileName: base.fileName } : {}),
            });
          } catch {
            // Autosave darf die UI nicht stoeren; Speichern bleibt per Export moeglich.
          }
        })();
      }, 600);
    },
    [opened],
  );

  if (loading) {
    return (
      <div className="ml-page">
        <div className="ml-empty">
          <Icon name="loop" size={20} />
          <strong>Projekt wird geladen …</strong>
          <span>Das gespeicherte Projekt wird aus dem lokalen Speicher wiederhergestellt.</span>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="ml-page">
        <div className="ml-empty">
          <Icon name="alert" size={20} />
          <strong>{loadError}</strong>
          <ButtonLink to="/" variant="secondary" size="sm">
            Zur Startseite
          </ButtonLink>
        </div>
      </div>
    );
  }

  // Unbekannte per ?animationName angeforderte Animation (nur wenn kein Projekt).
  const namedEntry = animationName && !opened ? findMoodEntry(animationName) : undefined;
  const namedInProject =
    opened && animationName
      ? opened.document.animations.some((a) => a.name.toLowerCase() === animationName.toLowerCase())
      : true;
  if (animationName && !opened && !namedEntry) {
    return (
      <div className="ml-page">
        <div className="ml-empty">
          <Icon name="alert" size={20} />
          <strong>Unbekannte Animation „{animationName}“</strong>
          <span>Der Katalog kennt nur die Mood-Einträge aus der eigenen Demo-Bibliothek (mood-animations.json).</span>
          <ButtonLink to="/editor" variant="secondary" size="sm">
            Zum Editor
          </ButtonLink>
        </div>
      </div>
    );
  }
  if (animationName && opened && !namedInProject) {
    return (
      <div className="ml-page">
        <div className="ml-empty">
          <Icon name="alert" size={20} />
          <strong>Unbekannte Animation „{animationName}“</strong>
          <span>Dieses Projekt enthält keine Animation mit diesem Namen.</span>
          <ButtonLink to={`/editor?project=${projectId}`} variant="secondary" size="sm">
            Zum Editor
          </ButtonLink>
        </div>
      </div>
    );
  }

  const entry = animationName && !opened ? findMoodEntry(animationName) : undefined;
  const projectName = opened?.name ?? 'MoodLab Studio';
  const count = document.clips.length;
  const subtitle = opened
    ? `${count} Animation${count === 1 ? '' : 'en'} im Projekt${opened.fileName ? ` · ${opened.fileName}` : ''}`
    : entry
      ? `${entry.categoryLabel} · ${entry.variantLabel}`
      : `alle ${count} Mood-Animationen`;

  return (
    <AnimationEditor
      key={projectId ?? animationName ?? assistantClipId ?? 'demo'}
      document={document}
      {...(parsedModel ? { model: parsedModel } : {})}
      bones={bones}
      activeClipId={activeClipId}
      title={projectName}
      subtitle={subtitle}
      onDocumentChange={onDocumentChange}
    />
  );
}
