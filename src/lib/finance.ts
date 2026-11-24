import type {
  FeeItem,
  SchoolDatabase,
  Student,
  StudentFeeAccount,
} from '../types/school';

export function getFeeItemsForProgramme(
  fees: readonly FeeItem[],
  programme: string
): FeeItem[] {
  return fees.filter((item) => item.programme === null || item.programme === programme);
}

export function calcStudentFeeAccount(
  db: SchoolDatabase,
  student: Student
): StudentFeeAccount {
  const applicableFees = getFeeItemsForProgramme(db.fees, student.programme);
  const totalBilled = applicableFees.reduce((sum, item) => sum + item.amount, 0);
  const totalPaid = db.payments
    .filter((payment) => payment.studentId === student.id)
    .reduce((sum, payment) => sum + payment.amount, 0);

  const balance = Math.max(0, totalBilled - totalPaid);
  let status: StudentFeeAccount['status'] = 'Owing';
  if (totalBilled === 0 || balance === 0) {
    status = 'Cleared';
  } else if (totalPaid > 0) {
    status = 'Partial';
  }

  return {
    student,
    totalBilled,
    totalPaid,
    balance,
    status,
  };
}

export function summarizeSchoolFinances(db: SchoolDatabase): {
  accounts: StudentFeeAccount[];
  totalBilled: number;
  totalCollected: number;
  totalOutstanding: number;
  clearedCount: number;
} {
  const accounts = db.students.map((student) => calcStudentFeeAccount(db, student));
  let totalBilled = 0;
  let totalCollected = 0;
  let totalOutstanding = 0;
  let clearedCount = 0;

  for (const account of accounts) {
    totalBilled += account.totalBilled;
    totalCollected += account.totalPaid;
    totalOutstanding += account.balance;
    if (account.status === 'Cleared') clearedCount += 1;
  }

  return {
    accounts,
    totalBilled,
    totalCollected,
    totalOutstanding,
    clearedCount,
  };
}

export function formatMoney(amount: number, currency = 'GHS'): string {
  return `${currency} ${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatMinutes12h(minutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, minutes));
  const hours24 = Math.floor(clamped / 60);
  const mins = clamped % 60;
  const suffix = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${String(mins).padStart(2, '0')} ${suffix}`;
}
