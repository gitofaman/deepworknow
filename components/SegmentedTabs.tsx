import { Pressable, StyleSheet, Text, View } from 'react-native';
import { alpha, colors, radius, spacing } from '@/constants/theme';

type Props<T extends string> = {
  value: T;
  options: { label: string; value: T }[];
  onChange: (value: T) => void;
};

export const SegmentedTabs = <T extends string>({
  value,
  options,
  onChange,
}: Props<T>) => (
  <View style={styles.wrap}>
    {options.map((opt) => {
      const active = opt.value === value;
      return (
        <Pressable
          key={opt.value}
          onPress={() => onChange(opt.value)}
          style={[styles.tab, active && styles.tabActive]}
        >
          <Text style={[styles.label, active && styles.labelActive]}>
            {opt.label}
          </Text>
        </Pressable>
      );
    })}
  </View>
);

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: radius.pill,
    backgroundColor: alpha(colors.text, 0.06),
    borderWidth: 1,
    borderColor: alpha(colors.text, 0.08),
    gap: 4,
  },
  tab: {
    flex: 1,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    borderRadius: radius.pill,
  },
  tabActive: {
    backgroundColor: alpha(colors.text, 0.15),
  },
  label: {
    color: alpha(colors.text, 0.6),
    fontSize: 14,
    fontWeight: '600',
  },
  labelActive: {
    color: colors.text,
  },
});
