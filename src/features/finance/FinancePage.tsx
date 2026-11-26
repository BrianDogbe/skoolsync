import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../../components/layout/ConfirmDialog';
import { Modal } from '../../components/layout/Modal';
import { useSchool } from '../../context/SchoolContext';
import { formatMoney, summarizeSchoolFinances } from '../../lib/finance';
import type { FeeItem, PaymentRecord, StudentFeeAccount } from '../../types/school';
import { randomUuid } from '../../lib/ids';

export function FinancePage() {
  const { db, addFeeItem, deleteFeeItem, recordPayment, isAdmin } = useSchool();
  const [statusFilter, setStatusFilter] = useState<'All' | 'Cleared' | 'Partial' | 'Owing'>('All');
  const [payingFor, setPayingFor] = useState<StudentFeeAccount | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentRecord['method']>('Mobile Money');
  const [payRef, setPayRef] = useState('');
  const [payError, setPayError] = useState<string | null>(null);

  const [feeModalOpen, setFeeModalOpen] = useState(false);
  const [pendingFeeDelete, setPendingFeeDelete] = useState<FeeItem | null>(null);
  const [feeLabel, setFeeLabel] = useState('');
  const [feeAmount, setFeeAmount] = useState('');
  const [feeProg, setFeeProg] = useState<string>('ALL');
  const [feeError, setFeeError] = useState<string | null>(null);

  const summary = useMemo(() => summarizeSchoolFinances(db), [db]);

  const visibleAccounts = useMemo(
    () =>
      summary.accounts.filter(
        (acc) => statusFilter === 'All' || acc.status === statusFilter
      ),
    [summary.accounts, statusFilter]
  );

  const openPaymentModal = (account: StudentFeeAccount) => {
    setPayingFor(account);
    setPayAmount(account.balance > 0 ? String(account.balance) : '');
    setPayMethod('Mobile Money');
    const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, '');
    setPayRef(`RCP-${datePart}-${randomUuid().slice(0, 6).toUpperCase()}`);
    setPayError(null);
  };

  const handlePaymentSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!payingFor) return;
    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setPayError('Enter a payment amount greater than zero.');
      return;
    }
    recordPayment({
      studentId: payingFor.student.id,
      amount: amt,
      date: new Date().toISOString().slice(0, 10),
      method: payMethod,
      reference: payRef.trim() || 'Manual Receipt',
    });
    setPayingFor(null);
  };

  const handleFeeSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const label = feeLabel.trim();
    const amount = Number(feeAmount);
    if (!label) {
      setFeeError('Enter a fee item description.');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setFeeError('Enter an amount greater than zero.');
      return;
    }
    addFeeItem({
      label,
      amount,
      programme: feeProg === 'ALL' ? null : feeProg,
    });
    setFeeLabel('');
    setFeeAmount('');
    setFeeProg('ALL');
    setFeeError(null);
    setFeeModalOpen(false);
  };

  const inputClass =
    'mt-1 w-full min-h-10 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:border-blue-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100';

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            Finance & Fees
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Manage base and programme levies, track student balances, and record payments.
          </p>
        </div>

        {isAdmin ? (
          <button
            type="button"
            onClick={() => setFeeModalOpen(true)}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Add Fee Item</span>
          </button>
        ) : null}
      </div>

      {/* Summary metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Total Billed</p>
          <p className="mt-2 font-mono text-xl font-semibold text-zinc-950 tabular-nums dark:text-zinc-50">
            {formatMoney(summary.totalBilled, db.school.currency)}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Collected</p>
          <p className="mt-2 font-mono text-xl font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
            {formatMoney(summary.totalCollected, db.school.currency)}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Outstanding Balance</p>
          <p className="mt-2 font-mono text-xl font-semibold text-amber-700 tabular-nums dark:text-amber-400">
            {formatMoney(summary.totalOutstanding, db.school.currency)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Student accounts ledger */}
        <section className="space-y-4 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50">
              Student Accounts
            </h2>
            <div
              role="group"
              aria-label="Filter fee accounts by status"
              className="inline-flex items-center gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800"
            >
              {(['All', 'Cleared', 'Partial', 'Owing'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  aria-pressed={statusFilter === st}
                  className={`min-h-8 rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap ${
                    statusFilter === st
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-950 dark:text-zinc-50'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
            {/* Phones: one card per student account */}
            <ul className="divide-y divide-zinc-200 xl:hidden dark:divide-zinc-800">
              {visibleAccounts.map((acc) => {
                const statusColor =
                  acc.status === 'Cleared'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : acc.status === 'Partial'
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-red-700 dark:text-red-400';
                return (
                  <li key={acc.student.id} className="space-y-3 px-4 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-zinc-950 dark:text-zinc-100">{acc.student.name}</p>
                        <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">{acc.student.programme}</p>
                      </div>
                      <p className={`shrink-0 text-xs font-medium ${statusColor}`}>{acc.status}</p>
                    </div>
                    <dl className="grid grid-cols-3 gap-2 font-mono text-xs tabular-nums">
                      <div>
                        <dt className="font-sans text-zinc-500 dark:text-zinc-400">Billed</dt>
                        <dd className="text-zinc-700 dark:text-zinc-300">{formatMoney(acc.totalBilled, db.school.currency)}</dd>
                      </div>
                      <div>
                        <dt className="font-sans text-zinc-500 dark:text-zinc-400">Paid</dt>
                        <dd className="text-zinc-700 dark:text-zinc-300">{formatMoney(acc.totalPaid, db.school.currency)}</dd>
                      </div>
                      <div>
                        <dt className="font-sans text-zinc-500 dark:text-zinc-400">Balance</dt>
                        <dd className="font-medium text-zinc-950 dark:text-zinc-100">{formatMoney(acc.balance, db.school.currency)}</dd>
                      </div>
                    </dl>
                    {isAdmin ? (
                      <button
                        type="button"
                        onClick={() => openPaymentModal(acc)}
                        aria-label={`Record payment for ${acc.student.name}`}
                        className="min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
                      >
                        Record payment
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>

            <div className="hidden overflow-x-auto xl:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-200 bg-zinc-50 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">Student</th>
                    <th className="px-4 py-3 text-right font-medium">Paid</th>
                    <th className="px-4 py-3 text-right font-medium">Balance</th>
                    <th className="px-4 py-3 text-right font-medium">Status</th>
                    <th className="px-4 py-3 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {visibleAccounts.map((acc) => {
                    const statusColor =
                      acc.status === 'Cleared'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : acc.status === 'Partial'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-red-700 dark:text-red-400';

                    return (
                      <tr key={acc.student.id}>
                        <td className="px-4 py-3">
                          <p className="font-medium text-zinc-950 dark:text-zinc-100">
                            {acc.student.name}
                          </p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            {acc.student.programme} · Billed {formatMoney(acc.totalBilled, db.school.currency)}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                          {formatMoney(acc.totalPaid, db.school.currency)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-medium tabular-nums text-zinc-950 dark:text-zinc-100">
                          {formatMoney(acc.balance, db.school.currency)}
                        </td>
                        <td className={`px-4 py-3 text-right text-xs font-medium ${statusColor}`}>
                          {acc.status}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {isAdmin ? (
                            <button
                              type="button"
                              onClick={() => openPaymentModal(acc)}
                              aria-label={`Record payment for ${acc.student.name}`}
                              className="min-h-9 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
                            >
                              Record payment
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Fee structure sidebar */}
        <aside className="rounded-xl border border-zinc-200 bg-white p-6 lg:col-span-4 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50">
            Active Fee Schedule
          </h2>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Base fees apply to all students; programme levies apply automatically.
          </p>

          <ul className="mt-4 divide-y divide-zinc-200 border-t border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {db.fees.map((fee) => (
              <li key={fee.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-zinc-950 dark:text-zinc-100">
                    {fee.label}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {fee.programme ?? 'All programmes (Base)'}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-xs font-medium tabular-nums text-zinc-900 dark:text-zinc-100">
                    {formatMoney(fee.amount, db.school.currency)}
                  </span>
                  {isAdmin ? (
                    <button
                      type="button"
                      onClick={() => setPendingFeeDelete(fee)}
                      aria-label={`Remove fee item ${fee.label}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-100 hover:text-red-700 dark:hover:bg-zinc-800 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </aside>
      </div>

      {/* Record Payment Modal */}
      <Modal
        open={Boolean(payingFor)}
        onClose={() => setPayingFor(null)}
        title={payingFor ? `Record Payment · ${payingFor.student.name}` : 'Record Payment'}
        description={
          payingFor
            ? `Current balance: ${formatMoney(payingFor.balance, db.school.currency)}`
            : undefined
        }
        size="md"
      >
        <form onSubmit={handlePaymentSubmit} noValidate className="space-y-4">
          {payError ? (
            <p role="alert" className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200">
              {payError}
            </p>
          ) : null}

          <div>
            <label htmlFor="pay-amount" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Amount ({db.school.currency})
            </label>
            <input
              id="pay-amount"
              type="number"
              min={1}
              step="0.01"
              value={payAmount}
              onChange={(e) => {
                setPayAmount(e.target.value);
                if (payError) setPayError(null);
              }}
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="pay-method" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Payment method
            </label>
            <select
              id="pay-method"
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value as PaymentRecord['method'])}
              className={inputClass}
            >
              <option value="Mobile Money">Mobile Money</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Cash">Cash</option>
            </select>
          </div>

          <div>
            <label htmlFor="pay-ref" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Receipt reference
            </label>
            <input
              id="pay-ref"
              type="text"
              value={payRef}
              onChange={(e) => setPayRef(e.target.value)}
              className={inputClass}
            />
          </div>

          <div className="flex justify-end gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setPayingFor(null)}
              className="min-h-10 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-10 rounded-lg bg-blue-700 px-5 py-2 text-sm font-medium text-white hover:bg-blue-800 dark:bg-blue-600"
            >
              Save payment
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingFeeDelete)}
        title="Remove fee item?"
        message={
          pendingFeeDelete
            ? `"${pendingFeeDelete.label}" will be removed from every affected student's bill. Recorded payments are kept.`
            : ''
        }
        confirmLabel="Remove fee item"
        onCancel={() => setPendingFeeDelete(null)}
        onConfirm={() => {
          if (pendingFeeDelete) deleteFeeItem(pendingFeeDelete.id);
          setPendingFeeDelete(null);
        }}
      />

      {/* Add Fee Item Modal */}
      <Modal
        open={feeModalOpen}
        onClose={() => setFeeModalOpen(false)}
        title="Add Fee Item"
        description="Apply to all students as a base fee or scope to one programme."
        size="md"
      >
        <form onSubmit={handleFeeSubmit} noValidate className="space-y-4">
          {feeError ? (
            <p role="alert" className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200">
              {feeError}
            </p>
          ) : null}

          <div>
            <label htmlFor="fee-label" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Fee description
            </label>
            <input
              id="fee-label"
              type="text"
              value={feeLabel}
              onChange={(e) => {
                setFeeLabel(e.target.value);
                if (feeError) setFeeError(null);
              }}
              placeholder="e.g. Sports & Clubs Levy"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="fee-amount" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Amount ({db.school.currency})
            </label>
            <input
              id="fee-amount"
              type="number"
              min={1}
              step="0.01"
              value={feeAmount}
              onChange={(e) => setFeeAmount(e.target.value)}
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="fee-programme" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Applies to
            </label>
            <select
              id="fee-programme"
              value={feeProg}
              onChange={(e) => setFeeProg(e.target.value)}
              className={inputClass}
            >
              <option value="ALL">All programmes (Base fee)</option>
              {db.programmes.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setFeeModalOpen(false)}
              className="min-h-10 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-10 rounded-lg bg-blue-700 px-5 py-2 text-sm font-medium text-white hover:bg-blue-800 dark:bg-blue-600"
            >
              Save fee item
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
