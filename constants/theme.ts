export const colors = {
  background: '#37353F',
  text: '#D1DAD9',
} as const;

export const alpha = (hex: string, a: number) => {
  const v = Math.round(Math.max(0, Math.min(1, a)) * 255)
    .toString(16)
    .padStart(2, '0');
  return `${hex}${v}`;
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 20,
  xl: 32,
  pagePadding: 20,
} as const;

export const fontSizes = {
  xs: 16,
  sm: 24,
  md: 32,
  lg: 40,
  xl: 48,
  xxl: 56,
  xxxl: 64,
} as const;

export const sizing = {
  floatingButtonSize: 60,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  pill: 999,
} as const;

export const timing = {
  fast: 180,
  base: 280,
  slow: 480,
} as const;
