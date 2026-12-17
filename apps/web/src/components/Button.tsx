import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { assertOneOf } from '../lib/guards';
import { Icon } from './Icon';
import type { IconName } from './Icon';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'quiet';
export type ButtonSize = 'sm' | 'md' | 'lg';

const VARIANTS: readonly ButtonVariant[] = ['primary', 'secondary', 'ghost', 'quiet'];
const SIZES: readonly ButtonSize[] = ['sm', 'md', 'lg'];

export function buttonClass(variant: ButtonVariant = 'primary', size: ButtonSize = 'md'): string {
  assertOneOf('Button variant', variant, VARIANTS);
  assertOneOf('Button size', size, SIZES);
  return ['ml-btn', `ml-btn--${variant}`, `ml-btn--${size}`].join(' ');
}

interface CommonProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  iconAfter?: IconName;
  children: ReactNode;
}

function content({ icon, iconAfter, children }: CommonProps): ReactNode {
  return (
    <>
      {icon ? <Icon name={icon} size={15} /> : null}
      <span>{children}</span>
      {iconAfter ? <Icon name={iconAfter} size={14} /> : null}
    </>
  );
}

export type ButtonProps = CommonProps & ButtonHTMLAttributes<HTMLButtonElement>;

export function Button({ variant = 'primary', size = 'md', icon, iconAfter, children, className, type = 'button', ...rest }: ButtonProps) {
  return (
    <button type={type} className={[buttonClass(variant, size), className].filter(Boolean).join(' ')} {...rest}>
      {content({ icon, iconAfter, children })}
    </button>
  );
}

export type ButtonLinkProps = CommonProps & {
  to: string;
  title?: string;
  className?: string;
};

/** Navigation als Button — fuehrt zu einer echten Route (react-router). */
export function ButtonLink({ to, variant = 'primary', size = 'md', icon, iconAfter, children, title, className }: ButtonLinkProps) {
  return (
    <Link to={to} title={title} className={[buttonClass(variant, size), className].filter(Boolean).join(' ')}>
      {content({ icon, iconAfter, children })}
    </Link>
  );
}
