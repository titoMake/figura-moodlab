/**
 * Timeline-Geometrie des Editors — eine einzige Quelle fuer Zeit<->Pixel,
 * damit Markierungen, Playhead, Ticks und Scrubbing exakt dieselbe
 * Abbildung benutzen (Regression REV-016).
 *
 * REV-016-Ursache (real nachgewiesen, Chromium): die Zeitachse war breiter
 * als der dargestellte Zeitbereich (`min-width: 100%` + Breiten-Floor im
 * Code) waehrend das Scrub-Mapping auf `zoom` px/s basierte. Fuer kurze
 * Clips lag damit die gesamte rechte Haelfte der Achse ausserhalb des
 * Zeitbereichs — jeder Klick dorthin clippte den Playhead auf das Clip-Ende:
 * der erste Klick "bewegte" ihn noch (auf das Ende), alle weiteren Klicks
 * liessen ihn eingefroren. Die Massregel `effectiveTimelineScale` sorgt
 * dafuer, dass [0, Dauer] IMMER exakt die dargestellte Track-Breite fuellt
 * (Fit-to-Width bei kurzen Clips, Nutzer-Zoom bei langen).
 */

/** Breite des sticky Bone-Labels links von jeder Spur (CSS: flex 0 0 120px). */
export const TRACK_LABEL_W = 120;

/**
 * Effektive Pixels-per-Second-Skala: niemals kleiner als die Fit-Skala
 * `trackWidth / duration`, damit die Zeitspanne [0, duration] die
 * dargestellte Spur immer vollstaendig ausfuellt (kein toter Streifen,
 * in dem Scrub-Klicks auf das Clip-Ende clippten — REV-016).
 */
export function effectiveTimelineScale(zoom: number, duration: number, trackWidth: number): number {
  const safeZoom = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
  if (!Number.isFinite(duration) || duration <= 0) return safeZoom;
  if (!Number.isFinite(trackWidth) || trackWidth <= 0) return safeZoom;
  const fit = trackWidth / duration;
  return safeZoom < fit ? fit : safeZoom;
}

/** Pixel-Offset einer Zeit relativ zum Spur-Anfang (nach dem Bone-Label). */
export function timeToTrackX(time: number, scale: number): number {
  return time * scale;
}

/**
 * Umkehrabbildung: Pixel-Offset ab Spur-Anfang -> Zeit. Kein Clamping hier —
 * die Grenzen [0, Dauer] setzt bewusst die Session (`seek`), nicht die Geometrie.
 */
export function trackXToTime(x: number, scale: number): number {
  return x / scale;
}

/** Zeitspanne, die auf der Spur darstellbar ist: immer exakt `trackWidth` Pixel. */
export function renderedSpanPx(duration: number, scale: number): number {
  return Math.max(duration * scale, 0);
}
