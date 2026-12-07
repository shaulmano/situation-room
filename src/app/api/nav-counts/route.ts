import { NextResponse } from 'next/server';
import { serverClient } from '@/lib/server';
import { loadClients } from '@/lib/clients';

export const dynamic = 'force-dynamic';

// המספרים על טאבי התפריט (28.11.2026, שאול: "מספר על הטאב אם יש שם דברים חדשים").
// אותו חישוב בדיוק כמו מסך המטלות: לקוחות שמחכים לפעולה, וכמה מהם ענו.
// 29.11.2026, שאול: "הטעינה של כל העמודים איטית". כל מעבר מסך הריץ כאן loadClients מלא (אלפי שורות) במקביל לטעינת המסך עצמו. תוצאה שמורה 30 שניות בזיכרון של השרת.
let memo: { at: number; body: any } | null = null;
export async function GET(req: Request) {
  const fresh = new URL(req.url).searchParams.has('fresh');
  if (!fresh && memo && Date.now() - memo.at < 30_000) return NextResponse.json(memo.body);
  const sb = serverClient();
  const cl = await loadClients(sb);
  const list = cl.error ? [] : cl.clients.filter((c) => !!c.next && !c.next.startsWith('מחכה'));
  // המסך "תשובות" מציג סטטוסים מהמייל ולא תגובות מלינקדאין, ולכן אין עליו מספר. תגובה שמחכה היא בלקוחות. 28.11.2026: המספר על הטאב הוא רק דחוף, כלומר מי שענה ומי שאישר חברות וממתין למכתב. כל השאר נשאר בתוך המסך.
  const byId = new Map(cl.clients.map((c) => [c.id, c]));
  // 7.12.2026, שאול: המספר בתפריט (2) לא תאם את המסך (לטיפול 1). המסך מציג כברירת מחדל "חדשות": נכנסו ב-72 השעות האחרונות.
  // המספר ספר כל משרה פתוחה מ-30 הימים, כולל ישנות. עכשיו אותו תנאי בדיוק, כמו ב-isNew ב-ClientsTable.
  const isNew = (f: any) => !!f.job.seenAt && Date.now() - Date.parse(f.job.seenAt) < 3 * 864e5;
  const open = cl.feed.filter((f) => !f.job.applied && isNew(f));
  const withF = open.filter((f) => f.clientIds.some((id) => byId.get(id)?.status === 'friend')).length;
  const body = { jobsWith: withF, jobsWithout: open.length - withF, clients: cl.error ? null : list.length, urgent: list.filter((c) => c.urgent || (c.acceptedAt && c.next?.startsWith('לשלוח'))).length, replied: list.filter((c) => c.urgent).length };
  if (!cl.error) memo = { at: Date.now(), body };
  return NextResponse.json(body);
}
