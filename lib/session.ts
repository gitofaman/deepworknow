import type {
  ActiveSession,
  SessionRun,
  SessionRunTask,
  SessionTask,
  Task,
  Template,
} from '@/types';
import { newId } from '@/lib/id';
import { taskTotalSeconds } from '@/lib/time';

// Per-task work below this is discarded from the run history — excludes
// noise from quick test runs / accidental taps.
export const RUN_LOG_THRESHOLD_SECONDS = 20;

export const buildSessionFromTemplate = (template: Template): ActiveSession => {
  const now = Date.now();
  const tasks: SessionTask[] = template.tasks.map((t) => ({
    id: t.id,
    title: t.title,
    totalSeconds: taskTotalSeconds(t.hours, t.minutes),
    completedSeconds: 0,
    completed: false,
  }));
  return {
    id: newId(),
    templateId: template.id,
    templateName: template.name,
    tasks,
    currentTaskIndex: 0,
    sessionStartedAt: now,
    currentTaskStartedAt: now,
    pausedAt: null,
    status: 'running',
  };
};

export const sliceElapsedSeconds = (
  session: ActiveSession,
  now: number,
): number => {
  if (
    (session.status === 'paused' || session.status === 'postponed') &&
    session.pausedAt !== null
  ) {
    return Math.max(0, (session.pausedAt - session.currentTaskStartedAt) / 1000);
  }
  return Math.max(0, (now - session.currentTaskStartedAt) / 1000);
};

export const currentTaskDisplayedCompleted = (
  session: ActiveSession,
  now: number,
): number => {
  const task = session.tasks[session.currentTaskIndex];
  if (!task) return 0;
  const slice = sliceElapsedSeconds(session, now);
  return task.completedSeconds + slice;
};

export const currentTaskRemainingSeconds = (
  session: ActiveSession,
  now: number,
): number => {
  const task = session.tasks[session.currentTaskIndex];
  if (!task) return 0;
  return Math.max(0, task.totalSeconds - currentTaskDisplayedCompleted(session, now));
};

export const currentTaskProgress = (
  session: ActiveSession,
  now: number,
): number => {
  const task = session.tasks[session.currentTaskIndex];
  if (!task || task.totalSeconds <= 0) return 0;
  if (session.status === 'awaiting_completion' || session.status === 'awaiting_extension') {
    return 1;
  }
  return Math.min(1, currentTaskDisplayedCompleted(session, now) / task.totalSeconds);
};

// Overall progress across all tasks in the session, 0..1.
export const sessionOverallProgress = (
  session: ActiveSession,
  now: number,
): number => {
  const total = session.tasks.reduce((s, t) => s + t.totalSeconds, 0);
  if (total <= 0) return 0;
  let done = 0;
  session.tasks.forEach((t, i) => {
    if (t.completed) {
      done += t.totalSeconds;
    } else if (i === session.currentTaskIndex) {
      const live = Math.min(
        t.totalSeconds,
        t.completedSeconds + sliceElapsedSeconds(session, now),
      );
      done += live;
    } else {
      done += t.completedSeconds;
    }
  });
  return Math.min(1, done / total);
};

// Total planned time across every task in the session.
export const sessionTotalSeconds = (session: ActiveSession): number =>
  session.tasks.reduce((s, t) => s + t.totalSeconds, 0);

// Actual time spent working so far — sum of real time per task (completed tasks
// use the time actually worked, not their planned duration), plus the live slice
// on the current task. Capped per task at its planned total.
export const sessionElapsedSeconds = (
  session: ActiveSession,
  now: number,
): number =>
  session.tasks.reduce((sum, t, i) => {
    if (!t.completed && i === session.currentTaskIndex) {
      return (
        sum +
        Math.min(t.totalSeconds, t.completedSeconds + sliceElapsedSeconds(session, now))
      );
    }
    return sum + t.completedSeconds;
  }, 0);

// Planned time still remaining across not-completed tasks (current task's
// remaining + untouched/partial tasks' leftover). Completed tasks contribute 0.
export const sessionRemainingSeconds = (
  session: ActiveSession,
  now: number,
): number =>
  session.tasks.reduce((sum, t, i) => {
    if (t.completed) return sum;
    const spent =
      i === session.currentTaskIndex
        ? t.completedSeconds + sliceElapsedSeconds(session, now)
        : t.completedSeconds;
    return sum + Math.max(0, t.totalSeconds - spent);
  }, 0);

// Estimate progress for a template that has no running session — uses cached value.
export const templateProgressFromCache = (template: Template) =>
  Math.max(0, Math.min(1, template.lastProgress ?? 0));

// Detect whether the current task's timer has naturally run out.
// Returns true if (status === 'running') and current task is fully consumed.
export const isCurrentTaskTimedOut = (
  session: ActiveSession,
  now: number,
): boolean => {
  if (session.status !== 'running') return false;
  return currentTaskRemainingSeconds(session, now) <= 0;
};

// Compute the absolute epoch ms at which the current task's timer will (or did) end.
export const currentTaskEndAt = (session: ActiveSession): number => {
  const task = session.tasks[session.currentTaskIndex];
  if (!task) return Date.now();
  const remainingAtStart = task.totalSeconds - task.completedSeconds;
  return session.currentTaskStartedAt + remainingAtStart * 1000;
};

// Commits the current slice into completedSeconds. Used when pausing or marking done.
const commitSlice = (session: ActiveSession, atMs: number): ActiveSession => {
  const idx = session.currentTaskIndex;
  const task = session.tasks[idx];
  if (!task) return session;
  const slice = Math.max(0, (atMs - session.currentTaskStartedAt) / 1000);
  const tasks = session.tasks.slice();
  tasks[idx] = {
    ...task,
    completedSeconds: Math.min(task.totalSeconds, task.completedSeconds + slice),
  };
  return { ...session, tasks };
};

export const pauseSession = (
  session: ActiveSession,
  now: number,
): ActiveSession => {
  if (session.status !== 'running') return session;
  return { ...session, status: 'paused', pausedAt: now };
};

// Leave the session intentionally while keeping all progress. Freezes the
// current slice (like a pause) and flags it so the homepage won't auto-resume.
export const postponeSession = (
  session: ActiveSession,
  now: number,
): ActiveSession => {
  if (session.status === 'completed') return session;
  // If already paused its slice is frozen at pausedAt; otherwise freeze at now.
  const pausedAt = session.status === 'paused' ? session.pausedAt : now;
  return { ...session, status: 'postponed', pausedAt };
};

export const resumeSession = (
  session: ActiveSession,
  now: number,
): ActiveSession => {
  if (session.status !== 'paused' || session.pausedAt === null) return session;
  // Commit the slice up to pause, then start a fresh slice at "now".
  const committed = commitSlice(session, session.pausedAt);
  return {
    ...committed,
    status: 'running',
    pausedAt: null,
    currentTaskStartedAt: now,
  };
};

// Marks the current task complete and advances. If `useEndTime` is true, the
// next task's clock starts at the moment the current task's timer would have
// ended (used during catch-up so subsequent tasks can also be reviewed).
export const completeCurrentTask = (
  session: ActiveSession,
  now: number,
  opts: { useEndTime?: boolean } = {},
): ActiveSession => {
  const idx = session.currentTaskIndex;
  const task = session.tasks[idx];
  if (!task) return session;

  const endAt = currentTaskEndAt(session);
  const nextStart = opts.useEndTime ? endAt : now;

  // Record the time actually worked on this task (capped at its planned total),
  // so session "time elapsed" reflects reality rather than the planned duration.
  // - timed-out completion ("Yes"): commit up to the planned end (ran full).
  // - early completion: commit up to now, or to pausedAt if currently frozen.
  const frozenAt =
    (session.status === 'paused' || session.status === 'postponed') &&
    session.pausedAt !== null
      ? session.pausedAt
      : now;
  const commitAt = opts.useEndTime ? endAt : frozenAt;
  const workedSeconds = Math.min(
    task.totalSeconds,
    task.completedSeconds + Math.max(0, (commitAt - session.currentTaskStartedAt) / 1000),
  );

  const tasks = session.tasks.slice();
  tasks[idx] = {
    ...task,
    completed: true,
    completedSeconds: workedSeconds,
  };

  const isLast = idx === session.tasks.length - 1;
  if (isLast) {
    return {
      ...session,
      tasks,
      status: 'completed',
      completedAt: now,
      pausedAt: null,
    };
  }
  return {
    ...session,
    tasks,
    currentTaskIndex: idx + 1,
    currentTaskStartedAt: nextStart,
    pausedAt: null,
    status: 'running',
  };
};

export const extendCurrentTaskSeconds = (
  session: ActiveSession,
  addSeconds: number,
): ActiveSession => {
  const idx = session.currentTaskIndex;
  const task = session.tasks[idx];
  if (!task) return session;
  const tasks = session.tasks.slice();
  tasks[idx] = {
    ...task,
    totalSeconds: task.totalSeconds + Math.max(0, Math.floor(addSeconds)),
  };
  return { ...session, tasks, status: 'running' };
};

// --- Reordering (mid-session) ---

// Ids of the not-completed tasks, in their current order. Completed tasks are
// locked/pinned and never part of a reorder.
export const reorderableTaskIds = (session: ActiveSession): string[] =>
  session.tasks.filter((t) => !t.completed).map((t) => t.id);

// Reorder the not-completed tasks into `orderedIds`. Completed tasks stay pinned
// at the front in their existing order. The current slice is committed first so
// the active task keeps its partial progress when it moves; whatever ends up
// first among the not-completed tasks becomes the new current task. The fresh
// slice starts at `now`. Only valid while running or paused.
export const reorderSessionTasks = (
  session: ActiveSession,
  orderedIds: string[],
  now: number,
): ActiveSession => {
  if (session.status !== 'running' && session.status !== 'paused') return session;
  const commitAt =
    session.status === 'paused' && session.pausedAt !== null
      ? session.pausedAt
      : now;
  const committed = commitSlice(session, commitAt);

  const completed = committed.tasks.filter((t) => t.completed);
  const remaining = committed.tasks.filter((t) => !t.completed);
  const byId = new Map(remaining.map((t) => [t.id, t]));

  const reordered: SessionTask[] = [];
  for (const id of orderedIds) {
    const t = byId.get(id);
    if (t) {
      reordered.push(t);
      byId.delete(id);
    }
  }
  // Safety: append any not-completed tasks the caller didn't mention.
  for (const t of remaining) if (byId.has(t.id)) reordered.push(t);

  const tasks = [...completed, ...reordered];
  const isPaused = session.status === 'paused';
  return {
    ...committed,
    tasks,
    currentTaskIndex: Math.min(completed.length, Math.max(0, tasks.length - 1)),
    currentTaskStartedAt: now,
    pausedAt: isPaused ? now : null,
  };
};

// Re-sync a live session against an edited task list (from the template editor).
// `editedTasks` is the desired full task list, in order, using template fields
// (id/title/hours/minutes). Rules:
//  - completed tasks are locked: preserved exactly, untouched.
//  - partially-done / not-started tasks: title + new total applied; time already
//    spent is kept (capped to the new total — auto-completes if total <= spent).
//  - tasks not present in `editedTasks` are dropped (progress discarded).
//  - new ids become fresh not-started tasks.
// The current slice is committed first; the new current task is the first
// not-completed one. Status (running/paused/postponed) is preserved.
export const syncSessionWithTasks = (
  session: ActiveSession,
  editedTasks: Task[],
  now: number,
): ActiveSession => {
  if (
    session.status !== 'running' &&
    session.status !== 'paused' &&
    session.status !== 'postponed'
  ) {
    return session;
  }
  const frozen =
    session.pausedAt !== null &&
    (session.status === 'paused' || session.status === 'postponed');
  const committed = commitSlice(session, frozen ? session.pausedAt! : now);
  const prevById = new Map(committed.tasks.map((t) => [t.id, t]));

  const tasks: SessionTask[] = editedTasks.map((et) => {
    const prev = prevById.get(et.id);
    if (prev?.completed) return prev; // locked
    const totalSeconds = taskTotalSeconds(et.hours, et.minutes);
    const completedSeconds = prev
      ? Math.min(prev.completedSeconds, totalSeconds)
      : 0;
    return {
      id: et.id,
      title: et.title,
      totalSeconds,
      completedSeconds,
      completed: totalSeconds > 0 && completedSeconds >= totalSeconds,
    };
  });

  const firstNotDone = tasks.findIndex((t) => !t.completed);
  if (firstNotDone === -1) {
    return {
      ...committed,
      tasks,
      status: 'completed',
      completedAt: now,
      pausedAt: null,
    };
  }
  return {
    ...committed,
    tasks,
    currentTaskIndex: firstNotDone,
    currentTaskStartedAt: now,
    pausedAt: frozen ? now : null,
    status: session.status,
  };
};

// Move the current (active) task within the not-completed queue.
//  - 'next': do the next task first, then return to this one (position 2).
//  - 'end': do this task last.
// No-op if there isn't another not-completed task to swap with.
export const requeueCurrentTask = (
  session: ActiveSession,
  to: 'next' | 'end',
  now: number,
): ActiveSession => {
  const remaining = reorderableTaskIds(session);
  const current = session.tasks[session.currentTaskIndex];
  if (!current || remaining.length < 2) return session;
  const others = remaining.filter((id) => id !== current.id);
  const order =
    to === 'end'
      ? [...others, current.id]
      : [others[0], current.id, ...others.slice(1)];
  return reorderSessionTasks(session, order, now);
};

export const markAwaitingCompletion = (session: ActiveSession): ActiveSession => {
  if (session.status === 'completed') return session;
  return { ...session, status: 'awaiting_completion' };
};

export const markAwaitingExtension = (session: ActiveSession): ActiveSession => ({
  ...session,
  status: 'awaiting_extension',
});

// Resolve catch-up: if the current task's timer has run out while the app was
// closed, transition to awaiting_completion. The Running screen will then walk
// the user through the prompt for each elapsed task.
export const reconcileOnResume = (
  session: ActiveSession,
  now: number,
): ActiveSession => {
  if (session.status === 'running' && isCurrentTaskTimedOut(session, now)) {
    return markAwaitingCompletion(session);
  }
  return session;
};

// Convert an ActiveSession into a historical SessionRun. Applies the ≥20s
// per-task gate (tasks below the threshold are zeroed out) and returns null
// when nothing crossed the threshold — that case is dropped, not logged.
export const finalizeRun = (
  session: ActiveSession,
  now: number,
): SessionRun | null => {
  const isCurrentSlice = (i: number) =>
    i === session.currentTaskIndex &&
    (session.status === 'running' ||
      session.status === 'paused' ||
      session.status === 'postponed');

  const tasks: SessionRunTask[] = session.tasks.map((t, i) => {
    const rawActual = isCurrentSlice(i)
      ? Math.min(
          t.totalSeconds,
          t.completedSeconds + sliceElapsedSeconds(session, now),
        )
      : t.completedSeconds;
    const actualSeconds =
      rawActual >= RUN_LOG_THRESHOLD_SECONDS ? Math.round(rawActual) : 0;
    return {
      id: t.id,
      title: t.title,
      plannedSeconds: t.totalSeconds,
      actualSeconds,
      completed: t.completed,
    };
  });

  const totalActiveSeconds = tasks.reduce((s, t) => s + t.actualSeconds, 0);
  if (totalActiveSeconds <= 0) return null;

  const endedAt = session.completedAt ?? now;
  return {
    id: session.id,
    templateId: session.templateId,
    templateName: session.templateName,
    tasks,
    startedAt: session.sessionStartedAt,
    endedAt,
    totalActiveSeconds,
    outcome: session.status === 'completed' ? 'completed' : 'partial',
    createdAt: endedAt,
    updatedAt: endedAt,
    deletedAt: null,
  };
};

// Overall progress for the homepage template card: derives from current session
// if it matches, otherwise from cached lastProgress.
export const templateLiveProgress = (
  template: Template,
  activeSession: ActiveSession | null,
  now: number,
): number => {
  if (activeSession && activeSession.templateId === template.id) {
    return sessionOverallProgress(activeSession, now);
  }
  return templateProgressFromCache(template);
};
