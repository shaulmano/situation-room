import { serverClient } from '@/lib/server';
import { loadFriends, visibleFound, dismissedCompanies } from '@/lib/friends';
import FriendsView from '@/components/FriendsView';

export const dynamic = 'force-dynamic';

export default async function Page({ searchParams }: { searchParams?: { found?: string } }) {
  const focus = searchParams?.found === '1';
  const sb = serverClient();
  const { rows, error, checks } = await loadFriends(sb);
  const found = await visibleFound(sb, rows, checks ?? []);
  // איפה החברה: רק מה שיש במאגר החברות (עיר ישראלית ואתר). בסיס החברה עצמו אינו במסד, ולכן לא מנחשים אותו.
  const where: Record<string, { city: string | null; website: string | null }> = {};
  const fk = found.map((f) => f.key);
  if (fk.length) {
    const { data: cs } = await sb.from('companies').select('company_key, city, website').in('company_key', fk);
    for (const c of (cs ?? []) as any[]) where[c.company_key] = { city: c.city ?? null, website: c.website ?? null };
  }
  return (
    <>
      <div className="hx-top"><h1>{focus ? 'משרות בחברות של חברים' : 'החברים שלי בלינקדאין'}</h1><span className="mut">{focus ? 'חברות שנמצאה בהן משרה מתאימה וחברים שעוד לא כתבת להם. מהחדש לישן' : `${rows.length} חברים, לפי תחום החברה שבה הם עובדים`}</span></div>
      {error && <div className="hx-err">שגיאה בשליפה: {error}</div>}
      <FriendsView rows={rows} found={found} where={where} skipped={dismissedCompanies(checks ?? [])} focus={focus} />
    </>
  );
}
