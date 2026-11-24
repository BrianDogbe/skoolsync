import type { SchoolDatabase, Student, ThemeMode } from '../types/school';
import { buildSeedDatabase } from './seed';

const DB_STORAGE_KEY = 'skoolsync.db.v2';
const THEME_STORAGE_KEY = 'skoolsync.theme.v2';

export function isValidSchoolDatabase(value: unknown): value is SchoolDatabase {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<SchoolDatabase>;
  return (
    typeof candidate.school === 'object' &&
    candidate.school !== null &&
    typeof candidate.school.name === 'string' &&
    typeof candidate.settings === 'object' &&
    candidate.settings !== null &&
    Array.isArray(candidate.programmes) &&
    Array.isArray(candidate.periods) &&
    Array.isArray(candidate.types) &&
    Array.isArray(candidate.students) &&
    Array.isArray(candidate.activities) &&
    Array.isArray(candidate.attendance) &&
    Array.isArray(candidate.fees) &&
    Array.isArray(candidate.payments) &&
    Array.isArray(candidate.timetable)
  );
}

export function loadDatabase(): SchoolDatabase {
  if (typeof window === 'undefined') {
    return buildSeedDatabase();
  }
  try {
    const raw = window.localStorage.getItem(DB_STORAGE_KEY);
    if (!raw) return buildSeedDatabase();
    const parsed: unknown = JSON.parse(raw);
    if (isValidSchoolDatabase(parsed)) {
      return parsed;
    }
  } catch {
    // Fallback cleanly to deterministic seed data.
  }
  return buildSeedDatabase();
}

export function saveDatabase(db: SchoolDatabase): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Ignore storage quota errors in restricted environments.
  }
}

export function loadTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // Ignore storage errors.
  }
  return 'light';
}

export function saveTheme(theme: ThemeMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage errors.
  }
}

export function serializeStudentsCsv(students: readonly Student[]): string {
  const headers = [
    'Index',
    'Name',
    'Gender',
    'Programme',
    'Year',
    'Status',
    'Enrolled',
    'Location',
    'Phone',
    'Guardian',
    'Guardian Phone',
  ];

  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = students.map((s) =>
    [
      s.index,
      s.name,
      s.gender,
      s.programme,
      s.year,
      s.status,
      s.enrolled,
      s.location,
      s.phone,
      s.guardian,
      s.guardphone,
    ]
      .map(escapeCell)
      .join(',')
  );

  return [headers.join(','), ...rows].join('\n');
}

export function triggerTextDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
