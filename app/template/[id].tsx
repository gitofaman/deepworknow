import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import DraggableFlatList, {
  type RenderItemParams,
  ScaleDecorator,
} from 'react-native-draggable-flatlist';
import { alpha, colors, fontSizes, radius, spacing } from '@/constants/theme';
import { PillButton } from '@/components/PillButton';
import { TaskRow } from '@/components/TaskRow';
import {
  buildSessionFromTemplate,
  finalizeRun,
  sessionOverallProgress,
  syncSessionWithTasks,
} from '@/lib/session';
import { newId } from '@/lib/id';
import {
  clearActiveSession,
  getActiveSession,
  getTemplateById,
  getTemplates,
  saveActiveSession,
  updateTemplateProgress,
  upsertTemplate,
} from '@/services/storage';
import { repo } from '@/services/repository';
import type { ActiveSession, SessionTask, Task, Template } from '@/types';
import { hapticTap } from '@/lib/haptics';

const makeDefaultName = (existingCount: number) => {
  const now = new Date();
  const date = `${now.getDate()} ${now.toLocaleString('en-US', {
    month: 'long',
  })} ${now.getFullYear()}`;
  return `Session ${date} #${existingCount + 1}`;
};

const pad2 = (n: number) =>
  Math.max(0, Math.floor(n)).toString().padStart(2, '0');

// Project a live session task back into editable template-task fields.
const sessionTaskToTask = (t: SessionTask): Task => ({
  id: t.id,
  title: t.title,
  hours: Math.floor(t.totalSeconds / 3600),
  minutes: Math.floor((t.totalSeconds % 3600) / 60),
});

export default function TemplateEditor() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string; new?: string }>();
  const isNew = params.new === '1';

  const [name, setName] = useState('');
  const [tasks, setTasks] = useState<Task[]>([]);
  const [createdAt, setCreatedAt] = useState<number | null>(null);
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const load = async () => {
      let baseTasks: Task[] = [];
      if (isNew) {
        const all = await getTemplates();
        setName(makeDefaultName(all.length));
        setCreatedAt(Date.now());
      } else {
        const t = await getTemplateById(params.id);
        if (t) {
          setName(t.name);
          baseTasks = t.tasks;
          setCreatedAt(t.createdAt);
        } else {
          setName(makeDefaultName(0));
          setCreatedAt(Date.now());
        }
      }
      // If an editable session exists for this template, drive the editor from
      // its live tasks (durations reflect any extensions; completed are locked).
      const s = isNew ? null : await getActiveSession();
      if (
        s &&
        s.templateId === params.id &&
        (s.status === 'running' ||
          s.status === 'paused' ||
          s.status === 'postponed')
      ) {
        setSession(s);
        setTasks(s.tasks.map(sessionTaskToTask));
      } else {
        setSession(null);
        setTasks(baseTasks);
      }
      setLoaded(true);
    };
    load();
  }, [isNew, params.id]);

  const buildTemplate = useCallback(
    (): Template => ({
      id: params.id,
      name: name.trim() || makeDefaultName(0),
      tasks,
      createdAt: createdAt ?? Date.now(),
      updatedAt: Date.now(),
      deletedAt: null,
    }),
    [name, tasks, createdAt, params.id],
  );

  const nameInputRef = useRef<TextInput>(null);
  const listRef = useRef<{ scrollToEnd: (p?: { animated?: boolean }) => void } | null>(null);

  const handleAddTask = () => {
    hapticTap();
    setTasks((prev) => [
      ...prev,
      {
        id: newId(),
        title: `Task ${prev.length + 1}`,
        hours: 0,
        minutes: 30,
      },
    ]);
    // Wait for the new row to render before scrolling so it actually exists.
    requestAnimationFrame(() => {
      listRef.current?.scrollToEnd({ animated: true });
    });
  };

  const handleSave = async () => {
    Keyboard.dismiss();
    const template = buildTemplate();
    await upsertTemplate(template);
    // Apply the edits to the live session too (completed tasks stay locked;
    // partial tasks keep their time; removed tasks are dropped).
    if (session) {
      const synced = {
        ...syncSessionWithTasks(session, tasks, Date.now()),
        templateName: template.name,
      };
      await saveActiveSession(synced);
      await updateTemplateProgress(
        template.id,
        sessionOverallProgress(synced, Date.now()),
      );
    }
    router.back();
  };

  // Leave without saving. New templates are only persisted on Save/Play, so
  // backing out of one simply discards it; edits to an existing one are dropped.
  const handleBack = () => {
    Keyboard.dismiss();
    router.back();
  };

  const handlePlay = async () => {
    Keyboard.dismiss();
    const t = buildTemplate();
    await upsertTemplate(t);
    // If a previous in-flight session is about to be discarded, log it as a
    // partial run so its time is not lost.
    const prior = await getActiveSession();
    if (prior) {
      const run = finalizeRun(prior, Date.now());
      if (run) await repo.appendRun(run);
    }
    const session = buildSessionFromTemplate(t);
    await clearActiveSession();
    await saveActiveSession(session);
    router.replace(`/session/${t.id}`);
  };

  const canRun = useMemo(
    () =>
      tasks.length > 0 &&
      tasks.some((t) => t.hours * 3600 + t.minutes * 60 > 0),
    [tasks],
  );

  // Completed tasks of the live session are locked: shown but not draggable,
  // editable, or removable. Everything else is freely editable.
  const lockedIds = useMemo(
    () =>
      new Set(
        session ? session.tasks.filter((t) => t.completed).map((t) => t.id) : [],
      ),
    [session],
  );
  const lockedTasks = useMemo(
    () => tasks.filter((t) => lockedIds.has(t.id)),
    [tasks, lockedIds],
  );
  const editableTasks = useMemo(
    () => tasks.filter((t) => !lockedIds.has(t.id)),
    [tasks, lockedIds],
  );

  const showPlay = !session && canRun;
  const showSave = !!session || canRun;

  const renderItem = ({ item, drag, isActive }: RenderItemParams<Task>) => (
    <ScaleDecorator>
      <TaskRow
        task={item}
        isDragging={isActive}
        onLongPressDrag={drag}
        onChange={(next) =>
          setTasks((prev) => prev.map((t) => (t.id === item.id ? next : t)))
        }
        onDelete={() =>
          setTasks((prev) => prev.filter((t) => t.id !== item.id))
        }
      />
    </ScaleDecorator>
  );

  if (!loaded) {
    return <View style={[styles.container]} />;
  }

  return (
    <SafeAreaView
      style={styles.container}
      edges={['top', 'bottom', 'left', 'right']}
    >
      <View style={styles.topBar}>
        <Pressable
          hitSlop={14}
          onPress={handleBack}
          style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.6 }]}
        >
          <Ionicons name="chevron-back" size={22} color={colors.background} />
          <Text style={styles.backLabel}>Discard</Text>
        </Pressable>
      </View>
      <View style={styles.header}>
        <TextInput
          ref={nameInputRef}
          value={name}
          onChangeText={setName}
          style={styles.title}
          placeholder="Deep Work"
          placeholderTextColor={alpha(colors.background, 0.4)}
          returnKeyType="done"
          maxLength={40}
        />
        <Pressable
          hitSlop={12}
          onPress={() => nameInputRef.current?.focus()}
          accessibilityLabel="Edit session name"
          style={styles.titleEditBtn}
        >
          <Ionicons name="pencil" size={18} color={alpha(colors.background, 0.6)} />
        </Pressable>
      </View>

      <View style={styles.listWrap}>
        <DraggableFlatList
          ref={listRef as never}
          data={editableTasks}
          keyExtractor={(t) => t.id}
          onDragEnd={({ data }) => setTasks([...lockedTasks, ...data])}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
          ListHeaderComponent={
            lockedTasks.length ? (
              <View style={styles.lockedWrap}>
                {lockedTasks.map((t) => (
                  <LockedTaskRow key={t.id} task={t} />
                ))}
              </View>
            ) : null
          }
        />
      </View>

      <View style={styles.stickyBottom}>
        <AddTaskButton onPress={handleAddTask} />
        {showPlay || showSave ? (
          <View style={styles.bottomBar}>
            {showPlay ? (
              <View style={styles.btnSlot}>
                <PillButton
                  variant="outlined"
                  surface="light"
                  onPress={handlePlay}
                  fullWidth
                >
                  <Ionicons name="play" size={20} color={colors.background} />
                </PillButton>
              </View>
            ) : null}
            {showSave ? (
              <View style={styles.btnSlot}>
                <PillButton
                  variant="outlined"
                  surface="light"
                  onPress={handleSave}
                  fullWidth
                >
                  <Ionicons
                    name="save-outline"
                    size={20}
                    color={colors.background}
                  />
                </PillButton>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const AddTaskButton = ({ onPress }: { onPress: () => void }) => (
  <Pressable
    onPress={onPress}
    style={({ pressed }) => [styles.addBtn, pressed && { opacity: 0.7 }]}
  >
    <Ionicons name="add" size={22} color={colors.background} />
  </Pressable>
);

// Read-only row for a completed task — locked from edits while a session runs.
const LockedTaskRow = ({ task }: { task: Task }) => (
  <View style={styles.lockedRow}>
    <Ionicons name="checkmark-circle" size={20} color={colors.text} />
    <Text style={styles.lockedTitle} numberOfLines={1}>
      {task.title}
    </Text>
    <Text style={styles.lockedTime}>
      {pad2(task.hours)}:{pad2(task.minutes)}
    </Text>
    <Ionicons name="lock-closed" size={15} color={colors.text} />
  </View>
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.text,
  },
  topBar: {
    paddingHorizontal: spacing.pagePadding,
    paddingTop: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: -4,
    paddingVertical: 4,
  },
  backLabel: {
    color: colors.background,
    fontSize: fontSizes.xs,
    fontWeight: '700',
    marginLeft: 2,
  },
  header: {
    paddingHorizontal: spacing.pagePadding,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    flex: 1,
    color: colors.background,
    fontSize: fontSizes.sm,
    fontWeight: '800',
    letterSpacing: -0.5,
    paddingVertical: 0,
  },
  titleEditBtn: {
    padding: 2,
  },
  listWrap: {
    flex: 1,
  },
  lockedWrap: {
    gap: spacing.sm,
    paddingBottom: spacing.sm,
  },
  lockedRow: {
    backgroundColor: colors.background,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    opacity: 0.55,
  },
  lockedTitle: {
    flex: 1,
    color: colors.text,
    fontSize: fontSizes.xs,
    fontWeight: '700',
    textDecorationLine: 'line-through',
  },
  lockedTime: {
    color: colors.text,
    fontSize: fontSizes.xs,
    fontWeight: '600',
  },
  listContent: {
    paddingHorizontal: spacing.pagePadding,
    paddingBottom: spacing.md,
  },
  stickyBottom: {
    paddingHorizontal: spacing.pagePadding,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
    gap: spacing.sm,
    backgroundColor: colors.text,
    borderTopWidth: 1,
    borderTopColor: alpha(colors.background, 0.08),
  },
  addBtn: {
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: alpha(colors.background, 0.55),
    paddingVertical: spacing.md - 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomBar: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  btnSlot: {
    flex: 1,
  },
});
