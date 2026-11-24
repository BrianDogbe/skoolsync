import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../../components/layout/ConfirmDialog';
import { Modal } from '../../components/layout/Modal';
import { useSchool } from '../../context/SchoolContext';
import { formatMinutes12h } from '../../lib/finance';
import type { TimetableCategory, TimetableSlot, WeekdayIndex } from '../../types/school';

const DAYS: ReadonlyArray<{ index: WeekdayIndex; name: string }> = [
  { index: 0, name: 'Monday' },
  { index: 1, name: 'Tuesday' },
  { index: 2, name: 'Wednesday' },
  { index: 3, name: 'Thursday' },
  { index: 4, name: 'Friday' },
];

function parseTimeToMinutes(value: string): number {
  const [h, m] = value.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 480;
  return h * 60 + m;
}

export function TimetablePage() {
  const { db, addTimetableSlot, deleteTimetableSlot, isAdmin } = useSchool();
  const [selectedDay, setSelectedDay] = useState<WeekdayIndex>(0);
  const [programmeFilter, setProgrammeFilter] = useState<string>('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [pendingSlotDelete, setPendingSlotDelete] = useState<TimetableSlot | null>(null);

  const [subject, setSubject] = useState('');
  const [programme, setProgramme] = useState(db.programmes[0]?.name ?? 'General Science');
  const [category, setCategory] = useState<TimetableCategory>('Core');
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('09:30');
  const [teacher, setTeacher] = useState('');
  const [room, setRoom] = useState('');
  const [error, setError] = useState<string | null>(null);

  const slots = useMemo(
    () =>
      db.timetable
        .filter((slot) => {
          if (slot.day !== selectedDay) return false;
          if (
            programmeFilter !== 'All' &&
            slot.programme !== programmeFilter &&
            slot.programme !== 'All'
          ) {
            return false;
          }
          return true;
        })
        .sort((a, b) => a.startMinutes - b.startMinutes),
    [db.timetable, selectedDay, programmeFilter]
  );

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanSubject = subject.trim();
    const startMinutes = parseTimeToMinutes(startTime);
    const endMinutes = parseTimeToMinutes(endTime);

    if (!cleanSubject) {
      setError('Enter a class subject or session title.');
      return;
    }
    if (endMinutes <= startMinutes) {
      setError('End time must be later than start time.');
      return;
    }

    addTimetableSlot({
      day: selectedDay,
      startMinutes,
      endMinutes,
      subject: cleanSubject,
      programme,
      category,
      teacher: teacher.trim() || 'Assigned Faculty',
      room: room.trim() || 'Main Block',
    });
    setSubject('');
    setTeacher('');
    setRoom('');
    setError(null);
    setModalOpen(false);
  };

  const inputClass =
    'mt-1 w-full min-h-10 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:border-blue-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100';

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            Weekly Timetable
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Changes update student registration slips automatically.
          </p>
        </div>

        {isAdmin ? (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Add Class</span>
          </button>
        ) : null}
      </div>

      {/* Day tabs + programme filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Weekday schedule"
          className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800"
        >
          {DAYS.map((day) => {
            const active = selectedDay === day.index;
            return (
              <button
                key={day.index}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedDay(day.index)}
                className={`min-h-9 rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-950 dark:text-zinc-50'
                    : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                {day.name}
              </button>
            );
          })}
        </div>

        <label htmlFor="tt-programme-filter" className="sr-only">
          Filter timetable by programme
        </label>
        <select
          id="tt-programme-filter"
          value={programmeFilter}
          onChange={(e) => setProgrammeFilter(e.target.value)}
          className="min-h-10 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
        >
          <option value="All">All programmes</option>
          {db.programmes.map((p) => (
            <option key={p.name} value={p.name}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {/* Schedule list */}
      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        {slots.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              No classes scheduled for {DAYS[selectedDay].name}.
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Add a class session to populate this day.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {slots.map((slot) => (
              <li
                key={slot.id}
                className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
              >
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-6">
                  <span className="w-40 shrink-0 font-mono text-xs font-medium text-blue-700 tabular-nums dark:text-blue-400">
                    {formatMinutes12h(slot.startMinutes)} – {formatMinutes12h(slot.endMinutes)}
                  </span>
                  <div>
                    <p className="font-medium text-zinc-950 dark:text-zinc-100">
                      {slot.subject}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {slot.programme} · {slot.category} · {slot.teacher} · {slot.room}
                    </p>
                  </div>
                </div>

                {isAdmin ? (
                  <button
                    type="button"
                    onClick={() => setPendingSlotDelete(slot)}
                    aria-label={`Remove ${slot.subject} on ${DAYS[selectedDay].name}`}
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-red-700 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`Add Class · ${DAYS[selectedDay].name}`}
        description="Schedule a class session for the selected weekday."
        size="md"
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {error ? (
            <p role="alert" className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200">
              {error}
            </p>
          ) : null}

          <div>
            <label htmlFor="tt-subject" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Subject / Session
            </label>
            <input
              id="tt-subject"
              type="text"
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g. Chemistry Practical"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="tt-start" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Start time
              </label>
              <input
                id="tt-start"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="tt-end" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                End time
              </label>
              <input
                id="tt-end"
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="tt-programme" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Programme
              </label>
              <select
                id="tt-programme"
                value={programme}
                onChange={(e) => setProgramme(e.target.value)}
                className={inputClass}
              >
                <option value="All">All programmes</option>
                {db.programmes.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="tt-category" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Category
              </label>
              <select
                id="tt-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as TimetableCategory)}
                className={inputClass}
              >
                <option value="Core">Core</option>
                <option value="Elective">Elective</option>
                <option value="Lab">Lab</option>
                <option value="Assembly">Assembly</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="tt-teacher" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Teacher
              </label>
              <input
                id="tt-teacher"
                type="text"
                value={teacher}
                onChange={(e) => setTeacher(e.target.value)}
                placeholder="e.g. Mr. Boateng"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="tt-room" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Room / Lab
              </label>
              <input
                id="tt-room"
                type="text"
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                placeholder="e.g. Lab 2"
                className={inputClass}
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-10 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-10 rounded-lg bg-blue-700 px-5 py-2 text-sm font-medium text-white hover:bg-blue-800 dark:bg-blue-600"
            >
              Save class
            </button>
          </div>
        </form>
      </Modal>
      <ConfirmDialog
        open={Boolean(pendingSlotDelete)}
        title="Remove class?"
        message={
          pendingSlotDelete
            ? `${pendingSlotDelete.subject} (${formatMinutes12h(pendingSlotDelete.startMinutes)} – ${formatMinutes12h(pendingSlotDelete.endMinutes)}, ${DAYS[pendingSlotDelete.day].name}) will be removed from the timetable and registration slips.`
            : ''
        }
        confirmLabel="Remove class"
        onCancel={() => setPendingSlotDelete(null)}
        onConfirm={() => {
          if (pendingSlotDelete) deleteTimetableSlot(pendingSlotDelete.id);
          setPendingSlotDelete(null);
        }}
      />
    </div>
  );
}
