/**
 * Gefuehrter Animations-Assistent (Mission 2, Abschnitt 7).
 *
 * Anfaengerfuehrung in drei Schritten: (1) Generatortyp auswaehlen — genau die
 * elf prozeduralen Generatortypen des gemeinsamen Kerns; (2) Tempo, Staerke,
 * Dauer und betroffene Koerperteile konfigurieren, mit ECHTER Live-Pose
 * (ClipPosePanel/PosePreview ueber `evaluateAt` aus dem Kern jeder Vorschau-
 * Sekunde); (3) Clips erzeugen und in die vorhandene Editor-Session uebergeben
 * (`storeAssistantClip` + Route `/editor/<name>?clip=<uuid>`), wo er genau wie
 * eine handgemachte Animation weiterbearbeitet und exportiert werden kann.
 */
import { type ChangeEvent, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { randomUuid, type LoopMode } from '@moodlab/animation-core';
import type { BoneInfo } from '../lib/editorModel';
import { collectBones, documentFromClips, moodAnimationToClip, newClip } from '../lib/editorModel';
import { parseKeyframeNumber } from '../lib/numberInput';
import { MOOD_LIBRARY } from '../data/library';
import {
  ASSISTANT_GENERATORS,
  ASSISTANT_LIMITS,
  BODY_PART_GROUPS,
  buildAssistantClip,
  findGeneratorType,
  groupBones,
  storeAssistantClip,
  type AssistantConfig,
  type AssistantGeneratorId,
} from '../lib/assistantGen';
import { ClipPosePanel } from './PosePreview';
import { TextField } from './TextField';
import { Button } from './Button';

const STEP_NUMBERS = ['Schritt 1', 'Schritt 2', 'Schritt 3'] as const;

interface Step {
  id: number;
  title: string;
  teaser: string;
}

const STEPS: readonly Step[] = [
  { id: 0, title: 'Bewegungstyp waehlen', teaser: 'Elf fertige Bewegungs-Typen aus dem Animationskern.' },
  { id: 1, title: 'Anpassen', teaser: 'Tempo, Staerke, Dauer und Koerperteile — die Vorschau war live mit.' },
  { id: 2, title: 'Animation erzeugen', teaser: 'Ein Klick erzeugt eine echte Animation im Editor.' },
];

/** Bone-Universum aus den realen Modelldaten (Bones der Bibliotheks-Clips). */
function useBoneUniverse(): BoneInfo[] {
  return useMemo(() => {
    for (const entry of MOOD_LIBRARY) {
      try {
        const clip = moodAnimationToClip(entry.source);
        const bones = collectBones(documentFromClips([clip], entry.name));
        if (bones.length > 0) return bones;
      } catch {
        /* naechster Eintrag */
      }
    }
    return collectBones(
      documentFromClips([newClip({ name: 'Basis', length: 1, loop: 'once', uuid: randomUuid() })], 'assistent'),
    );
  }, []);
}

export function AnimatorAssistant() {
  const navigate = useNavigate();
  const bones = useBoneUniverse();
  const [step, setStep] = useState<number>(0);
  const [generatorId, setGeneratorId] = useState<AssistantGeneratorId>('bobbing');
  const [name, setName] = useState('Meine Animation');
  const [speed, setSpeed] = useState(1);
  const [amplitude, setAmplitude] = useState(0.5);
  const [duration, setDuration] = useState(2);
  const [loop, setLoop] = useState<LoopMode>('once');
  const [groupIds, setGroupIds] = useState<string[]>(['torso']);
  const [error, setError] = useState<string | null>(null);
  const [durationError, setDurationError] = useState<string | null>(null);
  const [previewTime, setPreviewTime] = useState(0);
  const [playing, setPlaying] = useState(false);

  const type = findGeneratorType(generatorId);
  const grouped = useMemo(() => groupBones(bones), [bones]);
  const selectedBones = useMemo(
    () =>
      bones.filter((bone) =>
        [...grouped.groups, grouped.rest].some(
          (g) => groupIds.includes(g.group.id) && g.bones.some((b) => b.uuid === bone.uuid),
        ),
      ),
    [bones, grouped, groupIds],
  );

  // Reale Vorschau: jeder Parameterwechsel baut einen echten Kern-Clip; dessen
  // Pose zur Laufzeit zeigt ClipPosePanel ueber evaluateAt des Kerns.
  const preview = useMemo(() => {
    if (selectedBones.length === 0) return null;
    const config: AssistantConfig = { generatorId, name: name.trim() === '' ? 'Vorschau' : name, speed, amplitude, duration, loop, boneUuids: selectedBones.map((b) => b.uuid) };
    return buildAssistantClip(config, bones);
  }, [generatorId, name, speed, amplitude, duration, loop, selectedBones, bones]);

  const previewClip = preview && preview.ok ? preview.clip : null;

  useEffect(() => {
    if (preview && !preview.ok) setError(preview.error);
    else setError((old) => (old?.startsWith('Fuer „') ? old : null));
  }, [preview]);

  function toggleGroup(id: string): void {
    setGroupIds((old) => (old.includes(id) ? old.filter((g) => g !== id) : [...old, id]));
    if (step === 1) setError(null);
  }

  function generateAndEdit(): void {
    const config: AssistantConfig = {
      generatorId,
      name: name.trim() === '' ? 'Meine Animation' : name.trim(),
      speed,
      amplitude,
      duration,
      loop,
      boneUuids: selectedBones.map((b) => b.uuid),
    };
    const result = buildAssistantClip(config, bones);
    if (!result.ok) {
      setError(result.error);
      setStep(1);
      return;
    }
    const id = storeAssistantClip(result.clip);
    // Uebergabe in die vorhandene Editor-Session: /editor?clip=<uuid> — der
    // Clip landet im selben Dokument wie handgemachte Animationen und laesst
    // sich dort weiterbearbeiten, speichern und exportieren.
    navigate(`/editor?model=demo&clip=${encodeURIComponent(id)}`);
  }

  return (
    <div className="ml-page ml-assistant">
      <div className="ml-assistant__intro">
        <p className="ml-kicker">Gefuehrter Assistent</p>
        <h1>Animation in drei Schritten</h1>
        <p className="ml-muted">
          Kein Vorwissen noetig: waehlen Sie eine fertige Bewegung, passen Sie Tempo, Staerke und Dauer an, sehen Sie
          das Ergebnis sofort in der Vorschau und erzeugen Sie daraus eine echte Animation im Editor.
        </p>
      </div>

      <ol className="ml-assistant__steps" aria-label="Assistent-Schritte">
        {STEPS.map((entry) => (
          <li key={entry.id} className={entry.id === step ? 'ml-assistant__step is-active' : 'ml-assistant__step'}>
            <button type="button" onClick={() => setStep(entry.id)} aria-current={entry.id === step}>
              <span className="ml-assistant__stepnum">{STEP_NUMBERS[entry.id]}</span>
              <span className="ml-assistant__steptitle">{entry.title}</span>
              <span className="ml-assistant__stepteaser">{entry.teaser}</span>
            </button>
          </li>
        ))}
      </ol>

      {step === 0 && (
        <fieldset className="ml-assistant__section">
          <legend>{STEPS[0]!.title}</legend>
          <div className="ml-assistant__types" role="radiogroup" aria-label="Bewegungstyp">
            {ASSISTANT_GENERATORS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                role="radio"
                aria-checked={entry.id === generatorId}
                className={entry.id === generatorId ? 'ml-assistant__type is-selected' : 'ml-assistant__type'}
                onClick={() => {
                  setGeneratorId(entry.id);
                  setStep(1);
                }}
              >
                <strong>{entry.label}</strong>
                <span className="ml-muted">{entry.description}</span>
                <span className="ml-muted">
                  Tempo: {entry.speedHint} · Staerke: {entry.amplitudeHint}
                </span>
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {step === 1 && (
        <div className="ml-assistant__section">
          <h2>Anpassen — {type?.label}</h2>
          <div className="ml-assistant__grid">
            <div>
              <h3>Zeit & Tempo</h3>
              <TextField
                label="Name"
                value={name}
                onChange={(e: ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
                hint='Unter diesem Namen erscheint die Animation spaeter im Editor.'
              />
              <label className="ml-field">
                <span className="ml-field__label">Tempo ({speed} pro s) — {type?.speedHint}</span>
                <input
                  type="range"
                  min={ASSISTANT_LIMITS.minSpeed}
                  max={ASSISTANT_LIMITS.maxSpeed}
                  step={0.1}
                  value={speed}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setSpeed(Number(e.target.value))}
                />
              </label>
              <label className="ml-field">
                <span className="ml-field__label">Staerke ({amplitude}) — {type?.amplitudeHint}</span>
                <input
                  type="range"
                  min={ASSISTANT_LIMITS.minAmplitude}
                  max={generatorId === 'blink' ? 1 : 5}
                  step={generatorId === 'blink' ? 0.05 : 0.1}
                  value={amplitude}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setAmplitude(Number(e.target.value))}
                />
              </label>
              <TextField
                label="Dauer (Sekunden)"
                type="number"
                value={String(duration)}
                error={durationError ?? undefined}
                hint={`Zwischen ${ASSISTANT_LIMITS.minDuration} und ${ASSISTANT_LIMITS.maxDuration} Sekunden.`}
                onChange={(e: ChangeEvent<HTMLInputElement>) => {
                  const parsed = parseKeyframeNumber(e.target.value, {
                    label: 'Dauer',
                    min: ASSISTANT_LIMITS.minDuration,
                    max: ASSISTANT_LIMITS.maxDuration,
                  });
                  if (parsed.ok) {
                    setDuration(parsed.value);
                    setDurationError(null);
                  } else {
                    setDurationError(parsed.error);
                  }
                }}
              />
              <label className="ml-field">
                <span className="ml-field__label">Schleife</span>
                <select value={loop} onChange={(e: ChangeEvent<HTMLSelectElement>) => setLoop(e.target.value as LoopMode)}>
                  <option value="once">Einmal</option>
                  <option value="loop">Endlos</option>
                  <option value="ping_pong">Vor- und zurueck</option>
                </select>
              </label>
            </div>
            <div>
              <h3>Koerperteile ({selectedBones.length} ausgewaehlt)</h3>
              <p className="ml-muted">Ganze Bereiche waehlen — die Bewegung betrifft alle ihre Bones.</p>
              <div className="ml-assistant__groups" role="group" aria-label="Koerperteile">
                {[...grouped.groups, grouped.rest].map(({ group, bones: groupBonesList }) =>
                  groupBonesList.length === 0 ? null : (
                    <button
                      key={group.id}
                      type="button"
                      aria-pressed={groupIds.includes(group.id)}
                      className={groupIds.includes(group.id) ? 'ml-chip is-selected' : 'ml-chip'}
                      onClick={() => toggleGroup(group.id)}
                    >
                      {group.label} ({groupBonesList.length})
                    </button>
                  ),
                )}
              </div>
              <p className="ml-muted">{BODY_PART_GROUPS.length} Bereiche aus den realen Modelldaten abgeleitet.</p>
              {error && <p className="ml-field__error" role="alert">{error}</p>}
              <div className="ml-assistant__actions">
                <Button variant="secondary" onClick={() => setStep(2)}>
                  Weiter: Animation erzeugen &rarr;
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="ml-assistant__section">
          <h2>{'Animation erzeugen'}</h2>
          <p className="ml-muted">
            {type?.label} · {name || 'Meine Animation'} · {duration}s · Tempo {speed} · Staerke {amplitude} ·{' '}
            {selectedBones.length} Bones::{' '}
          </p>
          {error && <p className="ml-field__error" role="alert">{error}</p>}
          <div className="ml-assistant__actions">
            <Button variant="ghost" onClick={() => setStep(1)}>&larr; Zur Anpassung</Button>
            <Button variant="primary" onClick={generateAndEdit}>Animation im Editor erzeugen</Button>
          </div>
        </div>
      )}

      <aside className="ml-assistant__preview" aria-label="Live-Vorschau">
        <h3>Live-Vorschau</h3>
        {previewClip === null ? (
          <p className="ml-muted">Waehlen Sie mindestens einen Koerperteil, um die Bewegung zu sehen.</p>
        ) : (
          <>
            <div className="ml-assistant__previewctl">
              <Button variant="ghost" size="sm" onClick={() => setPlaying((p) => !p)}>
                {playing ? 'Pause' : 'Abspielen'}
              </Button>
              <label className="ml-field">
                <span className="ml-field__label">Zeit — {previewTime.toFixed(2)} s</span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0.01, previewClip.length)}
                  step={0.01}
                  value={Math.min(previewTime, previewClip.length)}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => {
                    setPlaying(false);
                    setPreviewTime(Number(e.target.value));
                  }}
                />
              </label>
            </div>
            <ClipPosePanel clip={previewClip} time={Math.min(previewTime, previewClip.length)} />
            <PreviewPlayer
              playing={playing}
              length={Math.max(0.01, previewClip.length)}
              onTick={(t) => setPreviewTime(t)}
            />
          </>
        )}
        <p className="ml-muted">
          Die Vorschau berechnet jede Pose mit dem echten Animationskern (<code>evaluateAt</code>) — dieselbe
          Berechnung, die spaeter im Editor und beim Export laeuft.
        </p>
      </aside>
    </div>
  );
}

/**
 * Kleiner Wiedergabe-Treiber fuer die Live-Vorschau: setzt die Zeit in
 * Echtzeit hoch und ruft bei jedem Frame den Zustand ab, den ClipPosePanel
 * mit `evaluateAt` in echte Posen uebersetzt.
 */
function PreviewPlayer({
  playing,
  length,
  onTick,
}: {
  playing: boolean;
  length: number;
  onTick: (t: number) => void;
}) {
  useEffect(() => {
    if (!playing) return undefined;
    let raf = 0;
    let last = performance.now();
    const step = (now: number): void => {
      const dt = (now - last) / 1000;
      last = now;
      onTick(((now / 1000) % length));
      raf = requestAnimationFrame(step);
      void dt;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, length, onTick]);
  return null;
}

export default AnimatorAssistant;
