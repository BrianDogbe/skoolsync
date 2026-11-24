import { useRef } from 'react';
import { Download, RotateCcw, Upload } from 'lucide-react';
import { useSchool } from '../../context/SchoolContext';
import {
  isValidSchoolDatabase,
  serializeStudentsCsv,
  triggerTextDownload,
} from '../../lib/storage';

export function DataBackupCard() {
  const { db, replaceDatabase, resetDemoData, notify } = useSchool();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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
      replaceDatabase(parsed);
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
        Export a full JSON snapshot of your school workspace, download the student roster as CSV, or restore a previous backup.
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

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:bg-zinc-800"
        >
          <Upload className="h-4 w-4" aria-hidden="true" />
          <span>Import JSON backup</span>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/json"
          onChange={handleImportFile}
          className="hidden"
        />
      </div>

      <div className="border-t border-zinc-200 pt-4 dark:border-zinc-800">
        <button
          type="button"
          onClick={resetDemoData}
          className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>Reset to sample school data</span>
        </button>
      </div>
    </section>
  );
}
