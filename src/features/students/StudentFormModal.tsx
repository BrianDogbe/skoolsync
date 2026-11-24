import { useEffect, useState } from 'react';
import { Modal } from '../../components/layout/Modal';
import { useSchool } from '../../context/SchoolContext';
import type { Gender, Student, StudentStatus } from '../../types/school';

interface StudentFormModalProps {
  open: boolean;
  editing: Student | null;
  onClose: () => void;
}

export function StudentFormModal({ open, editing, onClose }: StudentFormModalProps) {
  const { db, upsertStudent } = useSchool();
  const defaultProgramme = db.programmes[0]?.name ?? 'General Science';
  const defaultPeriod = db.periods[0]?.id ?? '';

  const [name, setName] = useState('');
  const [gender, setGender] = useState<Gender>('Female');
  const [programme, setProgramme] = useState(defaultProgramme);
  const [periodId, setPeriodId] = useState(defaultPeriod);
  const [year, setYear] = useState(1);
  const [enrolled, setEnrolled] = useState('2026-09-07');
  const [dob, setDob] = useState('2008-05-14');
  const [location, setLocation] = useState('Accra');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [guardian, setGuardian] = useState('');
  const [guardphone, setGuardphone] = useState('');
  const [status, setStatus] = useState<StudentStatus>('Active');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editing) {
      setName(editing.name);
      setGender(editing.gender);
      setProgramme(editing.programme);
      setPeriodId(editing.periodId);
      setYear(editing.year);
      setEnrolled(editing.enrolled);
      setDob(editing.dob);
      setLocation(editing.location);
      setPhone(editing.phone);
      setEmail(editing.email);
      setGuardian(editing.guardian);
      setGuardphone(editing.guardphone);
      setStatus(editing.status);
    } else {
      setName('');
      setGender('Female');
      setProgramme(defaultProgramme);
      setPeriodId(defaultPeriod);
      setYear(1);
      setEnrolled(new Date().toISOString().slice(0, 10));
      setDob('2008-05-14');
      setLocation('Accra');
      setPhone('');
      setEmail('');
      setGuardian('');
      setGuardphone('');
      setStatus('Active');
    }
  }, [open, editing, defaultProgramme, defaultPeriod]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Enter the student full name before saving.');
      return;
    }
    if (!enrolled) {
      setError('Choose an enrolment date.');
      return;
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid email address, or leave it blank.');
      return;
    }

    const selectedProg = db.programmes.find((p) => p.name === programme);
    const subjects = editing
      ? editing.programme === programme
        ? editing.subjects
        : [...(selectedProg?.subjects ?? [])]
      : [...(selectedProg?.subjects ?? [])];

    upsertStudent({
      id: editing?.id,
      index: editing?.index,
      name: cleanName,
      gender,
      programme,
      periodId,
      subjects,
      year,
      enrolled,
      dob,
      location: location.trim() || 'Accra',
      phone: phone.trim(),
      email: email.trim(),
      guardian: guardian.trim() || 'Parent / Guardian',
      guardphone: guardphone.trim(),
      status,
    });
    onClose();
  };

  const inputClass =
    'mt-1 w-full min-h-10 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:border-blue-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-blue-400';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? `Edit ${editing.name}` : 'Enroll New Student'}
      description={
        editing
          ? `Index ${editing.index} · Update academic or contact details.`
          : 'An index number will be assigned automatically from the selected programme.'
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {error ? (
          <p role="alert" className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200">
            {error}
          </p>
        ) : null}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="sf-name" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Full name
            </label>
            <input
              id="sf-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g. Kweku Mensah"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="sf-gender" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Gender
            </label>
            <select
              id="sf-gender"
              value={gender}
              onChange={(e) => setGender(e.target.value as Gender)}
              className={inputClass}
            >
              <option value="Female">Female</option>
              <option value="Male">Male</option>
            </select>
          </div>

          <div>
            <label htmlFor="sf-programme" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Programme
            </label>
            <select
              id="sf-programme"
              value={programme}
              onChange={(e) => setProgramme(e.target.value)}
              className={inputClass}
            >
              {db.programmes.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.name} ({p.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sf-period" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Academic period
            </label>
            <select
              id="sf-period"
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
            <label htmlFor="sf-year" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Form / Year
            </label>
            <select
              id="sf-year"
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className={inputClass}
            >
              <option value={1}>Year 1</option>
              <option value={2}>Year 2</option>
              <option value={3}>Year 3</option>
            </select>
          </div>

          <div>
            <label htmlFor="sf-status" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Status
            </label>
            <select
              id="sf-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as StudentStatus)}
              className={inputClass}
            >
              <option value="Active">Active</option>
              <option value="Graduated">Graduated</option>
              <option value="Suspended">Suspended</option>
            </select>
          </div>

          <div>
            <label htmlFor="sf-location" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              City / Town
            </label>
            <input
              id="sf-location"
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="sf-phone" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Student phone
            </label>
            <input
              id="sf-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="024 000 0000"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="sf-email" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Student email
            </label>
            <input
              id="sf-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@school.edu.gh"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="sf-dob" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Date of birth
            </label>
            <input
              id="sf-dob"
              type="date"
              value={dob}
              onChange={(e) => setDob(e.target.value)}
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="sf-enrolled" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Enrolment date
            </label>
            <input
              id="sf-enrolled"
              type="date"
              value={enrolled}
              onChange={(e) => setEnrolled(e.target.value)}
              className={inputClass}
            />
            {!editing ? (
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                Used in the index number (year and month).
              </p>
            ) : null}
          </div>

          <div>
            <label htmlFor="sf-guardian" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Guardian name
            </label>
            <input
              id="sf-guardian"
              type="text"
              value={guardian}
              onChange={(e) => setGuardian(e.target.value)}
              placeholder="e.g. Mrs. Akua Mensah"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="sf-guardphone" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Guardian phone
            </label>
            <input
              id="sf-guardphone"
              type="tel"
              value={guardphone}
              onChange={(e) => setGuardphone(e.target.value)}
              placeholder="020 000 0000"
              className={inputClass}
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
          <button
            type="button"
            onClick={onClose}
            className="min-h-10 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-100 whitespace-nowrap dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="min-h-10 rounded-lg bg-blue-700 px-5 py-2 text-sm font-medium text-white hover:bg-blue-800 whitespace-nowrap dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            {editing ? 'Save changes' : 'Enroll student'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
