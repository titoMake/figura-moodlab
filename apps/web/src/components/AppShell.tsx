import { Link, NavLink, Outlet } from 'react-router-dom';
import { ThemeToggle } from './ThemeToggle';
import { LIBRARY_STATS } from '../data/library';

const NAV_ITEMS = [
  { to: '/', label: 'Start', end: true },
  { to: '/library', label: 'Animationen', end: false },
  { to: '/editor', label: 'Editor', end: false },
  { to: '/assistant', label: 'Assistent', end: true },
  { to: '/import', label: 'Import', end: true },
  { to: '/mcp', label: 'MCP', end: true },
  { to: '/status', label: 'Status', end: true },
] as const;

export function AppShell() {
  return (
    <>
      <header className="ml-appbar">
        <Link to="/" className="ml-brand">
          <span className="ml-brand__mark" aria-hidden="true">
            <span style={{ height: 8 }} />
            <span style={{ height: 15 }} />
            <span style={{ height: 11 }} />
          </span>
          MoodLab
        </Link>
        <nav className="ml-nav" aria-label="Hauptnavigation">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => ['ml-nav__link', isActive ? 'ml-nav__link--active' : ''].filter(Boolean).join(' ')}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="ml-appbar__spacer" />
        <ThemeToggle />
      </header>

      <main style={{ flex: 1 }}>
        <Outlet />
      </main>

      <footer className="ml-footer">
        <span>MoodLab 0.1.0 · Figura Animation Studio</span>
        <span>
          Datenbasis: <code>apps/web/src/data/mood-animations.json</code> (eigener Demo-Körper) — {LIBRARY_STATS.animationCount}{' '}
          Mood-Animationen, {LIBRARY_STATS.keyframeTotal} Keyframes
        </span>
        <Link to="/design">Design-System</Link>
      </footer>
    </>
  );
}
