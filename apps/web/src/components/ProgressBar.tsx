import { assertNonEmptyString, assertRange } from '../lib/guards';

export interface ProgressBarProps {
  /** Determinierter Fortschritt in Prozent (0–100). */
  value?: number;
  /** Unbestimmter Ablauf — setzt `value` ausser Kraft. */
  indeterminate?: boolean;
  label?: string;
  valueText?: string;
  tone?: 'accent' | 'neutral';
  size?: 'sm' | 'md';
}

/**
 * ProgressBar-abgesicherte Komponente: jeder Mount validiert seinen Vertrag
 * (entweder ein Bereichs-korrekter `value` oder explizit `indeterminate`).
 */
export function ProgressBar({ value, indeterminate = false, label, valueText, tone = 'accent', size = 'md' }: ProgressBarProps) {
  if (indeterminate !== undefined && typeof indeterminate !== 'boolean') {
    throw new Error('[MoodLab guard] ProgressBar indeterminate muss boolean sein');
  }
  if (value === undefined && !indeterminate) {
    throw new Error('[MoodLab guard] ProgressBar benötigt entweder value (0–100) oder indeterminate: true');
  }
  if (value !== undefined) assertRange('ProgressBar value', value, 0, 100);
  if (label !== undefined) assertNonEmptyString('ProgressBar label', label);
  if (tone !== 'accent' && tone !== 'neutral') {
    throw new Error(`[MoodLab guard] ProgressBar tone ungültig: ${String(tone)}`);
  }

  const clamped = value === undefined ? 0 : Math.min(100, Math.max(0, value));
  const text = valueText ?? (value === undefined ? undefined : `${Math.round(clamped)} %`);
  const classes = [
    'ml-progress',
    tone === 'neutral' ? 'ml-progress--neutral' : '',
    size === 'sm' ? 'ml-progress--sm' : '',
    indeterminate ? 'ml-progress--indeterminate' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={classes}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={indeterminate ? undefined : Math.round(clamped)}
      aria-valuetext={text}
      aria-label={label ?? 'Fortschritt'}
    >
      {label || text ? (
        <div className="ml-progress__head">
          <span>{label}</span>
          {text ? <span className="ml-progress__value">{text}</span> : null}
        </div>
      ) : null}
      <div className="ml-progress__track">
        <div className="ml-progress__bar" style={indeterminate ? undefined : { width: `${clamped}%` }} />
      </div>
    </div>
  );
}
