// Back-compat shim: existing screens import getTemplates / upsertTemplate / etc.
// from here. The real implementation lives in services/repository.ts, behind a
// Repository interface so we can swap AsyncStorage for a cloud backend later.
// New code should import from '@/services/repository' directly.
import { repo } from '@/services/repository';
import type { ActiveSession, Template } from '@/types';

export const getTemplates = () => repo.listTemplates();
export const getTemplateById = (id: string) => repo.getTemplate(id);
export const upsertTemplate = async (t: Template) => {
  await repo.upsertTemplate(t);
  return repo.listTemplates();
};

// Legacy callers expected a hard delete. Route to soft-delete so the item lands
// in Trash; pair with `restoreTemplate` / `hardDeleteTemplate` from the repo
// when building the Trash screen.
export const deleteTemplate = async (id: string) => {
  await repo.softDeleteTemplate(id);
  return repo.listTemplates();
};

export const updateTemplateProgress = (id: string, progress: number) =>
  repo.updateTemplateProgress(id, progress);

export const getActiveSession = () => repo.getActiveSession();
export const saveActiveSession = (s: ActiveSession) => repo.saveActiveSession(s);
export const clearActiveSession = () => repo.clearActiveSession();
