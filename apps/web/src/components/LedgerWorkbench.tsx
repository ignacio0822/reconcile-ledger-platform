"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";

type BatchItem = {
  id: string;
  batch_code: string;
  source_system: string;
  status: string;
  created_at?: string;
};

type LedgerEntryItem = {
  id: string;
  batch_id: string;
  external_reference: string;
  amount: string | number;
  currency: string;
  match_status?: string;
  discrepancy_amount?: string | number;
  resolution_notes?: string | null;
  created_at?: string;
};

type MatchItem = {
  id: string;
  batch_id: string;
  ledger_entry_id: string;
  external_reference: string;
  amount: string | number;
  currency: string;
  match_status: string;
  discrepancy_amount: string | number;
  resolution_notes?: string | null;
  updated_at?: string;
};

type AuditItem = {
  id: number | string;
  entity_type: string;
  entity_id: string;
  action: string;
  actor: string;
  created_at?: string;
};

export type LedgerWorkbenchProps = {
  apiUrl?: string;
  initialBatches?: BatchItem[];
  initialEntries?: LedgerEntryItem[];
  initialMatches?: MatchItem[];
  initialAudits?: AuditItem[];
};

const STATUS_FILTERS = [
  "TODOS",
  "MATCHED",
  "DISCREPANCY",
  "PENDING_REVIEW",
  "RESOLVED",
] as const;

function formatDate(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("es-CL", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatMoney(amount: string | number, currency: string) {
  const num = Number(amount);
  const safe = Number.isFinite(num) ? num : 0;
  return `${safe.toLocaleString("es-CL", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${currency}`;
}

export function LedgerWorkbench({
  apiUrl: propApiUrl,
  initialBatches = [],
  initialEntries = [],
  initialMatches = [],
  initialAudits = [],
}: LedgerWorkbenchProps) {
  const apiUrl = useMemo(
    () =>
      (
        propApiUrl ??
        process.env.NEXT_PUBLIC_API_URL ??
        "http://127.0.0.1:3001"
      ).replace(/\/+$/, ""),
    [propApiUrl],
  );

  const [batches, setBatches] = useState<BatchItem[]>(initialBatches);
  const [entries, setEntries] = useState<LedgerEntryItem[]>(initialEntries);
  const [matches, setMatches] = useState<MatchItem[]>(initialMatches);
  const [audits, setAudits] = useState<AuditItem[]>(initialAudits);

  const [statusFilter, setStatusFilter] = useState<string>("TODOS");
  const [batchFilter, setBatchFilter] = useState<string>("");
  const [searchRef, setSearchRef] = useState<string>("");

  const [selectedMatch, setSelectedMatch] = useState<MatchItem | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState<string>("");
  const [resolving, setResolving] = useState<boolean>(false);

  const [showBatchForm, setShowBatchForm] = useState<boolean>(false);
  const [batchCode, setBatchCode] = useState<string>("");
  const [sourceSystem, setSourceSystem] = useState<string>("manual-import");

  const [showEntryForm, setShowEntryForm] = useState<boolean>(false);
  const [entryBatchId, setEntryBatchId] = useState<string>(
    initialBatches[0]?.id ?? "",
  );
  const [externalRef, setExternalRef] = useState<string>("");
  const [entryAmount, setEntryAmount] = useState<string>("");
  const [entryCurrency, setEntryCurrency] = useState<string>("CLP");

  const [loading, setLoading] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const refreshAll = useCallback(
    async (notice?: string) => {
      setLoading(true);
      try {
        const [bRes, eRes, mRes, aRes] = await Promise.all([
          fetch(`${apiUrl}/batches`, { cache: "no-store" }),
          fetch(`${apiUrl}/ledger-entries`, { cache: "no-store" }),
          fetch(`${apiUrl}/reconciliation-matches`, { cache: "no-store" }),
          fetch(`${apiUrl}/audit-logs`, { cache: "no-store" }),
        ]);

        if (bRes.ok) {
          const bData: BatchItem[] = await bRes.json();
          setBatches(bData);
          if (!entryBatchId && bData.length > 0) {
            setEntryBatchId(bData[0].id);
          }
        }
        if (eRes.ok) setEntries(await eRes.json());
        if (mRes.ok) {
          const mData: MatchItem[] = await mRes.json();
          setMatches(mData);
          setSelectedMatch((prev) =>
            prev ? mData.find((x) => x.id === prev.id) ?? null : null,
          );
        }
        if (aRes.ok) setAudits(await aRes.json());
        if (notice) setFeedback(notice);
      } catch {
        setFeedback("No se pudo conectar con la API.");
      } finally {
        setLoading(false);
      }
    },
    [apiUrl, entryBatchId],
  );

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  async function handleCreateBatch(e: React.FormEvent) {
    e.preventDefault();
    if (!batchCode.trim()) return;
    setFeedback(null);
    const res = await fetch(`${apiUrl}/batches`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        batch_code: batchCode.trim(),
        source_system: sourceSystem.trim() || "manual-import",
      }),
    });
    if (!res.ok) {
      setFeedback(`Error al crear lote (${res.status})`);
      return;
    }
    setBatchCode("");
    setShowBatchForm(false);
    await refreshAll("Lote creado.");
  }

  async function handleCreateEntry(e: React.FormEvent) {
    e.preventDefault();
    const targetBatch = entryBatchId || batches[0]?.id;
    if (!targetBatch || !externalRef.trim()) return;
    setFeedback(null);
    const res = await fetch(`${apiUrl}/ledger-entries`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        batch_id: targetBatch,
        external_reference: externalRef.trim(),
        amount: Number(entryAmount),
        currency: entryCurrency,
      }),
    });
    if (!res.ok) {
      setFeedback(`Error al registrar movimiento (${res.status})`);
      return;
    }
    setExternalRef("");
    setEntryAmount("");
    setShowEntryForm(false);
    await refreshAll("Movimiento registrado.");
  }

  async function handleResolveMatch(match: MatchItem) {
    setResolving(true);
    setFeedback(null);
    try {
      const res = await fetch(
        `${apiUrl}/reconciliation-matches/${match.id}/resolve`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            resolution_notes:
              resolutionNotes.trim() || "Resuelto manualmente desde workbench.",
            resolved_by: "manual-review-ui",
          }),
        },
      );
      if (!res.ok) {
        setFeedback(`Error al resolver (${res.status})`);
        return;
      }
      const updated: MatchItem = await res.json();
      setResolutionNotes("");
      setSelectedMatch(updated);
      await refreshAll(
        `Conciliación ${match.external_reference} marcada como RESOLVED.`,
      );
    } finally {
      setResolving(false);
    }
  }

  const filteredMatches = useMemo(() => {
    return matches.filter((m) => {
      if (statusFilter !== "TODOS" && m.match_status !== statusFilter) {
        return false;
      }
      if (batchFilter && m.batch_id !== batchFilter) {
        return false;
      }
      if (
        searchRef.trim() &&
        !m.external_reference
          .toLowerCase()
          .includes(searchRef.trim().toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [matches, statusFilter, batchFilter, searchRef]);

  const totalsByCurrency = useMemo(() => {
    const acc: Record<string, { matched: number; discrepancy: number }> = {};
    for (const m of matches) {
      const cur = m.currency || "CLP";
      if (!acc[cur]) acc[cur] = { matched: 0, discrepancy: 0 };
      const amt = Number(m.amount) || 0;
      const disc = Number(m.discrepancy_amount) || 0;
      if (m.match_status === "MATCHED" || m.match_status === "RESOLVED") {
        acc[cur].matched += amt;
      }
      if (m.match_status === "DISCREPANCY") {
        acc[cur].discrepancy += disc || amt;
      }
    }
    return Object.entries(acc);
  }, [matches]);

  const matchCount = matches.filter(
    (m) => m.match_status === "MATCHED" || m.match_status === "RESOLVED",
  ).length;
  const discCount = matches.filter(
    (m) => m.match_status === "DISCREPANCY",
  ).length;

  return (
    <div className="min-h-screen bg-[#141312] text-[#E6E1D6]">
      <div className="mx-auto max-w-7xl space-y-6 px-6 py-7">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2D2B27] pb-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#9C9588]">
              Sistema de conciliación y auditoría
            </p>
            <h1 className="font-mono text-2xl font-semibold text-[#F3EFE6]">
              reconcile-ledger
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowBatchForm((v) => !v)}
              className="border border-[#3A3732] bg-[#1B1A18] px-3 py-2 font-mono text-xs text-[#E6E1D6] hover:bg-[#252320]"
            >
              + Nuevo lote
            </button>
            <button
              type="button"
              onClick={() => setShowEntryForm((v) => !v)}
              className="border border-[#2E5A44] bg-[#162920] px-3 py-2 font-mono text-xs text-[#8AD0A9] hover:bg-[#1D362A]"
            >
              + Movimiento
            </button>
            <button
              type="button"
              onClick={() => void refreshAll("Actualizado.")}
              className="border border-[#3A3732] bg-[#1B1A18] px-3 py-2 font-mono text-xs text-[#D6D0C4] hover:bg-[#252320]"
            >
              {loading ? "Cargando..." : "Refrescar"}
            </button>
          </div>
        </header>

        {feedback && (
          <div className="border border-[#3A3732] bg-[#1B1A18] px-4 py-2 font-mono text-xs text-[#D6D0C4]">
            {feedback}
          </div>
        )}

        {showBatchForm && (
          <form
            onSubmit={handleCreateBatch}
            className="grid gap-3 border border-[#2D2B27] bg-[#1B1A18] p-4 sm:grid-cols-3"
          >
            <input
              value={batchCode}
              onChange={(e) => setBatchCode(e.target.value)}
              placeholder="Código lote (ej: batch-2026-12-002)"
              className="border border-[#2D2B27] bg-[#141312] px-3 py-2 font-mono text-xs text-[#E6E1D6]"
            />
            <input
              value={sourceSystem}
              onChange={(e) => setSourceSystem(e.target.value)}
              placeholder="Origen"
              className="border border-[#2D2B27] bg-[#141312] px-3 py-2 font-mono text-xs text-[#E6E1D6]"
            />
            <button
              type="submit"
              className="border border-[#3A3732] bg-[#252320] px-4 py-2 font-mono text-xs text-[#F3EFE6]"
            >
              Guardar lote
            </button>
          </form>
        )}

        {showEntryForm && (
          <form
            onSubmit={handleCreateEntry}
            className="grid gap-3 border border-[#2D2B27] bg-[#1B1A18] p-4 sm:grid-cols-5"
          >
            <select
              value={entryBatchId}
              onChange={(e) => setEntryBatchId(e.target.value)}
              className="border border-[#2D2B27] bg-[#141312] px-3 py-2 font-mono text-xs text-[#E6E1D6]"
            >
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.batch_code}
                </option>
              ))}
            </select>
            <input
              value={externalRef}
              onChange={(e) => setExternalRef(e.target.value)}
              placeholder="Referencia (MOV-2026-12-0005)"
              className="border border-[#2D2B27] bg-[#141312] px-3 py-2 font-mono text-xs text-[#E6E1D6]"
            />
            <input
              type="number"
              step="any"
              value={entryAmount}
              onChange={(e) => setEntryAmount(e.target.value)}
              placeholder="Monto"
              className="border border-[#2D2B27] bg-[#141312] px-3 py-2 font-mono text-xs text-[#E6E1D6]"
            />
            <select
              value={entryCurrency}
              onChange={(e) => setEntryCurrency(e.target.value)}
              className="border border-[#2D2B27] bg-[#141312] px-3 py-2 font-mono text-xs text-[#E6E1D6]"
            >
              <option value="CLP">CLP</option>
              <option value="USD">USD</option>
            </select>
            <button
              type="submit"
              className="border border-[#2E5A44] bg-[#162920] px-4 py-2 font-mono text-xs text-[#8AD0A9]"
            >
              Registrar
            </button>
          </form>
        )}

        <section className="grid gap-4 lg:grid-cols-2">
          <div className="grid grid-cols-4 border border-[#2D2B27] bg-[#1B1A18]">
            <div className="border-r border-[#2D2B27] p-4">
              <p className="font-mono text-[11px] uppercase text-[#9C9588]">
                Lotes
              </p>
              <p className="mt-1 font-mono text-2xl font-semibold">
                {batches.length}
              </p>
            </div>
            <div className="border-r border-[#2D2B27] p-4">
              <p className="font-mono text-[11px] uppercase text-[#9C9588]">
                Movs.
              </p>
              <p className="mt-1 font-mono text-2xl font-semibold">
                {entries.length}
              </p>
            </div>
            <div className="border-r border-[#2D2B27] p-4">
              <p className="font-mono text-[11px] uppercase text-[#66B28B]">
                Match
              </p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[#66B28B]">
                {matchCount}
              </p>
            </div>
            <div className="p-4">
              <p className="font-mono text-[11px] uppercase text-[#D87A5A]">
                Disc.
              </p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[#D87A5A]">
                {discCount}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 border border-[#2D2B27] bg-[#1B1A18] p-4">
            {totalsByCurrency.map(([cur, t]) => (
              <div key={cur} className="space-y-1 font-mono text-xs">
                <p className="uppercase text-[#9C9588]">{cur}</p>
                <p className="text-[#66B28B]">
                  Match: {formatMoney(t.matched, cur)}
                </p>
                <p className="text-[#D87A5A]">
                  Disc.: {formatMoney(t.discrepancy, cur)}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1">
            {STATUS_FILTERS.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`border px-3 py-1.5 font-mono text-xs ${
                  statusFilter === st
                    ? "border-[#E6E1D6] bg-[#E6E1D6] text-[#141312]"
                    : "border-[#2D2B27] bg-[#1B1A18] text-[#9C9588]"
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            <select
              value={batchFilter}
              onChange={(e) => setBatchFilter(e.target.value)}
              className="border border-[#2D2B27] bg-[#1B1A18] px-3 py-1.5 font-mono text-xs text-[#E6E1D6]"
            >
              <option value="">Todos los lotes</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.batch_code}
                </option>
              ))}
            </select>
            <input
              value={searchRef}
              onChange={(e) => setSearchRef(e.target.value)}
              placeholder="Buscar referencia..."
              className="border border-[#2D2B27] bg-[#1B1A18] px-3 py-1.5 font-mono text-xs text-[#E6E1D6]"
            />
          </div>
        </section>

        <section className="overflow-x-auto border border-[#2D2B27] bg-[#1B1A18]">
          <table className="w-full border-collapse text-left font-mono text-xs">
            <thead>
              <tr className="border-b border-[#2D2B27] text-[#9C9588]">
                <th className="px-4 py-3">Referencia</th>
                <th className="px-4 py-3 text-right">Monto</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3 text-right">Discrepancia</th>
                <th className="px-4 py-3">Nota</th>
              </tr>
            </thead>
            <tbody>
              {filteredMatches.map((m) => (
                <tr
                  key={m.id}
                  onClick={() => {
                    setSelectedMatch(m);
                    setResolutionNotes(m.resolution_notes ?? "");
                  }}
                  className="cursor-pointer border-b border-[#24221F] hover:bg-[#23211E]"
                >
                  <td className="px-4 py-3">{m.external_reference}</td>
                  <td className="px-4 py-3 text-right">
                    {formatMoney(m.amount, m.currency)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block border px-2 py-0.5 text-[11px] ${
                        m.match_status === "MATCHED"
                          ? "border-[#2E5A44] bg-[#162920] text-[#8AD0A9]"
                          : m.match_status === "RESOLVED"
                            ? "border-[#3A6382] bg-[#162734] text-[#8FB8D8]"
                            : "border-[#7A3F2B] bg-[#2D1A14] text-[#E38E6D]"
                      }`}
                    >
                      {m.match_status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {formatMoney(m.discrepancy_amount, m.currency)}
                  </td>
                  <td className="px-4 py-3 text-[#9C9588]">
                    {m.resolution_notes ?? "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="grid gap-6 lg:grid-cols-2">
          <div className="border border-[#2D2B27] bg-[#1B1A18] p-4">
            <h2 className="mb-3 font-mono text-xs uppercase text-[#9C9588]">
              Lotes recientes
            </h2>
            <div className="space-y-2 font-mono text-xs">
              {batches.slice(0, 5).map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between border border-[#24221F] bg-[#141312] px-3 py-2"
                >
                  <span>{b.batch_code}</span>
                  <span className="text-[#9C9588]">{b.status}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="border border-[#2D2B27] bg-[#1B1A18] p-4">
            <h2 className="mb-3 font-mono text-xs uppercase text-[#9C9588]">
              Auditoría inmutable
            </h2>
            <div className="space-y-2 font-mono text-xs">
              {audits.slice(0, 8).map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between border border-[#24221F] bg-[#141312] px-3 py-2"
                >
                  <span>
                    #{a.id} · {a.action}
                  </span>
                  <span className="text-[#9C9588]">
                    {a.actor} · {formatDate(a.created_at)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {selectedMatch && (
        <aside className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col justify-between border-l border-[#2D2B27] bg-[#141312] p-6 font-mono text-xs">
          <div className="space-y-4 overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#2D2B27] pb-3">
              <h2 className="text-sm font-semibold text-[#F3EFE6]">
                {selectedMatch.external_reference}
              </h2>
              <button
                type="button"
                onClick={() => setSelectedMatch(null)}
                className="border border-[#3A3732] bg-[#1B1A18] px-2.5 py-1 text-[#D6D0C4]"
              >
                Cerrar
              </button>
            </div>

            <div className="space-y-1.5 text-[#D6D0C4]">
              <p>Match ID: {selectedMatch.id}</p>
              <p>Entry ID: {selectedMatch.ledger_entry_id}</p>
              <p>Estado: {selectedMatch.match_status}</p>
              <p>
                Monto: {formatMoney(selectedMatch.amount, selectedMatch.currency)}
              </p>
              <p>
                Discrepancia:{" "}
                {formatMoney(
                  selectedMatch.discrepancy_amount,
                  selectedMatch.currency,
                )}
              </p>
              <p>Nota: {selectedMatch.resolution_notes ?? "-"}</p>
            </div>

            {selectedMatch.match_status === "DISCREPANCY" && (
              <div className="space-y-2 border-t border-[#2D2B27] pt-4">
                <label className="block text-[11px] uppercase text-[#9C9588]">
                  Nota de resolución
                </label>
                <textarea
                  rows={3}
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  placeholder="Ej: Validado contra cartola USD."
                  className="w-full border border-[#2D2B27] bg-[#1B1A18] p-2 text-xs text-[#E6E1D6]"
                />
                <button
                  type="button"
                  disabled={resolving}
                  onClick={() => void handleResolveMatch(selectedMatch)}
                  className="w-full border border-[#3A6382] bg-[#162734] px-3 py-2 text-xs font-semibold text-[#8FB8D8] hover:bg-[#1E3547] disabled:opacity-50"
                >
                  {resolving ? "Resolviendo..." : "Marcar como resuelto"}
                </button>
              </div>
            )}
          </div>
        </aside>
      )}
    </div>
  );
}

export default LedgerWorkbench;

