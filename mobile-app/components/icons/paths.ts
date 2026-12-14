export type IconName =
  | 'siren'
  | 'fireAlarm'
  | 'glassBreaking'
  | 'babyCrying'
  | 'doorKnock'
  | 'doorbell'
  | 'ear'
  | 'history'
  | 'settings'
  | 'moon'
  | 'message'
  | 'play'
  | 'chevron'
  | 'check'
  | 'close'
  | 'warning'
  | 'stop'
  | 'location'
  | 'eye'
  | 'eyeOff'
  | 'volume'
  | 'mic';

const circle = (cx: number, cy: number, r: number) =>
  `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;

function gear(): string {
  const point = (r: number, deg: number) => {
    const a = ((deg - 90) * Math.PI) / 180;
    return `${(12 + r * Math.cos(a)).toFixed(2)} ${(12 + r * Math.sin(a)).toFixed(2)}`;
  };
  const points: string[] = [];
  for (let k = 0; k < 8; k++) {
    const c = k * 45;
    points.push(point(6.9, c - 15), point(9.3, c - 8), point(9.3, c + 8), point(6.9, c + 15));
  }
  return `M${points.join('L')}z`;
}

export const ICON_PATHS: Record<IconName, readonly string[]> = {
  siren: ['M7 17v-4.5a5 5 0 0 1 10 0V17', 'M5 17h14v3H5z', 'M12 3v1.5M5.6 5.6l1 1M18.4 5.6l-1 1'],
  fireAlarm: [
    'M12 21a6 6 0 0 0 6-6c0-4-3-6-4-10-2.5 2-3 4-3 6-1-.5-2-1.5-2-3-1.5 1.5-3 3.8-3 7a6 6 0 0 0 6 6z',
  ],
  glassBreaking: ['M8 3h8l-.5 6a3.5 3.5 0 0 1-7 0z', 'M12 12.5V20M9 20h6', 'M11.2 4l1.4 2.4L11 8.2'],
  babyCrying: [
    circle(12, 12.5, 8),
    'M8.5 11c.5-.6 1.5-.6 2 0M13.5 11c.5-.6 1.5-.6 2 0',
    'M10.4 15.6a1.6 1.2 0 1 0 3.2 0a1.6 1.2 0 1 0 -3.2 0',
  ],
  doorKnock: [
    'M4 21V4.5A1.5 1.5 0 0 1 5.5 3h7A1.5 1.5 0 0 1 14 4.5V21M2.5 21h13',
    'M17.5 9a3 3 0 0 1 0 5M20 7a6 6 0 0 1 0 9',
  ],
  doorbell: ['M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z', 'M10 20.5a2 2 0 0 0 4 0M12 3v2'],
  ear: [
    'M7 9a5.5 5.5 0 1 1 11 0c0 3.2-2.6 4-2.6 7a3.4 3.4 0 0 1-6.6 1',
    'M10.2 9.2a2.3 2.3 0 0 1 4.6 0c0 1.4-1.4 1.9-1.4 3.3',
  ],
  // A clock with an arrow turning back.
  history: ['M3.5 12A8.5 8.5 0 1 0 4.64 7.75', 'M4.64 3.6v4.15h4.15', 'M12 7.5v4.5l3 2'],
  settings: [gear(), circle(12, 12, 3)],
  moon: ['M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z'],
  message: ['M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v9a1.5 1.5 0 0 1-1.5 1.5H9l-5 4z'],
  play: ['M8 5.5v13l10-6.5z'],
  chevron: ['M9 6l6 6-6 6'],
  check: ['M5 12.5l4.5 4.5L19 7'],
  close: ['M6 6l12 12M18 6L6 18'],
  warning: ['M12 4l9 16H3z', 'M12 10v4.5', 'M12 17.5v.01'],
  stop: ['M7.5 7.5h9v9h-9z'],
  location: ['M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21z', circle(12, 9.5, 2.5)],
  eye: ['M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12z', circle(12, 12, 3)],
  eyeOff: [
    'M3.5 3.5l17 17',
    'M9.9 5.8A9.8 9.8 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16.6 16.6 0 0 1-2.6 3.6M6.4 6.9C3.9 8.6 2.5 12 2.5 12s3.5 6.5 9.5 6.5c1.5 0 2.9-.4 4.1-1',
    'M9.9 9.9a3 3 0 0 0 4.2 4.2',
  ],
  volume: ['M4 9.5h3.5L12 5.5v13l-4.5-4H4z', 'M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11'],
  mic: ['M9 6a3 3 0 0 1 6 0v5.5a3 3 0 0 1-6 0z', 'M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6'],
};
