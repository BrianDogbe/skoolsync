import { useState } from 'react';
import { Modal } from '../../components/layout/Modal';
import { useSchool } from '../../context/SchoolContext';
import { calcStudentOverall, calcStudentSubject, gradeScore, subjectsOfStudent } from '../../lib/grading';
import { calcStudentAttendanceRate } from '../../lib/attendance';
import { calcStudentFeeAccount, formatMoney } from '../../lib/finance';
import type { Student } from '../../types/school';

interface StudentDetailModalProps {
  student: Student | null;
  onClose: () => void;
  onEdit: (student: Student) => void;
}

export function StudentDetailModal({ student, onClose, onEdit }: StudentDetailModalProps) {
  const { db, deleteStudent, isAdmin } = useSchool();
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!student) return null;

  const subjects = subjectsOfStudent(db, student).map((sub) =>
    calcStudentSubject(db, student, sub)
  );
  const overall = calcStudentOverall(db, student);
  const att = calcStudentAttendanceRate(db.attendance, student.id);
  const account = calcStudentFeeAccount(db, student);

  return (
    <Modal
      open={Boolean(student)}
      onClose={() => {
        setConfirmDelete(false);
        onClose();
      }}
      title={student.name}
      description={`${student.index} · ${student.programme} · Year ${student.year} · ${student.status}`}
      size="lg"
    >
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 border-b border-zinc-200 pb-5 sm:grid-cols-3 dark:border-zinc-800">
          <div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Overall Average</p>
            <p className="mt-1 font-mono text-xl font-semibold text-zinc-950 tabular-nums dark:text-zinc-50">
              {overall !== null ? `${overall.toFixed(1)}% (${gradeScore(overall).code})` : 'Pending'}
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Attendance</p>
            <p className="mt-1 font-mono text-xl font-semibold text-zinc-950 tabular-nums dark:text-zinc-50">
              {att.rate !== null ? `${att.rate.toFixed(0)}%` : '—'}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {att.attended} of {att.total} days
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Fee Balance</p>
            <p className="mt-1 font-mono text-xl font-semibold text-zinc-950 tabular-nums dark:text-zinc-50">
              {formatMoney(account.balance, db.school.currency)}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">{account.status}</p>
          </div>
        </div>

        <div>
          <h3 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">
            Subject Performance
          </h3>
          <div className="mt-3 overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200 bg-zinc-50 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                <tr>
                  <th className="px-3.5 py-2.5 font-medium">Subject</th>
                  <th className="px-3.5 py-2.5 text-right font-medium">CA</th>
                  <th className="px-3.5 py-2.5 text-right font-medium">Exam</th>
                  <th className="px-3.5 py-2.5 text-right font-medium">Final</th>
                  <th className="px-3.5 py-2.5 text-right font-medium">Grade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {subjects.map((row) => (
                  <tr key={row.subject}>
                    <td className="px-3.5 py-2.5 font-medium text-zinc-900 dark:text-zinc-100">
                      {row.subject}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                      {row.ca !== null ? `${row.ca.toFixed(1)}%` : '—'}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                      {row.examPct !== null ? `${row.examPct.toFixed(1)}%` : '—'}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono font-medium tabular-nums text-zinc-950 dark:text-zinc-50">
                      {row.final !== null ? `${row.final.toFixed(1)}%` : '—'}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      {row.grade ? `${row.grade.code} · ${row.grade.remark}` : 'Incomplete'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-zinc-500 dark:text-zinc-400">Location & Phone</dt>
            <dd className="mt-0.5 text-zinc-900 dark:text-zinc-100">
              {student.location} · {student.phone || 'Not provided'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-500 dark:text-zinc-400">Guardian</dt>
            <dd className="mt-0.5 text-zinc-900 dark:text-zinc-100">
              {student.guardian} · {student.guardphone || 'Not provided'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-500 dark:text-zinc-400">Email</dt>
            <dd className="mt-0.5 break-all text-zinc-900 dark:text-zinc-100">
              {student.email || 'Not provided'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-500 dark:text-zinc-400">Born · Enrolled</dt>
            <dd className="mt-0.5 font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
              {student.dob || '—'} · {student.enrolled || '—'}
            </dd>
          </div>
        </dl>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
          {!isAdmin ? (
            <span />
          ) : db.payments.some((p) => p.studentId === student.id) ? (
            <p className="max-w-xs text-xs text-zinc-600 dark:text-zinc-400">
              This student has fee payment records, which must be kept, so they can't be removed. Edit the
              record and change their status to Graduated or Suspended instead.
            </p>
          ) : confirmDelete ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-red-700 dark:text-red-400">
                Remove this student and their scores and attendance?
              </span>
              <button
                type="button"
                onClick={() => {
                  deleteStudent(student.id);
                  setConfirmDelete(false);
                  onClose();
                }}
                className="min-h-9 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700"
              >
                Confirm remove
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="min-h-9 rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:text-zinc-300"
              >
                Keep
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="min-h-10 rounded-lg px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50"
            >
              Remove student
            </button>
          )}

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-10 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(student);
              }}
              className="min-h-10 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              Edit record
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
