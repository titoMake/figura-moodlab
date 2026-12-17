import { useId } from 'react';
import type { InputHTMLAttributes } from 'react';
import { assertNonEmptyString } from '../lib/guards';

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  label: string;
  hint?: string;
  error?: string;
}

export function TextField({ label, hint, error, className, ...rest }: TextFieldProps) {
  assertNonEmptyString('TextField label', label);
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  return (
    <div className={['ml-field', error ? 'ml-field--error' : '', className].filter(Boolean).join(' ')}>
      <label className="ml-field__label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className="ml-field__input"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : hint ? hintId : undefined}
        {...rest}
      />
      {error ? (
        <span className="ml-field__error" id={errorId} role="alert">
          {error}
        </span>
      ) : hint ? (
        <span className="ml-field__hint" id={hintId}>
          {hint}
        </span>
      ) : null}
    </div>
  );
}
