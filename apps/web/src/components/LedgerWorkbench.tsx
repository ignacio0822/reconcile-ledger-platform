'use client';

import { useMemo, useState, FormEvent } from 'react';

export interface BatchItem {
  id: string;
  source_name: string;
  idempotency_key: string;
  status: string;
  created_at: string;
}

export interface EntryItem {
  id: string;
  batch_id: string;
  external_reference: string;
  entry_date: string;
  amount: string;
  currency: string;
}

export interface MatchItem {
  id: string;
  ledger_entry_id: string;
  external_reference: string;
  amount: string;
  currency: string;
  match_status: string;
  discrepancy_amount: string;
  resolution_notes: string;
}

export interface AuditItem {
  id: number;
  entity_type: string;
  entity_id: string;
  action: string;
  actor: string;
  created_at: string;
}

interface WorkbenchProps {
  apiUrl: string;
  initialBatches: BatchItem[];
  initialEntries: EntryItem[];
  initialMatches: MatchItem[];
  initialAudits: AuditItem[];
}

function formatDate(iso?: string) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('es-CL', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatMoney(amount: string | number, currency: string) {
  const num = Number(amount);
  if (Number.isNaN(num)) return `${amount} ${currency}`;
  return `${num.toLocaleString('es-CL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${currency}`;
}

function statusBadgeStyle(status: string) {
  switch (status) {
    case 'MATCHED':
      return 'border-[#2D6A44] bg-[#163322] text-[#6EE7A0]';
    case 'DISCREPANCY':
      return 'border-[#8C4320] bg-[#381E12] text-[#F09A6A]';
    case 'RESOLVED':
      return 'border-[#3A6382] bg-[#162734] text-[#8FB8D8]';
    default:
      return 'border-[#7A6228] bg-[#2F2612] text-[#D9B66A]';
  }
}

export function LedgerWorkbench({
  apiUrl,
  initialBatches,
  initialEntries,
  initialMatches,
  initialAudits,
}: WorkbenchProps) {
  const [batches, setBatches] = useState<BatchItem[]>(initialBatches);
  const [entries, setEntries] = useState<EntryItem[]>(initialEntries);
  const [matches, setMatches] = useState<MatchItem[]>(initialMatches);
  const [audits, setAudits] = useState<AuditItem[]>(initialAudits);

  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [batchFilter, setBatchFilter] = useState<string>('ALL');
  const [query, setQuery] = useState<string>('');
  const [selectedMatch, setSelectedMatch] = useState<MatchItem | null>(null);

  const [showBatchForm, setShowBatchForm] = useState(false);
  const [showEntryForm, setShowEntryForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Estado formulario lote
  const [sourceName, setSourceName] = useState('banco-chile-csv');
  const [idempotencyKey, setIdempotencyKey] = useState('');

  // Estado formulario movimiento
  const [entryBatchId, setEntryBatchId] = useState(initialBatches[0]?.id ?? '');
  const [externalRef, setExternalRef] = useState('');
  const [entryDate, setEntryDate] = useState('2026-12-23');
  const [amount, setAmount] = useState('15000');
  const [currency, setCurrency] = useState('CLP');

  const entryById = useMemo(() => {
    const map = new Map<string, EntryItem>();
    for (const e of entries) map.set(e.id, e);
    return map;
  }, [entries]);

  const currencyTotals = useMemo(() => {
    const totals: Record<string, { matched: number; discrepancy: number }> = {};
    for (const m of matches) {
      const cur = m.currency || 'CLP';
      if (!totals[cur]) totals[cur] = { matched: 0, discrepancy: 0 };
      const amt = Number(m.amount) || 0;
      const disc = Number(m.discrepancy_amount) || 0;
      if (m.match_status === 'MATCHED') totals[cur].matched += amt;
      if (m.match_status === 'DISCREPANCY') totals[cur].discrepancy += disc || amt;
    }
    return Object.entries(totals);
  }, [matches]);

  const filteredMatches = useMemo(() => {
    return matches.filter((m) => {
      if (statusFilter !== 'ALL' && m.match_status !== statusFilter) return false;
      if (batchFilter !== 'ALL') {
        const entry = entryById.get(m.ledger_entry_id);
        if (!entry || entry.batch_id !== batchFilter) return false;
      }
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const hay = `${m.external_reference} ${m.resolution_notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [matches, statusFilter, batchFilter, query, entryById]);

  async function refreshAll(message?: string) {
    setBusy(true);
    try {
      const [bRes, eRes, mRes, aRes] = await Promise.all([
        fetch(`${apiUrl}/batches`, { cache: 'no-store' }),
        fetch(`${apiUrl}/ledger-entries`, { cache: 'no-store' }),
        fetch(`${apiUrl}/reconciliation-matches`, { cache: 'no-store' }),
        fetch(`${apiUrl}/audit-logs`, { cache: 'no-store' }),
      ]);
      const [bData, eData, mData, aData] = await Promise.all([
        bRes.ok ? bRes.json() : batches,
        eRes.ok ? eRes.json() : entries,
        mRes.ok ? mRes.json() : matches,
        aRes.ok ? aRes.json() : audits,
      ]);
      setBatches(bData);
      setEntries(eData);
      setMatches(mData);
      setAudits(aData);
      if (!entryBatchId && bData[0]?.id) setEntryBatchId(bData[0].id);
      if (message) setFeedback(message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateBatch(e: FormEvent) {
    e.preventDefault();
    if (!idempotencyKey.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`${apiUrl}/batches`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source_name: sourceName.trim(),
          idempotency_key: idempotencyKey.trim(),
        }),
      });
      if (!res.ok) {
        setFeedback(`Error al crear lote (${res.status})`);
        return;
      }
      const created = await res.json();
      setIdempotencyKey('');
      setShowBatchForm(false);
      if (created?.id) setEntryBatchId(created.id);
      await refreshAll(`Lote ${idempotencyKey.trim()} registrado.`);
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateEntry(e: FormEvent) {
    e.preventDefault();
    if (!entryBatchId || !externalRef.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`${apiUrl}/ledger-entries`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          batch_id: entryBatchId,
          external_reference: externalRef.trim(),
          entry_date: entryDate,
          amount: Number(amount),
          currency,
        }),
      });
      if (!res.ok) {
        setFeedback(`Error al registrar movimiento (${res.status})`);
        return;
      }
      setExternalRef('');
      setShowEntryForm(false);
      await refreshAll('Movimiento guardado. Ejecuta matcher-worker para conciliarlo.');
    } finally {
      setBusy(false);
    }
  }

  const selectedEntry = selectedMatch
    ? entryById.get(selectedMatch.ledger_entry_id) ?? null
    : null;

  const relatedAudits = selectedMatch
    ? audits.filter(
        (a) =>
          a.entity_id === selectedMatch.ledger_entry_id ||
          a.entity_id === selectedMatch.id
      )
    : [];

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      {/* Cabecera */}
      <header className="border-b border-[#E6E1D6]/30 pb-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#9C9588]">
              Sistema de Conciliación y Auditoría
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-[#E6E1D6]">
              reconcile-ledger
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setShowBatchForm((v) => !v);
                setShowEntryForm(false);
              }}
              className="border border-[#3D3A34] bg-[#1B1A18] px-3 py-1.5 font-mono text-xs text-[#E6E1D6] hover:bg-[#252320]"
            >
              + Nuevo lote
            </button>
            <button
              type="button"
              onClick={() => {
                setShowEntryForm((v) => !v);
                setShowBatchForm(false);
              }}
              className="border border-[#2D6A44] bg-[#163322] px-3 py-1.5 font-mono text-xs text-[#6EE7A0] hover:bg-[#1C422B]"
            >
              + Movimiento
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => refreshAll('Datos sincronizados.')}
              className="border border-[#2D2B27] bg-transparent px-3 py-1.5 font-mono text-xs text-[#9C9588] hover:text-[#E6E1D6] disabled:opacity-50"
            >
              {busy ? 'Sincronizando...' : 'Refrescar'}
            </button>
          </div>
        </div>

        {feedback && (
          <p className="mt-3 border-l-2 border-[#6EE7A0] pl-3 font-mono text-xs text-[#E6E1D6]">
            {feedback}
          </p>
        )}
      </header>

      {/* Formularios colapsables */}
      {showBatchForm && (
        <form
          onSubmit={handleCreateBatch}
          className="grid gap-4 border border-[#2D2B27] bg-[#1B1A18] p-5 md:grid-cols-3"
        >
          <div>
            <label className="block font-mono text-[11px] uppercase text-[#9C9588]">
              Origen
            </label>
            <input
              value={sourceName}
              onChange={(e) => setSourceName(e.target.value)}
              className="mt-1 w-full border border-[#2D2B27] bg-[#141312] px-3 py-2 font-mono text-xs text-[#E6E1D6]"
              required
            />
          </div>
          <div>
            <label className="block font-mono text-[11px] uppercase text-[#9C9588]">
              Idempotency Key
            </label>
            <input
              value={idempotencyKey}
              onChange={(e) => setIdempotencyKey(e.target.value)}
              placeholder="batch-2026-12-002"
              className="mt-1 w-full border border-[#2D2B27] bg-[#141312] px-3 py-2 font-mono text-xs text-[#E6E1D6]"
              required
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={busy}
              className="w-full border border-[#E6E1D6]/40 bg-[#E6E1D6] px-4 py-2 font-mono text-xs font-semibold text-[#141312] hover:bg-white disabled:opacity-50"
            >
              Guardar lote
            </button>
          </div>
        </form>
      )}

      {showEntryForm && (
        <form
          onSubmit={handleCreateEntry}
          className="grid gap-4 border border-[#2D2B27] bg-[#1B1A18] p-5 md:grid-cols-5"
        >
          <div>
            <label className="block font-mono text-[11px] uppercase text-[#9C9588]">
              Lote
            </label>
            <select
              value={entryBatchId}
              onChange={(e) => setEntryBatchId(e.target.value)}
              className="mt-1 w-full border border-[#2D2B27] bg-[#141312] px-2 py-2 font-mono text-xs text-[#E6E1D6]"
            >
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.idempotency_key}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-mono text-[11px] uppercase text-[#9C9588]">
              Referencia
            </label>
            <input
              value={externalRef}
              onChange={(e) => setExternalRef(e.target.value)}
              placeholder="MOV-2026-12-0004"
              className="mt-1 w-full border border-[#2D2B27] bg-[#141312] px-3 py-2 font-mono text-xs text-[#E6E1D6]"
              required
            />
          </div>
          <div>
            <label className="block font-mono text-[11px] uppercase text-[#9C9588]">
              Fecha
            </label>
            <input
              type="date"
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
              className="mt-1 w-full border border-[#2D2B27] bg-[#141312] px-3 py-2 font-mono text-xs text-[#E6E1D6]"
              required
            />
          </div>
          <div>
            <label className="block font-mono text-[11px] uppercase text-[#9C9588]">
              Monto / Moneda
            </label>
            <div className="mt-1 flex gap-1">
              <input
                type="number"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full border border-[#2D2B27] bg-[#141312] px-2 py-2 font-mono text-xs text-[#E6E1D6]"
                required
              />
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="border border-[#2D2B27] bg-[#141312] px-2 py-2 font-mono text-xs text-[#E6E1D6]"
              >
                <option value="CLP">CLP</option>
                <option value="USD">USD</option>
              </select>
            </div>
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={busy}
              className="w-full border border-[#2D6A44] bg-[#163322] px-4 py-2 font-mono text-xs font-semibold text-[#6EE7A0] hover:bg-[#1C422B] disabled:opacity-50"
            >
              Registrar
            </button>
          </div>
        </form>
      )}

      {/* Contadores + Totales por moneda */}
      <section className="grid gap-4 md:grid-cols-2">
        <div className="grid grid-cols-4 border border-[#2D2B27] bg-[#1B1A18]">
          <div className="border-r border-[#2D2B27] p-4">
            <p className="text-[10px] uppercase tracking-[0.14em] text-[#9C9588]">Lotes</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">{batches.length}</p>
          </div>
          <div className="border-r border-[#2D2B27] p-4">
            <p className="text-[10px] uppercase tracking-[0.14em] text-[#9C9588]">Movs.</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">{entries.length}</p>
          </div>
          <div className="border-r border-[#2D2B27] p-4">
            <p className="text-[10px] uppercase tracking-[0.14em] text-[#6EE7A0]">Match</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#6EE7A0]">
              {matches.filter((m) => m.match_status === 'MATCHED').length}
            </p>
          </div>
          <div className="p-4">
            <p className="text-[10px] uppercase tracking-[0.14em] text-[#F09A6A]">Disc.</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#F09A6A]">
              {matches.filter((m) => m.match_status === 'DISCREPANCY').length}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border border-[#2D2B27] bg-[#1B1A18] p-4">
          {currencyTotals.map(([cur, t]) => (
            <div key={cur} className="space-y-0.5 font-mono text-xs">
              <p className="uppercase tracking-[0.16em] text-[#9C9588]">{cur}</p>
              <p className="text-[#6EE7A0]">Match: {formatMoney(t.matched, cur)}</p>
              <p className="text-[#F09A6A]">Disc.: {formatMoney(t.discrepancy, cur)}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Filtros y búsqueda */}
      <section className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2D2B27] pb-4">
        <div className="flex flex-wrap gap-1.5">
          {['ALL', 'MATCHED', 'DISCREPANCY', 'PENDING_REVIEW', 'RESOLVED'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`border px-2.5 py-1 font-mono text-[11px] uppercase ${
                statusFilter === st
                  ? 'border-[#E6E1D6] bg-[#E6E1D6] text-[#141312] font-semibold'
                  : 'border-[#2D2B27] bg-[#1B1A18] text-[#9C9588] hover:text-[#E6E1D6]'
              }`}
            >
              {st === 'ALL' ? 'Todos' : st}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={batchFilter}
            onChange={(e) => setBatchFilter(e.target.value)}
            className="border border-[#2D2B27] bg-[#1B1A18] px-2.5 py-1.5 font-mono text-xs text-[#E6E1D6]"
          >
            <option value="ALL">Todos los lotes</option>
            {batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.idempotency_key}
              </option>
            ))}
          </select>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar referencia..."
            className="border border-[#2D2B27] bg-[#1B1A18] px-3 py-1.5 font-mono text-xs text-[#E6E1D6]"
          />
        </div>
      </section>

      {/* Tabla principal */}
      <section className="overflow-x-auto border border-[#2D2B27] bg-[#1B1A18]">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#2D2B27] text-[11px] uppercase tracking-[0.14em] text-[#9C9588]">
              <th className="px-4 py-3 font-medium">Referencia</th>
              <th className="px-4 py-3 text-right font-medium">Monto</th>
              <th className="px-4 py-3 font-medium">Estado</th>
              <th className="px-4 py-3 text-right font-medium">Discrepancia</th>
              <th className="px-4 py-3 font-medium">Nota</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#2D2B27]">
            {filteredMatches.map((m) => (
              <tr
                key={m.id}
                onClick={() => setSelectedMatch(m)}
                className="cursor-pointer transition-colors hover:bg-[#24221F]"
              >
                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-medium text-[#E6E1D6]">
                  {m.external_reference}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums">
                  {formatMoney(m.amount, m.currency)}
                </td>
                <td className="whitespace-nowrap px-4 py-3">
                  <span
                    className={`inline-block border px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wider ${statusBadgeStyle(
                      m.match_status
                    )}`}
                  >
                    {m.match_status}
                  </span>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums">
                  {formatMoney(m.discrepancy_amount, m.currency)}
                </td>
                <td className="px-4 py-3 text-xs text-[#9C9588]">{m.resolution_notes}</td>
              </tr>
            ))}
            {filteredMatches.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center font-mono text-xs text-[#9C9588]">
                  Sin registros para el filtro actual.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      {/* Lotes y Auditoría */}
      <section className="grid gap-8 md:grid-cols-2">
        <div className="space-y-3">
          <h2 className="border-b border-[#2D2B27] pb-2 text-xs font-semibold uppercase tracking-[0.16em]">
            Lotes recientes
          </h2>
          <ul className="divide-y divide-[#2D2B27] border-b border-[#2D2B27] bg-[#1B1A18]">
            {batches.map((b) => (
              <li key={b.id} className="flex items-center justify-between px-4 py-3 text-sm">
                <span className="font-mono text-xs">{b.idempotency_key}</span>
                <span className="font-mono text-[11px] uppercase text-[#9C9588]">{b.status}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-3">
          <h2 className="border-b border-[#2D2B27] pb-2 text-xs font-semibold uppercase tracking-[0.16em]">
            Auditoría inmutable
          </h2>
          <ul className="divide-y divide-[#2D2B27] border-b border-[#2D2B27] bg-[#1B1A18]">
            {audits.map((a) => (
              <li key={a.id} className="flex items-center justify-between px-4 py-3 text-sm">
                <span className="font-mono text-xs">
                  <span className="text-[#9C9588]">#{a.id}</span> · {a.action}
                </span>
                <span className="font-mono text-[11px] text-[#9C9588]">
                  {a.actor} · {formatDate(a.created_at)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Drawer lateral de detalle */}
      {selectedMatch && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60">
          <aside className="flex h-full w-full max-w-md flex-col justify-between border-l border-[#2D2B27] bg-[#141312] p-6 overflow-y-auto">
            <div className="space-y-5">
              <div className="flex items-start justify-between border-b border-[#2D2B27] pb-4">
                <div>
                  <p className="font-mono text-[11px] uppercase text-[#9C9588]">Detalle</p>
                  <h3 className="font-mono text-lg font-bold text-[#E6E1D6]">
                    {selectedMatch.external_reference}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedMatch(null)}
                  className="border border-[#2D2B27] px-2.5 py-1 font-mono text-xs text-[#9C9588] hover:text-[#E6E1D6]"
                >
                  Cerrar
                </button>
              </div>

              <dl className="space-y-2 font-mono text-xs">
                <div className="flex justify-between">
                  <dt className="text-[#9C9588]">Estado</dt>
                  <dd>{selectedMatch.match_status}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#9C9588]">Monto</dt>
                  <dd>{formatMoney(selectedMatch.amount, selectedMatch.currency)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#9C9588]">Discrepancia</dt>
                  <dd>{formatMoney(selectedMatch.discrepancy_amount, selectedMatch.currency)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#9C9588]">Fecha contable</dt>
                  <dd>{selectedEntry?.entry_date ?? 'N/D'}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#9C9588]">Match ID</dt>
                  <dd className="truncate max-w-[220px]">{selectedMatch.id}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#9C9588]">Entry ID</dt>
                  <dd className="truncate max-w-[220px]">{selectedMatch.ledger_entry_id}</dd>
                </div>
              </dl>

              <div className="space-y-2 border-t border-[#2D2B27] pt-4">
                <p className="font-mono text-[11px] uppercase text-[#9C9588]">
                  Auditoría vinculada
                </p>
                {relatedAudits.length === 0 ? (
                  <p className="font-mono text-xs text-[#9C9588]">
                    Sin eventos directos para este ID (revisa el log general).
                  </p>
                ) : (
                  <ul className="space-y-2 font-mono text-xs">
                    {relatedAudits.map((a) => (
                      <li key={a.id} className="border border-[#2D2B27] bg-[#1B1A18] p-2.5">
                        <p>#{a.id} · {a.action}</p>
                        <p className="text-[#9C9588]">
                          {a.actor} · {formatDate(a.created_at)}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

