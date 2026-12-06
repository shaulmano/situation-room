'use client';
import { useState } from 'react';

export type ConnectRow = {
  id: string; name: string; headline: string | null; url: string;
  company: string; sizeClass: string | null; note: string;
  sizeRange?: string | null; category?: string | null; city?: string | null;
};


const UNK = 'לא ידוע';
// פילטר עמודה: בורר עם הערכים הקיימים ומספר השורות לכל ערך. 6.12.2026.
function ColFilter({ label, value, onChange, values }: { label: string; value: string; onChange: (v: string) => void; values: string[] }) {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  const opts = [...counts.entries()].sort((a, b) => (a[0] === UNK ? 1 : b[0] === UNK ? -1 : b[1] - a[1] || a[0].localeCompare(b[0])));
  return (
    <select className="cn-sel" value={value} onChange={(e) => onChange(e.target.value)} title={`סינון לפי ${label}`} aria-label={`סינון לפי ${label}`}>
      <option value="">הכל ({values.length})</option>
      {opts.map(([v, n]) => <option key={v} value={v}>{v} ({n})</option>)}
    </select>
  );
}

export default function ConnectList({ rows }: { rows: ConnectRow[] }) {
  const [gone, setGone] = useState<Set<string>>(new Set());
  const [copied, setCopied] = useState<string | null>(null);
  const [fSize, setFSize] = useState('');
  const [fCat, setFCat] = useState('');
  const [fLoc, setFLoc] = useState('');
  const sizeOf = (r: ConnectRow) => (r.sizeRange ? r.sizeRange + ' עובדים' : UNK);
  const catOf = (r: ConnectRow) => r.category || UNK;
  const locOf = (r: ConnectRow) => r.city || UNK;
  const all = rows.filter((r) => !gone.has(r.id));
  const live = all.filter((r) => (!fSize || sizeOf(r) === fSize) && (!fCat || catOf(r) === fCat) && (!fLoc || locOf(r) === fLoc));
  const filtered = !!(fSize || fCat || fLoc);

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
        <span className="rc-t">{live.length === 0 ? (filtered ? 'אין מגייסים שעומדים בסינון' : 'אין מגייסים ממתינים') : filtered ? `מתוך ${all.length} ממתינים לבקשת חברות` : 'ממתינים לבקשת חברות'}</span>
      </div>
      {all.length === 0 && (
        <div className="empty">
          <b>אין עדיין מגייסים ברשימה.</b>
          <p>החיפוש במחשב מוסיף אותם בכל ריצה.</p>
        </div>
      )}
      <div className="cn-tw">
        <table className="cn-tbl">
          <thead>
            <tr><th>שם</th><th>תפקיד</th><th>חברה</th><th>גודל החברה</th><th>תחום עיסוק</th><th>מיקום</th><th>פעולות</th></tr>
            <tr className="cn-frow">
              <th></th><th></th><th></th>
              <th><ColFilter label="גודל החברה" value={fSize} onChange={setFSize} values={all.map(sizeOf)} /></th>
              <th><ColFilter label="תחום עיסוק" value={fCat} onChange={setFCat} values={all.map(catOf)} /></th>
              <th><ColFilter label="מיקום" value={fLoc} onChange={setFLoc} values={all.map(locOf)} /></th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {live.map((r) => (
              <tr key={r.id}>
                <td><b>{r.name}</b></td>
                <td title={r.headline ?? ''}>{r.headline}</td>
                <td>{r.company}</td>
                <td>{sizeOf(r)}</td>
                <td title={catOf(r)}>{catOf(r)}</td>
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
