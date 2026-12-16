import { ButtonLink } from '../components/Button';

export function NotFoundPage() {
  return (
    <div className="ml-page">
      <div className="ml-empty">
        <strong>404 — diese Route existiert nicht</strong>
        <span>Vielleicht meintest du die Animationsbibliothek.</span>
        <ButtonLink to="/library" variant="secondary" iconAfter="chevron-right">
          Zur Bibliothek
        </ButtonLink>
      </div>
    </div>
  );
}
