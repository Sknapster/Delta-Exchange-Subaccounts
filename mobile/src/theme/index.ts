// Minimalistic, modern palette. Profit = green, Loss = red.
export const lightTheme = {
  mode: 'light' as const,
  bg: '#F7F7F8',
  surface: '#FFFFFF',
  surfaceAlt: '#F0F0F2',
  border: '#E5E5EA',
  text: '#0A0A0A',
  textMuted: '#6B7280',
  accent: '#0A84FF',
  profit: '#16A34A',
  loss: '#DC2626',
};

export const darkTheme = {
  mode: 'dark' as const,
  bg: '#0B0B0D',
  surface: '#15161A',
  surfaceAlt: '#1C1D22',
  border: '#27282E',
  text: '#F5F5F7',
  textMuted: '#9CA3AF',
  accent: '#0A84FF',
  profit: '#22C55E',
  loss: '#EF4444',
};

export type Theme = typeof lightTheme;
