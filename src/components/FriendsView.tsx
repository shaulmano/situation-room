'use client';
import { useMemo, useState } from 'react';
import CompanyLink from '@/components/CompanyLink';
import type { FriendRow } from '@/lib/friends';
import { UNKNOWN_SECTOR } from '@/lib/companyInfo';
import type { FoundCompany } from '@/lib/friends';
import { friendMessage, cvFileName } from '@/lib/outreach';

const PAGE = 100;

export default function FriendsView({ rows, found = [], where = {}, skipped = [], focus = false }: { rows: FriendRow[]; focus?: boolean; found?: FoundCompany[]; where?: Record<string, { city: string | null; website: string | null }>; skipped?: { key: string; company: string }[] }) {
  const [done, setDone] = useState<Record<string, boolean>>({});
  const [applyBusy, setApplyBusy] = useState<string | null>(null);
  async function markApplied(company: string, j: { url: string; title: string }) {
    setApplyBusy(j.url);
    const res = await fetch('/api/company-jobs/applied', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: j.url, title: j.title, company }) }).catch(() => null);
    if (res && res.ok) setDone((p) => ({ ...p, [j.url]: true }));
    else alert('הסימון נכשל, נסה שוב');
    setApplyBusy(null);
  }
  const [skip, setSkip] = useState<Record<string, boolean>>(() => Object.fromEntries(skipped.map((x) => [x.key, true])));
  const [skipBusy, setSkipBusy] = useState<string | null>(null);
  const [closedCo, setClosedCo] = useState<Record<string, boolean>>({});
  async function closeAll(f: FoundCompany) {
    setSkipBusy(f.key);
    const res = await fetch('/api/company-jobs/close', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ companyKey: f.key, urls: f.jobs.map((j) => j.url).filter(Boolean) }) }).catch(() => null);
    setSkipBusy(null);
    if (res && res.ok) setClosedCo((p) => ({ ...p, [f.key]: true }));
  }
  async function dismiss(key: string, dismissed: boolean) {
    setSkipBusy(key);
    const res = await fetch('/api/company-jobs/dismiss', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ companyKey: key, dismissed }) }).catch(() => null);
    if (res && res.ok) setSkip((p) => ({ ...p, [key]: dismissed }));
    else alert('השמירה נכשלה, נסה שוב');
    setSkipBusy(null);
  }
  const [sector, setSector] = useState<string | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [openId, setOpenId] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [copied, setCopied] = useState(false);
  type JobRes = { jobs: { title: string; url: string; source: string }[]; checks: { name: string; status: string; note?: string }[] };
  const [jobOpen, setJobOpen] = useState<string | null>(null);
  const [jobBusy, setJobBusy] = useState<string | null>(null);
  const [jobRes, setJobRes] = useState<Record<string, JobRes | 'err'>>({});
  async function checkJob(r: FriendRow) {
    if (jobOpen === r.id) { setJobOpen(null); return; }
    setJobOpen(r.id);
    if (jobRes[r.id]) return;
    setJobBusy(r.id);
    const res = await fetch('/api/company-jobs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ company: r.company, companyKey: r.companyKey }) }).catch(() => null);
    const d = res && res.ok ? await res.json().catch(() => null) : null;
    setJobRes((p) => ({ ...p, [r.id]: d ?? 'err' })); setJobBusy(null);
  }
  const [br, setBr] = useState<Record<string, { status: string; jobs: { title: string; url: string; source: string }[]; note?: string } | null>>({});
  async function browserCheck(r: FriendRow) {
    setBr((p) => ({ ...p, [r.id]: { status: 'running', jobs: [] } }));
    const res = await fetch('/api/company-jobs/browser', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ company: r.company, companyKey: r.companyKey }) }).catch(() => null);
    if (!res || !res.ok) { setBr((p) => ({ ...p, [r.id]: { status: 'error', jobs: [], note: 'לא הופעל' } })); return; }
    for (let i = 0; i < 50; i++) {
      await new Promise((ok) => setTimeout(ok, 6000));
      const g = await fetch(`/api/company-jobs/browser?key=${encodeURIComponent(r.companyKey)}&company=${encodeURIComponent(r.company ?? '')}`).then((x) => x.json()).catch(() => null);
      const row = g?.row;
      if (row && row.status !== 'running') { setBr((p) => ({ ...p, [r.id]: row })); return; }
    }
    setBr((p) => ({ ...p, [r.id]: { status: 'error', jobs: [], note: 'הבדיקה לא הסתיימה תוך 5 דקות' } }));
  }
  const [confirmId, setConfirmId] = useState<string | null>(null);
  function askHide(r: FriendRow) {
    if (confirmId === r.id) { setConfirmId(null); hide(r); return; }
    setConfirmId(r.id); setTimeout(() => setConfirmId((c) => (c === r.id ? null : c)), 5000);
  }
  const [sentF, setSentF] = useState<'never' | 'old' | null>(null);
  const DAY = 864e5;
  const ago = (iso: string) => { const d = Math.floor((Date.now() - new Date(iso).getTime()) / DAY); return d <= 0 ? 'היום' : d === 1 ? 'אתמול' : d < 14 ? `לפני ${d} ימים` : d < 60 ? `לפני ${Math.round(d / 7)} שבועות` : `לפני ${Math.round(d / 30)} חודשים`; };
  const [gone, setGone] = useState<Set<string>>(new Set());
  async function hide(r: FriendRow) {
    const res = await fetch('/api/contacts', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: r.id, friendsHidden: true }) }).catch(() => null);
    if (!res || !res.ok) { alert('לא נשמר. נסה שוב.'); return; }
    setGone((p) => new Set(p).add(r.id));
  }
  const [sent, setSent] = useState<Set<string>>(new Set());
  function openFoundMsg(r: FriendRow, jobTitle: string) {
    const k = 'f:' + r.id;
    if (openId === k) { setOpenId(null); return; }
    setText(friendMessage({ contactName: r.name, title: r.title, company: r.company, job: jobTitle })); setOpenId(k); setCopied(false);
  }
  function openMsg(r: FriendRow) {
    if (openId === r.id) { setOpenId(null); return; }
    setText(friendMessage({ contactName: r.name, title: r.title, company: r.company })); setOpenId(r.id); setCopied(false);
  }
  async function copy() { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch {} }
  async function markSent(r: FriendRow) {
    const res = await fetch('/api/contacts', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: r.id, contacted: true }) }).catch(() => null);
    if (!res || !res.ok) { alert('לא נשמר. נסה שוב.'); return; }
    setSent((p) => new Set(p).add(r.id)); setOpenId(null);
  }
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) m.set(r.sector, (m.get(r.sector) ?? 0) + 1);
    // הלא ידוע בסוף, כדי שלא יסתיר את מה שכן ידוע
    return [...m.entries()].sort((a, b) => (a[0] === UNKNOWN_SECTOR ? 1 : b[0] === UNKNOWN_SECTOR ? -1 : b[1] - a[1]));
  }, [rows]);
  const roles = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) m.set(r.role, (m.get(r.role) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => (a[0] === 'אחרים' ? 1 : b[0] === 'אחרים' ? -1 : b[1] - a[1]));
  }, [rows]);
  const max = Math.max(1, ...counts.map(([, n]) => n));
  const rmax = Math.max(1, ...roles.map(([, n]) => n));
  const known = rows.filter((r) => r.sector !== UNKNOWN_SECTOR).length;
  const term = q.trim().toLowerCase();
  // 9.12.2026, שאול: מי שעוד לא נשלחה אליו הודעה קודם. הסדר נקבע לפי מה ששמור במסד בלבד, כדי ששורה לא תקפוץ ברגע הסימון.
  const shown = rows.filter((r) => !gone.has(r.id) && (!sector || r.sector === sector) && (!role || r.role === role)
    && (!term || `${r.name} ${r.company ?? ''} ${r.title ?? ''}`.toLowerCase().includes(term))
    && (!sentF || (sentF === 'never' ? !r.lastSentAt : !!r.lastSentAt && Date.now() - new Date(r.lastSentAt).getTime() > 30 * DAY)))
    // מי שלא נשלח אליו אף פעם קודם, ואחריו מי ששלחת לו הכי מזמן. הסדר לפי מה ששמור במסד, כדי ששורה לא תקפוץ ברגע הסימון.
    .sort((a, b) => (a.lastSentAt ? new Date(a.lastSentAt).getTime() : 0) - (b.lastSentAt ? new Date(b.lastSentAt).getTime() : 0));
  const neverN = rows.filter((r) => !r.lastSentAt).length;
  const oldN = rows.filter((r) => r.lastSentAt && Date.now() - new Date(r.lastSentAt).getTime() > 30 * DAY).length;
  return (
    <>
      {found.filter((f) => !skip[f.key] && !closedCo[f.key] && f.jobs.some((j) => !done[j.url])).length > 0 && (
        <div className="hx-act" style={{ borderInlineStartWidth: 4 }}>
          <div className="hx-actt"><b>נמצאה משרה מתאימה ב-{found.filter((f) => !skip[f.key] && !closedCo[f.key] && f.jobs.some((j) => !done[j.url])).length} חברות שיש בהן חברים שעוד לא כתבת להם</b><span>המשימה: לכל חברה, פתח את המשרה ובדוק שהיא מתאימה. אם כן: כתוב לאחד החברים עם קורות חיים, או הגש בעצמך וסמן "הגשתי". אם לא רלוונטית: "סגור הכל". בדיקה אוטומטית בלילה</span></div>
          {found.filter((f) => !skip[f.key] && !closedCo[f.key] && f.jobs.some((j) => !done[j.url])).map((f) => (
            <div key={f.key} style={{ margin: '8px 0' }}>
              <b>{f.company}</b> <span className="mut">· {f.unsent} חברים שלא כתבת להם מתוך {f.friends}</span>
              <div className="mut"><small>{where[f.key]?.city ? `בישראל: ${where[f.key]!.city} (לפי מאגר החברות). בסיס החברה: לא ידוע` : 'מיקום לא ידוע, לא במאגר החברות'} · {where[f.key]?.website && <><a href={where[f.key]!.website!} target="_blank" rel="noreferrer" title="אתר החברה, בלשונית חדשה">אתר</a> · </>}<a href={`https://www.google.com/search?q=${encodeURIComponent(f.company + ' headquarters Israel office')}`} target="_blank" rel="noreferrer" title="חיפוש בגוגל: איפה המטה ואם יש משרד בישראל">חפש בסיס וסניף</a></small></div>
              {f.jobs.filter((j) => !done[j.url]).slice(0, 8).map((j) => <div key={j.url + j.title}>{j.url ? <a href={j.url} target="_blank" rel="noreferrer" title="פותח את המשרה בלשונית חדשה">{j.title}</a> : j.title} <small className="mut">{j.fit === 'strong' ? '· מתאימה' : '· אולי'}</small>{j.url && (<> <button type="button" className="hx-b" disabled={applyBusy === j.url} title="הגשתי למשרה הזאת: נרשם בהגשות עם החברה והתפקיד" onClick={() => markApplied(f.company, j)}>הגשתי</button></>)}</div>)}{f.jobs.length > 8 && <div className="mut"><small>ועוד {f.jobs.length - 8} משרות</small></div>}
              {(() => {
                const fr = rows.filter((r) => r.companyKey === f.key && !r.lastSentAt && !sent.has(r.id))
                  .sort((a, b) => Number(/recruit|talent|hr\b|people|גיוס|משאבי/i.test(b.title ?? '')) - Number(/recruit|talent|hr\b|people|גיוס|משאבי/i.test(a.title ?? ''))).slice(0, 3);
                const top = f.jobs.find((j) => !done[j.url]);
                return fr.length > 0 && top ? (<div style={{ marginTop: 6 }}>
                  <small className="mut">למי לכתוב (עד שלושה, מגייסים קודם):</small>
                  {fr.map((r) => (<div key={r.id} style={{ margin: '4px 0' }}>
                    <b>{r.name}</b> <small className="mut">{r.title}</small>
                    <div className="hx-acts">
                      {r.url && <a className="hx-b" href={r.url} target="_blank" rel="noreferrer" title="פותח את הפרופיל בלינקדאין בלשונית חדשה">פתח פרופיל</a>}
                      <button type="button" className={'hx-b' + (openId === 'f:' + r.id ? ' on' : '')} title="פותח נוסח מוכן שמזכיר את המשרה. שום דבר לא נשלח" onClick={() => openFoundMsg(r, top.title)}>כתוב לו</button>
                    </div>
                    {openId === 'f:' + r.id && (<div className="hx-act">
                      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={9} dir="ltr" />
                      <small className="mut">לצרף את הקובץ: <b>{cvFileName()}</b></small>
                      <div className="hx-acts">
                        <button type="button" className="hx-b" title="סוגר בלי לשמור שום דבר" onClick={() => setOpenId(null)}>סגור</button>
                        <button type="button" className="hx-b main" title="מעתיק את ההודעה ללוח" onClick={copy}>{copied ? 'הועתק' : 'העתק'}</button>
                        <button type="button" className="hx-b" title="מסמן שהודעה נשלחה אליו, כדי שלא תשלח פעמיים" onClick={() => markSent(r)}>שלחתי</button>
                      </div>
                    </div>)}
                  </div>))}
                </div>) : null;
              })()}
              <div className="hx-acts"><button type="button" className="hx-b" title="מסנן את הרשימה למטה לחברים בחברה הזאת" onClick={() => { setQ(f.company); setSector(null); setRole(null); setLimit(PAGE); window.scrollTo({ top: document.body.scrollHeight / 3, behavior: 'smooth' }); }}>הצג חברים</button>
                <button type="button" className="hx-b" disabled={skipBusy === f.key} title="לא מעוניין בחברה הזאת: היא יוצאת מהרשימה הזאת, מהספירה בדף הבית ולא תיבדק שוב. אפשר להחזיר מהשורה שמתחת" onClick={() => dismiss(f.key, true)}>מוותר על החברה</button>
                <button type="button" className="hx-b" disabled={skipBusy === f.key} title="סוגר את כל המשרות שמוצגות כאן לחברה הזאת ולא יחזרו. משרה חדשה שתימצא בעתיד כן תופיע" onClick={() => closeAll(f)}>סגור הכל</button></div>
            </div>
          ))}
        </div>
      )}
      {focus && found.filter((f) => !skip[f.key] && !closedCo[f.key] && f.jobs.some((j) => !done[j.url])).length === 0 && <div className="hx-act">אין כרגע משרה שממתינה. משרות שסגרת או הגשת אליהן יוצאות מהרשימה, והבדיקה רצה שוב בלילה.</div>}
      {focus && <div className="hx-acts"><a className="hx-b" href="/friends" title="כל החברים, לפי תחום ותפקיד">לכל החברים ←</a></div>}
      {Object.values(skip).some(Boolean) && (
        <details className="sub" style={{ margin: '8px 0' }}>
          <summary title="חברות שוויתרת עליהן אחרי שנמצאה בהן משרה">ויתרת על {Object.values(skip).filter(Boolean).length} חברות</summary>
          {[...skipped, ...found.map((f) => ({ key: f.key, company: f.company }))].filter((x, i, a) => skip[x.key] && a.findIndex((y) => y.key === x.key) === i).map((x) => (
            <div key={x.key} style={{ margin: '4px 0' }}>{x.company} <button type="button" className="hx-b" disabled={skipBusy === x.key} title="מחזיר את החברה לרשימה ולבדיקה הלילית" onClick={() => dismiss(x.key, false)}>החזר</button></div>
          ))}
        </details>
      )}
      {!focus && (<>
      <p className="sub">
        התחום נגזר מהקטגוריה של החברה במאגר החברות. ל-{rows.length - known} מתוך {rows.length} החברים אין תחום ידוע, כי החברה שלהם לא במאגר או שלא נרשמה להם חברה.
        התפקיד נגזר מהכותרת (מגייסים, HR ומנהלי פיתוח; השאר "אחרים"). לחיצה על שורה בגרף מסננת את הרשימה, ואפשר לשלב תפקיד ותחום. קודם מי שלא נשלח אליו אף פעם, ואחריו מי ששלחת לו הכי מזמן.
      </p>
      <div className="hx-acts" style={{ margin: '10px 0' }}>
        <button type="button" className={'hx-b' + (sentF === 'never' ? ' main' : '')} title="מסנן למי שלא סימנת שפנית אליו אף פעם" onClick={() => { setSentF(sentF === 'never' ? null : 'never'); setLimit(PAGE); }}>לא נשלח אף פעם ({neverN})</button>
        <button type="button" className={'hx-b' + (sentF === 'old' ? ' main' : '')} title="מסנן למי ששלחת לו לפני יותר מ-30 יום, כך שלא תפנה שוב למי שפנית אליו לאחרונה" onClick={() => { setSentF(sentF === 'old' ? null : 'old'); setLimit(PAGE); }}>נשלח מעל 30 יום ({oldN})</button>
      </div>
      <h2 style={{ margin: '12px 0 0' }}>לפי תפקיד</h2>
      <div className="fr-chart" role="list">
        {roles.map(([name, n]) => (
          <button key={name} type="button" role="listitem" className={'fr-bar' + (role === name ? ' on' : '')}
            title={`מסנן את הרשימה ל-${name}: ${n} חברים. לחיצה נוספת מבטלת`}
            onClick={() => { setRole(role === name ? null : name); setLimit(PAGE); }}>
            <span className="fr-l">{name}</span>
            <span className="fr-t"><span className="fr-f" style={{ width: Math.max(2, (n / rmax) * 100) + '%' }} /></span>
            <span className="fr-n">{n}</span>
          </button>
        ))}
      </div>
      <h2 style={{ margin: '12px 0 0' }}>לפי תחום החברה</h2>
      <div className="fr-chart" role="list">
        {counts.map(([name, n]) => (
          <button key={name} type="button" role="listitem" className={'fr-bar' + (sector === name ? ' on' : '')}
            title={`מסנן את הרשימה ל-${name}: ${n} חברים. לחיצה נוספת מבטלת`}
            onClick={() => { setSector(sector === name ? null : name); setLimit(PAGE); }}>
            <span className="fr-l">{name}</span>
            <span className="fr-t"><span className="fr-f" style={{ width: Math.max(2, (n / max) * 100) + '%' }} /></span>
            <span className="fr-n">{n}</span>
          </button>
        ))}
      </div>
      <div className="fr-find">
        <input value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} placeholder="חיפוש לפי שם, חברה או תפקיד" />
        <span className="mut">
          {sentF ? (sentF === 'never' ? 'רק מי שלא נשלח אליו אף פעם. ' : 'רק מי ששלחת לו לפני יותר מ-30 יום. ') : ''}{role ? `תפקיד: ${role}. ` : 'כל התפקידים. '}{sector ? `תחום: ${sector}. ` : 'כל התחומים. '}מוצגים {Math.min(limit, shown.length)} מתוך {shown.length}.
        </span>
      </div>
      <div className="cn-tw">
        <table className="cn-tbl fr-tbl">
          <colgroup><col style={{ width: '17%' }} /><col style={{ width: '27%' }} /><col style={{ width: '16%' }} /><col style={{ width: '13%' }} /><col style={{ width: '27%' }} /></colgroup>
          <thead><tr><th>שם</th><th>תפקיד</th><th>חברה</th><th>תחום</th><th>פרופיל</th></tr></thead>
          <tbody>
            {shown.slice(0, limit).flatMap((r) => {
              const done = sent.has(r.id) || !!r.contactedAt;
              const rows = [(
              <tr key={r.id}>
                <td><b>{r.name}</b><div><small className={r.lastSentAt ? 'mut' : ''} title="הפעם האחרונה שסימנת שפנית אליו: הודעה, פנייה רחבה או בקשת חברות עם הערה">{r.lastSentAt ? `נשלח ${ago(r.lastSentAt)}` : 'לא נשלח אף פעם'}</small></div></td>
                <td title={r.title ?? ''}>{r.title}</td>
                <td><CompanyLink name={r.company} site={r.website} />{r.job && !done && !skip[r.companyKey] && r.job.status !== 'unread' && r.job.status !== 'error' && r.job.status !== 'dismissed' && (
                  <div><small className={r.job.status === 'found' ? '' : 'mut'} title={`בדיקה אוטומטית בלילה. נבדק ${r.job.at ? new Date(r.job.at).toLocaleDateString('he-IL') : ''}`}>{r.job.status === 'found' ? `● ${r.job.n} משרות מתאימות` : 'אין משרה מתאימה'}</small></div>)}</td>
                <td>{r.sector}</td>
                <td>
                  <div className="cn-acts">
                    {r.url ? <a className="cn-b" href={r.url} target="_blank" rel="noreferrer" title="פותח את הפרופיל בלינקדאין בלשונית חדשה">פתח</a> : <span className="mut">אין</span>}
                    <button type="button" className={'cn-b' + (done ? ' on' : '')} title={done ? 'סימנת ששלחת לו הודעה. אפשר לפתוח את הנוסח שוב' : 'פותח נוסח מוכן לשליחת קורות חיים למקרה שיש להם משרה. שום דבר לא נשלח'} onClick={() => openMsg(r)}>
                      {done ? '✓ נשלחה' : 'שלח הודעה'}
                    </button>
                    <button type="button" className={'cn-b' + (jobOpen === r.id ? ' on' : '')} title="בודק עכשיו אם יש בחברה משרה מתאימה: במסד שלנו, בדף הקריירה שלהם ובמערכות גיוס ציבוריות. גוגל לא נבדק" onClick={() => checkJob(r)}>
                      {jobBusy === r.id ? 'בודק…' : 'בדוק משרה'}
                    </button>
                    <button type="button" className={'cn-b' + (confirmId === r.id ? ' main' : '')} aria-label="הסר מהרשימה" title={confirmId === r.id ? 'לחיצה נוספת תסיר את הרשומה מהרשימה. אחרי 5 שניות הבקשה מתבטלת' : 'הסר מהרשימה: הרשומה יוצאת מרשימת החברים (החברות בלינקדאין לא נפגעת)'} onClick={() => askHide(r)}>{confirmId === r.id ? 'בטוח? הסר' : '✕'}</button>
                  </div>
                </td>
              </tr>)];
              if (jobOpen === r.id) rows.push((
                <tr key={r.id + ':j'}><td colSpan={5}>
                  <div className="hx-act">
                    {jobBusy === r.id && <span className="mut">בודק את {r.company}…</span>}
                    {jobRes[r.id] === 'err' && <span>הבדיקה נכשלה. נסה שוב.</span>}
                    {jobRes[r.id] && jobRes[r.id] !== 'err' && (() => { const d = jobRes[r.id] as JobRes; return (<>
                      <div className="hx-actt"><b>{d.jobs.length ? `נמצאו ${d.jobs.length} משרות מתאימות ב${r.company}` : `לא נמצאה משרה מתאימה ב${r.company}`}</b></div>
                      {d.jobs.map((j) => <div key={j.url + j.title}>{j.url ? <a href={j.url} target="_blank" rel="noreferrer">{j.title}</a> : j.title} <span className="mut">· {j.source}</span></div>)}
                      <small className="mut">{d.checks.map((c) => `${c.name}: ${c.note ?? c.status}`).join(' | ')}</small>
                      <div className="hx-acts">
                        <button type="button" className="hx-b main" disabled={br[r.id]?.status === 'running'} title="פותח את דף הקריירה בדפדפן אמיתי על שרת הרצה וקורא את המשרות שהוא מציג. לוקח בערך דקה" onClick={() => browserCheck(r)}>{br[r.id]?.status === 'running' ? 'בודק בדפדפן… (כדקה)' : 'בדיקה בדפדפן'}</button>
                      </div>
                      {br[r.id] && br[r.id]!.status !== 'running' && (<div>
                        <b>{br[r.id]!.status === 'found' ? `הדפדפן מצא ${br[r.id]!.jobs.length} משרות מתאימות` : br[r.id]!.status === 'none' ? 'הדפדפן קרא משרות ואף אחת לא מתאימה' : br[r.id]!.status === 'error' ? 'הבדיקה בדפדפן נכשלה' : 'הדפדפן לא הצליח לקרוא משרות מהדף'}</b>
                        {br[r.id]!.jobs.map((j) => <div key={j.url + j.title}>{j.url ? <a href={j.url} target="_blank" rel="noreferrer">{j.title}</a> : j.title}</div>)}
                        <small className="mut">{br[r.id]!.note}</small>
                      </div>)}
                      {!d.jobs.length && <small className="mut">חוסר ממצא אינו הוכחה שאין משרה: דף שנבנה ב-JavaScript או חברה בלי מערכת גיוס ציבורית לא ניתנים לקריאה מכאן.</small>}
                    </>); })()}
                  </div>
                </td></tr>));
              if (openId === r.id) rows.push((
                <tr key={r.id + ':m'}><td colSpan={5}>
                  <div className="hx-act">
                    <div className="hx-actt"><b>הודעה ל{r.name}</b><span>טיוטה בלבד. ערוך, העתק, ושלח בלינקדאין</span></div>
                    <textarea value={text} onChange={(e) => setText(e.target.value)} rows={9} dir="ltr" />
                    <small className="mut">לצרף את הקובץ: <b>{cvFileName()}</b></small>
                    <div className="hx-acts">
                      <button type="button" className="hx-b" title="סוגר בלי לשמור שום דבר" onClick={() => setOpenId(null)}>סגור</button>
                      {r.url && <a className="hx-b" href={r.url} target="_blank" rel="noreferrer" title="פותח את הפרופיל בלינקדאין בלשונית חדשה">פתח פרופיל</a>}
                      <button type="button" className="hx-b main" title="מעתיק את ההודעה ללוח" onClick={copy}>{copied ? 'הועתק' : 'העתק'}</button>
                      <button type="button" className="hx-b" title="מסמן שהודעה נשלחה אליו, כדי שלא תשלח פעמיים" onClick={() => markSent(r)}>שלחתי</button>
                    </div>
                  </div>
                </td></tr>));
              return rows;
            })}
          </tbody>
        </table>
      </div>
      {shown.length > limit && (
        <div className="hx-acts"><button type="button" className="hx-b" onClick={() => setLimit(limit + PAGE)}>הצג עוד {Math.min(PAGE, shown.length - limit)}</button></div>
      )}
      </>)}
    </>
  );
}
