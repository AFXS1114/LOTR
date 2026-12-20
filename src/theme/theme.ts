// Design tokens. Palette: deep navy (trust, ledgers) with a brass accent (the "lord" in LOTR).
// Status colors are reserved for money state: green = paid, red = overdue, amber = due soon/partial.
export const colors = {
  ink: '#1A2B4A',
  inkDeep: '#12203A',
  brass: '#B7862C',
  brassTint: '#F5EBD2',
  bg: '#F1F3F7',
  surface: '#FFFFFF',
  border: '#DCE1EA',
  text: '#1B2536',
  muted: '#5E6B80',
  faint: '#8A95A8',
  white: '#FFFFFF',
  success: '#1D7A4C',
  successTint: '#DDF0E5',
  danger: '#B3261E',
  dangerTint: '#FBE4E1',
  dangerOnInk: '#FFB4AB',
  warn: '#8F5A00',
  warnTint: '#FAEBC6',
  neutralTint: '#E6E9EF',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { sm: 8, md: 12, pill: 999 };
export type ToneKey =
  | 'text'
  | 'muted'
  | 'faint'
  | 'success'
  | 'danger'
  | 'warn'
  | 'ink'
  | 'white'
  | 'brass'
  | 'dangerOnInk';
