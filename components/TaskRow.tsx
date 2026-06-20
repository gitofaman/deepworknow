import { useEffect, useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { alpha, colors, fontSizes, radius, spacing } from '@/constants/theme';
import type { Task } from '@/types';
import { hapticTap } from '@/lib/haptics';

type Props = {
  task: Task;
  onChange: (next: Task) => void;
  onDelete: () => void;
  onLongPressDrag?: () => void;
  isDragging?: boolean;
};

const clampHours = (n: number) => Math.max(0, Math.min(12, Math.floor(n || 0)));
const clampMinutes = (n: number) =>
  Math.max(0, Math.min(59, Math.floor(n || 0)));

export const TaskRow = ({
  task,
  onChange,
  onDelete,
  onLongPressDrag,
  isDragging,
}: Props) => {
  const titleRef = useRef<TextInput>(null);
  const [title, setTitle] = useState(task.title);
  const [hh, setHh] = useState(pad(task.hours));
  const [mm, setMm] = useState(pad(task.minutes));

  // sync if upstream changes (e.g., after reorder)
  useEffect(() => setTitle(task.title), [task.title]);
  useEffect(() => setHh(pad(task.hours)), [task.hours]);
  useEffect(() => setMm(pad(task.minutes)), [task.minutes]);

  const commitTitle = () => {
    const next = title.trim().length ? title : 'Untitled';
    onChange({ ...task, title: next });
  };
  const commitHours = () => {
    const n = clampHours(parseInt(hh || '0', 10));
    setHh(pad(n));
    onChange({ ...task, hours: n });
  };
  const commitMinutes = () => {
    const n = clampMinutes(parseInt(mm || '0', 10));
    setMm(pad(n));
    onChange({ ...task, minutes: n });
  };

  return (
    <View style={[styles.row, isDragging && styles.dragging]}>
      {onLongPressDrag ? (
        <Pressable
          onLongPress={() => {
            hapticTap();
            onLongPressDrag();
          }}
          delayLongPress={150}
          hitSlop={10}
          style={styles.dragHandle}
          accessibilityLabel="Drag to reorder"
        >
          <Ionicons
            name="reorder-three"
            size={22}
            color={alpha(colors.text, 0.5)}
          />
        </Pressable>
      ) : null}
      <View style={styles.titleWrap}>
        <Pressable
          hitSlop={8}
          onPress={() => titleRef.current?.focus()}
          accessibilityLabel="Edit task name"
        >
          <Ionicons name="pencil" size={14} color={alpha(colors.text, 0.45)} />
        </Pressable>
        <TextInput
          ref={titleRef}
          value={title}
          onChangeText={setTitle}
          onBlur={commitTitle}
          onSubmitEditing={commitTitle}
          style={styles.titleInput}
          placeholder="Task"
          placeholderTextColor={alpha(colors.text, 0.5)}
          returnKeyType="done"
          maxLength={60}
        />
      </View>
      <View style={styles.right}>
        <TimeField
          value={hh}
          onChangeText={setHh}
          onBlur={commitHours}
          maxLength={2}
        />
        <Text style={styles.colon}>:</Text>
        <TimeField
          value={mm}
          onChangeText={setMm}
          onBlur={commitMinutes}
          maxLength={2}
        />
        <Pressable hitSlop={12} onPress={onDelete} style={styles.deleteBtn}>
          <Ionicons
            name="close-circle"
            size={22}
            color={alpha(colors.text, 0.7)}
          />
        </Pressable>
      </View>
    </View>
  );
};

const TimeField = (props: TextInputProps) => (
  <TextInput
    {...props}
    keyboardType="number-pad"
    style={styles.timeInput}
    selectTextOnFocus
  />
);

const pad = (n: number) => Math.max(0, Math.floor(n)).toString().padStart(2, '0');

const styles = StyleSheet.create({
  row: {
    backgroundColor: colors.background,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  dragging: {
    opacity: 0.85,
    transform: [{ scale: 1.02 }],
  },
  dragHandle: {
    marginRight: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  titleInput: {
    flex: 1,
    color: colors.text,
    fontSize: fontSizes.xs,
    fontWeight: '700',
    paddingVertical: 0,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  timeInput: {
    color: colors.text,
    fontSize: fontSizes.xs,
    fontWeight: '600',
    minWidth: 24,
    textAlign: 'center',
    paddingVertical: 0,
  },
  colon: {
    color: colors.text,
    fontSize: fontSizes.xs,
    fontWeight: '600',
    marginHorizontal: 2,
  },
  deleteBtn: {
    marginLeft: spacing.sm,
  },
});
