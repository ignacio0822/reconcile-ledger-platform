import { Suspense } from 'react';
import {
  LedgerWorkbench,
  BatchItem,
  EntryItem,
  MatchItem,
  AuditItem,
} from '@/components/LedgerWorkbench';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:3001';

async function fetchJson<T>(path: string): Promise<T[]> {
  const res = await fetch(`${API_URL}${path}`, { cache: 'no-store' });
  if (!res.ok) return [];
  return res.json();
}

async function DashboardData() {
  const [batches, entries, matches, audits] = await Promise.all([
    fetchJson<BatchItem>('/batches'),
    fetchJson<EntryItem>('/ledger-entries'),
    fetchJson<MatchItem>('/reconciliation-matches'),
    fetchJson<AuditItem>('/audit-logs'),
  ]);

  return (
    <LedgerWorkbench
      apiUrl={API_URL}
      initialBatches={batches}
      initialEntries={entries}
      initialMatches={matches}
      initialAudits={audits}
    />
  );
}

export default function HomePage() {
  return (
    <main className="min-h-screen bg-[#141312] px-6 py-10 text-[#E6E1D6] md:px-10">
      <Suspense
        fallback={
          <div className="mx-auto max-w-6xl font-mono text-xs uppercase tracking-[0.16em] text-[#9C9588]">
            Cargando libro mayor...
          </div>
        }
      >
        <DashboardData />
      </Suspense>
    </main>
  );
}
