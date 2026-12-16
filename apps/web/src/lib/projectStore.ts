/**
 * Persistenter Projektspeicher (localStorage) + Importberichte (sessionStorage).
 * Bewusst klein und echt: keine Fake-Zustände.
 */

import { assertNonEmptyString } from './guards';

export interface MoodLabProject {
  id: string;
  name: string;
  createdAt: string;
  source: 'neu' | 'datei' | 'import';
  fileName?: string;
  animationNames: string[];
}

export interface ImportReport {
  fileName: string;
  fileSize: number;
  parsed: true;
  topLevelKeys: string[];
  counts: Record<string, number>;
  animations: string[];
}

const PROJECTS_KEY = 'moodlab.projects';
const IMPORT_KEY = 'moodlab.import-report';

function readProjects(): MoodLabProject[] {
  try {
    const raw = localStorage.getItem(PROJECTS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MoodLabProject[]) : [];
  } catch {
    return [];
  }
}

function writeProjects(projects: MoodLabProject[]): void {
  localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
}

export function listProjects(): MoodLabProject[] {
  return readProjects().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function saveProject(project: MoodLabProject): MoodLabProject {
  assertNonEmptyString('project.id', project.id);
  assertNonEmptyString('project.name', project.name);
  const projects = readProjects().filter((p) => p.id !== project.id);
  projects.push(project);
  writeProjects(projects);
  return project;
}

export function nextProjectId(): string {
  return `mlp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function saveImportReport(report: ImportReport): void {
  sessionStorage.setItem(IMPORT_KEY, JSON.stringify(report));
}

export function readImportReport(): ImportReport | null {
  try {
    const raw = sessionStorage.getItem(IMPORT_KEY);
    return raw ? (JSON.parse(raw) as ImportReport) : null;
  } catch {
    return null;
  }
}
