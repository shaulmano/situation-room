import { serverClient } from '@/lib/server';
import { loadClients, slimForJobs } from '@/lib/clients';
import ClientsTable from '@/components/ClientsTable';

export const dynamic = 'force-dynamic';

/**
 * משרות עם חברים. 28.11.2026, שאול: הפרדה של תצוגת "לפי משרה" לשני מסכים.
 * "חבר" הוא לפחות איש אחד בחברה שהוא חבר בלינקדאין. אותו חישוב בדיוק כמו במסך הלקוחות, בלי מצב משלו.
 */
export default async function Page({ searchParams }: { searchParams?: { perf?: string } }) {
  const t0 = Date.now();
  const perf = searchParams?.perf === '1';
  const sb = serverClient();
  const { clients: allClients, feed, error, perf: qperf } = await loadClients(sb);
  const clients = slimForJobs(allClients, feed);
  return (
    <>
      <div className="hx-top"><h1>משרות עם חברים</h1><span className="mut">משרות בחברות שיש בהן לפחות חבר אחד בלינקדאין</span></div>
      {error && <div className="hx-err">שגיאה בשליפה: {error}</div>}
      <ClientsTable clients={clients} feed={feed} page="with" />
      {perf && <div dir="ltr" style={{ fontSize: 12, color: '#7E8FA3', margin: '8px 0' }}>server data: {Date.now() - t0}ms · {JSON.stringify(qperf)} · feed {feed.length} (open {feed.filter((f) => !f.job.applied).length}, test {feed.some((f) => f.job.id === 'test-dummy-0001') ? 'yes' : 'no'}) · payload {Math.round(JSON.stringify({ clients, feed }).length / 1024)}KB</div>}
    </>
  );
}
