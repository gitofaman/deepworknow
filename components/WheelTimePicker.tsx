import { Platform, StyleSheet, View } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import { alpha, colors, fontSizes } from '@/constants/theme';
import { hapticSelect } from '@/lib/haptics';

type Props = {
  hours: number;
  minutes: number;
  onChange: (next: { hours: number; minutes: number }) => void;
  surface?: 'dark' | 'light';
};

const HOURS = Array.from({ length: 13 }, (_, i) => i);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);
const pad = (n: number) => n.toString().padStart(2, '0');

export const WheelTimePicker = ({
  hours,
  minutes,
  onChange,
  surface = 'dark',
}: Props) => {
  const itemColor = surface === 'dark' ? colors.text : colors.background;

  return (
    <View style={styles.container}>
      <View style={styles.column}>
        <Picker
          selectedValue={hours}
          onValueChange={(v) => {
            hapticSelect();
            onChange({ hours: Number(v), minutes });
          }}
          itemStyle={{ color: itemColor, fontSize: fontSizes.md, fontWeight: '700' }}
          style={Platform.OS === 'android' ? { color: itemColor } : undefined}
          dropdownIconColor={itemColor}
        >
          {HOURS.map((h) => (
            <Picker.Item key={h} label={pad(h)} value={h} color={itemColor} />
          ))}
        </Picker>
      </View>
      <View style={styles.colon}>
        <View
          style={[
            styles.colonDot,
            { backgroundColor: alpha(itemColor, 0.85) },
          ]}
        />
        <View
          style={[
            styles.colonDot,
            { backgroundColor: alpha(itemColor, 0.85) },
          ]}
        />
      </View>
      <View style={styles.column}>
        <Picker
          selectedValue={minutes}
          onValueChange={(v) => {
            hapticSelect();
            onChange({ hours, minutes: Number(v) });
          }}
          itemStyle={{ color: itemColor, fontSize: fontSizes.md, fontWeight: '700' }}
          style={Platform.OS === 'android' ? { color: itemColor } : undefined}
          dropdownIconColor={itemColor}
        >
          {MINUTES.map((m) => (
            <Picker.Item key={m} label={pad(m)} value={m} color={itemColor} />
          ))}
        </Picker>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  column: {
    flex: 1,
    maxWidth: 140,
  },
  colon: {
    paddingHorizontal: 8,
    gap: 8,
  },
  colonDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});
