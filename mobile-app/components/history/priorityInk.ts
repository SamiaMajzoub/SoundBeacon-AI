import { PrioritySignal, type ColorScheme, type Priority } from '@/config/theme';

// Deeper than the alert fills so they stay readable on light backgrounds.
const LIGHT: Record<Priority, string> = {
  urgent: '#B4231B',
  important: '#9A5300',
  info: '#3A5FCF',
  none: '#5F6680',
};

export function priorityInk(priority: Priority, scheme: ColorScheme): string {
  return scheme === 'dark' ? PrioritySignal[priority] : LIGHT[priority];
}

export function priorityTint(priority: Priority, scheme: ColorScheme): string {
  return `${priorityInk(priority, scheme)}26`;
}
