# Assistent (KI-Werkzeuge)

Der Assistent ist an den lokalen MCP-Server von MoodLab angebunden — derselbe
Server, der in `packages/mcp-server` implementiert ist und exakt dieselbe
Logik nutzt wie der Editor.

## Voraussetzungen

1. MCP-Server gebaut: `pnpm --filter @moodlab/mcp-server build`
2. Projektwurzel gesetzt: `MOODLAB_PROJECT_ROOTS=/pfad/zu/projekten`
3. Im MCP-Client (Claude Desktop, Hermes, …) eingetragen — Schritt-für-Schritt:
   [../agents/mcp-setup.md](../agents/mcp-setup.md)

## Was der Assistent tun kann

22 Werkzeuge: Projekt anlegen, Modelle importieren, Bones/Animationen lesen,
Keyframes setzen/ändern/loeschen (auch im Batch), Interpolation/Loop/Dauer
setzen, spiegeln, prozedural generieren, validieren, `.bbmodel` exportieren,
Figura-Lua generieren. Vollständige Tabelle:
[../agents/tool-reference.md](../agents/tool-reference.md).

## Beispielsätze

- „Zeig mir die Bones und Animationen von `hero.bbmodel`."
- „Mach eine 3-Sekunden-Loop-Animation *sway* auf root und arm_left, 15° Amplitude."
- „Setze alle Rotation-Keyframes der Animation *walk* auf catmullrom."
- „Validiere alle Animationen und exportiere dann die .bbmodel."

## Vertrauen & Grenzen

- Jeder Dateizugriff des Assistenten ist auf die Projektwurzeln beschnitten;
  Pfad-Traversierung wird real abgewiesen (siehe
  [../agents/security-model.md](../agents/security-model.md)).
- Der Assistent kann nur Projektdaten ändern, keine Systemdateien.
- Fehler kommen als Klartext zurück („Zeit 4.0s liegt ausserhalb der
  Animationsdauer 2.0s") — die Werkzeuge lügen nicht über Erfolg; fehlgeschlagene
  Batch-Edits werden pro Einzelheit gemeldet.
