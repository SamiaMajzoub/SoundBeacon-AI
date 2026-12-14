import { expect, test } from '@jest/globals';
import { Colors, Night, PriorityColors, PrioritySignal } from '@/config/theme';

function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const priorities = ['urgent', 'important', 'info', 'none'] as const;

test.each([
  ['light text', Colors.light.text, Colors.light.background],
  ['light muted', Colors.light.textMuted, Colors.light.background],
  ['light muted on surface', Colors.light.textMuted, Colors.light.surface],
  ['light accent button', Colors.light.onAccent, Colors.light.accent],
  ['dark text', Colors.dark.text, Colors.dark.background],
  ['dark muted', Colors.dark.textMuted, Colors.dark.background],
  ['dark muted on surface', Colors.dark.textMuted, Colors.dark.surface],
  ['dark accent button', Colors.dark.onAccent, Colors.dark.accent],
  ['night muted', Night.muted, Night.background],
  ['night start button', Night.onSignal, Night.signal],
  ...priorities.map(
    (p) => [`fill ${p}`, PriorityColors[p].foreground, PriorityColors[p].background] as const,
  ),
])('%s meets WCAG AA', (_name, fg, bg) => {
  expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
});

test('signal colors are readable on the night background', () => {
  for (const p of priorities) {
    expect(contrast(PrioritySignal[p], Night.background)).toBeGreaterThanOrEqual(4.5);
  }
});
