import { useEffect, useState } from 'react';
import { useSchool } from '../../context/SchoolContext';
import { DataBackupCard } from './DataBackupCard';
import { ProgrammesCard } from './ProgrammesCard';
import { StaffCard } from './StaffCard';
import { useAuth } from '../../context/AuthContext';
import { PlatformPanel } from '../platform/PlatformPanel';

export function SettingsPage() {
  const { db, theme, setThemeMode, updateSchoolProfile, updateAcademicSettings, isAdmin, remote } =
    useSchool();
  const { isPlatformAdmin } = useAuth();

  const [schoolName, setSchoolName] = useState(db.school.name);
  const [prefix, setPrefix] = useState(db.school.prefix);
  const [motto, setMotto] = useState(db.school.motto);
  const [principal, setPrincipal] = useState(db.school.principal);
  const [contact, setContact] = useState(db.school.contact);
  const [phone, setPhone] = useState(db.school.phone);

  const [caSplit, setCaSplit] = useState(String(db.settings.caSplit));
  const [examSplit, setExamSplit] = useState(String(db.settings.examSplit));
  const [passMark, setPassMark] = useState(String(db.settings.passMark));
  const [attWarn, setAttWarn] = useState(String(db.settings.attendanceWarning));
  const [academicError, setAcademicError] = useState<string | null>(null);

  // Keep the forms in step with the stored data (e.g. after a backup import or reset).
  useEffect(() => {
    setSchoolName(db.school.name);
    setPrefix(db.school.prefix);
    setMotto(db.school.motto);
    setPrincipal(db.school.principal);
    setContact(db.school.contact);
    setPhone(db.school.phone);
  }, [db.school]);

  useEffect(() => {
    setCaSplit(String(db.settings.caSplit));
    setExamSplit(String(db.settings.examSplit));
    setPassMark(String(db.settings.passMark));
    setAttWarn(String(db.settings.attendanceWarning));
    setAcademicError(null);
  }, [db.settings]);

  const handleSaveSchool = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    updateSchoolProfile({
      ...db.school,
      name: schoolName.trim() || db.school.name,
      prefix: (prefix.trim() || db.school.prefix).toUpperCase().slice(0, 6),
      motto: motto.trim(),
      principal: principal.trim() || db.school.principal,
      contact: contact.trim(),
      phone: phone.trim(),
    });
  };

  const handleSaveAcademic = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const ca = Number(caSplit);
    const exam = Number(examSplit);
    const pass = Number(passMark);
    const warn = Number(attWarn);
    const blank = [caSplit, examSplit, passMark, attWarn].some((v) => v.trim() === '');
    if (blank || ![ca, exam, pass, warn].every(Number.isFinite)) {
      setAcademicError('Fill in every grading field with a number.');
      return;
    }
    if (ca + exam !== 100 || ca < 0 || exam < 0) {
      setAcademicError('CA and Exam weights must total exactly 100%.');
      return;
    }
    setAcademicError(null);
    updateAcademicSettings({
      ...db.settings,
      caSplit: ca,
      examSplit: exam,
      passMark: Math.max(0, Math.min(100, pass)),
      attendanceWarning: Math.max(0, Math.min(100, warn)),
    });
  };

  const inputClass =
    'mt-1 w-full min-h-10 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:border-blue-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
          Workspace Settings
        </h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Configure school identity, grading weights, programmes, theme, and data backups.
        </p>
        {!isAdmin ? (
          <p className="mt-3 rounded-lg border border-zinc-200 bg-zinc-100 px-3 py-2 text-sm text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
            You can view these settings. Only admins can change them.
          </p>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <form
          onSubmit={handleSaveSchool}
          className="space-y-4 rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <fieldset disabled={!isAdmin} className="min-w-0 space-y-4">
          <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50">
            School Profile
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="set-name" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                School name
              </label>
              <input
                id="set-name"
                type="text"
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="set-prefix" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Index prefix
              </label>
              <input
                id="set-prefix"
                type="text"
                value={prefix}
                onChange={(e) => setPrefix(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="set-principal" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Head / Principal
              </label>
              <input
                id="set-principal"
                type="text"
                value={principal}
                onChange={(e) => setPrincipal(e.target.value)}
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="set-motto" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                School motto
              </label>
              <input
                id="set-motto"
                type="text"
                value={motto}
                onChange={(e) => setMotto(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="set-contact" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Contact email
              </label>
              <input
                id="set-contact"
                type="email"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="set-phone" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Phone number
              </label>
              <input
                id="set-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          {isAdmin ? (
            <button
              type="submit"
              className="min-h-10 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 dark:bg-blue-600"
            >
              Save profile
            </button>
          ) : null}
          </fieldset>
        </form>

        <div className="space-y-6">
          <form
            onSubmit={handleSaveAcademic}
            className="space-y-4 rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <fieldset disabled={!isAdmin} className="min-w-0 space-y-4">
            <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50">
              Grading & Thresholds
            </h2>
            {academicError ? (
              <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">
                {academicError}
              </p>
            ) : null}

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="set-ca" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  CA weight (%)
                </label>
                <input
                  id="set-ca"
                  type="number"
                  min={0}
                  max={100}
                  value={caSplit}
                  onChange={(e) => setCaSplit(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="set-exam" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Exam weight (%)
                </label>
                <input
                  id="set-exam"
                  type="number"
                  min={0}
                  max={100}
                  value={examSplit}
                  onChange={(e) => setExamSplit(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="set-pass" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Pass mark (%)
                </label>
                <input
                  id="set-pass"
                  type="number"
                  min={0}
                  max={100}
                  value={passMark}
                  onChange={(e) => setPassMark(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="set-attwarn" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Attendance warning (%)
                </label>
                <input
                  id="set-attwarn"
                  type="number"
                  min={0}
                  max={100}
                  value={attWarn}
                  onChange={(e) => setAttWarn(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            {isAdmin ? (
              <button
                type="submit"
                className="min-h-10 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 dark:bg-blue-600"
              >
                Update grading rules
              </button>
            ) : null}
            </fieldset>
          </form>

          <section className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50">
              Appearance
            </h2>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Choose how SkoolSync displays on this device.
            </p>
            <div
              role="group"
              aria-label="Theme selection"
              className="mt-4 inline-flex items-center gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800"
            >
              <button
                type="button"
                onClick={() => setThemeMode('light')}
                aria-pressed={theme === 'light'}
                className={`min-h-9 rounded-md px-4 py-1.5 text-xs font-medium ${
                  theme === 'light'
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-950 dark:text-zinc-50'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                Light mode
              </button>
              <button
                type="button"
                onClick={() => setThemeMode('dark')}
                aria-pressed={theme === 'dark'}
                className={`min-h-9 rounded-md px-4 py-1.5 text-xs font-medium ${
                  theme === 'dark'
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-950 dark:text-zinc-50'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                Dark mode
              </button>
            </div>
          </section>
        </div>

        <ProgrammesCard />
        {remote && isAdmin ? <StaffCard /> : null}
        {isPlatformAdmin ? (
          <div className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <PlatformPanel />
          </div>
        ) : null}
        <DataBackupCard />
      </div>
    </div>
  );
}
