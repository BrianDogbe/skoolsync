import { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { useSchool } from '../../context/SchoolContext';
import { calcStudentOverall, gradeScore } from '../../lib/grading';
import { calcStudentAttendanceRate } from '../../lib/attendance';
import type { Student } from '../../types/school';
import { StudentDetailModal } from './StudentDetailModal';
import { StudentFormModal } from './StudentFormModal';

export function StudentsPage() {
  const { db } = useSchool();
  const [query, setQuery] = useState('');
  const [programme, setProgramme] = useState('All');
  const [status, setStatus] = useState('All');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [selected, setSelected] = useState<Student | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return db.students.filter((student) => {
      if (programme !== 'All' && student.programme !== programme) return false;
      if (status !== 'All' && student.status !== status) return false;
      if (!q) return true;
      return (
        student.name.toLowerCase().includes(q) ||
        student.index.toLowerCase().includes(q) ||
        student.location.toLowerCase().includes(q)
      );
    });
  }, [db.students, programme, status, query]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            Student Registry
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            {filtered.length} of {db.students.length} students shown
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-blue-800 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
        >
          <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Add Student</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400"
            aria-hidden="true"
          />
          <label htmlFor="students-search" className="sr-only">
            Search students by name, index, or town
          </label>
          <input
            id="students-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, index number, or town..."
            className="min-h-10 w-full rounded-lg border border-zinc-300 bg-white py-2 pr-3.5 pl-10 text-sm text-zinc-950 placeholder:text-zinc-500 focus:border-blue-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
        </div>

        <label htmlFor="students-programme" className="sr-only">
          Filter by programme
        </label>
        <select
          id="students-programme"
          value={programme}
          onChange={(e) => setProgramme(e.target.value)}
          className="min-h-10 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
        >
          <option value="All">All programmes</option>
          {db.programmes.map((p) => (
            <option key={p.name} value={p.name}>
              {p.name}
            </option>
          ))}
        </select>

        <label htmlFor="students-status" className="sr-only">
          Filter by status
        </label>
        <select
          id="students-status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="min-h-10 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
        >
          <option value="All">All statuses</option>
          <option value="Active">Active</option>
          <option value="Graduated">Graduated</option>
          <option value="Suspended">Suspended</option>
        </select>
      </div>

      {/* Data table */}
      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              No students match your current filters.
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Clear your search term or enroll a new student to get started.
            </p>
          </div>
        ) : (
          <>
          {/* Phones: one tappable card per student */}
          <ul className="divide-y divide-zinc-200 md:hidden dark:divide-zinc-800">
            {filtered.map((student) => {
              const avg = calcStudentOverall(db, student);
              const att = calcStudentAttendanceRate(db.attendance, student.id);
              return (
                <li key={student.id}>
                  <button
                    type="button"
                    onClick={() => setSelected(student)}
                    aria-label={`View profile for ${student.name}`}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-zinc-50 active:bg-zinc-100 dark:hover:bg-zinc-800/40 dark:active:bg-zinc-800"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-zinc-950 dark:text-zinc-100">{student.name}</span>
                      <span className="block truncate font-mono text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                        {student.index}
                      </span>
                      <span className="block truncate text-xs text-zinc-500 dark:text-zinc-400">
                        {student.programme} · {student.status}
                      </span>
                    </span>
                    <span className="shrink-0 text-right font-mono text-xs tabular-nums">
                      <span className="block text-sm text-zinc-950 dark:text-zinc-100">
                        {avg !== null ? `${avg.toFixed(1)}% · ${gradeScore(avg).code}` : <span className="text-zinc-400">Pending</span>}
                      </span>
                      <span className="block text-zinc-500 dark:text-zinc-400">
                        Attendance {att.rate !== null ? `${att.rate.toFixed(0)}%` : '—'}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200 bg-zinc-50 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                <tr>
                  <th className="px-3 py-3 font-medium">Student</th>
                  <th className="px-3 py-3 font-medium">Index</th>
                  <th className="px-3 py-3 font-medium">Programme</th>
                  <th className="px-3 py-3 text-right font-medium">Average</th>
                  <th className="px-3 py-3 text-right font-medium">Attendance</th>
                  <th className="px-3 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {filtered.map((student) => {
                  const avg = calcStudentOverall(db, student);
                  const att = calcStudentAttendanceRate(db.attendance, student.id);
                  return (
                    <tr
                      key={student.id}
                      className="transition-colors duration-150 hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                    >
                      <td className="px-3 py-3">
                        <p className="font-medium text-zinc-950 dark:text-zinc-100">
                          {student.name}
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          {student.gender} · {student.location} · {student.status}
                        </p>
                      </td>
                      <td className="px-3 py-3 font-mono text-xs text-zinc-700 tabular-nums whitespace-nowrap dark:text-zinc-300">
                        {student.index}
                      </td>
                      <td className="px-3 py-3 text-zinc-700 whitespace-nowrap dark:text-zinc-300">
                        {student.programme}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {avg !== null ? (
                          <span className="text-zinc-950 dark:text-zinc-100">
                            {avg.toFixed(1)}% · {gradeScore(avg).code}
                          </span>
                        ) : (
                          <span className="text-zinc-400">Pending</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap text-zinc-700 dark:text-zinc-300">
                        {att.rate !== null ? `${att.rate.toFixed(0)}%` : '—'}
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelected(student)}
                          aria-label={`View profile for ${student.name}`}
                          className="min-h-9 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      <StudentFormModal
        open={formOpen}
        editing={editing}
        onClose={() => setFormOpen(false)}
      />

      <StudentDetailModal
        key={selected?.id ?? 'none'}
        student={selected ? (db.students.find((s) => s.id === selected.id) ?? null) : null}
        onClose={() => setSelected(null)}
        onEdit={(student) => {
          setEditing(student);
          setFormOpen(true);
        }}
      />
    </div>
  );
}
