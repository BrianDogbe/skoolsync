export type ThemeMode = 'light' | 'dark';

export type NavSection =
  | 'overview'
  | 'students'
  | 'scores'
  | 'attendance'
  | 'reports'
  | 'league'
  | 'finance'
  | 'timetable'
  | 'settings';

export type StudentStatus = 'Active' | 'Graduated' | 'Suspended';
export type Gender = 'Female' | 'Male';
export type AssessmentMode = 'STANDARD' | 'EXAM_ONLY' | 'CA_ONLY';
export type AttendanceStatus = 'Present' | 'Late' | 'Excused' | 'Absent';
export type TimetableCategory = 'Core' | 'Elective' | 'Lab' | 'Assembly';
export type WeekdayIndex = 0 | 1 | 2 | 3 | 4;

export interface SchoolProfile {
  name: string;
  prefix: string;
  motto: string;
  principal: string;
  title: string;
  contact: string;
  phone: string;
  year: number;
  currency: string;
}

export interface AcademicSettings {
  passMark: number;
  caSplit: number;
  examSplit: number;
  attendanceWarning: number;
  decimals: number;
}

export interface Programme {
  name: string;
  code: string;
  subjects: string[];
}

export interface AcademicPeriod {
  id: string;
  name: string;
  start: string;
  end: string;
  caSplit: number;
  examSplit: number;
  assessmentMode: AssessmentMode;
}

export interface ActivityType {
  name: string;
  weight: number;
}

export interface Student {
  id: string;
  index: string;
  name: string;
  gender: Gender;
  programme: string;
  periodId: string;
  subjects: string[];
  year: number;
  enrolled: string;
  dob: string;
  location: string;
  phone: string;
  email: string;
  guardian: string;
  guardphone: string;
  status: StudentStatus;
}

export interface Activity {
  id: string;
  title: string;
  programme: string;
  subject: string;
  type: string;
  total: number;
  date: string;
  periodId: string;
  note: string;
  exam: boolean;
  scores: Record<string, number>;
}

export interface AttendanceRecord {
  studentId: string;
  date: string;
  status: AttendanceStatus;
}

export interface FeeItem {
  id: string;
  label: string;
  amount: number;
  programme: string | null; // null = base fee for all students
}

export interface PaymentRecord {
  id: string;
  studentId: string;
  amount: number;
  date: string;
  method: 'Mobile Money' | 'Bank Transfer' | 'Cash';
  reference: string;
}

export interface TimetableSlot {
  id: string;
  day: WeekdayIndex;
  startMinutes: number;
  endMinutes: number;
  subject: string;
  programme: string;
  category: TimetableCategory;
  teacher: string;
  room: string;
}

export interface SchoolDatabase {
  school: SchoolProfile;
  settings: AcademicSettings;
  programmes: Programme[];
  periods: AcademicPeriod[];
  types: ActivityType[];
  students: Student[];
  activities: Activity[];
  attendance: AttendanceRecord[];
  fees: FeeItem[];
  payments: PaymentRecord[];
  timetable: TimetableSlot[];
  counters: Record<string, number>;
}

export interface GradeInfo {
  code: string;
  points: number;
  remark: string;
}

export interface TypeScoreBreakdown {
  name: string;
  weight: number;
  value: number | null;
}

export interface SubjectCalcResult {
  subject: string;
  ca: number | null;
  examPct: number | null;
  final: number | null;
  grade: GradeInfo | null;
  typeBreakdown: TypeScoreBreakdown[];
}

export interface RankedStudent {
  rank: number;
  student: Student;
  score: number;
  grade: GradeInfo;
  completedSubjects: number;
}

export interface StudentFeeAccount {
  student: Student;
  totalBilled: number;
  totalPaid: number;
  balance: number;
  status: 'Cleared' | 'Partial' | 'Owing';
}
