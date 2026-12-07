import { serverClient } from '@/lib/server';
import BlacklistButton from '@/components/BlacklistButton';

export const dynamic = 'force-dynamic';

/**
 * רשימה שחורה. 7.12.2026, שאול: חברות שהוא לא מעוניין לקבל מהן משרות.
 * חברה ברשימה לא מוצגת בשום מסך משרות (בית, עם חברים, בלי חברים, לקוחות, כל המשרות, מכרים, רדאר, בקשות חברות).
 * משרה שכבר הוגשה אליה נשארת בהגשות.
 */
export default async function Page() {
  const { data, error } = await serverClient().from('company_blacklist')
    .select('company_key, company_name, created_at').order('created_at', { ascending: false });
  const rows = (data ?? []) as any[];
  return (
    <>
      <div className="hx-top"><h1>רשימה שחורה</h1><span className="mut">חברות שלא מוצגות בהן משרות</span></div>
      {error && <div className="hx-err">שגיאה בשליפה: {error.message}</div>}
      <div className="hx-card hx-table">
        <div className="hx-cnt"><b>{rows.length}</b> חברות · מהחדשה לישנה לפי מועד ההוספה</div>
        <div className="hx-note">חברה ברשימה לא מופיעה באף מסך משרות. "החזר להצגת משרות" מחזיר אותה לכל המסכים מיד. משרה שכבר הוגשה אליה נשארת בהגשות.</div>
        {rows.map((r) => (
          <div key={r.company_key} className="hx-rowwrap">
            <div className="hx-job">
              <div className="hx-jt"><b>{r.company_name}</b><span>נוספה ב-{new Date(r.created_at).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric', year: 'numeric' })}</span></div>
              <div className="hx-acts"><BlacklistButton restoreKey={r.company_key} /></div>
            </div>
          </div>
        ))}
        {rows.length === 0 && !error && <div className="hx-empty">הרשימה ריקה. כפתור "לא מעוניין לקבל משרות מהם" על כל משרה מוסיף חברה לכאן.</div>}
      </div>
    </>
  );
}
