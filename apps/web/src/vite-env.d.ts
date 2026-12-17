/// <reference types="vite/client" />

// JSON-Daten werden zur Build-Zeit statisch gebuendelt. Wir behandeln die
// Roh-JSON als untrusted input und validieren sie in src/data/library.ts mit
// zod — daher bewusst nur `unknown` an der Importgrenze.
declare module '*.json' {
  const value: unknown;
  export default value;
}
