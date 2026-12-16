import { useTheme } from '../theme/ThemeProvider';
import { Icon } from './Icon';

/** Dark/Light-Umschalter — schreibt das Attribut auf <html> und persistiert. */
export function ThemeToggle() {
  const { mode, toggle } = useTheme();
  const next = mode === 'dark' ? 'hell' : 'dunkel';
  return (
    <button type="button" className="ml-theme-toggle" onClick={toggle} title={`Zu ${next}em Modus wechseln`} aria-live="polite">
      <Icon name={mode === 'dark' ? 'moon' : 'sun'} size={14} />
      <span>{mode === 'dark' ? 'Dunkel' : 'Hell'}</span>
    </button>
  );
}
