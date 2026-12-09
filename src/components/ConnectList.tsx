'use client';
import { useState } from 'react';
import MultiFilter, { UNK } from '@/components/MultiFilter';
import CompanyLink from '@/components/CompanyLink';
import { categoryBlurb, siteInfo } from '@/lib/companyInfo';

export type ConnectRow = {
  id: string; name: string; headline: string | null; url: string;
  company: string; sizeClass: string | null; note: string;
  kind?: string; sizeRange?: string | null; category?: string | null; city?: string | null;
  website?: string | null; prio?: number; foundAt?: string | null;
};



export default function ConnectList({ rows }: { rows: ConnectRow[] }) {
  const [gone, setGone] = useState<Set<string>>(new Set());
  const [copied, setCopied] = useState<string | null>(null);
  const [fKind, setFKind] = useState<string[]>([]);
  const [fSize, setFSize] = useState<string[]>([]);
  const [fCat, setFCat] = useState<string[]>([]);
  const [fLoc, setFLoc] = useState<string[]>([]);
  const kindOf = (r: ConnectRow) => r.kind || UNK;
  const sizeOf = (r: ConnectRow) => (r.sizeRange ? r.sizeRange + ' עובדים' : UNK);
  const catOf = (r: ConnectRow) => r.category || UNK;
  const locOf = (r: ConnectRow) => r.city || UNK;
  const all = rows.filter((r) => !gone.has(r.id));
  const pass = (r: ConnectRow, skip?: 'kind' | 'size' | 'cat' | 'loc') =>
    (skip === 'kind' || !fKind.length || fKind.includes(kindOf(r)))
    && (skip === 'size' || !fSize.length || fSize.includes(sizeOf(r)))
    && (skip === 'cat' || !fCat.length || fCat.includes(catOf(r)))
    && (skip === 'loc' || !fLoc.length || fLoc.includes(locOf(r)));
  const live = all.filter((r) => pass(r));
  const filtered = !!(fKind.length || fSize.length || fCat.length || fLoc.length);

  async function mark(id: string, field: 'asked' | 'skipped') {
    setGone((p) => new Set(p).add(id));
    const res = await fetch('/api/gold', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recruiterId: id, [field]: true }),
    }).catch(() => null);
    if (!res || !res.ok) {
      setGone((p) => { const n = new Set(p); n.delete(id); return n; });
      alert('לא נשמר. נסה שוב.');
    }
  }

  async function copy(r: ConnectRow) {
    try {
      await navigator.clipboard.writeText(r.note);
      setCopied(r.id);
      setTimeout(() => setCopied((c) => (c === r.id ? null : c)), 2000);
    } catch { alert('לא הצלחתי להעתיק. סמן את הטקסט ידנית.'); }
  }

  return (
    <>
      <div className="reach-count">
        <span className="rc-n">{live.length}</span>
        <span className="rc-t">{live.length === 0 ? (filtered ? 'אין אנשים שעומדים בסינון' : 'אין אנשים ממתינים') : filtered ? `מתוך ${all.length} ממתינים לבקשת חברות` : 'ממתינים לבקשת חברות'}</span>
      </div>
      {all.length === 0 && (
        <div className="empty">
          <b>אין עדיין מגייסים ברשימה.</b>
          <p>החיפוש במחשב מוסיף אותם בכל ריצה.</p>
        </div>
      )}
      <div className="cn-tw">
        <table className="cn-tbl">
          <colgroup><col style={{ width: "10%" }} /><col style={{ width: "7%" }} /><col style={{ width: "13%" }} /><col style={{ width: "9%" }} /><col style={{ width: "9%" }} /><col style={{ width: "8%" }} /><col style={{ width: "15%" }} /><col style={{ width: "8%" }} /><col style={{ width: "21%" }} /></colgroup>
          <thead>
            <tr><th>שם</th><th>סוג</th><th>תפקיד</th><th>חברה</th><th>אתר</th><th>גודל החברה</th><th>תחום עיסוק</th><th>מיקום</th><th>פעולות</th></tr>
            <tr className="cn-frow">
              <th></th>
              <th><MultiFilter label="סוג" value={fKind} onChange={setFKind} values={all.filter((r) => pass(r, 'kind')).map(kindOf)} /></th>
              <th></th><th></th><th></th>
              <th><MultiFilter label="גודל החברה" value={fSize} onChange={setFSize} values={all.filter((r) => pass(r, 'size')).map(sizeOf)} natural /></th>
              <th><MultiFilter label="תחום עיסוק" value={fCat} onChange={setFCat} values={all.filter((r) => pass(r, 'cat')).map(catOf)} /></th>
              <th><MultiFilter label="מיקום" value={fLoc} onChange={setFLoc} values={all.filter((r) => pass(r, 'loc')).map(locOf)} /></th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {live.map((r) => (
              <tr key={r.id}>
                <td><b>{r.name}</b></td>
                <td>{kindOf(r)}</td>
                <td title={r.headline ?? ''}>{r.headline}</td>
                <td><CompanyLink name={r.company} site={r.website} /></td>
                <td>{(() => { const si = siteInfo(r.website); return si ? <a href={si.href} target="_blank" rel="noreferrer" title={'פותח את אתר הבית של ' + r.company + ' בלשונית חדשה'}>{si.host}</a> : <span className="mut" title="אין כתובת אתר במאגר">אין</span>; })()}</td>
                <td>{sizeOf(r)}</td>
                <td title={categoryBlurb(r.category) ?? catOf(r)}>{catOf(r)}{categoryBlurb(r.category) && <small className="mut" style={{ display: 'block' }}>{categoryBlurb(r.category)}</small>}</td>
                <td title={locOf(r)}>{locOf(r)}</td>
                <td>
                  <div className="cn-acts">
                    <button type="button" className={'cn-b' + (copied === r.id ? ' on' : '')} onClick={() => copy(r)}>
                      {copied === r.id ? '✓ הועתק' : 'העתק הערה'}
                    </button>
                    <a className="cn-b" href={r.url} target="_blank" rel="noreferrer">פתח בלינקדאין</a>
                    <button type="button" className="cn-b main" onClick={() => mark(r.id, 'asked')}>ביקשתי</button>
                    <button type="button" className="cn-b quiet" onClick={() => mark(r.id, 'skipped')}>מוותר</button>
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
