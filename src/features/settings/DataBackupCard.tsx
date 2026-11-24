import { useRef, useState } from 'react';
import { Download, RotateCcw, Upload } from 'lucide-react';
import { ConfirmDialog } from '../../components/layout/ConfirmDialog';
import { useSchool } from '../../context/SchoolContext';
import {
  isValidSchoolDatabase,
  serializeStudentsCsv,
  triggerTextDownload,
} from '../../lib/storage';
import type { SchoolDatabase } from '../../types/school';

export function DataBackupCard() {
  const { db, replaceDatabase, resetDemoData, clearStudentRecords, notify, isAdmin, remote } = useSchool();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingImport, setPendingImport] = useState<SchoolDatabase | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const handleExportJson = () => {
    const filename = `skoolsync-backup-${new Date().toISOString().slice(0, 10)}.json`;
    triggerTextDownload(filename, JSON.stringify(db, null, 2), 'application/json');
    notify('JSON backup downloaded.');
  };

  const handleExportCsv = () => {
    const filename = `skoolsync-students-${new Date().toISOString().slice(0, 10)}.csv`;
    triggerTextDownload(filename, serializeStudentsCsv(db.students), 'text/csv;charset=utf-8');
    notify('Student registry CSV exported.');
  };

  const handleImportFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      if (!isValidSchoolDatabase(parsed)) {
        notify('Invalid SkoolSync backup file.', 'error');
        return;
      }
      setPendingImport(parsed);
    } catch {
      notify('Could not parse backup JSON file.', 'error');
    } finally {
      event.target.value = '';
    }
  };

  return (
    <section className="space-y-4 rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
      <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50">
        Data & Backups
      </h2>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {remote
          ? 'Download a full JSON snapshot of the shared school database or the student roster as CSV. Admins can restore a backup, which replaces the data for every staff member.'
          : 'Data is saved in this browser only. Export a JSON backup regularly, download the student roster as CSV, or restore a previous backup.'}
      </p>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={handleExportJson}
          className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:bg-zinc-800"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>Export JSON backup</span>
        </button>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:bg-zinc-800"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>Export Students CSV</span>
        </button>

        {isAdmin ? (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>Import JSON backup</span>
          </button>
        ) : null}

        <input
          ref={fileInputRef}
          type="file"
          accept="application/json"
          onChange={handleImportFile}
          className="hidden"
        />
      </div>

      {isAdmin ? (
        <div className="border-t border-zinc-200 pt-4 dark:border-zinc-800">
          <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50 dark:border-red-900 dark:bg-zinc-950 dark:text-red-400 dark:hover:bg-red-950/50"
          >
            Clear all student records
          </button>
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Reset to sample school data</span>
          </button>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(pendingImport)}
        title="Replace all data with this backup?"
        message={
          pendingImport
            ? `Everything currently in SkoolSync will be replaced with the backup from "${pendingImport.school.name}" (${pendingImport.students.length} students). ${remote ? ' This affects every staff member.' : ''} Export a backup first if you might need the current data.`
            : ''
        }
        confirmLabel="Replace with backup"
        onCancel={() => setPendingImport(null)}
        onConfirm={() => {
          if (pendingImport) replaceDatabase(pendingImport);
          setPendingImport(null);
        }}
      />

      <ConfirmDialog
        open={confirmClear}
        title="Clear all student records?"
        message={`All ${db.students.length} students and their scores, attendance and payments will be erased${remote ? ' for every staff member' : ''}. Your school profile, programmes, terms, fees and timetable are kept. This cannot be undone unless you have exported a backup.`}
        confirmLabel="Erase student records"
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => {
          clearStudentRecords();
          setConfirmClear(false);
        }}
      />

      <ConfirmDialog
        open={confirmReset}
        title="Reset to sample data?"
        message={`All ${db.students.length} students, scores, attendance, payments and settings will be erased and replaced with sample students, scores and settings.${remote ? ' This affects every staff member.' : ''} This cannot be undone unless you have exported a backup.`}
        confirmLabel="Erase and reset"
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          resetDemoData();
          setConfirmReset(false);
        }}
      />
    </section>
  );
}
