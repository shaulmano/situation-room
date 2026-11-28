import { serverClient } from '@/lib/server';
import { loadClients } from '@/lib/clients';
import ClientsTable from '@/components/ClientsTable';

export const dynamic = 'force-dynamic';

/**
 * משרות ללא חברים. 28.11.2026, שאול: הפרדה של תצוגת "לפי משרה" לשני מסכים.
 * "חבר" הוא לפחות איש אחד בחברה שהוא חבר בלינקדאין. אותו חישוב בדיוק כמו במסך הלקוחות, בלי מצב משלו.
 */
export default async function Page() {
  const sb = serverClient();
  const { clients, feed, error } = await loadClients(sb);
  return (
    <>
      <div className="hx-top"><h1>משרות ללא חברים</h1><span className="mut">משרות בחברות שאין בהן אף חבר בלינקדאין</span></div>
      {error && <div className="hx-err">שגיאה בשליפה: {error}</div>}
      <ClientsTable clients={clients} feed={feed} page="without" />
    </>
  );
}
