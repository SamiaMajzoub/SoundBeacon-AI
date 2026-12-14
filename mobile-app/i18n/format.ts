import type { Language } from '@/i18n';
import type { Translations } from '@/i18n/en';

export function formatPercent(value: number, language: Language): string {
  return new Intl.NumberFormat(language, { style: 'percent', maximumFractionDigits: 0 }).format(
    value,
  );
}

export function formatTime(iso: string, language: Language): string {
  return new Date(iso).toLocaleTimeString(language, { hour: 'numeric', minute: '2-digit' });
}

export function formatDateTime(iso: string, language: Language): string {
  const date = new Date(iso);
  const today = new Date();
  const sameDay = date.toDateString() === today.toDateString();
  return sameDay
    ? formatTime(iso, language)
    : date.toLocaleString(language, {
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
      });
}

export function formatAgo(iso: string, nowMs: number, t: Translations, language: Language): string {
  const seconds = Math.max(0, (nowMs - new Date(iso).getTime()) / 1000);
  const number = (n: number) => new Intl.NumberFormat(language).format(n);
  if (seconds < 60) return t.common.justNow;
  if (seconds < 3600) return t.common.minutesAgo(number(Math.floor(seconds / 60)));
  if (seconds < 86400) return t.common.hoursAgo(number(Math.floor(seconds / 3600)));
  return formatDateTime(iso, language);
}
