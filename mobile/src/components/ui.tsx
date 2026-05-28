import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { useTheme } from '../context/ThemeContext';

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const { theme } = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: theme.surface,
          borderColor: theme.border,
          borderWidth: StyleSheet.hairlineWidth,
          borderRadius: 14,
          padding: 16,
        },
        style,
      ]}>
      {children}
    </View>
  );
}

export function Button({
  title,
  onPress,
  loading,
  variant = 'primary',
}: {
  title: string;
  onPress: () => void;
  loading?: boolean;
  variant?: 'primary' | 'ghost' | 'danger';
}) {
  const { theme } = useTheme();
  const bg =
    variant === 'primary' ? theme.accent : variant === 'danger' ? theme.loss : 'transparent';
  const fg = variant === 'ghost' ? theme.text : '#fff';
  return (
    <Pressable
      onPress={onPress}
      disabled={loading}
      style={({ pressed }) => ({
        backgroundColor: bg,
        borderColor: variant === 'ghost' ? theme.border : 'transparent',
        borderWidth: variant === 'ghost' ? StyleSheet.hairlineWidth : 0,
        opacity: pressed || loading ? 0.7 : 1,
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderRadius: 10,
        alignItems: 'center',
      })}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <Text style={{ color: fg, fontWeight: '600' }}>{title}</Text>
      )}
    </Pressable>
  );
}

export function Input(props: TextInputProps) {
  const { theme } = useTheme();
  return (
    <TextInput
      placeholderTextColor={theme.textMuted}
      {...props}
      style={[
        {
          backgroundColor: theme.surfaceAlt,
          borderColor: theme.border,
          borderWidth: StyleSheet.hairlineWidth,
          color: theme.text,
          borderRadius: 10,
          paddingHorizontal: 12,
          paddingVertical: 12,
          fontSize: 15,
        },
        props.style,
      ]}
    />
  );
}

export function PnLText({ value, size = 16 }: { value: number; size?: number }) {
  const { theme } = useTheme();
  const color = value > 0 ? theme.profit : value < 0 ? theme.loss : theme.textMuted;
  const sign = value > 0 ? '+' : '';
  return (
    <Text style={{ color, fontWeight: '700', fontSize: size }}>
      {sign}
      {value.toFixed(2)}
    </Text>
  );
}

export function Row({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return (
    <View
      style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, style]}>
      {children}
    </View>
  );
}
