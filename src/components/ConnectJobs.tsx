'use client';
import { useState } from 'react';
import MultiFilter, { UNK } from '@/components/MultiFilter';
import CompanyLink from '@/components/CompanyLink';
import { categoryBlurb, siteInfo, PRIORITY_NOTE } from '@/lib/companyInfo';
import { SECTOR_LABEL, type JobConnectRow, type Sector } from '@/lib/jobConnect';



export default function ConnectJobs({ rows, left, done, quota }: { rows: JobConnectRow[]; left: number; done: number; quota: number }) {
  const [gone, setGone] = useState<Set<string>>(new Set());
  const [copied, setCopied] = useState<string | null>(null);
  const [sector, setSector] = useState<Sector | 'all' | 'none'>('all');
  const live = rows.filter((r) => !gone.has(r.key));
  // ויתור הוא עבודה, ולכן שני הכפתורים מקטינים את המכסה: אחרת כל ויתור
  // היה שואב פנימה חברה חדשה אחרי רענון.
  const remaining = Math.max(0, left - (rows.length - live.length));
  const [fSize, setFSize] = useState<string[]>([]);
  const [fCat, setFCat] = useState<string[]>([]);
  const [fLoc, setFLoc] = useState<string[]>([]);
  const sizeOf = (r: JobConnectRow) => (r.sizeRange ? r.sizeRange + ' עובדים' : UNK);
  const catOf = (r: JobConnectRow) => r.category ?? (r.sectors.length ? r.sectors.map((x) => SECTOR_LABEL[x]).join(', ') : UNK);
  const locOf = (r: JobConnectRow) => r.location || UNK;
  // 8.12.2026, שאול: "fix this filter". המספרים ברשימת כל עמודה היו על כל המועמדות, בלי קשר לשאר הסינונים הפעילים
  // (הכל 215 גם כשכבר נבחרו גודל ומיקום). עכשיו כל רשימה סופרת את מי שעובר את שאר הסינונים, והמספר הוא מה שיוצג אם בוחרים בו.
  const pass = (r: JobConnectRow, skip?: 'size' | 'cat' | 'loc') =>
    (sector === 'all' ? true : sector === 'none' ? r.sectors.length === 0 : r.sectors.includes(sector))
    && (skip === 'size' || !fSize.length || fSize.includes(sizeOf(r)))
    && (skip === 'cat' || !fCat.length || fCat.includes(catOf(r)))
    && (skip === 'loc' || !fLoc.length || fLoc.includes(locOf(r)));
  const matching = live.filter((r) => pass(r));
  const shown = matching.slice(0, remaining);
  const count = (f: (r: JobConnectRow) => boolean) => live.filter(f).length;

  async function mark(r: JobConnectRow, field: 'asked' | 'skipped') {
    setGone((p) => new Set(p).add(r.key));
    const res = await fetch('/api/connect', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyKey: r.key, company: r.company, jobId: r.jobId, [field]: true }),
    }).catch(() => null);
    if (!res || !res.ok) {
      setGone((p) => { const n = new Set(p); n.delete(r.key); return n; });
      alert('לא נשמר. נסה שוב.');
    }
  }

  async function copy(r: JobConnectRow) {
    try {
      await navigator.clipboard.writeText(r.note);
      setCopied(r.key);
      setTimeout(() => setCopied((c) => (c === r.key ? null : c)), 2000);
    } catch { alert('לא הצלחתי להעתיק. סמן את הטקסט ידנית.'); }
  }

  return (
    <>
      <div className="reach-count">
        <span className="rc-n">{shown.length}</span>
        <span className="rc-t">
          {shown.length === 0 ? (remaining === 0 ? 'סיימת להיום' : 'אין חברות בתחום הזה') : 'חברות עם משרה פתוחה ובלי איש קשר'}
          {' · '}טופלו היום {done + (rows.length - live.length)} מתוך {quota}
        </span>
      </div>
      {remaining === 0 && (
        <div className="empty"><b>סיימת את המכסה של היום.</b></div>
      )}
      {shown.length === 0 && remaining > 0 && sector === 'all' && (
        <div className="empty"><b>אין עכשיו חברות שעומדות בתנאים.</b>
          <p>משרה מתאימה, פתוחה, בחברה שאין בה אף איש קשר שלך.</p></div>
      )}
      <div className="filters" style={{ marginBottom: 10 }}>
        {([['all', 'הכול', live.length], ...(Object.keys(SECTOR_LABEL) as Sector[]).map((k) => [k, SECTOR_LABEL[k], count((r) => r.sectors.includes(k))]),
          ['none', 'לא סווג', count((r) => r.sectors.length === 0)]] as [Sector | 'all' | 'none', string, number][]).map(([id, label, n]) => (
          <button key={id} type="button" className={'filter' + (sector === id ? ' on' : '')}
            style={{ width: 'auto', flex: 'none', opacity: n === 0 && sector !== id ? 0.55 : 1 }}
            onClick={() => setSector(id)}>
            {label} <span className="count">{n}</span>
          </button>
        ))}
      </div>
      <p className="sub" style={{ marginBottom: 8 }}>
        {PRIORITY_NOTE} גיל המשרות (לפני {shown.length ? shown[0].ageDays : 0} ימים עד לפני {shown.length ? shown[shown.length - 1].ageDays : 0} ימים).
        משרות מה-30 הימים האחרונים בלבד, פתוחות ומתאימות. {sector !== 'all' ? `סינון פעיל: ${sector === 'none' ? 'לא סווג' : SECTOR_LABEL[sector]}.` : 'אין סינון תחום.'}
        {(fSize.length || fCat.length || fLoc.length) ? ` סינון עמודות: ${[fSize.length && `גודל ${fSize.join(' / ')}`, fCat.length && `תחום ${fCat.join(' / ')}`, fLoc.length && `מיקום ${fLoc.join(' / ')}`].filter(Boolean).join(', ')}.` : ''}
        {matching.length > shown.length ? ` ${matching.length - shown.length} נוספות ממתינות למחר, לפי מכסת היום.` : ''}
      </p>
      <div className="cn-tw">
        <table className="cn-tbl">
          <colgroup><col style={{ width: "11%" }} /><col style={{ width: "8%" }} /><col style={{ width: "17%" }} /><col style={{ width: "8%" }} /><col style={{ width: "17%" }} /><col style={{ width: "8%" }} /><col style={{ width: "7%" }} /><col style={{ width: "24%" }} /></colgroup>
          <thead>
            <tr><th>חברה</th><th>אתר</th><th>משרה</th><th>גודל החברה</th><th>תחום עיסוק</th><th>מיקום</th><th>גיל המשרה</th><th>פעולות</th></tr>
            <tr className="cn-frow">
              <th></th><th></th><th></th>
              <th><MultiFilter label="גודל החברה" value={fSize} onChange={setFSize} values={live.filter((r) => pass(r, 'size')).map(sizeOf)} natural /></th>
              <th><MultiFilter label="תחום עיסוק" value={fCat} onChange={setFCat} values={live.filter((r) => pass(r, 'cat')).map(catOf)} /></th>
              <th><MultiFilter label="מיקום" value={fLoc} onChange={setFLoc} values={live.filter((r) => pass(r, 'loc')).map(locOf)} /></th>
              <th></th><th></th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.key}>
                <td><b><CompanyLink name={r.company} site={r.website} /></b></td>
                <td>{(() => { const si = siteInfo(r.website); return si ? <a href={si.href} target="_blank" rel="noreferrer" title={'פותח את אתר הבית של ' + r.company + ' בלשונית חדשה'}>{si.host}</a> : <span className="mut" title="אין כתובת אתר במאגר">אין</span>; })()}</td>
                <td title={r.jobTitle}>{r.jobUrl ? <a href={r.jobUrl} target="_blank" rel="noreferrer">{r.jobTitle}</a> : r.jobTitle}</td>
                <td>{sizeOf(r)}</td>
                <td title={categoryBlurb(r.category) ?? catOf(r)}>{catOf(r)}{categoryBlurb(r.category) && <small className="mut" style={{ display: 'block' }}>{categoryBlurb(r.category)}</small>}</td>
                <td title={locOf(r)}>{locOf(r)}</td>
                <td>לפני {r.ageDays} ימים</td>
                <td>
                  <div className="cn-acts">
                    <button type="button" className={'cn-b' + (copied === r.key ? ' on' : '')} onClick={() => copy(r)}>
                      {copied === r.key ? '✓ הועתק' : 'העתק הערה'}
                    </button>
                    <a className="cn-b" href={r.searchHref} target="_blank" rel="noreferrer">חפש מגייסים</a>
                    <button type="button" className="cn-b main" onClick={() => mark(r, 'asked')}>ביקשתי</button>
                    <button type="button" className="cn-b quiet" onClick={() => mark(r, 'skipped')}>מוותר</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
