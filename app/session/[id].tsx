import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  type AppStateStatus,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useKeepAwake } from 'expo-keep-awake';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { alpha, colors, fontSizes, radius, spacing } from '@/constants/theme';
import { PillButton } from '@/components/PillButton';
import { ProgressBar } from '@/components/ProgressBar';
import { ActionSheet, type SheetAction } from '@/components/ActionSheet';
import { WheelTimePicker } from '@/components/WheelTimePicker';
import {
  clearActiveSession,
  getActiveSession,
  saveActiveSession,
  updateTemplateProgress,
} from '@/services/storage';
import { repo } from '@/services/repository';
import {
  completeCurrentTask,
  currentTaskEndAt,
  currentTaskProgress,
  currentTaskRemainingSeconds,
  extendCurrentTaskSeconds,
  finalizeRun,
  isCurrentTaskTimedOut,
  markAwaitingCompletion,
  markAwaitingExtension,
  pauseSession,
  postponeSession,
  requeueCurrentTask,
  resumeSession,
  sessionOverallProgress,
} from '@/lib/session';
import {
  cancelAllTaskNotifications,
  scheduleTaskEndNotification,
} from '@/lib/notifications';
import { hapticSuccess, hapticTap } from '@/lib/haptics';
import {
  formatClockTime,
  formatCountdown,
  formatDuration,
} from '@/lib/time';
import type { ActiveSession } from '@/types';

type ExtensionMode = 'none' | 'choice' | 'custom';

export default function SessionScreen() {
  useKeepAwake();
  const router = useRouter();

  const [session, setSession] = useState<ActiveSession | null>(null);
  const [now, setNow] = useState(Date.now());
  const [loaded, setLoaded] = useState(false);
  const [extensionMode, setExtensionMode] = useState<ExtensionMode>('none');
  const [customHours, setCustomHours] = useState(0);
  const [customMinutes, setCustomMinutes] = useState(10);
  const [menuOpen, setMenuOpen] = useState(false);
  const sessionRef = useRef<ActiveSession | null>(null);

  const persist = useCallback(async (next: ActiveSession) => {
    sessionRef.current = next;
    setSession(next);
    await saveActiveSession(next);
    await updateTemplateProgress(
      next.templateId,
      sessionOverallProgress(next, Date.now()),
    );
  }, []);

  const scheduleNotificationFor = useCallback(async (s: ActiveSession) => {
    await cancelAllTaskNotifications();
    if (s.status !== 'running') return;
    const task = s.tasks[s.currentTaskIndex];
    if (!task) return;
    const fireAt = currentTaskEndAt(s);
    if (fireAt <= Date.now()) return;
    await scheduleTaskEndNotification({
      taskTitle: task.title,
      fireAt,
    });
  }, []);

  // Initial load + reconciliation
  useFocusEffect(
    useCallback(() => {
      let active = true;
      const load = async () => {
        const s = await getActiveSession();
        if (!active) return;
        if (!s) {
          router.replace('/');
          return;
        }
        // A postponed session ("Continue Later") resumes automatically when
        // reopened — commit the frozen slice and start running from now, so the
        // user doesn't have to tap play.
        const restored: ActiveSession =
          s.status === 'postponed'
            ? resumeSession({ ...s, status: 'paused' }, Date.now())
            : s;
        const reconciled = isCurrentTaskTimedOut(restored, Date.now())
          ? markAwaitingCompletion(restored)
          : restored;
        sessionRef.current = reconciled;
        setSession(reconciled);
        if (reconciled !== s) {
          await saveActiveSession(reconciled);
        }
        await scheduleNotificationFor(reconciled);
        setLoaded(true);
      };
      load();
      return () => {
        active = false;
      };
    }, [router, scheduleNotificationFor]),
  );

  // Heartbeat: re-render once a second so the UI tracks elapsed time.
  useEffect(() => {
    if (!session || session.status === 'completed') return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [session]);

  // When the timer naturally hits zero, transition to awaiting_completion.
  useEffect(() => {
    if (!session) return;
    if (session.status !== 'running') return;
    if (!isCurrentTaskTimedOut(session, now)) return;
    hapticSuccess();
    persist(markAwaitingCompletion(session));
  }, [now, session, persist]);

  // Reconcile on app foreground (catch-up flow).
  useEffect(() => {
    const onAppState = async (s: AppStateStatus) => {
      if (s !== 'active') return;
      const current = sessionRef.current;
      if (!current) return;
      setNow(Date.now());
      if (current.status === 'running' && isCurrentTaskTimedOut(current, Date.now())) {
        await persist(markAwaitingCompletion(current));
      }
    };
    const sub = AppState.addEventListener('change', onAppState);
    return () => sub.remove();
  }, [persist]);

  // ----- Actions -----
  const handlePause = async () => {
    if (!session) return;
    if (session.status === 'running') {
      hapticTap();
      const paused = pauseSession(session, Date.now());
      await persist(paused);
      await cancelAllTaskNotifications();
    } else if (session.status === 'paused') {
      hapticTap();
      const resumed = resumeSession(session, Date.now());
      await persist(resumed);
      await scheduleNotificationFor(resumed);
    }
  };

  const handleComplete = async () => {
    setMenuOpen(false);
    if (!session) return;
    if (session.status === 'completed') return;
    const next = completeCurrentTask(session, Date.now());
    await persist(next);
    if (next.status === 'completed') {
      await cancelAllTaskNotifications();
    } else {
      await scheduleNotificationFor(next);
    }
  };

  // Queue actions move the current (active) task within the not-completed queue,
  // committing its elapsed progress so it resumes where it left off later.
  const handleQueue = async (to: 'next' | 'end') => {
    setMenuOpen(false);
    if (!session) return;
    const next = requeueCurrentTask(session, to, Date.now());
    if (next === session) return; // nothing to swap with
    await persist(next);
    await scheduleNotificationFor(next);
  };

  // Proactively add time to the running task (vs. the timed-out prompt flow).
  const handleAddTimeFromMenu = () => {
    setMenuOpen(false);
    setExtensionMode('choice');
  };

  const handleOpenReorder = () => {
    setMenuOpen(false);
    router.push('/session/reorder');
  };

  const handleYesDone = async () => {
    if (!session) return;
    // useEndTime=true so subsequent catch-up tasks roll forward correctly.
    const next = completeCurrentTask(session, Date.now(), { useEndTime: true });
    setExtensionMode('none');
    await persist(next);
    if (next.status === 'completed') {
      await cancelAllTaskNotifications();
    } else if (isCurrentTaskTimedOut(next, Date.now())) {
      // Cascade: next task also timed out while away → prompt again.
      await persist(markAwaitingCompletion(next));
    } else {
      await scheduleNotificationFor(next);
    }
  };

  const handleNoAddTime = () => {
    if (!session) return;
    persist(markAwaitingExtension(session));
    setExtensionMode('choice');
  };

  const handleAddFiveMinutes = async () => {
    if (!session) return;
    const next = extendCurrentTaskSeconds(session, 5 * 60);
    setExtensionMode('none');
    await persist(next);
    // If still over (i.e., user was away long enough), prompt again.
    if (isCurrentTaskTimedOut(next, Date.now())) {
      await persist(markAwaitingCompletion(next));
    } else {
      await scheduleNotificationFor(next);
    }
  };

  const handleAddCustomOpen = () => {
    setExtensionMode('custom');
    setCustomHours(0);
    setCustomMinutes(10);
  };

  const handleAddCustomDone = async () => {
    if (!session) return;
    const seconds = customHours * 3600 + customMinutes * 60;
    if (seconds <= 0) {
      setExtensionMode('none');
      return;
    }
    const next = extendCurrentTaskSeconds(session, seconds);
    setExtensionMode('none');
    await persist(next);
    if (isCurrentTaskTimedOut(next, Date.now())) {
      await persist(markAwaitingCompletion(next));
    } else {
      await scheduleNotificationFor(next);
    }
  };

  // "Continue Later": freeze and save progress, then go home WITHOUT logging a
  // run or clearing the session, so it can be resumed from the template card.
  const handlePostpone = async () => {
    await cancelAllTaskNotifications();
    if (session) {
      await persist(postponeSession(session, Date.now()));
    }
    router.replace('/');
  };

  const handleBackToHome = async () => {
    await cancelAllTaskNotifications();
    if (session) {
      const run = finalizeRun(session, Date.now());
      if (run) await repo.appendRun(run);
    }
    await clearActiveSession();
    router.replace('/');
  };

  // ----- Derived display state -----
  const view = useMemo(() => {
    if (!session) return null;
    const task = session.tasks[session.currentTaskIndex];
    const progress = currentTaskProgress(session, now);
    const remaining = currentTaskRemainingSeconds(session, now);
    const next = session.tasks[session.currentTaskIndex + 1];
    // Project next-task start by adding remaining seconds to "now" — this is
    // correct even while paused (remaining is frozen, so the projected time
    // simply hangs at "in N minutes from now").
    const upNextAt = next ? Date.now() + remaining * 1000 : null;
    const isPaused = session.status === 'paused';
    const showPrompt =
      session.status === 'awaiting_completion' && extensionMode === 'none';
    // Extension UI is driven by extensionMode so it works both from the timed-out
    // prompt and proactively from the ••• menu while the task is still running.
    const showExtensionChoice = extensionMode === 'choice';
    const showExtensionCustom = extensionMode === 'custom';
    return {
      task,
      progress,
      remaining,
      next,
      upNextAt,
      isPaused,
      showPrompt,
      showExtensionChoice,
      showExtensionCustom,
    };
  }, [session, now, extensionMode]);

  if (!loaded || !session || !view || !view.task) {
    return <SafeAreaView style={styles.container} edges={['top', 'bottom']} />;
  }

  // ----- Completion screen -----
  if (session.status === 'completed') {
    const totalSeconds = Math.max(
      0,
      Math.round(
        ((session.completedAt ?? Date.now()) - session.sessionStartedAt) / 1000,
      ),
    );
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <Animated.View
          entering={FadeIn.duration(420)}
          style={styles.completionWrap}
        >
          <Text style={styles.completionEmoji}>🚀</Text>
          <Text style={styles.completionTitle}>Session Complete</Text>
          <Text style={styles.completionSub}>
            You focused for {formatDuration(totalSeconds)}
          </Text>
          <View style={{ height: spacing.xl }} />
          <PillButton
            label="Back to Homepage"
            variant="filled"
            onPress={handleBackToHome}
          />
        </Animated.View>
      </SafeAreaView>
    );
  }

  const isAwaiting =
    session.status === 'awaiting_completion' ||
    session.status === 'awaiting_extension';
  const remainingCount = session.tasks.filter((t) => !t.completed).length;
  const menuActions: SheetAction[] = [
    {
      label: 'Mark Complete',
      icon: 'checkmark-circle-outline',
      onPress: handleComplete,
    },
    {
      label: 'Queue for Next',
      icon: 'play-skip-forward-outline',
      onPress: () => handleQueue('next'),
      disabled: remainingCount < 2,
    },
    {
      label: 'Queue to the End',
      icon: 'arrow-down-circle-outline',
      onPress: () => handleQueue('end'),
      disabled: remainingCount < 2,
    },
    {
      label: 'Reorder Tasks…',
      icon: 'swap-vertical-outline',
      onPress: handleOpenReorder,
      disabled: remainingCount < 2,
    },
    {
      label: 'Add Time',
      icon: 'time-outline',
      onPress: handleAddTimeFromMenu,
    },
  ];

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.headerRow}>
        <Text style={styles.sessionTitle}>{session.templateName}</Text>
        <Pressable
          hitSlop={14}
          onPress={handlePostpone}
          style={styles.endBtn}
        >
          <Ionicons name="close" size={20} color={alpha(colors.text, 0.55)} />
        </Pressable>
      </View>

      <View style={styles.body}>
        {/* Task title row with checkbox */}
        <View style={styles.taskTitleRow}>
          <Text style={styles.taskTitle} numberOfLines={2}>
            {view.task.title}
          </Text>
          <Pressable
            hitSlop={12}
            onPress={() => {
              hapticTap();
              setMenuOpen(true);
            }}
            disabled={isAwaiting}
            style={[styles.menuBtn, isAwaiting && styles.menuBtnDisabled]}
          >
            <Ionicons
              name="ellipsis-horizontal"
              size={24}
              color={colors.text}
            />
          </Pressable>
        </View>

        {/* Progress + label */}
        <View style={{ marginTop: spacing.lg }}>
          <ProgressBar progress={view.progress} height={64} />
          <Text style={styles.minsLeft}>
            {formatCountdown(view.remaining)}
          </Text>
        </View>

        {/* Lower area swaps between Up Next / prompts / extension UI */}
        <View style={{ marginTop: spacing.xl }}>
          {view.showPrompt ? (
            <Animated.View
              entering={FadeIn.duration(280)}
              exiting={FadeOut.duration(180)}
            >
              <Text style={styles.prompt}>Completed {view.task.title}?</Text>
              <View style={styles.promptRow}>
                <View style={styles.promptSlot}>
                  <PillButton
                    label="No, Add Time"
                    variant="outlined"
                    onPress={handleNoAddTime}
                    fullWidth
                  />
                </View>
                <View style={{ width: spacing.sm }} />
                <View style={styles.promptSlot}>
                  <PillButton
                    label="Yes"
                    variant="filled"
                    onPress={handleYesDone}
                    fullWidth
                  />
                </View>
              </View>
            </Animated.View>
          ) : null}

          {view.showExtensionChoice ? (
            <Animated.View
              entering={FadeIn.duration(280)}
              exiting={FadeOut.duration(180)}
            >
              <Text style={styles.prompt}>How much time?</Text>
              <View style={styles.promptRow}>
                <View style={styles.promptSlot}>
                  <PillButton
                    label="Add x Mins"
                    variant="outlined"
                    onPress={handleAddCustomOpen}
                    fullWidth
                  />
                </View>
                <View style={{ width: spacing.sm }} />
                <View style={styles.promptSlot}>
                  <PillButton
                    label="Add 5 mins"
                    variant="filled"
                    onPress={handleAddFiveMinutes}
                    fullWidth
                  />
                </View>
              </View>
              {session.status === 'running' ? (
                <PillButton
                  label="Cancel"
                  variant="ghost"
                  onPress={() => setExtensionMode('none')}
                  fullWidth
                  style={{ marginTop: spacing.sm }}
                />
              ) : null}
            </Animated.View>
          ) : null}

          {view.showExtensionCustom ? (
            <Animated.View
              entering={FadeIn.duration(280)}
              exiting={FadeOut.duration(180)}
            >
              <Text style={[styles.prompt, { textAlign: 'center' }]}>
                How much time?
              </Text>
              <View style={{ height: spacing.md }} />
              <WheelTimePicker
                hours={customHours}
                minutes={customMinutes}
                onChange={({ hours, minutes }) => {
                  setCustomHours(hours);
                  setCustomMinutes(minutes);
                }}
              />
              <View style={{ height: spacing.md }} />
              <PillButton
                label="Done"
                variant="filled"
                onPress={handleAddCustomDone}
                fullWidth
              />
            </Animated.View>
          ) : null}

          {!view.showPrompt &&
          !view.showExtensionChoice &&
          !view.showExtensionCustom ? (
            <Animated.View entering={FadeIn.duration(280)}>
              {view.next ? (
                <>
                  <Text style={styles.upNextLabel}>Up Next:</Text>
                  <View style={styles.upNextRow}>
                    <Text style={styles.upNextTitle} numberOfLines={1}>
                      {view.next.title}
                    </Text>
                    {view.upNextAt ? (
                      <Text style={styles.upNextAt}>
                        at {formatClockTime(view.upNextAt)}
                      </Text>
                    ) : null}
                  </View>
                </>
              ) : (
                <Text style={styles.upNextLabel}>Last task — almost there.</Text>
              )}
            </Animated.View>
          ) : null}
        </View>
      </View>

      <ActionSheet
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        actions={menuActions}
      />

      {/* Pause / Resume */}
      <View style={styles.bottomBar}>
        <PillButton
          variant="outlined"
          surface="dark"
          onPress={handlePause}
          iconOnly
          disabled={
            session.status === 'awaiting_completion' ||
            session.status === 'awaiting_extension'
          }
        >
          <Ionicons
            name={view.isPaused ? 'play' : 'pause'}
            size={20}
            color={colors.text}
          />
        </PillButton>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  headerRow: {
    paddingHorizontal: spacing.pagePadding,
    paddingTop: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  endBtn: {
    padding: 4,
  },
  sessionTitle: {
    color: colors.text,
    fontSize: fontSizes.xs,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  body: {
    paddingHorizontal: spacing.pagePadding,
    paddingTop: spacing.xl,
    flex: 1,
  },
  taskTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  taskTitle: {
    color: colors.text,
    fontSize: fontSizes.xxl,
    fontWeight: '800',
    flex: 1,
    letterSpacing: -1,
  },
  menuBtn: {
    width: 56,
    height: 56,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: alpha(colors.text, 0.55),
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuBtnDisabled: {
    opacity: 0.4,
  },
  minsLeft: {
    color: alpha(colors.text, 0.7),
    fontSize: fontSizes.xs,
    textAlign: 'right',
    marginTop: spacing.sm,
    fontWeight: '500',
  },
  prompt: {
    color: colors.text,
    fontSize: fontSizes.md,
    fontWeight: '800',
    marginBottom: spacing.md,
    letterSpacing: -0.3,
  },
  promptRow: {
    flexDirection: 'row',
  },
  promptSlot: {
    flex: 1,
  },
  upNextLabel: {
    color: colors.text,
    fontSize: fontSizes.xs,
    fontWeight: '700',
    marginBottom: spacing.sm,
  },
  upNextRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  upNextTitle: {
    color: colors.text,
    fontSize: fontSizes.md,
    fontWeight: '800',
    flex: 1,
    letterSpacing: -0.5,
  },
  upNextAt: {
    color: colors.text,
    fontSize: fontSizes.xs,
    fontWeight: '700',
    marginLeft: spacing.md,
  },
  bottomBar: {
    position: 'absolute',
    right: spacing.pagePadding,
    bottom: spacing.lg,
    flexDirection: 'row',
  },
  completionWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.pagePadding,
    gap: spacing.sm,
  },
  completionEmoji: {
    fontSize: 56,
    marginBottom: spacing.sm,
  },
  completionTitle: {
    color: colors.text,
    fontSize: fontSizes.lg,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  completionSub: {
    color: alpha(colors.text, 0.7),
    fontSize: fontSizes.sm,
    fontWeight: '500',
    textAlign: 'center',
  },
});
