import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  AcademicPeriod,
  AcademicSettings,
  Activity,
  ActivityType,
  AttendanceRecord,
  FeeItem,
  PaymentRecord,
  Programme,
  SchoolDatabase,
  SchoolProfile,
  Student,
  TimetableSlot,
} from '../types/school';

/** Reads and writes school data in Supabase. Column names are snake_case there. */

type Row = Record<string, unknown>;

const PAGE_SIZE = 1000;

function fail(context: string, error: { message: string } | null): never {
  throw new Error(`${context}: ${error?.message ?? 'unknown error'}`);
}

/** Supabase returns at most 1000 rows per request, so page through larger tables. */
async function fetchAll(
  client: SupabaseClient,
  table: string,
  order?: { column: string; ascending: boolean }
): Promise<Row[]> {
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    let query = client.from(table).select('*');
    if (order) query = query.order(order.column, { ascending: order.ascending });
    const { data, error } = await query.range(from, from + PAGE_SIZE - 1);
    if (error) fail(`Loading ${table}`, error);
    rows.push(...((data ?? []) as Row[]));
    if (!data || data.length < PAGE_SIZE) break;
  }
  return rows;
}

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const num = (v: unknown) => Number(v ?? 0);

function toStudent(r: Row): Student {
  return {
    id: str(r.id),
    index: str(r.index_no),
    name: str(r.name),
    gender: r.gender as Student['gender'],
    programme: str(r.programme),
    periodId: str(r.period_id),
    subjects: (r.subjects as string[] | null) ?? [],
    year: num(r.year),
    enrolled: str(r.enrolled),
    dob: str(r.dob),
    location: str(r.location),
    phone: str(r.phone),
    email: str(r.email),
    guardian: str(r.guardian),
    guardphone: str(r.guardphone),
    status: r.status as Student['status'],
  };
}

function fromStudent(s: Student): Row {
  return {
    id: s.id,
    index_no: s.index,
    name: s.name,
    gender: s.gender,
    programme: s.programme,
    period_id: s.periodId,
    subjects: s.subjects,
    year: s.year,
    enrolled: s.enrolled,
    dob: s.dob,
    location: s.location,
    phone: s.phone,
    email: s.email,
    guardian: s.guardian,
    guardphone: s.guardphone,
    status: s.status,
  };
}

function toActivity(r: Row): Activity {
  const rawScores = (r.scores as Record<string, unknown> | null) ?? {};
  const scores: Record<string, number> = {};
  for (const [k, v] of Object.entries(rawScores)) scores[k] = Number(v);
  return {
    id: str(r.id),
    title: str(r.title),
    programme: str(r.programme),
    subject: str(r.subject),
    type: str(r.type),
    total: num(r.total),
    date: str(r.date),
    periodId: str(r.period_id),
    note: str(r.note),
    exam: Boolean(r.exam),
    scores,
  };
}

function fromActivity(a: Activity): Row {
  return {
    id: a.id,
    title: a.title,
    programme: a.programme,
    subject: a.subject,
    type: a.type,
    total: a.total,
    date: a.date,
    period_id: a.periodId,
    note: a.note,
    exam: a.exam,
    scores: a.scores,
  };
}

function toPeriod(r: Row): AcademicPeriod {
  return {
    id: str(r.id),
    name: str(r.name),
    start: str(r.start_month),
    end: str(r.end_month),
    caSplit: num(r.ca_split),
    examSplit: num(r.exam_split),
    assessmentMode: r.assessment_mode as AcademicPeriod['assessmentMode'],
  };
}

function fromPeriod(p: AcademicPeriod): Row {
  return {
    id: p.id,
    name: p.name,
    start_month: p.start,
    end_month: p.end,
    ca_split: p.caSplit,
    exam_split: p.examSplit,
    assessment_mode: p.assessmentMode,
  };
}

function fromSlot(t: TimetableSlot): Row {
  return {
    id: t.id,
    day: t.day,
    start_minutes: t.startMinutes,
    end_minutes: t.endMinutes,
    subject: t.subject,
    programme: t.programme,
    category: t.category,
    teacher: t.teacher,
    room: t.room,
  };
}

/**
 * Loads one school's data. Returns null when the school has not been set up yet,
 * so the app can offer first-time setup. Row level security limits every table
 * to the signed-in person's own school.
 */
export async function loadRemoteDatabase(
  client: SupabaseClient,
  schoolId: string
): Promise<SchoolDatabase | null> {
  const { data: schoolRow, error: schoolError } = await client
    .from('schools')
    .select('profile, settings')
    .eq('id', schoolId)
    .maybeSingle();
  if (schoolError) fail('Loading school', schoolError);
  // A school that exists but has not been set up yet has no profile.
  if (!schoolRow || !schoolRow.profile || !schoolRow.settings) return null;

  const [programmes, periods, types, students, activities, attendance, fees, payments, timetable, counters] =
    await Promise.all([
      fetchAll(client, 'programmes', { column: 'created_at', ascending: true }),
      fetchAll(client, 'periods', { column: 'created_at', ascending: true }),
      fetchAll(client, 'activity_types', { column: 'created_at', ascending: true }),
      fetchAll(client, 'students', { column: 'created_at', ascending: false }),
      fetchAll(client, 'activities', { column: 'created_at', ascending: false }),
      fetchAll(client, 'attendance'),
      fetchAll(client, 'fees', { column: 'created_at', ascending: true }),
      fetchAll(client, 'payments', { column: 'created_at', ascending: false }),
      fetchAll(client, 'timetable', { column: 'created_at', ascending: true }),
      fetchAll(client, 'index_counters'),
    ]);

  return {
    school: schoolRow.profile as SchoolProfile,
    settings: schoolRow.settings as AcademicSettings,
    programmes: programmes.map(
      (r): Programme => ({
        name: str(r.name),
        code: str(r.code),
        subjects: (r.subjects as string[] | null) ?? [],
      })
    ),
    periods: periods.map(toPeriod),
    types: types.map((r): ActivityType => ({ name: str(r.name), weight: num(r.weight) })),
    students: students.map(toStudent),
    activities: activities.map(toActivity),
    attendance: attendance.map(
      (r): AttendanceRecord => ({
        studentId: str(r.student_id),
        date: str(r.date),
        status: r.status as AttendanceRecord['status'],
      })
    ),
    fees: fees.map(
      (r): FeeItem => ({
        id: str(r.id),
        label: str(r.label),
        amount: num(r.amount),
        programme: r.programme === null ? null : str(r.programme),
      })
    ),
    payments: payments.map(
      (r): PaymentRecord => ({
        id: str(r.id),
        studentId: str(r.student_id),
        amount: num(r.amount),
        date: str(r.date),
        method: r.method as PaymentRecord['method'],
        reference: str(r.reference),
      })
    ),
    timetable: timetable.map(
      (r): TimetableSlot => ({
        id: str(r.id),
        day: num(r.day) as TimetableSlot['day'],
        startMinutes: num(r.start_minutes),
        endMinutes: num(r.end_minutes),
        subject: str(r.subject),
        programme: str(r.programme),
        category: r.category as TimetableSlot['category'],
        teacher: str(r.teacher),
        room: str(r.room),
      })
    ),
    counters: Object.fromEntries(counters.map((r) => [str(r.key), num(r.value)])),
  };
}

/** Write operations, one per change the app can make. Each throws on failure. */
export function createRemoteApi(client: SupabaseClient, schoolId: string) {
  const withSchool = <T extends Row>(row: T) => ({ ...row, school_id: schoolId });

  const check = (context: string) => ({ error }: { error: { message: string } | null }) => {
    if (error) fail(context, error);
  };

  return {
    async nextIndexNumber(counterKey: string): Promise<number> {
      const { data, error } = await client.rpc('next_student_index', { p_key: counterKey });
      if (error) fail('Generating index number', error);
      return Number(data);
    },
    async insertStudent(student: Student) {
      check('Saving student')(await client.from('students').insert(withSchool(fromStudent(student))));
    },
    async updateStudent(student: Student) {
      const { id, ...rest } = fromStudent(student);
      check('Saving student')(await client.from('students').update(rest).eq('school_id', schoolId).eq('id', id));
    },
    async deleteStudent(id: string) {
      check('Removing student')(await client.rpc('delete_student', { p_id: id }));
    },
    async insertActivity(activity: Activity) {
      check('Saving activity')(await client.from('activities').insert(withSchool(fromActivity(activity))));
    },
    async deleteActivity(id: string) {
      check('Deleting activity')(await client.from('activities').delete().eq('school_id', schoolId).eq('id', id));
    },
    async saveScores(activityId: string, scores: Record<string, number>) {
      check('Saving scores')(await client.from('activities').update({ scores }).eq('school_id', schoolId).eq('id', activityId));
    },
    async saveAttendance(records: AttendanceRecord[]) {
      if (records.length === 0) return;
      const rows = records.map((r) => ({ school_id: schoolId, student_id: r.studentId, date: r.date, status: r.status }));
      check('Saving attendance')(
        await client.from('attendance').upsert(rows, { onConflict: 'school_id,student_id,date' })
      );
    },
    async insertFee(fee: FeeItem) {
      check('Saving fee item')(await client.from('fees').insert(withSchool({ ...fee })));
    },
    async deleteFee(id: string) {
      check('Removing fee item')(await client.from('fees').delete().eq('school_id', schoolId).eq('id', id));
    },
    async insertPayment(p: PaymentRecord) {
      check('Saving payment')(
        await client.from('payments').insert({
          school_id: schoolId,
          id: p.id,
          student_id: p.studentId,
          amount: p.amount,
          date: p.date,
          method: p.method,
          reference: p.reference,
        })
      );
    },
    async insertSlot(slot: TimetableSlot) {
      check('Saving class')(await client.from('timetable').insert(withSchool(fromSlot(slot))));
    },
    async deleteSlot(id: string) {
      check('Removing class')(await client.from('timetable').delete().eq('school_id', schoolId).eq('id', id));
    },
    async saveSchoolProfile(profile: SchoolProfile) {
      check('Saving school profile')(
        await client.from('schools').update({ profile, name: profile.name }).eq('id', schoolId)
      );
    },
    async saveSettings(settings: AcademicSettings, periods: AcademicPeriod[]) {
      check('Saving grading rules')(
        await client.from('schools').update({ settings }).eq('id', schoolId)
      );
      if (periods.length > 0) {
        check('Saving term weights')(await client.from('periods').upsert(periods.map((p) => withSchool(fromPeriod(p))), { onConflict: 'school_id,id' }));
      }
    },
    async insertProgramme(programme: Programme) {
      check('Saving programme')(await client.from('programmes').insert(withSchool({ ...programme })));
    },
    async insertPeriod(period: AcademicPeriod) {
      check('Saving academic period')(await client.from('periods').insert(withSchool(fromPeriod(period))));
    },
    async replaceAll(db: SchoolDatabase) {
      check('Replacing school data')(await client.rpc('replace_workspace', { payload: db }));
    },
  };
}

export type RemoteApi = ReturnType<typeof createRemoteApi>;
