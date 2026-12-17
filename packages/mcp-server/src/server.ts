/**
 * MCP-Server-Registrierung (stdio): 23 Tools mit zod-validierten Inputs,
 * gekapselt um die Handler aus `tools.ts`. Input-Enums folgen dem gemeinsamen
 * Modell aus `@moodlab/animation-core` (Interpolation: linear|catmullrom,
 * Loop: once|loop|hold).
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { toolHandlers, ToolError, TOOL_NAMES, type ToolName } from './tools.js';

const value3 = z.tuple([z.number(), z.number(), z.number()]).describe('Tripel [x, y, z]');
const channel = z.enum(['rotation', 'position', 'scale']);
const interpolation = z
  .enum(['linear', 'catmullrom'])
  .describe('Modell-Enum des Shared Core: linear | catmullrom');
const loopMode = z.enum(['once', 'loop', 'hold']).describe('Modell-Enum des Shared Core: once | loop | hold');

const projectField = z
  .string()
  .describe('Pfad zur .moodlab.json innerhalb der erlaubten Projektwurzeln');

interface ToolSpec {
  name: ToolName;
  description: string;
  inputSchema: z.ZodRawShape;
}

const TOOL_SPECS: ToolSpec[] = [
  {
    name: 'create_project',
    description:
      'Legt ein neues MoodLab-Projekt (.moodlab.json) in einem Verzeichnis innerhalb der erlaubten Projektwurzeln an.',
    inputSchema: {
      root: z.string().describe('Zielverzeichnis (muss in einer erlaubten Projektwurzel liegen)'),
      name: z.string().describe('Projektname'),
      description: z.string().optional(),
      category: z.string().optional(),
      tags: z.array(z.string()).optional(),
    },
  },
  {
    name: 'get_project',
    description: 'Liest ein Projekt vollstaendig inkl. Zusammenfassung.',
    inputSchema: { project: projectField },
  },
  {
    name: 'save_project',
    description:
      'Schreibt eine vollstaendige Projektdokumentstruktur atomar zurueck (Validierung inklusive).',
    inputSchema: {
      project: projectField,
      document: z.record(z.string(), z.unknown()).describe('Vollstaendiges Projekt-Dokument'),
    },
  },
  {
    name: 'import_model',
    description:
      'Importiert eine .bbmodel-Datei in das Projekt (verlustfreie Rohdaten, Bones, Elemente; vorhandene bbmodel-Animationen werden uebernommen).',
    inputSchema: {
      project: projectField,
      modelPath: z.string().describe('Pfad zur .bbmodel-Datei in den erlaubten Wurzeln'),
      importAnimations: z.boolean().optional().default(true),
    },
  },
  {
    name: 'list_bones',
    description: 'Listet die Bones des importierten Modells (uuid, name, parent, Keyframe-Anzahl).',
    inputSchema: { project: projectField },
  },
  {
    name: 'list_animations',
    description: 'Listet alle Animationen des Projekts (Zusammenfassung).',
    inputSchema: { project: projectField },
  },
  {
    name: 'get_animation',
    description: 'Liefert eine Animation inkl. aller Keyframes (per id oder name).',
    inputSchema: { project: projectField, animation: z.string() },
  },
  {
    name: 'create_animation',
    description: 'Erzeugt eine leere Animation.',
    inputSchema: {
      project: projectField,
      name: z.string(),
      length: z.number().positive().optional().default(1),
      loop: loopMode.optional().default('once'),
    },
  },
  {
    name: 'add_keyframe',
    description:
      'Setzt einen Keyframe auf einen Bone/Channel zu einem Zeitpunkt (Sekunden).',
    inputSchema: {
      project: projectField,
      animation: z.string(),
      bone: z.string().describe('Bone-uuid oder -name aus list_bones'),
      channel,
      time: z.number().min(0),
      value: value3,
      interpolation: interpolation.optional().default('linear'),
    },
  },
  {
    name: 'update_keyframe',
    description: 'Aendert einen bestehenden Keyframe (id aus get_animation).',
    inputSchema: {
      project: projectField,
      animation: z.string(),
      keyframe: z.string(),
      time: z.number().min(0).optional(),
      value: value3.optional(),
      interpolation: interpolation.optional(),
      channel: channel.optional(),
    },
  },
  {
    name: 'delete_keyframe',
    description: 'Loescht einen Keyframe.',
    inputSchema: {
      project: projectField,
      animation: z.string(),
      keyframe: z.string(),
    },
  },
  {
    name: 'batch_edit_keyframes',
    description:
      'Aendert mehrere Keyframes in einem Aufruf; pro Edit Ergebnisbericht (Teilerfolge werden gemeldet).',
    inputSchema: {
      project: projectField,
      animation: z.string(),
      edits: z
        .array(
          z.object({
            keyframe: z.string(),
            time: z.number().min(0).optional(),
            value: value3.optional(),
            interpolation: interpolation.optional(),
          }),
        )
        .min(1),
    },
  },
  {
    name: 'set_interpolation',
    description:
      'Setzt die Interpolation fuer einen einzelnen Keyframe oder alle (optional gefiltert nach Bone/Channel).',
    inputSchema: {
      project: projectField,
      animation: z.string(),
      interpolation,
      keyframe: z.string().optional(),
      bone: z.string().optional(),
      channel: channel.optional(),
    },
  },
  {
    name: 'set_animation_duration',
    description: 'Aendert die Animationsdauer in Sekunden (darf keinen Keyframe abschneiden).',
    inputSchema: {
      project: projectField,
      animation: z.string(),
      length: z.number().positive(),
    },
  },
  {
    name: 'set_loop_mode',
    description: 'Setzt den Loop-Modus (once|loop|hold).',
    inputSchema: { project: projectField, animation: z.string(), loop: loopMode },
  },
  {
    name: 'mirror_animation',
    description:
      'Spiegelt Keyframes eines Bones auf einen anderen (Achsen-Vorzeichen spiegelbar).',
    inputSchema: {
      project: projectField,
      animation: z.string(),
      sourceBone: z.string(),
      targetBone: z.string(),
      channels: z.array(channel).optional(),
      mirrorAxes: z.array(z.enum(['x', 'y', 'z'])).optional(),
    },
  },
  {
    name: 'generate_procedural_animation',
    description:
      'Erzeugt eine Animation prozedural aus einem Preset (siehe list_presets) fuer die gewaehlten Bones.',
    inputSchema: {
      project: projectField,
      name: z.string().describe('Name der neuen Animation'),
      preset: z.string(),
      bones: z.array(z.string()).min(1),
      duration: z.number().positive().optional(),
      amplitude: z.number().optional(),
      axis: z.enum(['x', 'y', 'z']).optional(),
      fps: z.number().min(1).max(60).optional(),
    },
  },
  {
    name: 'list_presets',
    description: 'Listet die verfuegbaren prozeduralen Presets mit Parametern.',
    inputSchema: {},
  },
  {
    name: 'validate_animation',
    description:
      'Validiert eine (oder alle) Animation(en): Zeiten, Werte, Bone-Zuordnung, Duplikate.',
    inputSchema: { project: projectField, animation: z.string().optional() },
  },
  {
    name: 'evaluate_animation',
    description:
      'Wertet eine Animation zu gegebenen Zeitpunkten aus (Pose je Bone/Channel) ueber denselben Kern wie die Web-Oberflaeche (@moodlab/animation-core evaluateAt), inkl. Loop-Verhalten.',
    inputSchema: {
      project: projectField,
      animation: z.string(),
      times: z.array(z.number()).min(1).describe('Zeitpunkte in Sekunden'),
    },
  },
  {
    name: 'export_bbmodel',
    description:
      'Exportiert das Projekt als .bbmodel (Modellrohdaten verlustfrei + Animationen im Animator-Format).',
    inputSchema: {
      project: projectField,
      outputPath: z.string().optional().describe('Zielpfad (Standard: neben der Projektdatei)'),
      pretty: z.boolean().optional().default(true),
    },
  },
  {
    name: 'generate_lua',
    description: 'Generiert Figura-Lua-Code, der eine Animation aus dem Projekt abspielt.',
    inputSchema: {
      project: projectField,
      animation: z.string(),
      includeComments: z.boolean().optional().default(true),
    },
  },
  {
    name: 'get_documentation',
    description:
      'Liefert diese Tool-Referenz inkl. Sicherheitsmodell und der aktiven Implementierungsquellen.',
    inputSchema: {},
  },
];

function jsonResult(payload: unknown): { content: Array<{ type: 'text'; text: string }> } {
  return {
    content: [
      {
        type: 'text' as const,
        text: typeof payload === 'string' ? payload : JSON.stringify(payload, null, 2),
      },
    ],
  };
}

function errorResult(err: unknown): {
  content: Array<{ type: 'text'; text: string }>;
  isError: boolean;
} {
  const message = err instanceof Error ? err.message : String(err);
  return { content: [{ type: 'text' as const, text: `ERROR: ${message}` }], isError: true };
}

export function buildServer(): McpServer {
  const server = new McpServer({ name: 'moodlab-mcp', version: '0.1.0' });

  for (const spec of TOOL_SPECS) {
    const handler = toolHandlers[spec.name] as (input: never) => Record<string, unknown>;
    server.registerTool(
      spec.name,
      {
        title: spec.name,
        description: spec.description,
        inputSchema: spec.inputSchema,
      },
      async (input: Record<string, unknown>) => {
        try {
          return jsonResult(handler(input as never));
        } catch (err) {
          return errorResult(err instanceof ToolError ? err : err);
        }
      },
    );
  }

  // Vollstaendigkeit: jeder implementierte Handler hat eine Spezifikation.
  const specNames = new Set(TOOL_SPECS.map((s) => s.name));
  for (const name of TOOL_NAMES) {
    if (!specNames.has(name)) {
      throw new Error(`Tool '${name}' hat keine MCP-Registrierung.`);
    }
  }
  return server;
}
