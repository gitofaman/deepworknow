// Fields every cloud-syncable entity carries. updatedAt drives last-write-wins
// reconciliation; deletedAt is a soft-delete tombstone so deletes can also sync.
export type SyncFields = {
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
};

export type Task = {
  id: string;
  title: string;
  hours: number;
  minutes: number;
};

export type Template = SyncFields & {
  id: string;
  name: string;
  tasks: Task[];
  // Cached overall progress (0..1) for homepage display, derived from latest session.
  lastProgress?: number;
};

export type SessionTask = {
  id: string;
  title: string;
  totalSeconds: number;
  // Seconds already committed across past slices (pauses, partial completions).
  completedSeconds: number;
  completed: boolean;
};

export type SessionStatus =
  | 'running'
  | 'paused'
  // User left the session intentionally ("Continue Later"). Frozen like a
  // pause, but the homepage will not auto-resume it — they resume by tapping
  // the template card.
  | 'postponed'
  | 'awaiting_completion'
  | 'awaiting_extension'
  | 'completed';

export type ActiveSession = {
  id: string;
  templateId: string;
  templateName: string;
  tasks: SessionTask[];
  currentTaskIndex: number;
  sessionStartedAt: number;
  // When the current task's active clock started (after any pauses for this slice).
  currentTaskStartedAt: number;
  // ms epoch when paused, null if running.
  pausedAt: number | null;
  status: SessionStatus;
  // ms epoch when the session was marked complete (for completion screen).
  completedAt?: number;
};

// Per-task entry inside a SessionRun. plannedSeconds is what the template asked
// for; actualSeconds is what was actually spent (already past the ≥20s gate).
export type SessionRunTask = {
  id: string;
  title: string;
  plannedSeconds: number;
  actualSeconds: number;
  completed: boolean;
};

// A historical record of one Deep Work run. Lives in the "Completed" tab.
export type SessionRun = SyncFields & {
  id: string;
  templateId: string;
  templateName: string;
  tasks: SessionRunTask[];
  startedAt: number;
  endedAt: number;
  // Sum of actualSeconds across tasks that cleared the ≥20s gate.
  totalActiveSeconds: number;
  // 'completed' = user finished every task; 'partial' = ended/abandoned early.
  outcome: 'completed' | 'partial';
};
