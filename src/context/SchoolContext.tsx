import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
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
import { newId } from '../lib/ids';
import { buildSeedDatabase } from '../lib/seed';
import { loadTheme, saveDatabase, saveTheme } from '../lib/storage';
import { createRemoteApi, loadRemoteDatabase, type RemoteApi } from '../lib/remote';
import { supabase } from '../lib/supabase';

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'error';
}

type StudentInput = Omit<Student, 'id' | 'index'> & { id?: string; index?: string };

interface SchoolContextValue {
  db: SchoolDatabase;
  theme: ThemeMode;
  activeNav: NavSection;
  toast: ToastMessage | null;
  /** True when data is stored in Supabase and shared between staff. */
  remote: boolean;
  /** Admins can change fees, settings, timetable and delete records. */
  isAdmin: boolean;
  refreshing: boolean;
  setActiveNav: (nav: NavSection) => void;
  toggleTheme: () => void;
  setThemeMode: (mode: ThemeMode) => void;
  notify: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: () => void;
  refresh: () => Promise<void>;
  upsertStudent: (input: StudentInput) => void;
  deleteStudent: (id: string) => void;
  addActivity: (input: Omit<Activity, 'id' | 'scores'>) => void;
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
  /** Remove students, scores, attendance and payments; keep the school's setup. */
  clearStudentRecords: () => void;
}

const SchoolContext = createContext<SchoolContextValue | null>(null);


interface SchoolProviderProps {
  initialDb: SchoolDatabase;
  /** Save changes to Supabase (true) or to this browser's storage (false). */
  remote: boolean;
  /** The school whose data this is (shared mode only). */
  schoolId?: string;
  isAdmin: boolean;
  children: ReactNode;
}

export function SchoolProvider({ initialDb, remote, schoolId, isAdmin, children }: SchoolProviderProps) {
  const [db, setDb] = useState<SchoolDatabase>(initialDb);
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [activeNav, setActiveNav] = useState<NavSection>('overview');
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const dbRef = useRef(db);

  const api = useMemo<RemoteApi | null>(
    () => (remote && supabase && schoolId ? createRemoteApi(supabase, schoolId) : null),
    [remote, schoolId]
  );

  useEffect(() => {
    dbRef.current = db;
    // In shared (remote) mode the database is the source of truth; don't keep a local copy.
    if (!remote) saveDatabase(db);
  }, [db, remote]);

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
    window.setTimeout(
      () => {
        setToast((current) => (current?.id === id ? null : current));
      },
      tone === 'error' ? 6000 : 3200
    );
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);

  const toggleTheme = useCallback(() => {
    setTheme((curr) => (curr === 'light' ? 'dark' : 'light'));
  }, []);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    setTheme(mode);
  }, []);

  /** Apply a change on screen straight away. */
  const commit = useCallback((next: SchoolDatabase) => {
    dbRef.current = next;
    setDb(next);
  }, []);

  const refresh = useCallback(async () => {
    if (!supabase || !remote || !schoolId) return;
    setRefreshing(true);
    try {
      const latest = await loadRemoteDatabase(supabase, schoolId);
      if (latest) commit(latest);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not load the latest data.', 'error');
    } finally {
      setRefreshing(false);
    }
  }, [remote, schoolId, commit, notify]);

  /**
   * Save a change. Locally it is already stored; in shared mode it is sent to
   * Supabase, and if that fails the latest data is reloaded so the screen is accurate.
   */
  const persist = useCallback(
    (task: ((api: RemoteApi) => Promise<void>) | null, successMessage: string, tone: ToastMessage['tone'] = 'success') => {
      if (!api || !task) {
        notify(successMessage, tone);
        return;
      }
      task(api)
        .then(() => notify(successMessage, tone))
        .catch((err: unknown) => {
          const message = err instanceof Error ? err.message : 'Save failed';
          notify(`${message}. Your change was not saved; showing the latest data.`, 'error');
          void refresh();
        });
    },
    [api, notify, refresh]
  );

  const upsertStudent = useCallback(
    (input: StudentInput) => {
      const current = dbRef.current;
      if (input.id) {
        const existing = current.students.find((s) => s.id === input.id);
        const saved: Student = {
          ...input,
          id: input.id,
          index: input.index || existing?.index || `${current.school.prefix}-GEN-000`,
        };
        commit({
          ...current,
          students: current.students.map((s) => (s.id === saved.id ? saved : s)),
        });
        persist((a) => a.updateStudent(saved), 'Student record updated.');
        return;
      }

      const gen = generateStudentIndex(current, input.programme, input.enrolled);
      const id = newId('stu');

      if (!api) {
        const created: Student = { ...input, id, index: gen.index };
        commit({
          ...current,
          students: [created, ...current.students],
          counters: { ...current.counters, [gen.counterKey]: gen.nextCount },
        });
        notify('Student enrolled successfully.');
        return;
      }

      // Shared mode: the database hands out the next index number so two staff
      // enrolling at the same time never get the same one.
      const run = async () => {
        const count = await api.nextIndexNumber(gen.counterKey);
        const prefix = gen.index.slice(0, gen.index.lastIndexOf('-'));
        const created: Student = { ...input, id, index: `${prefix}-${String(count).padStart(3, '0')}` };
        await api.insertStudent(created);
        const latest = dbRef.current;
        commit({
          ...latest,
          students: [created, ...latest.students],
          counters: { ...latest.counters, [gen.counterKey]: count },
        });
      };
      persist(() => run(), 'Student enrolled successfully.');
    },
    [api, commit, notify, persist]
  );

  const deleteStudent = useCallback(
    (id: string) => {
      const current = dbRef.current;
      // Fee payments are financial records and must be kept, so such students can't be deleted.
      if (current.payments.some((p) => p.studentId === id)) {
        notify(
          'This student has fee payment records, which must be kept. Change their status to Graduated or Suspended instead.',
          'error'
        );
        return;
      }
      commit({
        ...current,
        students: current.students.filter((s) => s.id !== id),
        attendance: current.attendance.filter((a) => a.studentId !== id),
        payments: current.payments.filter((p) => p.studentId !== id),
        // Drop the student's marks so class averages only count current students.
        activities: current.activities.map((act) => {
          if (!(id in act.scores)) return act;
          const { [id]: _removed, ...rest } = act.scores;
          return { ...act, scores: rest };
        }),
      });
      persist((a) => a.deleteStudent(id), 'Student removed from registry.', 'info');
    },
    [commit, notify, persist]
  );

  const addActivity = useCallback(
    (input: Omit<Activity, 'id' | 'scores'>) => {
      const created: Activity = { ...input, id: newId('act'), scores: {} };
      const current = dbRef.current;
      commit({ ...current, activities: [created, ...current.activities] });
      persist((a) => a.insertActivity(created), `Created activity "${created.title}".`);
    },
    [commit, persist]
  );

  const deleteActivity = useCallback(
    (id: string) => {
      const current = dbRef.current;
      commit({ ...current, activities: current.activities.filter((a) => a.id !== id) });
      persist((a) => a.deleteActivity(id), 'Activity deleted.', 'info');
    },
    [commit, persist]
  );

  const saveActivityScores = useCallback(
    (activityId: string, scores: Record<string, number>) => {
      const current = dbRef.current;
      const previous = current.activities.find((act) => act.id === activityId)?.scores ?? {};
      // Work out exactly what this person changed, so only that is sent and saved.
      const changes: Record<string, number> = {};
      for (const [studentId, value] of Object.entries(scores)) {
        if (previous[studentId] !== value) changes[studentId] = value;
      }
      const removed = Object.keys(previous).filter((studentId) => !(studentId in scores));

      commit({
        ...current,
        activities: current.activities.map((act) =>
          act.id === activityId ? { ...act, scores } : act
        ),
      });

      if (Object.keys(changes).length === 0 && removed.length === 0) {
        notify('No marks changed.', 'info');
        return;
      }
      persist(async (a) => {
        // The database merges the changes in and returns the full, current marks,
        // including any entered by someone else in the meantime.
        const merged = await a.saveScores(activityId, changes, removed);
        const latest = dbRef.current;
        commit({
          ...latest,
          activities: latest.activities.map((act) =>
            act.id === activityId ? { ...act, scores: merged } : act
          ),
        });
      }, 'Scores saved and grades recalculated.');
    },
    [commit, notify, persist]
  );

  const saveDailyAttendance = useCallback(
    (date: string, updates: AttendanceRecord[]) => {
      const updatedIds = new Set(updates.map((u) => u.studentId));
      const current = dbRef.current;
      commit({
        ...current,
        attendance: [
          ...current.attendance.filter((r) => !(r.date === date && updatedIds.has(r.studentId))),
          ...updates,
        ],
      });
      persist((a) => a.saveAttendance(updates), `Attendance saved for ${date}.`);
    },
    [commit, persist]
  );

  const addFeeItem = useCallback(
    (input: Omit<FeeItem, 'id'>) => {
      const created: FeeItem = { ...input, id: newId('fee') };
      const current = dbRef.current;
      commit({ ...current, fees: [...current.fees, created] });
      persist((a) => a.insertFee(created), `Added fee item "${created.label}".`);
    },
    [commit, persist]
  );

  const deleteFeeItem = useCallback(
    (id: string) => {
      const current = dbRef.current;
      commit({ ...current, fees: current.fees.filter((f) => f.id !== id) });
      persist((a) => a.deleteFee(id), 'Fee item removed.', 'info');
    },
    [commit, persist]
  );

  const recordPayment = useCallback(
    (input: Omit<PaymentRecord, 'id'>) => {
      const created: PaymentRecord = { ...input, id: newId('pay') };
      const current = dbRef.current;
      commit({ ...current, payments: [created, ...current.payments] });
      persist((a) => a.insertPayment(created), 'Fee payment recorded.');
    },
    [commit, persist]
  );

  const addTimetableSlot = useCallback(
    (input: Omit<TimetableSlot, 'id'>) => {
      const created: TimetableSlot = { ...input, id: newId('tt') };
      const current = dbRef.current;
      commit({ ...current, timetable: [...current.timetable, created] });
      persist((a) => a.insertSlot(created), `Scheduled "${created.subject}".`);
    },
    [commit, persist]
  );

  const deleteTimetableSlot = useCallback(
    (id: string) => {
      const current = dbRef.current;
      commit({ ...current, timetable: current.timetable.filter((slot) => slot.id !== id) });
      persist((a) => a.deleteSlot(id), 'Class removed from timetable.', 'info');
    },
    [commit, persist]
  );

  const updateSchoolProfile = useCallback(
    (profile: SchoolProfile) => {
      commit({ ...dbRef.current, school: profile });
      persist((a) => a.saveSchoolProfile(profile), 'School profile updated.');
    },
    [commit, persist]
  );

  const updateAcademicSettings = useCallback(
    (settings: AcademicSettings) => {
      const current = dbRef.current;
      const periods = current.periods.map((period) =>
        period.assessmentMode === 'STANDARD'
          ? { ...period, caSplit: settings.caSplit, examSplit: settings.examSplit }
          : period
      );
      commit({ ...current, settings, periods });
      persist((a) => a.saveSettings(settings), 'Academic grading rules saved.');
    },
    [commit, persist]
  );

  const addProgramme = useCallback(
    (programme: Programme) => {
      const current = dbRef.current;
      commit({ ...current, programmes: [...current.programmes, programme] });
      persist((a) => a.insertProgramme(programme), `Added programme "${programme.name}".`);
    },
    [commit, persist]
  );

  const addPeriod = useCallback(
    (period: Omit<AcademicPeriod, 'id'>) => {
      const created: AcademicPeriod = { ...period, id: newId('p') };
      const current = dbRef.current;
      commit({ ...current, periods: [...current.periods, created] });
      persist((a) => a.insertPeriod(created), `Created academic period "${created.name}".`);
    },
    [commit, persist]
  );

  const replaceDatabase = useCallback(
    (nextDb: SchoolDatabase) => {
      commit(nextDb);
      persist((a) => a.replaceAll(nextDb), 'Workspace backup restored.');
    },
    [commit, persist]
  );

  const resetDemoData = useCallback(() => {
    const seed = buildSeedDatabase();
    // In shared mode the sample goes into your own school, so keep its name.
    if (remote) seed.school = { ...seed.school, name: dbRef.current.school.name };
    commit(seed);
    persist((a) => a.replaceAll(seed), 'Sample school data restored.', 'info');
  }, [remote, commit, persist]);

  const clearStudentRecords = useCallback(() => {
    const current = dbRef.current;
    const cleared: SchoolDatabase = {
      ...current,
      students: [],
      activities: [],
      attendance: [],
      payments: [],
      counters: {},
    };
    commit(cleared);
    // In shared mode only the student records are deleted, directly in the database,
    // so any newer changes to fees, the timetable or settings are kept. Then reload.
    persist(
      async (a) => {
        await a.clearStudentRecords();
        await refresh();
      },
      'All student records cleared. School setup kept.',
      'info'
    );
  }, [commit, persist, refresh]);

  const value = useMemo<SchoolContextValue>(
    () => ({
      db,
      theme,
      activeNav,
      toast,
      remote,
      isAdmin,
      refreshing,
      setActiveNav,
      toggleTheme,
      setThemeMode,
      notify,
      dismissToast,
      refresh,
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
      clearStudentRecords,
    }),
    [
      db,
      theme,
      activeNav,
      toast,
      remote,
      isAdmin,
      refreshing,
      toggleTheme,
      setThemeMode,
      notify,
      dismissToast,
      refresh,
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
      clearStudentRecords,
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
