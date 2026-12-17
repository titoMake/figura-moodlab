/**
 * Pfad-Sicherheitsschicht: jeder Dateizugriff des MCP-Servers laeuft ueber
 * `resolveWithinRoots` und ist damit auf die erlaubten Projektwurzeln
 * (env MOODLAB_PROJECT_ROOTS, sonst ./moodlab-projects) beschnitten.
 *
 * Verhindert (mit echten Tests belegt, siehe test/security.test.ts und
 * test/store-security-deep.test.ts):
 *   - '..'-Traversierung (roh und ueber verschachtelte Segmente),
 *   - absolute Pfade ausserhalb der Wurzeln,
 *   - Nullbytes, unverschluesselte Steuerzeichen, ueberlange Pfade,
 *   - Symlink-Escapes (realpath-basiert, inkl. nicht-existenter Restsegmente),
 *   - Schreib-Races: `guardWriteTarget` prueft Ziel/Verzeichnis unmittelbar
 *     vor dem atomaren Rename erneut (lstat auf Symlinks, realpath-Einschluss).
 *
 * Fehler sind STRUKTURIERT: `PathSecurityError` traegt einen stabilen
 * `code` (PATH_EMPTY, PATH_TOO_LONG, PATH_NULLBYTE, PATH_CONTROL_CHAR,
 * PATH_TRAVERSAL, OUTSIDE_ROOT, PATH_UNRESOLVABLE, SYMLINK_IN_PATH,
 * NOT_FOUND, READ_ERROR); die Message beginnt mit `[CODE]`.
 */

import fs from 'node:fs';
import path from 'node:path';

export type PathSecurityCode =
  | 'PATH_EMPTY'
  | 'PATH_TOO_LONG'
  | 'PATH_NULLBYTE'
  | 'PATH_CONTROL_CHAR'
  | 'PATH_TRAVERSAL'
  | 'OUTSIDE_ROOT'
  | 'PATH_UNRESOLVABLE'
  | 'SYMLINK_IN_PATH'
  | 'NOT_FOUND'
  | 'READ_ERROR';

export class PathSecurityError extends Error {
  readonly code: PathSecurityCode;

  constructor(code: PathSecurityCode, message: string) {
    super(`[${code}] ${message}`);
    this.name = 'PathSecurityError';
    this.code = code;
  }
}

const SEP = path.delimiter;

/** Harte Eingabegrenze fuer Pfadargumente (Byte-Laenge auf dem Wire/Aufruf). */
export const MAX_PATH_LENGTH = 1024;

function real(p: string): string {
  try {
    return fs.realpathSync(p);
  } catch {
    return p;
  }
}

function isInRoot(candidate: string, root: string): boolean {
  const rel = path.relative(root, candidate);
  return rel === '' || (!rel.startsWith(`..${path.sep}`) && rel !== '..' && !path.isAbsolute(rel));
}

/** Erlaubte Wurzeln: env MOODLAB_PROJECT_ROOTS (mit path.delimiter getrennt),
 *  sonst `<cwd>/moodlab-projects` (wird angelegt). Wurzeln werden realpath'd. */
export function configuredRoots(env: NodeJS.ProcessEnv = process.env, cwd = process.cwd()): string[] {
  const raw = env.MOODLAB_PROJECT_ROOTS;
  const list = raw
    ? raw.split(SEP).map((p) => p.trim()).filter(Boolean)
    : [path.join(cwd, 'moodlab-projects')];
  return list.map((p) => {
    const abs = path.resolve(cwd, p);
    fs.mkdirSync(abs, { recursive: true });
    return real(abs);
  });
}

function resolveNearest(abs: string): { realPath: string; rest: string[] } {
  let existing = abs;
  const rest: string[] = [];
  while (!fs.existsSync(existing)) {
    const parent = path.dirname(existing);
    if (parent === existing) {
      throw new PathSecurityError('PATH_UNRESOLVABLE', `Pfad nicht aufloesbar: '${existing}'.`);
    }
    rest.unshift(path.basename(existing));
    existing = parent;
  }
  return { realPath: path.resolve(real(existing), ...rest), rest };
}

/**
 * Loest `p` innerhalb der erlaubten Wurzeln auf und gibt den realen Absolutpfad
 * zurueck. Wirft `PathSecurityError`, wenn der Zugriff ausserhalb liegt.
 *   - `mustExist: true`  -> Ziel muss existieren (Datei ODER Verzeichnis).
 *   - Default            -> der letzte Pfadteil darf noch fehlen (fuer Writes).
 */
export function resolveWithinRoots(
  p: string,
  opts: { mustExist?: boolean; roots?: string[] } = {},
): string {
  if (typeof p !== 'string' || p.length === 0) {
    throw new PathSecurityError('PATH_EMPTY', 'Pfad darf nicht leer sein.');
  }
  if (Buffer.byteLength(p, 'utf8') > MAX_PATH_LENGTH) {
    throw new PathSecurityError(
      'PATH_TOO_LONG',
      `Pfad ist zu lang (maximal ${MAX_PATH_LENGTH} Bytes).`,
    );
  }
  if (p.includes('\0')) {
    throw new PathSecurityError('PATH_NULLBYTE', 'Pfad enth\u00e4lt Nullbyte.');
  }
  // Steuerzeichen sind in Pfaden nie legitim (inkl. Newlines/Codes fuer Logs).
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(p)) {
    throw new PathSecurityError('PATH_CONTROL_CHAR', 'Pfad enth\u00e4lt Steuerzeichen.');
  }
  // '..'-Segmente im Roh-Input sind prinzipiell verboten (keine Traversierung,
  // auch nicht ueber symlizierte Zwischenpfade).
  if (p.split(/[/\\]/).includes('..')) {
    throw new PathSecurityError(
      'PATH_TRAVERSAL',
      `Zugriff verweigert: '..'-Segmente sind nicht erlaubt ('${p}').`,
    );
  }
  const roots = (opts.roots ?? configuredRoots()).map(real);
  const abs = path.resolve(p);

  // Symlink-Escape verhindern: realer Pfad des naechstliegenden existierenden
  // Vorfahren + Restsegmente; erst dieser reale Pfad muss in einer Wurzel
  // liegen (gegen /var -> /private/var-Aliase und Link-Escapes).
  let joined: string;
  try {
    joined = resolveNearest(abs).realPath;
  } catch (e) {
    if (e instanceof PathSecurityError) throw e;
    throw new PathSecurityError('PATH_UNRESOLVABLE', `Pfad nicht aufloesbar: '${p}'.`);
  }
  if (!roots.some((root) => isInRoot(joined, root))) {
    throw new PathSecurityError(
      'OUTSIDE_ROOT',
      `Zugriff verweigert: '${p}' liegt ausserhalb der erlaubten Projektwurzeln.`,
    );
  }

  if (opts.mustExist && !fs.existsSync(joined)) {
    throw new PathSecurityError('NOT_FOUND', `Pfad existiert nicht: '${p}'.`);
  }
  return joined;
}

/**
 * Schreib-Schutz unmittelbar vor dem atomaren Rename (Race-Fenster verkleinern):
 *   - Ziel darf KEIN (auch haengender) Symlink sein — Rename wuerde den Link
 *     ersetzen, wir wollen aber keine Schreibziele auf Link-Basis zulassen.
 *   - Der reale Pfad des Zielverzeichnisses muss bei erneuter Pruefung noch
 *     in einer erlaubten Wurzel liegen (Symlink-Tausch eines Zwischenverzeich-
 *     nisses nach der ersten Pruefung wird so abgefangen).
 * Verbleibendes TOCTOU-Fenster zwischen dieser Pruefung und rename(2) ist
 * bewusst dokumentiert (kein openat/O_NOFOLLOW in node:fs) — siehe Ledger.
 */
export function guardWriteTarget(absPath: string, roots?: string[]): void {
  // lstat mit throwIfNoEntry:false erfasst auch haengende Symlinks, die
  // existsSync (folgt Links) sonst durchrutschen lassen wuerde.
  const st = fs.lstatSync(absPath, { throwIfNoEntry: false });
  if (st) {
    if (st.isSymbolicLink()) {
      throw new PathSecurityError(
        'SYMLINK_IN_PATH',
        `Schreibziel ist ein Symlink und wird abgelehnt: '${absPath}'.`,
      );
    }
    if (!st.isFile()) {
      throw new PathSecurityError(
        'SYMLINK_IN_PATH',
        `Schreibziel ist keine regulaere Datei: '${absPath}'.`,
      );
    }
  }
  const dir = path.dirname(absPath);
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
    throw new PathSecurityError('NOT_FOUND', `Zielverzeichnis existiert nicht: '${dir}'.`);
  }
  const dirReal = real(dir);
  const rootList = (roots ?? configuredRoots()).map(real);
  if (!rootList.some((root) => isInRoot(dirReal, root))) {
    throw new PathSecurityError(
      'OUTSIDE_ROOT',
      `Zielverzeichnis nicht mehr in einer erlaubten Wurzel: '${dir}'.`,
    );
  }
  // Pruefen auch das Ziel selbst nach realpath-Einschluss (frische Pruefung).
  if (fs.existsSync(absPath)) {
    const targetReal = real(absPath);
    if (!rootList.some((root) => isInRoot(targetReal, root))) {
      throw new PathSecurityError(
        'SYMLINK_IN_PATH',
        `Schreibziel fuehrt nach realpath ausserhalb der Wurzeln: '${absPath}'.`,
      );
    }
  }
}
