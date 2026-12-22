import Link from 'next/link';
import { serverClient } from '@/lib/server';
import { jobAge } from '@/lib/age';
import Dismiss from '@/components/Dismiss';
import MarkApplied from '@/components/MarkApplied';
import MarkClosed from '@/components/MarkClosed';
import { loadExperiment } from '@/lib/experiment';

export const dynamic = 'force-dynamic';

// "ניסוי", 22.12.2026. שאול: "תייצר קוביה חדשה שנקראת ניסוי שלא אלך לאיבוד."
// מציג רק משרות שהניסוי מצא לראשונה: לא משרות שהיו כבר מסריקה אחרת, לא
// משרות שהוגשו ולא משרות שויתר עליהן. הגדרת "בתולית" יושבת בכתיבה, ראה
// supabase/migrations/0112_experiment.sql ו-src/lib/experiment.ts.
export default async function Experiment() {
  const sb = serverClient();
  const { rows, error } = await loadExperiment(sb);

  return (
    <main>
      <div className="head">
        <h1>ניסוי</h1>
        <Link className="more" href="/">← חדר המצב</Link>
      </div>

      <p className="sub">
        משרות שהניסוי מצא לראשונה, מלוחות קריירה של חברות שהתגלו דרך קישורי
        הפניה שפורסמו בפומבי. אין כאן משרה שכבר הייתה בסריקה אחרת, משרה שהוגשה
        או משרה שוויתרת עליה. מסודר מהחדש לישן לפי מועד הכניסה, עד 500 שורות.
        {' '}כרגע: <b>{rows.length}</b>.
      </p>

      {error && <div className="alert">שגיאה בשליפה: {error}</div>}

      {!error && rows.length === 0 && (
        <div className="empty">
          <b>אין כרגע משרות בתוליות.</b> משרה חדשה תופיע כאן ברגע שלוח שסומן
          לניסוי יפרסם אותה.
        </div>
      )}

      <div className="list">
        {rows.map((j) => {
          const age = jobAge(j.posted ?? null, j.first_seen ?? null);
          return (
            <div className="row" key={j.id}>
              <div className="rowtop">
                <a className="title" href={j.url} target="_blank" rel="noreferrer">{j.title}</a>
              </div>
              <div className="meta">
                {j.company && <b>{j.company}</b>}
                {j.location ? ` · ${j.location}` : ''}
                <span className="chip mute">{j.source || 'Comeet'}</span>
                {j.found_for && <span className="chip mute">{j.found_for}</span>}
                {age && <span className={`chip age-${age.tone}`}>{age.label}</span>}
              </div>
              <div className="cn-flow">
                <a className="apply" href={j.url} target="_blank" rel="noreferrer">לעמוד המשרה</a>
                <MarkApplied id={j.id} />
                <MarkApplied id={j.id} internal />
                <MarkClosed id={j.id} />
                <Dismiss id={j.id} label="מוותר" />
              </div>
            </div>
          );
        })}
      </div>

      <style>{`
        .list { display: flex; flex-direction: column; gap: 8px; margin-top: 10px; }
        .rowtop { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
        .title { font-weight: 700; font-size: .95rem; line-height: 1.35; color: var(--ink); text-decoration: none; }
        .meta { color: var(--muted); font-size: .8rem; margin-top: 4px;
                display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
      `}</style>
    </main>
  );
}
