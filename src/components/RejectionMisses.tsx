'use client';
import { useState } from 'react';

export type Miss = { id: string; company: string | null; role: string | null; at: string | null; why: string };

/** דחיות שהגיעו במייל ולא נשויכו להגשה אחת בוודאות. הסימון נעשה ידנית בהגשה עצמה, וכאן רק סוגרים את ההודעה. */
export default function RejectionMisses({ items }: { items: Miss[] }) {
  const [gone, setGone] = useState<Set<string>>(new Set());
  const [err, setErr] = useState('');
  const left = items.filter((m) => !gone.has(m.id));
  if (!left.length) return null;

  async function dismiss(id: string) {
    setErr('');
    const r = await fetch('/api/rejections/dismiss', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }),
    });
    if (r.ok) setGone(new Set([...gone, id]));
    else setErr('השמירה נכשלה, נסה שוב');
  }

  return (
    <section className="cn-card" style={{ display: 'block', width: '100%' }}>
      <h3>דחיות שלא הצלחתי לשייך להגשה ({left.length})</h3>
      <p className="screen-note">
        הגיע מייל שאומר שלא ממשיכים, ולא ידוע בוודאות לאיזו הגשה הוא שייך, ולכן לא סימנתי.
        מהחדש לישן, מ-30 הימים האחרונים. אם ההגשה קיימת, סמן אותה נדחה ידנית, ואז סגור כאן.
      </p>
      {left.map((m) => (
        <div key={m.id} className="cn-info" style={{ display: 'block', padding: '8px 0' }}>
          <b>{m.company || 'חברה לא ידועה'}</b>
          {m.role ? ` · ${m.role}` : ''}
          {m.at ? ` · ${new Date(m.at).toLocaleDateString('he-IL')}` : ''}
          <div className="screen-note">{m.why}</div>
          <div className="cn-acts">
            <button className="cn-b" title="סוגר את ההודעה הזאת, היא לא תחזור" onClick={() => dismiss(m.id)}>טופל</button>
          </div>
        </div>
      ))}
      {err && <p className="screen-note">{err}</p>}
    </section>
  );
}
