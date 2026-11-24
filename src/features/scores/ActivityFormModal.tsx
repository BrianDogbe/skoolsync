import { useEffect, useState } from 'react';
import { Modal } from '../../components/layout/Modal';
import { useSchool } from '../../context/SchoolContext';

interface ActivityFormModalProps {
  open: boolean;
  onClose: () => void;
}

export function ActivityFormModal({ open, onClose }: ActivityFormModalProps) {
  const { db, addActivity } = useSchool();
  const defaultProg = db.programmes[0]?.name ?? 'General Science';
  const defaultSub = db.programmes[0]?.subjects[0] ?? 'English Language';
  const defaultPeriod = db.periods[0]?.id ?? '';

  const [title, setTitle] = useState('');
  const [programme, setProgramme] = useState(defaultProg);
  const [subject, setSubject] = useState(defaultSub);
  const [periodId, setPeriodId] = useState(defaultPeriod);
  const [type, setType] = useState(db.types[0]?.name ?? 'Assignments');
  const [total, setTotal] = useState('20');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const availableSubjects =
    db.programmes.find((p) => p.name === programme)?.subjects ?? [];

  useEffect(() => {
    if (!open) return;
    setTitle('');
    setProgramme(defaultProg);
    setSubject(defaultSub);
    setPeriodId(defaultPeriod);
    setType(db.types[0]?.name ?? 'Assignments');
    setTotal('20');
    setDate(new Date().toISOString().slice(0, 10));
    setNote('');
    setError(null);
  }, [open, defaultProg, defaultSub, defaultPeriod, db.types]);

  const handleProgrammeChange = (nextProg: string) => {
    setProgramme(nextProg);
    const nextSubs = db.programmes.find((p) => p.name === nextProg)?.subjects ?? [];
    if (nextSubs.length > 0 && !nextSubs.includes(subject)) {
      setSubject(nextSubs[0]);
    }
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanTitle = title.trim();
    const parsedTotal = Number(total);
    if (!cleanTitle) {
      setError('Enter an assessment title.');
      return;
    }
    if (!Number.isFinite(parsedTotal) || parsedTotal <= 0 || parsedTotal > 500) {
      setError('Total marks must be between 1 and 500.');
      return;
    }

    const isExam = type === 'End-of-Semester Examination';
    addActivity({
      title: cleanTitle,
      programme,
      subject,
      periodId,
      type,
      total: parsedTotal,
      date,
      note: note.trim(),
      exam: isExam,
    });
    onClose();
  };

  const inputClass =
    'mt-1 w-full min-h-10 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:border-blue-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New Assessment Activity"
      description="Create a continuous assessment task or an end-of-semester examination."
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {error ? (
          <p role="alert" className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200">
            {error}
          </p>
        ) : null}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="af-title" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Activity title
            </label>
            <input
              id="af-title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g. Lab Practical 2"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="af-programme" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Programme
            </label>
            <select
              id="af-programme"
              value={programme}
              onChange={(e) => handleProgrammeChange(e.target.value)}
              className={inputClass}
            >
              {db.programmes.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="af-subject" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Subject
            </label>
            <select
              id="af-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className={inputClass}
            >
              {availableSubjects.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="af-type" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Assessment category
            </label>
            <select
              id="af-type"
              value={type}
              onChange={(e) => {
                setType(e.target.value);
                if (e.target.value === 'End-of-Semester Examination') {
                  setTotal('100');
                }
              }}
              className={inputClass}
            >
              {db.types.map((t) => (
                <option key={t.name} value={t.name}>
                  {t.name} ({t.weight}%)
                </option>
              ))}
              <option value="End-of-Semester Examination">
                End-of-Semester Examination (Final Exam)
              </option>
            </select>
          </div>

          <div>
            <label htmlFor="af-total" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Maximum marks
            </label>
            <input
              id="af-total"
              type="number"
              min={1}
              max={500}
              value={total}
              onChange={(e) => setTotal(e.target.value)}
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="af-period" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Academic period
            </label>
            <select
              id="af-period"
              value={periodId}
              onChange={(e) => setPeriodId(e.target.value)}
              className={inputClass}
            >
              {db.periods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="af-date" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Assessment date
            </label>
            <input
              id="af-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={inputClass}
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="af-note" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Notes (optional)
            </label>
            <input
              id="af-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Topic covered or grading remark"
              className={inputClass}
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
          <button
            type="button"
            onClick={onClose}
            className="min-h-10 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="min-h-10 rounded-lg bg-blue-700 px-5 py-2 text-sm font-medium text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            Create activity
          </button>
        </div>
      </form>
    </Modal>
  );
}
