import { useState } from 'react';
import { useSchool } from '../../context/SchoolContext';

export function ProgrammesCard() {
  const { db, addProgramme, isAdmin } = useSchool();
  const [progName, setProgName] = useState('');
  const [progCode, setProgCode] = useState('');
  const [progSubjects, setProgSubjects] = useState('');
  const [progError, setProgError] = useState<string | null>(null);

  const handleAddProgramme = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanName = progName.trim();
    const cleanCode = progCode.trim().toUpperCase();
    const subjects = progSubjects
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (!cleanName || !cleanCode) {
      setProgError('Enter both a programme name and short code (e.g. BUS).');
      return;
    }
    if (db.programmes.some((p) => p.name.toLowerCase() === cleanName.toLowerCase())) {
      setProgError('That programme already exists.');
      return;
    }
    setProgError(null);
    addProgramme({
      name: cleanName,
      code: cleanCode.slice(0, 5),
      subjects: subjects.length > 0 ? subjects : ['English Language', 'Core Mathematics'],
    });
    setProgName('');
    setProgCode('');
    setProgSubjects('');
  };

  const inputClass =
    'mt-1 w-full min-h-10 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:border-blue-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100';

  return (
    <form
      onSubmit={handleAddProgramme}
      className="space-y-4 rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <fieldset disabled={!isAdmin} className="min-w-0 space-y-4">
      <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50">
        Academic Programmes
      </h2>
      <ul className="divide-y divide-zinc-200 border-t border-b border-zinc-200 text-sm dark:divide-zinc-800 dark:border-zinc-800">
        {db.programmes.map((prog) => (
          <li key={prog.name} className="py-2.5">
            <p className="font-medium text-zinc-950 dark:text-zinc-100">
              {prog.name}{' '}
              <span className="font-mono text-xs text-zinc-500">({prog.code})</span>
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {prog.subjects.join(' · ')}
            </p>
          </li>
        ))}
      </ul>

      {progError ? (
        <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">
          {progError}
        </p>
      ) : null}

      {isAdmin ? (
      <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <label htmlFor="new-prog-name" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            New programme name
          </label>
          <input
            id="new-prog-name"
            type="text"
            value={progName}
            onChange={(e) => setProgName(e.target.value)}
            placeholder="e.g. Business"
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="new-prog-code" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Code
          </label>
          <input
            id="new-prog-code"
            type="text"
            value={progCode}
            onChange={(e) => setProgCode(e.target.value)}
            placeholder="BUS"
            className={inputClass}
          />
        </div>
        <div className="sm:col-span-3">
          <label htmlFor="new-prog-subs" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Subjects (comma-separated)
          </label>
          <input
            id="new-prog-subs"
            type="text"
            value={progSubjects}
            onChange={(e) => setProgSubjects(e.target.value)}
            placeholder="English Language, Core Mathematics, Accounting, Economics"
            className={inputClass}
          />
        </div>
      </div>

      <button
        type="submit"
        className="min-h-10 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:bg-zinc-800"
      >
        Add programme
      </button>
      </>
      ) : null}
      </fieldset>
    </form>
  );
}
