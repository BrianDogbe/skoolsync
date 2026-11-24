import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type {
  AcademicPeriod,
  AcademicSettings,
  Activity,
  AttendanceRecord,
  FeeItem,
  NavSection,
  PaymentRecord,
  Programme,
  SchoolDatabase,
  SchoolProfile,
  Student,
  ThemeMode,
  TimetableSlot,
} from '../types/school';
import { generateStudentIndex } from '../lib/grading';
import { buildSeedDatabase } from '../lib/seed';
import { loadDatabase, loadTheme, saveDatabase, saveTheme } from '../lib/storage';

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'error';
}

interface SchoolContextValue {
  db: SchoolDatabase;
  theme: ThemeMode;
  activeNav: NavSection;
  toast: ToastMessage | null;
  setActiveNav: (nav: NavSection) => void;
  toggleTheme: () => void;
  setThemeMode: (mode: ThemeMode) => void;
  notify: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: () => void;
  upsertStudent: (input: Omit<Student, 'id' | 'index'> & { id?: string; index?: string }) => Student;
  deleteStudent: (id: string) => void;
  addActivity: (input: Omit<Activity, 'id' | 'scores'>) => Activity;
  deleteActivity: (id: string) => void;
  saveActivityScores: (activityId: string, scores: Record<string, number>) => void;
  saveDailyAttendance: (date: string, updates: AttendanceRecord[]) => void;
  addFeeItem: (input: Omit<FeeItem, 'id'>) => void;
  deleteFeeItem: (id: string) => void;
  recordPayment: (input: Omit<PaymentRecord, 'id'>) => void;
  addTimetableSlot: (input: Omit<TimetableSlot, 'id'>) => void;
  deleteTimetableSlot: (id: string) => void;
  updateSchoolProfile: (profile: SchoolProfile) => void;
  updateAcademicSettings: (settings: AcademicSettings) => void;
  addProgramme: (programme: Programme) => void;
  addPeriod: (period: Omit<AcademicPeriod, 'id'>) => void;
  replaceDatabase: (nextDb: SchoolDatabase) => void;
  resetDemoData: () => void;
}

const SchoolContext = createContext<SchoolContextValue | null>(null);

export function SchoolProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<SchoolDatabase>(() => loadDatabase());
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [activeNav, setActiveNav] = useState<NavSection>('overview');
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    saveDatabase(db);
  }, [db]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('theme-switching');
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    void window.getComputedStyle(root).backgroundColor;
    root.classList.remove('theme-switching');
    saveTheme(theme);
  }, [theme]);

  const notify = useCallback((text: string, tone: ToastMessage['tone'] = 'success') => {
    const id = Date.now();
    setToast({ id, text, tone });
    window.setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current));
    }, 3200);
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);

  const toggleTheme = useCallback(() => {
    setTheme((curr) => (curr === 'light' ? 'dark' : 'light'));
  }, []);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    setTheme(mode);
  }, []);

  const upsertStudent = useCallback(
    (input: Omit<Student, 'id' | 'index'> & { id?: string; index?: string }): Student => {
      let saved: Student | null = null;
      setDb((prev) => {
        if (input.id) {
          const existing = prev.students.find((s) => s.id === input.id);
          const updated: Student = {
            ...input,
            id: input.id,
            index: input.index || existing?.index || 'ACA-GEN-000',
          };
          saved = updated;
          return {
            ...prev,
            students: prev.students.map((s) => (s.id === input.id ? updated : s)),
          };
        }

        const gen = generateStudentIndex(prev, input.programme, input.enrolled);
        const created: Student = {
          ...input,
          id: `stu-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          index: gen.index,
        };
        saved = created;
        return {
          ...prev,
          students: [created, ...prev.students],
          counters: {
            ...prev.counters,
            [gen.counterKey]: gen.nextCount,
          },
        };
      });
      notify(input.id ? 'Student record updated.' : 'Student enrolled successfully.');
      return saved!;
    },
    [notify]
  );

  const deleteStudent = useCallback(
    (id: string) => {
      setDb((prev) => ({
        ...prev,
        students: prev.students.filter((s) => s.id !== id),
        attendance: prev.attendance.filter((a) => a.studentId !== id),
        payments: prev.payments.filter((p) => p.studentId !== id),
      }));
      notify('Student removed from registry.', 'info');
    },
    [notify]
  );

  const addActivity = useCallback(
    (input: Omit<Activity, 'id' | 'scores'>): Activity => {
      const created: Activity = {
        ...input,
        id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        scores: {},
      };
      setDb((prev) => ({
        ...prev,
        activities: [created, ...prev.activities],
      }));
      notify(`Created activity "${created.title}".`);
      return created;
    },
    [notify]
  );

  const deleteActivity = useCallback(
    (id: string) => {
      setDb((prev) => ({
        ...prev,
        activities: prev.activities.filter((a) => a.id !== id),
      }));
      notify('Activity deleted.', 'info');
    },
    [notify]
  );

  const saveActivityScores = useCallback(
    (activityId: string, scores: Record<string, number>) => {
      setDb((prev) => ({
        ...prev,
        activities: prev.activities.map((act) =>
          act.id === activityId ? { ...act, scores } : act
        ),
      }));
      notify('Scores saved and grades recalculated.');
    },
    [notify]
  );

  const saveDailyAttendance = useCallback(
    (date: string, updates: AttendanceRecord[]) => {
      const updatedIds = new Set(updates.map((u) => u.studentId));
      setDb((prev) => ({
        ...prev,
        attendance: [
          ...prev.attendance.filter((r) => !(r.date === date && updatedIds.has(r.studentId))),
          ...updates,
        ],
      }));
      notify(`Attendance saved for ${date}.`);
    },
    [notify]
  );

  const addFeeItem = useCallback(
    (input: Omit<FeeItem, 'id'>) => {
      const created: FeeItem = {
        ...input,
        id: `fee-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      };
      setDb((prev) => ({ ...prev, fees: [...prev.fees, created] }));
      notify(`Added fee item "${created.label}".`);
    },
    [notify]
  );

  const deleteFeeItem = useCallback(
    (id: string) => {
      setDb((prev) => ({ ...prev, fees: prev.fees.filter((f) => f.id !== id) }));
      notify('Fee item removed.', 'info');
    },
    [notify]
  );

  const recordPayment = useCallback(
    (input: Omit<PaymentRecord, 'id'>) => {
      const created: PaymentRecord = {
        ...input,
        id: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      };
      setDb((prev) => ({ ...prev, payments: [created, ...prev.payments] }));
      notify('Fee payment recorded.');
    },
    [notify]
  );

  const addTimetableSlot = useCallback(
    (input: Omit<TimetableSlot, 'id'>) => {
      const created: TimetableSlot = {
        ...input,
        id: `tt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      };
      setDb((prev) => ({ ...prev, timetable: [...prev.timetable, created] }));
      notify(`Scheduled "${created.subject}".`);
    },
    [notify]
  );

  const deleteTimetableSlot = useCallback(
    (id: string) => {
      setDb((prev) => ({
        ...prev,
        timetable: prev.timetable.filter((slot) => slot.id !== id),
      }));
      notify('Class removed from timetable.', 'info');
    },
    [notify]
  );

  const updateSchoolProfile = useCallback(
    (profile: SchoolProfile) => {
      setDb((prev) => ({ ...prev, school: profile }));
      notify('School profile updated.');
    },
    [notify]
  );

  const updateAcademicSettings = useCallback(
    (settings: AcademicSettings) => {
      setDb((prev) => ({
        ...prev,
        settings,
        periods: prev.periods.map((period) =>
          period.assessmentMode === 'STANDARD'
            ? { ...period, caSplit: settings.caSplit, examSplit: settings.examSplit }
            : period
        ),
      }));
      notify('Academic grading rules saved.');
    },
    [notify]
  );

  const addProgramme = useCallback(
    (programme: Programme) => {
      setDb((prev) => ({ ...prev, programmes: [...prev.programmes, programme] }));
      notify(`Added programme "${programme.name}".`);
    },
    [notify]
  );

  const addPeriod = useCallback(
    (period: Omit<AcademicPeriod, 'id'>) => {
      const created: AcademicPeriod = {
        ...period,
        id: `p-${Date.now()}`,
      };
      setDb((prev) => ({ ...prev, periods: [...prev.periods, created] }));
      notify(`Created academic period "${created.name}".`);
    },
    [notify]
  );

  const replaceDatabase = useCallback(
    (nextDb: SchoolDatabase) => {
      setDb(nextDb);
      notify('Workspace backup restored.');
    },
    [notify]
  );

  const resetDemoData = useCallback(() => {
    setDb(buildSeedDatabase());
    notify('Sample school data restored.', 'info');
  }, [notify]);

  const value = useMemo<SchoolContextValue>(
    () => ({
      db,
      theme,
      activeNav,
      toast,
      setActiveNav,
      toggleTheme,
      setThemeMode,
      notify,
      dismissToast,
      upsertStudent,
      deleteStudent,
      addActivity,
      deleteActivity,
      saveActivityScores,
      saveDailyAttendance,
      addFeeItem,
      deleteFeeItem,
      recordPayment,
      addTimetableSlot,
      deleteTimetableSlot,
      updateSchoolProfile,
      updateAcademicSettings,
      addProgramme,
      addPeriod,
      replaceDatabase,
      resetDemoData,
    }),
    [
      db,
      theme,
      activeNav,
      toast,
      toggleTheme,
      setThemeMode,
      notify,
      dismissToast,
      upsertStudent,
      deleteStudent,
      addActivity,
      deleteActivity,
      saveActivityScores,
      saveDailyAttendance,
      addFeeItem,
      deleteFeeItem,
      recordPayment,
      addTimetableSlot,
      deleteTimetableSlot,
      updateSchoolProfile,
      updateAcademicSettings,
      addProgramme,
      addPeriod,
      replaceDatabase,
      resetDemoData,
    ]
  );

  return <SchoolContext.Provider value={value}>{children}</SchoolContext.Provider>;
}

export function useSchool(): SchoolContextValue {
  const ctx = useContext(SchoolContext);
  if (!ctx) {
    throw new Error('useSchool must be used inside SchoolProvider');
  }
  return ctx;
}
