import type { ReactNode } from 'react';
import { assertOneOf, assertNonEmptyString } from '../lib/guards';

export type BadgeTone = 'neutral' | 'accent' | 'ok' | 'warn';

const TONES: readonly BadgeTone[] = ['neutral', 'accent', 'ok', 'warn'];

export interface BadgeProps {
  tone?: BadgeTone;
  mono?: boolean;
  dot?: boolean;
  title?: string;
  children: ReactNode;
}

export function Badge({ tone = 'neutral', mono = false, dot = false, title, children }: BadgeProps) {
  assertOneOf('Badge tone', tone, TONES);
  return (
    <span
      title={title}
      className={['ml-badge', tone !== 'neutral' ? `ml-badge--${tone}` : '', mono ? 'ml-badge--mono' : ''].filter(Boolean).join(' ')}
    >
      {dot ? <span className="ml-badge__dot" /> : null}
      {children}
    </span>
  );
}

export interface CardProps {
  title?: string;
  description?: string;
  interactive?: boolean;
  quiet?: boolean;
  meta?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}

export function Card({ title, description, interactive = false, quiet = false, meta, actions, children, className }: CardProps) {
  if (title) assertNonEmptyString('Card title', title);
  return (
    <section
      className={['ml-card', interactive ? 'ml-card--interactive' : '', quiet ? 'ml-card--quiet' : '', className].filter(Boolean).join(' ')}
    >
      {title ? <h3 className="ml-card__title">{title}</h3> : null}
      {description ? <p className="ml-card__desc">{description}</p> : null}
      {meta ? <div className="ml-card__meta">{meta}</div> : null}
      {children}
      {actions ? <div className="ml-card__actions">{actions}</div> : null}
    </section>
  );
}

export function MetaItem({ icon, children, title }: { icon?: ReactNode; children: ReactNode; title?: string }) {
  return (
    <span className="ml-card__meta-item" title={title}>
      {icon}
      {children}
    </span>
  );
}
