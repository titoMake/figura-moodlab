/**
 * Timeline-Geometrie (Regression REV-016): die darstellbare Spur muss die
 * gesamte Clip-Dauer abdecken — sonst clippt jeder Scrub-Klick rechts des
 * dargestellten Zeitbereichs auf das Clip-Ende und der Playhead "friert ein".
 */
import { describe, expect, it } from 'vitest';
import {
  effectiveTimelineScale,
  renderedSpanPx,
  timeToTrackX,
  trackXToTime,
} from './timelineGeometry';

describe('timelineGeometry (REV-016)', () => {
  it('Fit-to-Width: kurze Clips fuellen die ganze Spurbreite (kein toter Streifen)', () => {
    // Reproduktion des Originalszenarios (REV-016): Clip = 1,04167 s,
    // Zoom 120 px/s haette nur ~125 px genutzt, die Spur war ~676 px breit.
    const duration = 1.04167;
    const scale = effectiveTimelineScale(120, duration, 676);
    expect(renderedSpanPx(duration, scale)).toBeCloseTo(676, 4);
  });

  it('das Mapping bleibt konsistent: x=Spurbreite entspricht exakt dem Clip-Ende', () => {
    const duration = 1.04167;
    const scale = effectiveTimelineScale(120, duration, 676);
    const t = trackXToTime(676, scale);
    expect(t).toBeCloseTo(duration, 6);
    expect(timeToTrackX(trackXToTime(333, scale), scale)).toBeCloseTo(333, 6);
  });

  it('Roundtrip fuer alle Positionen der Spur liefert monton steigende Zeiten', () => {
    const duration = 2.5;
    const scale = effectiveTimelineScale(80, duration, 500);
    let last = -Infinity;
    for (let x = 0; x <= 500; x += 25) {
      const t = trackXToTime(x, scale);
      expect(t).toBeGreaterThan(last);
      expect(timeToTrackX(t, scale)).toBeCloseTo(x, 6);
      last = t;
    }
  });

  it('lange Clips behalten den Nutzer-Zoom (Fit darf nie verkleinern)', () => {
    const scale = effectiveTimelineScale(240, 20, 676);
    expect(scale).toBe(240);
    // 20 s bei 240 px/s = 4800 px > 676 px: scrollbar, wie gehabt.
    expect(renderedSpanPx(20, scale)).toBe(4800);
  });

  it('die dargestellte Spanne ueberdeckt IMMER die Spurbreite (Eigenschaft)', () => {
    for (const duration of [0.2, 1.04167, 4, 12.5]) {
      for (const zoom of [24, 60, 120, 600]) {
        for (const trackWidth of [200, 676, 1500]) {
          const scale = effectiveTimelineScale(zoom, duration, trackWidth);
          expect(renderedSpanPx(duration, scale)).toBeGreaterThanOrEqual(trackWidth - 1e-9);
        }
      }
    }
  });

  it('haelt bei kaputten Eingaben stand (kein NaN/0-Scale)', () => {
    // zoom=0: die Fit-Skala uebernimmt — die Spur bleibt voll ausgenutzt
    expect(effectiveTimelineScale(0, 1, 100)).toBeCloseTo(100, 9);
    expect(effectiveTimelineScale(120, 0, 100)).toBe(120);
    expect(effectiveTimelineScale(120, 1, 0)).toBe(120);
    expect(Number.isFinite(trackXToTime(50, effectiveTimelineScale(120, 1, 100)))).toBe(true);
    expect(effectiveTimelineScale(120, 1, 100)).toBeGreaterThan(0);
  });
});
