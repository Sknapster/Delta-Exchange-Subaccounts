import React from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';

export type Bar = { date: string; value: number };

/**
 * Minimal vertical bar chart drawn with Views (no svg / chart lib dependency).
 * Bars grow up from a horizontal baseline for profits, and down for losses.
 */
export function BarChart({
  data,
  height = 120,
  showLabels = true,
}: {
  data: Bar[];
  height?: number;
  showLabels?: boolean;
}) {
  const { theme } = useTheme();
  const max = Math.max(1, ...data.map((d) => Math.abs(d.value)));
  const halfH = height / 2;

  const fmtDate = (s: string) => {
    if (!s || s.length < 10) return s;
    return s.slice(5); // MM-DD
  };

  return (
    <View>
      <View style={{ height, position: 'relative', flexDirection: 'row', alignItems: 'center' }}>
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: halfH - 0.5,
            height: 1,
            backgroundColor: theme.border,
          }}
        />
        {data.map((d, i) => {
          const isProfit = d.value >= 0;
          const barH = Math.max(d.value === 0 ? 0 : 2, (Math.abs(d.value) / max) * (halfH - 2));
          return (
            <View key={`${d.date}-${i}`} style={{ flex: 1, height, justifyContent: 'center' }}>
              <View
                style={{
                  position: 'absolute',
                  left: 1,
                  right: 1,
                  height: barH,
                  top: isProfit ? halfH - barH : halfH,
                  backgroundColor: isProfit ? theme.profit : theme.loss,
                  opacity: d.value === 0 ? 0.25 : 1,
                  borderRadius: 2,
                }}
              />
            </View>
          );
        })}
      </View>
      {showLabels && data.length > 0 && (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
          <Text style={{ color: theme.textMuted, fontSize: 11 }}>{fmtDate(data[0].date)}</Text>
          {data.length > 2 && (
            <Text style={{ color: theme.textMuted, fontSize: 11 }}>
              {fmtDate(data[Math.floor(data.length / 2)].date)}
            </Text>
          )}
          <Text style={{ color: theme.textMuted, fontSize: 11 }}>
            {fmtDate(data[data.length - 1].date)}
          </Text>
        </View>
      )}
    </View>
  );
}
