import { serverClient } from '@/lib/server';
import { loadClients, packClients } from '@/lib/clients';
import ClientsTable from '@/components/ClientsTable';

export const dynamic = 'force-dynamic';

/**
 * לקוחות: המסך שממנו עובדים. 26.11.2026, שאול: "כל מידע קיים, זה רק איך
 * להציג". ראה src/lib/clients: אין כתיבה, והסטטוסים מחושבים בכל טעינה.
 */
export default async function Clients({ searchParams }: { searchParams?: { perf?: string; accepted?: string; waiting?: string; group?: string; replied?: string } }) {
  const t0 = Date.now();
  const perf = searchParams?.perf === '1';
  const sb = serverClient();
  const { clients, feed, error } = await loadClients(sb);
  const { packed, pool } = packClients(clients);
  return (
    <>
      <div className="hx-top"><h1>לקוחות</h1><span className="mut">מגייסות, HR ומנהלי פיתוח, והמשרות בחברות שלהם</span></div>
      {error && <div className="hx-err">שגיאה בשליפה: {error}</div>}
      <ClientsTable clients={[]} packed={packed} pool={pool} feed={feed} initial={{
        waiting: searchParams?.waiting === '1',
        replied: searchParams?.replied === '1',
        accepted: searchParams?.accepted === '1',
        group: ['recruiter', 'dev', 'other'].includes(searchParams?.group ?? '') ? (searchParams!.group as 'recruiter' | 'dev' | 'other') : undefined,
      }} />
      {perf && <div dir="ltr" style={{ fontSize: 11 }}>{JSON.stringify((() => { const k: Record<string, number> = {}; for (const c of packed as any[]) for (const [n, v] of Object.entries(c)) k[n] = (k[n] ?? 0) + JSON.stringify(v ?? null).length + n.length + 4; k._pool = JSON.stringify(pool).length; k._feed = JSON.stringify(feed).length; return Object.fromEntries(Object.entries(k).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([n, v]) => [n, Math.round(v / 1024) + 'KB'])); })())}</div>}
      {perf && <div dir="ltr" style={{ fontSize: 12, color: '#7E8FA3', margin: '8px 0' }}>server data: {Date.now() - t0}ms · payload {Math.round(JSON.stringify({ packed, pool, feed }).length / 1024)}KB (before {Math.round(JSON.stringify({ clients, feed }).length / 1024)}KB)</div>}
    </>
  );
}
