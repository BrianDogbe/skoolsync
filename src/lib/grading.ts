import type {
  GradeInfo,
  RankedStudent,
  SchoolDatabase,
  Student,
  SubjectCalcResult,
  TypeScoreBreakdown,
} from '../types/school';

export function gradeScore(score: number): GradeInfo {
  if (score >= 75) return { code: 'A1', points: 1, remark: 'Excellent' };
  if (score >= 70) return { code: 'B2', points: 2, remark: 'Very Good' };
  if (score >= 65) return { code: 'B3', points: 3, remark: 'Good' };
  if (score >= 60) return { code: 'C4', points: 4, remark: 'Credit' };
  if (score >= 55) return { code: 'C5', points: 5, remark: 'Credit' };
  if (score >= 50) return { code: 'C6', points: 6, remark: 'Credit' };
  if (score >= 45) return { code: 'D7', points: 7, remark: 'Pass' };
  if (score >= 40) return { code: 'E8', points: 8, remark: 'Pass' };
  return { code: 'F9', points: 9, remark: 'Fail' };
}

export function subjectKey(value: string): string {
  return String(value || '')
    .toLowerCase()
    .replace(/\b(additional|elective|add)\s+math(ematics|s)?\b/g, 'additional mathematics')
    .replace(/\b(core)\s+math(ematics|s)?\b/g, 'core mathematics')
    .replace(/\bmath(ematics|s)?\b/g, 'mathematics')
    .replace(/financial\s+accounting/g, 'accounting')
    .replace(/english\s+language/g, 'english')
    .replace(/integrated\s+science/g, 'integrated science')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function subjectsOfStudent(db: SchoolDatabase, student: Student): string[] {
  if (student.subjects.length > 0) {
    return student.subjects;
  }
  const prog = db.programmes.find((p) => p.name === student.programme);
  return prog ? prog.subjects : [];
}

export function calcStudentSubject(
  db: SchoolDatabase,
  student: Student,
  subject: string
): SubjectCalcResult {
  const period = db.periods.find((p) => p.id === student.periodId) ?? null;
  const examOnly = period?.assessmentMode === 'EXAM_ONLY';
  const caOnly = period?.assessmentMode === 'CA_ONLY';

  const caSplit = examOnly ? 0 : (period?.caSplit ?? db.settings.caSplit);
  const examSplit = examOnly ? 100 : (period?.examSplit ?? db.settings.examSplit);

  const normalized = subjectKey(subject);
  const matchingActs = db.activities.filter(
    (act) =>
      subjectKey(act.subject) === normalized &&
      act.programme === student.programme &&
      act.periodId === student.periodId
  );

  const exams = matchingActs.filter((act) => act.exam);
  let examPct: number | null = null;
  if (exams.length > 0) {
    // Activities are stored newest-first, so on equal dates the earlier entry is the newer one.
    const latestExam = exams.reduce((latest, act) => (act.date > latest.date ? act : latest));
    const raw = latestExam.scores[student.id];
    if (typeof raw === 'number' && !Number.isNaN(raw) && latestExam.total > 0) {
      examPct = (raw / latestExam.total) * 100;
    }
  }

  const caActs = matchingActs.filter((act) => !act.exam);
  const typeBreakdown: TypeScoreBreakdown[] = [];
  let usedWeight = 0;
  let weightedSum = 0;

  for (const type of db.types) {
    const actsForType = caActs.filter((act) => act.type === type.name);
    if (actsForType.length === 0) continue;

    const scored = actsForType.filter((act) => {
      const val = act.scores[student.id];
      return typeof val === 'number' && !Number.isNaN(val) && act.total > 0;
    });

    const avg =
      scored.length > 0
        ? scored.reduce((sum, act) => sum + (act.scores[student.id] / act.total) * 100, 0) /
          scored.length
        : null;

    typeBreakdown.push({
      name: type.name,
      weight: type.weight,
      value: avg,
    });

    if (avg !== null) {
      usedWeight += type.weight;
      weightedSum += avg * type.weight;
    }
  }

  const ca = usedWeight > 0 ? weightedSum / usedWeight : null;

  let final: number | null = null;
  if (caOnly) {
    final = ca;
  } else if (examOnly) {
    final = examPct === null ? null : (examPct * examSplit) / 100;
  } else if (ca !== null && examPct !== null) {
    final = (ca * caSplit) / 100 + (examPct * examSplit) / 100;
  }

  return {
    subject,
    ca,
    examPct,
    final,
    grade: final === null ? null : gradeScore(final),
    typeBreakdown,
  };
}

export function calcStudentOverall(db: SchoolDatabase, student: Student): number | null {
  const finals = subjectsOfStudent(db, student)
    .map((sub) => calcStudentSubject(db, student, sub).final)
    .filter((value): value is number => value !== null);

  if (finals.length === 0) return null;
  return finals.reduce((sum, val) => sum + val, 0) / finals.length;
}

export function rankStudents(
  db: SchoolDatabase,
  options: {
    periodId?: string;
    programme?: string;
    subject?: string;
  } = {}
): RankedStudent[] {
  const candidates = db.students.filter((student) => {
    if (options.periodId && student.periodId !== options.periodId) return false;
    if (options.programme && options.programme !== 'All' && student.programme !== options.programme) {
      return false;
    }
    if (options.subject && options.subject !== 'All') {
      const hasSub = subjectsOfStudent(db, student).some(
        (s) => subjectKey(s) === subjectKey(options.subject!)
      );
      if (!hasSub) return false;
    }
    return true;
  });

  const scored: Array<{ student: Student; score: number; completedSubjects: number }> = [];

  for (const student of candidates) {
    if (options.subject && options.subject !== 'All') {
      const res = calcStudentSubject(db, student, options.subject);
      if (res.final !== null) {
        scored.push({ student, score: res.final, completedSubjects: 1 });
      }
    } else {
      const subResults = subjectsOfStudent(db, student).map((sub) =>
        calcStudentSubject(db, student, sub)
      );
      const completed = subResults.filter((r) => r.final !== null);
      if (completed.length > 0) {
        const avg =
          completed.reduce((sum, r) => sum + (r.final ?? 0), 0) / completed.length;
        scored.push({ student, score: avg, completedSubjects: completed.length });
      }
    }
  }

  scored.sort((a, b) => b.score - a.score || a.student.name.localeCompare(b.student.name));

  return scored.map((entry, idx) => ({
    rank: idx + 1,
    student: entry.student,
    score: entry.score,
    grade: gradeScore(entry.score),
    completedSubjects: entry.completedSubjects,
  }));
}

export function clampScore(raw: number, total: number): number {
  if (!Number.isFinite(raw)) return 0;
  return Math.max(0, Math.min(total, raw));
}

export function generateStudentIndex(
  db: SchoolDatabase,
  programmeName: string,
  enrolledDate: string
): { index: string; counterKey: string; nextCount: number } {
  const prog = db.programmes.find((p) => p.name === programmeName);
  const code = prog?.code || 'GEN';
  const yymm = enrolledDate.replace(/-/g, '').slice(2, 6) || '2609';
  const counterKey = `${code}-${yymm}`;
  const nextCount = (db.counters[counterKey] ?? 0) + 1;
  const index = `${db.school.prefix}-${code}-${yymm}-${String(nextCount).padStart(3, '0')}`;
  return { index, counterKey, nextCount };
}
