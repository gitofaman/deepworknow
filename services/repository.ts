import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ActiveSession, SessionRun, Template } from '@/types';

// All persisted entities carry { id, createdAt, updatedAt, deletedAt }. That
// shape is the contract any future cloud backend (Supabase, Firestore, …) can
// reconcile against without us having to revisit call sites. To swap backends,
// implement Repository and replace the `repo` export at the bottom of this file.
export interface Repository {
  // --- Templates ---
  listTemplates(opts?: { includeDeleted?: boolean }): Promise<Template[]>;
  getTemplate(id: string): Promise<Template | null>;
  upsertTemplate(t: Template): Promise<void>;
  softDeleteTemplate(id: string): Promise<void>;
  restoreTemplate(id: string): Promise<void>;
  hardDeleteTemplate(id: string): Promise<void>;
  updateTemplateProgress(id: string, progress: number): Promise<void>;

  // --- Session runs (history) ---
  listRuns(opts?: { includeDeleted?: boolean }): Promise<SessionRun[]>;
  appendRun(run: SessionRun): Promise<void>;
  softDeleteRun(id: string): Promise<void>;
  restoreRun(id: string): Promise<void>;
  hardDeleteRun(id: string): Promise<void>;

  // --- Active session (in-flight, single-slot) ---
  getActiveSession(): Promise<ActiveSession | null>;
  saveActiveSession(s: ActiveSession): Promise<void>;
  clearActiveSession(): Promise<void>;

  // --- Trash housekeeping ---
  listTrashedTemplates(): Promise<Template[]>;
  listTrashedRuns(): Promise<SessionRun[]>;
}

const TEMPLATES_KEY = 'dws.templates.v1';
const RUNS_KEY = 'dws.runs.v1';
const ACTIVE_SESSION_KEY = 'dws.activeSession.v1';

const readJSON = async <T,>(key: string): Promise<T | null> => {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
};

const writeJSON = (key: string, value: unknown) =>
  AsyncStorage.setItem(key, JSON.stringify(value));

// Templates predate the deletedAt field; treat missing as null (active).
const normalizeTemplate = (t: Template): Template => ({
  ...t,
  deletedAt: t.deletedAt ?? null,
  createdAt: t.createdAt ?? Date.now(),
  updatedAt: t.updatedAt ?? Date.now(),
});

const filterActive = <T extends { deletedAt: number | null }>(items: T[]) =>
  items.filter((x) => x.deletedAt == null);

const filterDeleted = <T extends { deletedAt: number | null }>(items: T[]) =>
  items.filter((x) => x.deletedAt != null);

class LocalRepository implements Repository {
  // ---------- Templates ----------
  private async readTemplates(): Promise<Template[]> {
    const raw = (await readJSON<Template[]>(TEMPLATES_KEY)) ?? [];
    return raw.map(normalizeTemplate);
  }

  async listTemplates(opts?: { includeDeleted?: boolean }) {
    const all = await this.readTemplates();
    return opts?.includeDeleted ? all : filterActive(all);
  }

  async getTemplate(id: string) {
    const all = await this.readTemplates();
    return all.find((t) => t.id === id) ?? null;
  }

  async upsertTemplate(template: Template) {
    const all = await this.readTemplates();
    const i = all.findIndex((t) => t.id === template.id);
    const next: Template = {
      ...template,
      deletedAt: template.deletedAt ?? null,
      updatedAt: Date.now(),
    };
    if (i >= 0) all[i] = next;
    else all.push({ ...next, createdAt: next.createdAt ?? Date.now() });
    await writeJSON(TEMPLATES_KEY, all);
  }

  private async patchTemplate(id: string, patch: Partial<Template>) {
    const all = await this.readTemplates();
    const i = all.findIndex((t) => t.id === id);
    if (i < 0) return;
    all[i] = { ...all[i], ...patch, updatedAt: Date.now() };
    await writeJSON(TEMPLATES_KEY, all);
  }

  softDeleteTemplate(id: string) {
    return this.patchTemplate(id, { deletedAt: Date.now() });
  }

  restoreTemplate(id: string) {
    return this.patchTemplate(id, { deletedAt: null });
  }

  async hardDeleteTemplate(id: string) {
    const all = await this.readTemplates();
    await writeJSON(
      TEMPLATES_KEY,
      all.filter((t) => t.id !== id),
    );
  }

  updateTemplateProgress(id: string, progress: number) {
    return this.patchTemplate(id, { lastProgress: progress });
  }

  async listTrashedTemplates() {
    return filterDeleted(await this.readTemplates());
  }

  // ---------- Session runs ----------
  private async readRuns(): Promise<SessionRun[]> {
    return (await readJSON<SessionRun[]>(RUNS_KEY)) ?? [];
  }

  async listRuns(opts?: { includeDeleted?: boolean }) {
    const all = await this.readRuns();
    const filtered = opts?.includeDeleted ? all : filterActive(all);
    // Newest first.
    return filtered.slice().sort((a, b) => b.endedAt - a.endedAt);
  }

  async appendRun(run: SessionRun) {
    const all = await this.readRuns();
    all.push(run);
    await writeJSON(RUNS_KEY, all);
  }

  private async patchRun(id: string, patch: Partial<SessionRun>) {
    const all = await this.readRuns();
    const i = all.findIndex((r) => r.id === id);
    if (i < 0) return;
    all[i] = { ...all[i], ...patch, updatedAt: Date.now() };
    await writeJSON(RUNS_KEY, all);
  }

  softDeleteRun(id: string) {
    return this.patchRun(id, { deletedAt: Date.now() });
  }

  restoreRun(id: string) {
    return this.patchRun(id, { deletedAt: null });
  }

  async hardDeleteRun(id: string) {
    const all = await this.readRuns();
    await writeJSON(
      RUNS_KEY,
      all.filter((r) => r.id !== id),
    );
  }

  async listTrashedRuns() {
    return filterDeleted(await this.readRuns()).sort(
      (a, b) => (b.deletedAt ?? 0) - (a.deletedAt ?? 0),
    );
  }

  // ---------- Active session ----------
  getActiveSession() {
    return readJSON<ActiveSession>(ACTIVE_SESSION_KEY);
  }

  saveActiveSession(s: ActiveSession) {
    return writeJSON(ACTIVE_SESSION_KEY, s);
  }

  clearActiveSession() {
    return AsyncStorage.removeItem(ACTIVE_SESSION_KEY);
  }
}

export const repo: Repository = new LocalRepository();
