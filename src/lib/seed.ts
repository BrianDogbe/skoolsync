import type {
  Activity,
  AttendanceRecord,
  AttendanceStatus,
  FeeItem,
  PaymentRecord,
  Programme,
  SchoolDatabase,
  Student,
  TimetableSlot,
} from '../types/school';

function createRng(initialSeed: number): () => number {
  let seed = initialSeed | 0;
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const STUDENT_ROSTER: ReadonlyArray<readonly [string, 'F' | 'M', string]> = [
  ['Ama Mensah', 'F', 'Accra'],
  ['Kofi Boateng', 'M', 'Kumasi'],
  ['Esi Owusu', 'F', 'Tema'],
  ['Yaw Asante', 'M', 'Accra'],
  ['Abena Quaye', 'F', 'Cape Coast'],
  ['Kwame Adjei', 'M', 'Koforidua'],
  ['Efua Darko', 'F', 'Accra'],
  ['Nana Appiah', 'M', 'Takoradi'],
  ['Akosua Frimpong', 'F', 'Tema'],
  ['Kojo Tetteh', 'M', 'Accra'],
  ['Adwoa Sarpong', 'F', 'Kumasi'],
  ['Kwesi Amoah', 'M', 'Sunyani'],
  ['Maame Serwaa', 'F', 'Accra'],
  ['Fiifi Annan', 'M', 'Cape Coast'],
  ['Araba Coleman', 'F', 'Takoradi'],
  ['Yaa Opoku', 'F', 'Kumasi'],
  ['Selorm Dzidzor', 'M', 'Ho'],
  ['Afia Bonsu', 'F', 'Accra'],
  ['Kwabena Osei', 'M', 'Koforidua'],
  ['Naana Ofori', 'F', 'Tema'],
  ['Papa Ansah', 'M', 'Accra'],
  ['Gifty Lamptey', 'F', 'Accra'],
  ['Ebo Hammond', 'M', 'Cape Coast'],
  ['Dede Ablorh', 'F', 'Tema'],
];

const ATTENDANCE_DATES = [
  '2026-09-08',
  '2026-09-10',
  '2026-09-15',
  '2026-09-17',
  '2026-09-22',
  '2026-09-24',
  '2026-09-29',
  '2026-10-01',
  '2026-10-06',
  '2026-10-08',
] as const;

export function buildSeedDatabase(): SchoolDatabase {
  const rnd = createRng(20261123);
  const periodId = 'p-2026-t1';

  const programmes: Programme[] = [
    {
      name: 'General Science',
      code: 'SCI',
      subjects: ['English Language', 'Core Mathematics', 'Integrated Science', 'Physics'],
    },
    {
      name: 'General Arts',
      code: 'ART',
      subjects: ['English Language', 'Core Mathematics', 'Social Studies', 'Government'],
    },
  ];

  const students: Student[] = [];
  const abilityMap: Record<string, number> = {};

  STUDENT_ROSTER.forEach(([name, genderCode, location], i) => {
    const prog = programmes[i < 12 ? 0 : 1];
    const id = `stu-${String(i + 1).padStart(2, '0')}`;
    const ability = 0.34 + 0.6 * Math.pow(rnd(), 0.9);
    abilityMap[id] = ability;

    const month = String(1 + (i % 9)).padStart(2, '0');
    const day = String(10 + (i % 15)).padStart(2, '0');

    students.push({
      id,
      index: `ACA-${prog.code}-2609-${String((i % 12) + 1).padStart(3, '0')}`,
      name,
      gender: genderCode === 'F' ? 'Female' : 'Male',
      programme: prog.name,
      periodId,
      subjects: [...prog.subjects],
      year: 1,
      enrolled: '2026-09-07',
      dob: `2008-${month}-${day}`,
      location,
      phone: `024000${String(1000 + i)}`,
      email: `${name.toLowerCase().replace(/\s+/g, '.')}@acacia.edu.gh`,
      guardian: `${name.split(' ')[1]} Guardian`,
      guardphone: `020000${String(2000 + i)}`,
      status: 'Active',
    });
  });

  const activityDefs: ReadonlyArray<readonly [string, string, number, string, boolean]> = [
    ['Assignment 1', 'Assignments', 20, '2026-09-21', false],
    ['Class Quiz 1', 'Quizzes', 20, '2026-10-05', false],
    ['Mock Exam', 'Mock Examinations', 50, '2026-10-26', false],
    ['End-of-Semester Examination', 'End-of-Semester Examination', 100, '2026-11-16', true],
  ];

  const examAbsent = new Set(['stu-07', 'stu-19']);
  const activities: Activity[] = [];

  programmes.forEach((prog) => {
    prog.subjects.forEach((subject, subIdx) => {
      const bias = (subIdx - 1.5) * 0.04;
      activityDefs.forEach(([title, type, total, date, exam], defIdx) => {
        const scores: Record<string, number> = {};
        students.forEach((student) => {
          if (student.programme !== prog.name) return;
          if (exam && examAbsent.has(student.id)) return;
          const rawPct = abilityMap[student.id] + bias + (rnd() - 0.5) * 0.22;
          const clamped = Math.max(0.12, Math.min(0.99, rawPct));
          scores[student.id] = Math.round(clamped * total);
        });

        activities.push({
          id: `act-${prog.code.toLowerCase()}-${subIdx}-${defIdx}`,
          title,
          programme: prog.name,
          subject,
          type,
          total,
          date,
          periodId,
          note: exam ? 'Final weighted examination' : 'Continuous assessment task',
          exam,
          scores,
        });
      });
    });
  });

  const attendance: AttendanceRecord[] = [];
  students.forEach((student) => {
    const presentProb = 0.68 + 0.28 * abilityMap[student.id];
    ATTENDANCE_DATES.forEach((date) => {
      const x = rnd();
      let status: AttendanceStatus = 'Absent';
      if (x < presentProb) status = 'Present';
      else if (x < presentProb + 0.1) status = 'Late';
      else if (x < presentProb + 0.14) status = 'Excused';
      attendance.push({ studentId: student.id, date, status });
    });
  });

  const fees: FeeItem[] = [
    { id: 'fee-tuition', label: 'Semester Tuition', amount: 1200, programme: null },
    { id: 'fee-ict', label: 'ICT & Library Access', amount: 250, programme: null },
    { id: 'fee-exam', label: 'Examination Levy', amount: 180, programme: null },
    { id: 'fee-lab', label: 'Physics & Science Lab Levy', amount: 320, programme: 'General Science' },
    { id: 'fee-field', label: 'Civic & Field Study Levy', amount: 150, programme: 'General Arts' },
  ];

  const payments: PaymentRecord[] = [];
  students.forEach((student, idx) => {
    const progExtra = student.programme === 'General Science' ? 320 : 150;
    const billed = 1630 + progExtra;
    const roll = rnd();
    if (roll < 0.45) {
      payments.push({
        id: `pay-${idx + 1}-a`,
        studentId: student.id,
        amount: billed,
        date: '2026-09-09',
        method: idx % 2 === 0 ? 'Bank Transfer' : 'Mobile Money',
        reference: `RCP-2609-${String(100 + idx)}`,
      });
    } else if (roll < 0.8) {
      payments.push({
        id: `pay-${idx + 1}-a`,
        studentId: student.id,
        amount: Math.round((billed * 0.6) / 10) * 10,
        date: '2026-09-14',
        method: 'Mobile Money',
        reference: `RCP-2609-${String(200 + idx)}`,
      });
    }
  });

  const timetable: TimetableSlot[] = [
    { id: 'tt-1', day: 0, startMinutes: 480, endMinutes: 570, subject: 'Core Mathematics', programme: 'General Science', category: 'Core', teacher: 'Mr. Daniel Osei', room: 'Block A-102' },
    { id: 'tt-2', day: 0, startMinutes: 585, endMinutes: 675, subject: 'Physics', programme: 'General Science', category: 'Lab', teacher: 'Dr. Grace Boadu', room: 'Physics Lab 1' },
    { id: 'tt-3', day: 0, startMinutes: 480, endMinutes: 570, subject: 'Government', programme: 'General Arts', category: 'Elective', teacher: 'Mrs. Joyce Mensah', room: 'Block B-201' },
    { id: 'tt-4', day: 1, startMinutes: 480, endMinutes: 570, subject: 'English Language', programme: 'General Science', category: 'Core', teacher: 'Ms. Linda Aryee', room: 'Block A-104' },
    { id: 'tt-5', day: 1, startMinutes: 600, endMinutes: 690, subject: 'Social Studies', programme: 'General Arts', category: 'Core', teacher: 'Mr. Samuel Nkrumah', room: 'Block B-204' },
    { id: 'tt-6', day: 2, startMinutes: 495, endMinutes: 585, subject: 'Integrated Science', programme: 'General Science', category: 'Lab', teacher: 'Dr. Grace Boadu', room: 'Bio/Chem Lab' },
    { id: 'tt-7', day: 2, startMinutes: 600, endMinutes: 690, subject: 'Core Mathematics', programme: 'General Arts', category: 'Core', teacher: 'Mr. Daniel Osei', room: 'Block B-202' },
    { id: 'tt-8', day: 3, startMinutes: 480, endMinutes: 570, subject: 'Physics', programme: 'General Science', category: 'Elective', teacher: 'Dr. Grace Boadu', room: 'Block A-102' },
    { id: 'tt-9', day: 3, startMinutes: 585, endMinutes: 675, subject: 'English Language', programme: 'General Arts', category: 'Core', teacher: 'Ms. Linda Aryee', room: 'Block B-201' },
    { id: 'tt-10', day: 4, startMinutes: 480, endMinutes: 540, subject: 'Morning Assembly & Mentoring', programme: 'All', category: 'Assembly', teacher: 'Dr. Kwesi Mensah', room: 'Main Hall' },
    { id: 'tt-11', day: 4, startMinutes: 555, endMinutes: 645, subject: 'Government', programme: 'General Arts', category: 'Elective', teacher: 'Mrs. Joyce Mensah', room: 'Block B-201' },
  ];

  return {
    school: {
      name: 'Acacia Senior High',
      prefix: 'ACA',
      motto: 'Discipline, Knowledge, Integrity',
      principal: 'Dr. Kwesi Mensah',
      title: 'Headmaster',
      contact: 'admin@acacia.edu.gh',
      phone: '+233 30 255 0190',
      year: 2026,
      currency: 'GHS',
    },
    settings: {
      passMark: 40,
      caSplit: 40,
      examSplit: 60,
      attendanceWarning: 75,
      decimals: 2,
    },
    programmes,
    periods: [
      {
        id: periodId,
        name: 'Term 1 · Sep – Nov 2026',
        start: '2026-09',
        end: '2026-11',
        caSplit: 40,
        examSplit: 60,
        assessmentMode: 'STANDARD',
      },
      {
        id: 'p-2027-t2',
        name: 'Term 2 · Jan – Apr 2027',
        start: '2027-01',
        end: '2027-04',
        caSplit: 40,
        examSplit: 60,
        assessmentMode: 'STANDARD',
      },
    ],
    types: [
      { name: 'Assignments', weight: 20 },
      { name: 'Quizzes', weight: 30 },
      { name: 'Projects', weight: 20 },
      { name: 'Presentations', weight: 10 },
      { name: 'Mock Examinations', weight: 20 },
    ],
    students,
    activities,
    attendance,
    fees,
    payments,
    timetable,
    counters: {
      'SCI-2609': 12,
      'ART-2609': 12,
    },
  };
}

/**
 * A new, empty school: the sample's programmes, terms, assessment categories and
 * fee structure, but no students, scores, attendance, payments or timetable.
 */
export function buildBlankDatabase(schoolName = 'My School'): SchoolDatabase {
  const sample = buildSeedDatabase();
  return {
    ...sample,
    school: {
      ...sample.school,
      name: schoolName,
      prefix: 'SCH',
      motto: '',
      principal: '',
      contact: '',
      phone: '',
    },
    students: [],
    activities: [],
    attendance: [],
    payments: [],
    timetable: [],
    counters: {},
  };
}
