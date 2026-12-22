'use client';
import CompanyLink from '@/components/CompanyLink';
import BlacklistButton from '@/components/BlacklistButton';
import { peopleAtCompanyHref } from '@/lib/contacts';
import { createContext, useContext, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { unpackClients, STAGES, SILENT_LIMIT, isAcceptedWaiting, CLOSED_NOTE, type Client, type ClientJob, type FeedItem } from '@/lib/clients';
import { jobAge } from '@/lib/age';
import { referralMessage, connectNote, cvFileFor, inviteMessage, isRecruiter, connectNoteApplied, inmailMessage } from '@/lib/outreach';
import { isAgency } from '@/lib/pickContact';

/** רענון אחרי שמירה: אחד לכל המסך, עם חיווי גלובלי כל עוד השרת טוען מחדש. */
/** כתיבות שעדיין בדרך לשרת. ביטול מחכה להן, אחרת הוא יכול להגיע לפני הסימון ולהיות מבוטל על ידו. */
function enteredLabel(seen: string | null): { text: string; fresh: boolean } | null {
  if (!seen) return null;
  const t = new Date(seen);
  if (Number.isNaN(t.getTime())) return null;
  const tz = 'Asia/Jerusalem';
  const day = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: tz });
  const hm = t.toLocaleTimeString('he-IL', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false });
  if (day(t) === day(new Date())) return { text: `נכנסה היום ${hm}`, fresh: true };
  const [, m, d] = day(t).split('-');
  return { text: `נכנסה ${Number(d)}.${Number(m)} ${hm}`, fresh: false };
}

const inflight = new Set<Promise<unknown>>();
let lastSaveMs = 0;
const track = <T,>(p: Promise<T>): Promise<T> => { const t = Date.now(); p.finally(() => { lastSaveMs = Date.now() - t; }).catch(() => {}); inflight.add(p); p.finally(() => inflight.delete(p)).catch(() => {}); return p; };
const Refresh = createContext<(appliedJobId?: string) => void>(() => {});
/** מסמן הגשה מיד בשני התצוגות, לפני שהשרת ענה. false מחזיר אם השמירה נכשלה. */
const Local = createContext<(jobId: string, on: boolean, kind?: 'applied' | 'dismissed', label?: string) => void>(() => {});

type Group = 'recruiter' | 'dev' | 'other';
const GL: Record<Group, string> = { recruiter: 'מגייסות ו-HR', dev: 'מנהלי פיתוח', other: 'אחרים' };
const SL = { none: 'לא חבר', requested: 'נשלחה בקשה', friend: 'חבר' } as const;

/** סימון אחד לשלב אחד. ההגשה והשיחה והראיון והסגירה נרשמים דרך הנתיבים הקיימים. */
function StepButtons({ j, friends }: { j: import('@/lib/clients').ClientJob; friends: Client[] }) {
  const [busy, setBusy] = useState(false);
  const refresh = useContext(Refresh);
  const local = useContext(Local);
  const [selDirect, setSelDirect] = useState(false);
  const [selVia, setSelVia] = useState(false);
  const [who, setWho] = useState('');
  const [closing, setClosing] = useState(false);
  async function post(url: string, body: object): Promise<boolean> {
    setBusy(true);
    const r = await track(fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null));
    setBusy(false);
    if (!r || !r.ok) { alert('לא נשמר. נסה שוב.'); return false; }
    return true;
  }
  /** אישור הגשה. אפשר לסמן ישירות, דרך מכר או HR, או את שניהם: ההגשה נרשמת פעם אחת, ומי שנבחר מסומן שפנית אליו על המשרה. */
  async function submitApplied(f: Client | null) {
    local(j.id, true, 'applied', j.title);
    if (selVia) {
      if (!(await post('/api/jobs/applied', { id: j.id, internal: true, also_direct: selDirect }))) { local(j.id, false); return; }
      if (f && f.kind === 'contact') {
        setBusy(true);
        const r = await fetch('/api/contacts', { method: 'PATCH', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ id: f.id.slice(2), contacted: true, jobId: j.id }) }).catch(() => null);
        setBusy(false);
        if (!r || !r.ok) { alert('ההגשה נרשמה, אבל הסימון על איש הקשר לא נשמר.'); }
      }
      // ישירות וגם דרך מכר: שורת הגשה אחת, והעמודה also_direct רושמת את הישיר.
    } else if (!(await post('/api/jobs/applied', { id: j.id }))) { local(j.id, false); return; }
    setSelVia(false); setSelDirect(false); refresh();
  }
  const step = async (body: object) => { if (await post('/api/applications/step', body)) { setClosing(false); refresh(); } };
  if (!j.applied) return (<>
    <button className={'hx-b' + (selDirect ? ' on' : '')} disabled={busy} title="סמן שהגשת מועמדות למשרה הזאת ישירות באתר. אפשר לסמן גם את האפשרות השנייה, ואז ללחוץ אישור" onClick={() => setSelDirect(!selDirect)}>הוגשה ישירות{selDirect ? ' ✓' : ''}</button>
    <button className={'hx-b' + (selVia ? ' on' : '')} disabled={busy} title="סמן שהגשת דרך מכר או איש HR בחברה, ובחר מי. אפשר לסמן גם את האפשרות הראשונה, ואז ללחוץ אישור" onClick={() => setSelVia(!selVia)}>הוגשה דרך מכר או HR{selVia ? ' ✓' : ''}</button>
    <button className="hx-b" disabled={busy} title="לא רלוונטית או שאתה לא רוצה להגיש. המשרה יורדת מכל הרשימות, ואפשר לבטל מיד בכפתור שמופיע למטה"
      onClick={async () => { local(j.id, true, 'dismissed', j.title); if (await post('/api/jobs/dismiss', { id: j.id })) refresh(); else local(j.id, false); }}>לא מגיש</button>
    {selVia && (
      <div className="hx-pick row1">
        <small>דרך מי הוגשה? הבחירה מסמנת שפנית אליו על המשרה הזאת.</small>
        <select className="hx-sel" value={who} onChange={(e) => setWho(e.target.value)} title="בחר את איש הקשר שדרכו הוגשה המשרה">
          <option value="">בחר מי…</option>
          {friends.map((f) => <option key={f.id} value={f.id}>{f.name}{f.title ? ' · ' + f.title : ''}</option>)}
          <option value="__none">בלי לציין מי</option>
        </select>
        {friends.length === 0 && <small className="mut">אין אצלך איש קשר בחברה הזאת. אפשר לסמן בלי שם.</small>}
      </div>
    )}
    {(selDirect || selVia) && (
      <div className="hx-pick row1">
        <button className="hx-b main" disabled={busy || (selVia && !who)}
          title={selDirect && selVia ? 'רושם הגשה ישירה וגם דרך מכר או HR, ומסמן שפנית אליו על המשרה' : selVia ? 'רושם הגשה פנימית ומסמן שפנית אליו על המשרה הזאת' : 'רושם שהגשת ישירות באתר'}
          onClick={() => submitApplied(selVia ? (who === '__none' ? null : friends.find((f) => f.id === who) ?? null) : null)}>אישור הגשה</button>
      </div>
    )}
  </>);
  if (!j.appId) return null;
  if (j.closed) return <span className="hx-tag gray">{j.closeReason ?? 'נסגרה'}</span>;
  return (<>
    {j.stage < 5 && <button className="hx-b" disabled={busy} title="נקבעה שיחה עם החברה על המשרה הזאת" onClick={() => step({ id: j.appId, status: 'conversation', kind: 'call' })}>נקבעה שיחה</button>}
    {j.stage < 6 && <button className="hx-b" disabled={busy} title="נקבע ראיון על המשרה הזאת" onClick={() => step({ id: j.appId, status: 'interview', kind: 'interview' })}>נקבע ראיון</button>}
    <button className={'hx-b' + (closing ? ' on' : '')} disabled={busy} title="סגור את המשרה: נדחית, המשרה נסגרה או קיבלת הצעה" onClick={() => setClosing(!closing)}>סגירת המשרה</button>
    {closing && (
      <div className="hx-pick row1">
        <small>למה נסגרה?</small>
        <button className="hx-b" disabled={busy} title="החברה דחתה אותך" onClick={() => step({ id: j.appId, status: 'rejected', note: '' })}>נדחה</button>
        <button className="hx-b" disabled={busy} title="המשרה עצמה נסגרה, בלי קשר אליך" onClick={() => step({ id: j.appId, status: 'rejected', note: CLOSED_NOTE })}>המשרה נסגרה</button>
        <button className="hx-b" disabled={busy} title="קיבלת הצעה למשרה" onClick={() => step({ id: j.appId, status: 'offer', kind: 'offer' })}>קיבלתי הצעה</button>
      </div>
    )}
  </>);
}

/** מה שהוא כתב לך, ומה עושים איתו: מעתיקים תשובה מוכנה, או מסמנים שטופל. */
function ReplyBox({ c }: { c: Client }) {
  const [busy, setBusy] = useState(false);
  const refresh = useContext(Refresh);
  const [copied, setCopied] = useState(false);
  async function done() {
    setBusy(true);
    const r = await fetch('/api/contacts', { method: 'PATCH', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: c.id.slice(2), replyDone: true }) }).catch(() => null);
    setBusy(false);
    if (!r || !r.ok) { alert('לא נשמר. נסה שוב.'); return; }
    refresh();
  }
  async function copy() {
    try { await navigator.clipboard.writeText(c.replyDraft ?? ''); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch {}
  }
  return (
    <div className="hx-reply"><small>מה שכתב לך</small>{c.replyText}
      {c.replyDraft && <div className="hx-draft"><small>תשובה מוצעת</small>{c.replyDraft}</div>}
      {!c.replyDraft && <div className="hx-draft"><small>אין עדיין נוסח מוכן</small>הסוכן מנסח תשובה בריצה הבאה שלו, כל שעה. עד אז אפשר לפתוח את השיחה ולענות ידנית.</div>}
      <div className="hx-acts">
        {c.replyDraft && <button className="hx-b" title="מעתיק את התשובה המוצעת ללוח, אפשר להדביק בלינקדאין" onClick={copy}>{copied ? 'הועתקה' : 'העתק תשובה'}</button>}
        {c.replyUrl && <a className="hx-b" title="פותח את השיחה עצמה בלינקדאין בלשונית חדשה, שם עונים" href={c.replyUrl} target="_blank" rel="noreferrer">פתח את השיחה</a>}
        {c.profile && <a className="hx-b" title="פותח את הפרופיל בלינקדאין בלשונית חדשה" href={c.profile} target="_blank" rel="noreferrer">פתח בלינקדאין</a>}
        <button className="hx-b main" disabled={busy} title="מסמן שטיפלת בתגובה. תגובה חדשה מאותו אדם תחזיר אותה לרשימה" onClick={done}>טיפלתי</button>
      </div>
    </div>
  );
}

/** "הסר לעכשיו": מוריד מהרשימה עד שתיפתח בחברה משרה חדשה. בלי שום פנייה ובלי "לא לפנות". */
function Snooze({ c, undo }: { c: Client; undo?: boolean }) {
  const [busy, setBusy] = useState(false);
  const refresh = useContext(Refresh);
  async function go() {
    setBusy(true);
    const r = await fetch('/api/contacts', { method: 'PATCH', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: c.id.slice(2), snoozed: !undo }) }).catch(() => null);
    setBusy(false);
    if (!r || !r.ok) { alert('לא נשמר. נסה שוב.'); return; }
    refresh();
  }
  return undo
    ? <><span>הוסר לעכשיו</span> <button className="hx-nbtn" disabled={busy} title="מחזיר את הלקוח לרשימה עכשיו. אחרת הוא חוזר לבד כשתיפתח בחברה משרה חדשה" onClick={go}>החזר לרשימה</button></>
    : <button className="hx-go" disabled={busy} title="מוריד את הלקוח מהרשימה הנוכחית, בלי לסמן שפנית ובלי 'לא לפנות'. הוא חוזר לבד כשתיפתח בחברה משרה חדשה" onClick={go}>הסר לעכשיו</button>;
}

/** מחזיר לרשימה מי שסומן "לא לפנות". אותו שדה שכותב גם "מוותר" בפנייה הרחבה. */
function Unskip({ c }: { c: Client }) {
  const [busy, setBusy] = useState(false);
  const refresh = useContext(Refresh);
  async function undo() {
    setBusy(true);
    const r = await fetch('/api/contacts', { method: 'PATCH', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: c.id.slice(2), skipped: false }) }).catch(() => null);
    setBusy(false);
    if (!r || !r.ok) { alert('לא נשמר. נסה שוב.'); return; }
    refresh();
  }
  return <><span>סומן: לא לפנות</span> <button className="hx-nbtn" disabled={busy} title="מבטל את הסימון 'לא לפנות' וההצעה לפנות חוזרת" onClick={undo}>החזר לרשימה</button></>;
}

const STAGE_HELP = [
  'יש משרה מתאימה ופתוחה בחברה, ועוד לא פנית',
  'פנית לאיש הקשר על המשרה, ומחכים לתשובה',
  'האיש ענה לך',
  'הוגשה מועמדות למשרה',
  'נקבעה שיחה',
  'נקבע ראיון',
  'המשרה נסגרה: נדחית, המשרה הוסרה או שהתקבלה הצעה',
];
function Bar({ stage }: { stage: number }) {
  const all = STAGES.map((s, i) => `${i + 1}. ${s}${i + 1 === stage ? ' (כאן)' : i < stage ? ' ✓' : ''}: ${STAGE_HELP[i]}`).join('\n');
  return (
    <div className="hx-bar" title={(stage ? `שלב נוכחי: ${STAGES[stage - 1]}\n\n` : 'אין משרה בחברה כרגע\n\n') + all}>
      {STAGES.map((s, i) => <i key={s} title={`${i + 1}. ${s}${i + 1 === stage ? ' (השלב הנוכחי)' : i < stage ? ' ✓' : ''}\n${STAGE_HELP[i]}`} className={i < stage ? (stage === 7 ? 'off' : stage >= 4 ? 'ok' : 'on') : ''} />)}
    </div>
  );
}

/** מחכה לפעולה שלו: יש צעד הבא שאינו המתנה למישהו אחר. */
/** יש משרה פתוחה: לא הוגשה ולא נסגרה. משרה שהוגשה או נסגרה נשארת ברשימת המשרות של הלקוח, אבל אינה "פתוחה". */
const hasOpen = (c: Client) => c.jobs.some((j) => !j.applied && !j.closed);
const isWaiting = (c: Client) => !!c.next && !c.next.startsWith('מחכה');

const fmt = (d?: string | null) => (d ? new Date(d).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric', year: '2-digit' }) : '—');

function Editor({ c }: { c: Client }) {
  const refresh = useContext(Refresh);
  const editable = c.kind === 'contact';
  const [f, setF] = useState({ fullName: c.name, title: c.title ?? '', company: c.company ?? '',
    email: c.email ?? '', phone: c.phone ?? '', note: c.note ?? '' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const dirty = f.fullName !== c.name || f.title !== (c.title ?? '') || f.company !== (c.company ?? '')
    || f.email !== (c.email ?? '') || f.phone !== (c.phone ?? '') || f.note !== (c.note ?? '');
  async function save() {
    setBusy(true); setMsg('');
    const r = await fetch('/api/contacts', { method: 'PATCH', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: c.id.slice(2), ...f }) });
    setBusy(false);
    if (!r.ok) { const j = await r.json().catch(() => ({})); setMsg(j.error ?? 'השמירה נכשלה'); return; }
    setMsg('נשמר'); refresh();
  }
  const fld = (k: keyof typeof f, label: string, ltr = false) => (
    <label className="hx-f"><small>{label}</small>
      <input value={f[k]} dir={ltr ? 'ltr' : undefined} disabled={!editable}
        onChange={(e) => { setF({ ...f, [k]: e.target.value }); setMsg(''); }} /></label>
  );
  return (
    <div className="hx-edit">
      <div className="hx-fgrid">
        {fld('fullName', 'שם')}{fld('title', 'תפקיד')}{fld('company', 'חברה')}
        {fld('phone', 'טלפון', true)}{fld('email', 'אימייל', true)}
        <label className="hx-f wide"><small>הערות</small>
          <textarea value={f.note} disabled={!editable} rows={2}
            onChange={(e) => { setF({ ...f, note: e.target.value }); setMsg(''); }} /></label>
      </div>
      <div className="hx-facts">
        <span>חיבור: <b>{fmt(c.connectedOn)}</b></span>
        <span>אישר חברות: <b>{fmt(c.acceptedAt)}</b></span>
        <span>פניתי: <b>{fmt(c.contactedAt)}</b></span>
        <span>ענה: <b>{fmt(c.repliedAt)}</b></span>
      </div>
      <div className="hx-acts">
        {editable && <button className="hx-b main" disabled={!dirty || busy} title="שומר את הפרטים של הלקוח" onClick={save}>{busy ? 'שומר…' : 'שמור'}</button>}
        {c.profile && <a className="hx-b" title="פותח את הפרופיל בלינקדאין בלשונית חדשה" href={c.profile} target="_blank" rel="noreferrer">פרופיל בלינקדאין</a>}
        {msg && <span className="hx-msg">{msg}</span>}
        {!editable && <span className="mut">נמצא בחיפוש מגייסים. עריכה אחרי שיאשר חברות.</span>}
      </div>
    </div>
  );
}

/** הפעולה של "הצעד הבא": ההודעה מוכנה, ורק אחרי "שלחתי" השלב מתקדם. */
/** 9.12.2026, שאול: במשרות בלי מכרים, כפתור להעתקת מכתב כמו אצל מכרים, כדי לפנות למגייס אישית. אין שם נמען, ולכן "Hi," בלבד. טיוטה: שום דבר לא נשלח ולא נשמר. */
function GenericLetter({ j, company }: { j: import('@/lib/clients').ClientJob; company: string }) {
  const [open, setOpen] = useState(false);
  const mk = () => referralMessage({ contactName: '', company, jobTitle: j.title, contactTitle: 'Recruiter', jobUrl: j.url,
    applied: !!j.applied, agency: isAgency(company), attached: true, style: j.applied ? 'direct' : undefined }).replace(/^Hi ,/, 'Hi,');
  const [text, setText] = useState('');
  const [nm, setNm] = useState('');
  const [copied, setCopied] = useState(false);
  const file = cvFileFor(null, j.title);
  // שם פרטי שנכתב בשדה מחליף את "Hi," בשורה הראשונה, וניתן לשינוי בלי לאבד עריכות אחרות
  function setName(v: string) { setNm(v); const f = v.trim().split(/\s+/)[0]; setText((t) => t.replace(/^Hi[^\n]*,/, f ? `Hi ${f},` : 'Hi,')); }
  async function copy() { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch {} }
  return (
    <>
      <button className="hx-b" title="פותח מכתב מוכן עם קורות חיים, בלי שם נמען, להעתקה ושליחה אישית למגייס" onClick={() => { if (!open) setText(mk()); setOpen(!open); }}>{open ? 'סגור מכתב' : 'העתק מכתב'}</button>
      {open && (
        <div className="hx-act" style={{ flex: '1 1 100%' }}>
          <div className="hx-actt"><b>מכתב למגייס, בלי נמען</b><span>על המשרה: {j.title}</span></div>
          <input value={nm} onChange={(e) => setName(e.target.value)} placeholder="שם המגייס, כפי שמופיע בלינקדאין (אופציונלי)" title="מוסיף את השם הפרטי לפתיח של המכתב" />
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={8} dir="ltr" />
          {file && <small className="mut">לצרף את הקובץ: <b>{file}</b></small>}
          <div className="hx-acts">
            <button className="hx-b" title="סוגר בלי לשמור שום דבר" onClick={() => setOpen(false)}>סגור</button>
            <button className="hx-b main" title="מעתיק את המכתב ללוח. אחרי ההדבקה צרף את הקובץ" onClick={copy}>{copied ? 'הועתק' : 'העתק'}</button>
          </div>
        </div>
      )}
    </>
  );
}

/** הודעת פרימיום למפרסמת המודעה, שני נוסחים לבחירה. טיוטה בלבד, שום דבר לא נשלח ולא נשמר. */
function PosterInMail({ j }: { j: import('@/lib/clients').ClientJob }) {
  const [open, setOpen] = useState(false);
  const [st, setSt] = useState<'applied' | 'interest'>(j.applied ? 'applied' : 'interest');
  const mk = (s: 'applied' | 'interest') => inmailMessage({ posterName: j.posterName ?? '', jobTitle: j.title, jobUrl: j.url, style: s });
  const [text, setText] = useState(mk(st));
  const [copied, setCopied] = useState(false);
  async function copy() { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch {} }
  return (
    <>
      <button className="hx-b" title="פותח טיוטת הודעת פרימיום למפרסמת, בשני נוסחים לבחירה" onClick={() => setOpen(!open)}>{open ? 'סגור הודעה' : 'הכן הודעת פרימיום'}</button>
      {open && (
        <div className="hx-act" style={{ flex: '1 1 100%' }}>
          <div className="hx-acts">
            <button className={'hx-b' + (st === 'applied' ? ' main' : '')} title="הגשתי דרך האתר" onClick={() => { setSt('applied'); setText(mk('applied')); }}>נוסח: הגשתי דרך האתר</button>
            <button className={'hx-b' + (st === 'interest' ? ' main' : '')} title="מתעניין במשרה, עוד לא הגשתי" onClick={() => { setSt('interest'); setText(mk('interest')); }}>נוסח: מתעניין</button>
          </div>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={7} dir="ltr" />
          <small className="mut">טיוטה בלבד. הקובץ של קורות החיים לא מוזכר כמצורף, כי לא ידוע אם פרימיום מאפשר לצרף. ערוך לפני העתקה.</small>
          <div className="hx-acts">
            <button className="hx-b" title="מעתיק את הנוסח ללוח" onClick={copy}>{copied ? 'הועתק' : 'העתק'}</button>
          </div>
        </div>
      )}
    </>
  );
}

function ActionPanel({ c, onDone, forJob }: { c: Client; onDone: () => void; forJob?: ClientJob }) {
  const refresh = useContext(Refresh);
  // 1.12.2026: משרה שנסגרה לא מנסחת פנייה. מי שאישר חברות והמשרה שלו נסגרה מקבל הודעת היכרות בלי משרה.
  const job = forJob ?? c.jobs.find((j) => !j.applied && !j.closed) ?? c.jobs.find((j) => !j.closed);
  const request = c.status === 'none';
  const [style, setStyle] = useState<'direct' | 'standard' | undefined>(undefined);
  // 9.12.2026, שאול: היא אישרה אותי היום והגשתי למשרה לפני 10 ימים, ואין הגיון לשלוח לה היום תזכורת על המשרה.
  // מי שאישר חברות לאחרונה ומשרתו כבר הוגשה מקבל כברירת מחדל את ההודעה שאחרי האישור. הנוסח על המשרה נשאר לבחירה.
  const acceptedRecent = !request && !!c.acceptedAt && Date.now() - Date.parse(c.acceptedAt) < 30 * 864e5;
  const [accepted, setAccepted] = useState(acceptedRecent && !!job?.applied);
  const initial = request
    ? (style === 'direct' && job ? connectNoteApplied(job.title, c.company, job.url) : connectNote(null, c.company))
    : !job || accepted
    ? inviteMessage({ contactName: c.name, title: c.title })
    : job
    ? referralMessage({ contactName: c.name, company: c.company ?? '', jobTitle: job.title, contactTitle: c.title,
        jobUrl: job.url, applied: job.applied, agency: isAgency(c.company), attached: true, style })
    : '';
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const file = cvFileFor(null, job?.title ?? null);
  // שני נוסחים לבחירה כשהמשרה הוגשה (29.11.2026, שאול). הבחירה מחליפה את הטקסט, ועריכה ידנית נמחקת.
  const pickable = !!job && (request || !isAgency(c.company));
  const curStyle = accepted ? 'accepted' : style ?? (!request && job?.applied && isRecruiter(c.title) ? 'direct' : 'standard');
  function pick(s: 'direct' | 'standard') {
    setAccepted(false);
    setStyle(s);
    if (request) { setText(s === 'direct' ? connectNoteApplied(job!.title, c.company, job!.url) : connectNote(null, c.company)); return; }
    setText(referralMessage({ contactName: c.name, company: c.company ?? '', jobTitle: job!.title, contactTitle: c.title,
      jobUrl: job!.url, applied: !!job!.applied, agency: false, attached: true, style: s }));
  }

  async function copy() {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch {}
  }
  // 1.12.2026: מי שאישר חברות והמשרה נסגרה בלינקדאין. סוגרים אותה מכאן, וההודעה עוברת להיכרות בלי משרה.
  async function closeJob() {
    if (!job?.appId) return;
    setBusy(true);
    const r = await fetch('/api/applications/step', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: job.appId, status: 'rejected', note: CLOSED_NOTE }) }).catch(() => null);
    setBusy(false);
    if (!r || !r.ok) { alert('לא נשמר. נסה שוב.'); return; }
    setText(inviteMessage({ contactName: c.name, title: c.title }));
    refresh();
  }
  async function mark(kind: 'sent' | 'skip') {
    setBusy(true);
    let res: Response | null = null;
    if (c.kind === 'gold') {
      res = await fetch('/api/gold', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recruiterId: c.id.slice(2), [kind === 'sent' ? 'asked' : 'skipped']: true }) }).catch(() => null);
    } else {
      res = await fetch('/api/contacts', { method: 'PATCH', headers: { 'content-type': 'application/json' },
        body: JSON.stringify(kind === 'sent'
          ? { id: c.id.slice(2), contacted: true, jobId: accepted ? undefined : job?.id }
          : { id: c.id.slice(2), skipped: true }) }).catch(() => null);
    }
    setBusy(false);
    if (!res || !res.ok) { alert('לא נשמר. נסה שוב.'); return; }
    onDone(); refresh();
  }
  return (
    <div className="hx-act">
      <div className="hx-actt">
        <b>{request ? 'בקשת חברות עם הערה' : accepted ? 'הודעה אחרי אישור חברות' : job ? 'הודעה עם קורות חיים' : 'הודעת היכרות, בלי משרה'}</b>
        {job && !accepted && <span>על המשרה: {job.title}</span>}
      </div>
      {pickable && (
        <div className="hx-acts">
          <button className={`hx-b${curStyle === 'direct' ? ' main' : ''}`} title="הגשתי דרך האתר ואני מצרף קורות חיים אישית. מתאים למגייסת או HR, וגם להערה בבקשת חברות" onClick={() => pick('direct')}>נוסח: הגשתי דרך האתר</button>
          <button className={`hx-b${curStyle === 'standard' ? ' main' : ''}`} title="הנוסח הרגיל: מצרף קורות חיים ומבקש להעביר פנימית, או להסתכל אם זה מגייס" onClick={() => pick('standard')}>נוסח: רגיל</button>
          {acceptedRecent && <button className={`hx-b${accepted ? ' main' : ''}`} title="תודה על אישור החברות, הצגה קצרה ובקשה לשמור אותך בראש. בלי להזכיר את המשרה" onClick={() => { setAccepted(true); setText(inviteMessage({ contactName: c.name, title: c.title })); }}>נוסח: אחרי אישור חברות</button>}
        </div>
      )}
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={request ? 4 : 9} dir="ltr" />
      {request && <small className="mut">{text.length} תווים מתוך 200 (מגבלת לינקדאין)</small>}
      {!request && file && <small className="mut">לצרף את הקובץ: <b>{file}</b></small>}
      <div className="hx-acts">
        <button className="hx-b" title="סוגר את הנוסח בלי לשמור שום דבר" onClick={onDone}>סגור</button>
        <button className="hx-b" title="מעתיק את הנוסח ללוח. אחרי ההדבקה בלינקדאין צרף את הקובץ" onClick={copy}>{copied ? 'הועתק' : 'העתק'}</button>
        {c.profile && <a className="hx-b" title="פותח את הפרופיל בלינקדאין בלשונית חדשה" href={c.profile} target="_blank" rel="noreferrer">פתח בלינקדאין</a>}
        {!request && job?.applied && job.appId && !job.closed && <button className="hx-b" disabled={busy} title="המשרה עצמה נסגרה, בלי קשר אליך. היא מסומנת סגורה, וההודעה כאן עוברת לנוסח היכרות בלי משרה" onClick={closeJob}>המשרה נסגרה</button>}
        <button className="hx-b main" disabled={busy} title={request ? 'סמן שבקשת החברות נשלחה' : 'סמן שההודעה נשלחה. השלב מתקדם והשורה עוברת להמתנה'} onClick={() => mark('sent')}>{request ? 'ביקשתי' : 'שלחתי'}</button>
        <button className="hx-b" disabled={busy} title="החלטת לא לפנות לאיש הזה. אפשר להחזיר מהשורה" onClick={() => mark('skip')}>לא לפנות</button>
      </div>
      <small className="mut">אחרי "{request ? 'ביקשתי' : 'שלחתי'}" השלב מתקדם והשורה עוברת ל"מחכה לתשובה". הנוסח הוא טיוטה: ערוך לפני העתקה.</small>
    </div>
  );
}

/**
 * "לפי משרה": כל המשרות הפתוחות מהחדשה לישנה (תאריך פרסום), ומתחת לכל אחת הלקוחות בחברה.
 * אין כאן מצב משלו. כל כפתור כותב לאותה משרה ולאותו לקוח כמו במסך "לפי לקוח",
 * והרענון טוען את שניהם מחדש מאותם נתונים.
 */
// פולו אפ למשרה שהוגשה (29.11.2026, שאול): אחרי שבוע, הודעה מוכנה באנגלית למי שבחברה. הכפתור פותח נוסח, "העתק" רק מעתיק, "שלחתי" רק רושם.
function followText(first: string, j: import('@/lib/clients').ClientJob, others: import('@/lib/clients').ClientJob[] = []): string {
  const d = j.appliedAt ? new Date(j.appliedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jerusalem' }) : '';
  return `Hi ${first}, I applied for the ${j.title} position${j.url ? ` (${j.url})` : ''}${d ? ` on ${d}` : ''}.${others.length ? ` I also saw ${others.length === 1 ? 'another open role' : 'other open roles'} at your company that fit${others.length === 1 ? 's' : ''} my background: ${others.map((o) => `${o.title}${o.url ? ` (${o.url})` : ''}`).join(', ')}.` : ''} I would appreciate it if you could let me know the status.`;
}
function followDue(j: import('@/lib/clients').ClientJob): { due: boolean; days: number | null } {
  if (!j.applied || j.closed || !j.appId || !j.appliedAt) return { due: false, days: null };
  const last = j.followupAt ?? j.appliedAt;
  const days = Math.round((Date.now() - new Date(last).getTime()) / 864e5); // עיגול, כמו "הוגשה לפני N ימים" שעל הכרטיס
  return { due: days >= 7, days };
}
function FollowUp({ j, who }: { j: import('@/lib/clients').ClientJob; who?: Client }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const refresh = useContext(Refresh);
  const first = (who?.name || '').trim().split(/\s+/)[0] || 'there';
  const text = followText(first, j, (who?.jobs ?? []).filter((x) => x.id !== j.id && !x.applied && !x.closed && !!x.url && x.priorApplied === null).slice(0, 3));
  const { due, days } = followDue(j);
  if (!j.appId || j.closed || !j.appliedAt) return null;
  // 29.11.2026, שאול: "פעיל רק אחרי שבוע מתאריך ההגשה". הכפתור תמיד בשורה, ועד אז מושבת.
  if (!due && !j.followupAt) {
    const left = Math.max(1, 7 - (days ?? 0));
    return <button className="hx-b" disabled title={`פולו אפ יופעל אחרי שבוע מההגשה, בעוד ${left} ${left === 1 ? 'יום' : 'ימים'}`}>פולו אפ</button>;
  }
  return (<>
    {due
      ? <button className="hx-b" title={`עברו ${days} ימים ${j.followupAt ? 'מהפולו אפ האחרון' : 'מההגשה'}. פותח הודעה מוכנה באנגלית${who?.name ? ' אל ' + who.name : ''}`} onClick={() => setOpen(!open)}>{j.followupAt ? 'פולו אפ נוסף' : 'פולו אפ'}</button>
      : <button className="hx-b" disabled title={`נשלח פולו אפ לפני ${days} ימים. הכפתור יופעל שוב אחרי שבוע`}>פולו אפ נשלח</button>}
    {open && due && (
      <div className="hx-act" style={{ flexBasis: '100%' }}>
        <div className="hx-actt"><b>פולו אפ{who?.name ? ` אל ${who.name}` : ''}</b><span>באנגלית. העתק ושלח בלינקדאין, ואז שלחתי</span></div>
        <textarea readOnly dir="ltr" rows={4} value={text} />
        <div className="hx-acts">
          <button className="hx-b" title="מעתיק את ההודעה בלבד" onClick={() => { navigator.clipboard?.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }).catch(() => alert('ההעתקה נכשלה. סמן והעתק ידנית.')); }}>{copied ? 'הועתק' : 'העתק'}</button>
          <button className="hx-b main" disabled={busy} title="רושם שנשלח פולו אפ. הכפתור יחזור אחרי שבוע" onClick={async () => {
            setBusy(true);
            const r = await fetch('/api/applications/followup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: j.appId }) }).catch(() => null);
            setBusy(false);
            if (!r || !r.ok) { alert('לא נשמר. נסה שוב.'); return; }
            setOpen(false); refresh();
          }}>שלחתי</button>
        </div>
      </div>
    )}
  </>);
}

// 29.11.2026, שאול חיפש Enercon ומצא אפס: מקלדת עברית בטלפון מוסיפה לטקסט לועזי סימני כיוון בלתי נראים (RLM/LRM), והמילה לא הייתה שווה לעצמה. עכשיו הם מוסרים לפני ההשוואה.
// חיפוש חופשי (29.11.2026, שאול: "החיפוש לפי מילות חיפוש לא מוצא כלום"). עד היום הביטוי כולו נחפש כרצף אחד, ולכן שתי מילים בסדר אחר או עם מילה באמצע לא נמצאו. עכשיו כל מילה בנפרד, והכול חייב להופיע.
const hay = (t: string) => t.toLowerCase().replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/["'׳״.,()/\\-]+/g, ' ').replace(/\s+/g, ' ');
function matchQ(text: string, q: string): boolean {
  const toks = hay(q).split(' ').filter(Boolean);
  if (!toks.length) return true;
  const h = hay(text);
  return toks.every((t) => h.includes(t));
}

function JobsFeed({ feed, clients, q, filterNote, shown, setShown, friendsOf, page }: {
  page: 'clients' | 'with' | 'without';
  feed: FeedItem[]; clients: Client[]; q: string; filterNote: string; shown: number; setShown: (n: number) => void; friendsOf: (c: Client) => Client[];
}) {
  const [act, setAct] = useState<string | null>(null);
  const byId = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const s = q.trim().toLowerCase();
  const rows = feed.filter((f) => !s || matchQ(`${f.job.title} ${f.company} ${f.job.location ?? ''} ${f.clientIds.map((id) => { const c = byId.get(id); return `${c?.name ?? ''} ${c?.title ?? ''}`; }).join(' ')}`, q));
  const ds = rows.map((f) => f.job.posted ?? f.job.seenAt ?? '').filter(Boolean).sort();
  return (
    <div className="hx-card hx-table">
      <div className="hx-cnt">מציג <b>{Math.min(shown, rows.length)}</b> מתוך <b>{rows.length}</b> משרות · {rows.filter((f) => !f.job.applied).length} לטיפול, {rows.filter((f) => f.job.applied).length} בתהליך</div>
      <div className="hx-note">
        מסודר מהחדש לישן לפי תאריך הפרסום, ובתוך אותו יום לפי מועד הכניסה למערכת. משרות פתוחות מ-30 הימים האחרונים. משרה שהוגשה אליה ב-30 הימים האחרונים ועוד פעילה נשארת, מוחשכת ועם השלב שלה.
        {ds.length ? ` מהחדשה (${jobAge(ds[ds.length - 1].slice(0, 10), null)?.label}) עד הישנה (${jobAge(ds[0].slice(0, 10), null)?.label}).` : ''}
        {' '}{rows.filter((f) => f.job.priorSame).length} מסומנות "אותה משרה, פורסמה מחדש" (אותה חברה ואותו מספר דרישה), ועוד {rows.filter((f) => f.job.priorApplied !== null && !f.job.priorSame).length} "כנראה אותה משרה" (אותה חברה ואותה כותרת, בלי מספר דרישה זהה). אין כאן מצב משלו: כל פעולה נרשמת על אותה משרה ועל אותו לקוח כמו במסך "לפי לקוח", והמסך ההוא מתעדכן איתה.
        {filterNote || s ? ` סינון פעיל:${filterNote}${s ? ` חיפוש "${q.trim()}".` : ''}` : ' אין סינון פעיל.'}
      </div>
      {rows.slice(0, shown).map((f) => {
        const j = f.job;
        const age = jobAge(j.posted, j.seenAt);
        const entered = enteredLabel(j.seenAt);
        const cs = f.clientIds.map((id) => byId.get(id)).filter(Boolean) as Client[];
        return (
          <div key={j.dk} className={"hx-rowwrap" + (j.priorApplied !== null ? " hx-prior" : "") + (page !== 'clients' ? (j.applied ? " hx-sub" : " hx-nsub") : j.applied ? " hx-proc" : "")}>
            <div className="hx-job">
              <div className="hx-jt"><b>{j.title}</b><span><CompanyLink name={f.company} site={f.website} />{age ? ` · ${age.label}` : ''}{j.location ? ` · ${j.location}` : ''}</span>
                {!j.applied && f.company !== 'ללא שם חברה' && <BlacklistButton company={f.company} />}
                {j.applied && <em className="hx-tag gray" title="הוגשה אליה, והיא עדיין בתהליך. אין מה לעשות איתה כאן">הוגשה · {STAGES[j.stage - 1]}{j.appliedDays !== null ? ` · לפני ${j.appliedDays} ימים` : ''}</em>}
                {j.applied && j.alsoDirect && <em className="hx-tag gray" title="הוגשה גם ישירות באתר וגם דרך מכר או HR">גם ישירות</em>}
                {j.applied && cs.filter((c) => c.contactedAt && c.lastJobDk === j.dk).map((c) => <em key={c.id} className="hx-tag done" title="הגשת דרך האיש הזה, וסימנת שפנית אליו על המשרה הזאת">הוגשה דרך {c.name}</em>)}
                {entered && <em className={'hx-tag' + (entered.fresh ? '' : ' gray')} title="מתי הסריקה הכניסה את המשרה לחדר המצב. זה לא תאריך הפרסום.">{entered.text}</em>}
                {j.priorApplied !== null && <em className="hx-tag" title={j.priorSame ? "אותה חברה ואותו מספר דרישה בכותרת. החברה פרסמה את אותה משרה מחדש בלינקדאין במזהה חדש. הסימון לקריאה בלבד." : "הגשת כבר לחברה הזאת באותה כותרת בדיוק. כנראה אותה מודעה מלוח אחר. הסימון לקריאה בלבד."}>{j.priorSame ? 'אותה משרה, פורסמה מחדש. הגשת' : 'כנראה אותה משרה. הגשת'}{j.priorApplied ? ` ב-${new Date(j.priorApplied).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' })}` : ''}</em>}
                {j.priorDismissed && <em className="hx-tag gray" title="ויתרת (לא מגיש) על משרה באותה חברה ובאותה כותרת, כנראה אותה מודעה מלוח אחר. הסימון לקריאה בלבד.">ויתרת על אותה משרה</em>}
                {j.viaRequest && <em className="hx-tag" title="משרה פתוחה בחברה של מגייסת שביקשת ממנה חברות. נמצאה אוטומטית בלוח הקריירה של החברה או בלינקדאין.">נמצאה על ידי בקשת חברות</em>}
              </div>
              <div className="hx-acts">
                {j.url && <a className="hx-b" title="פותח את המודעה בלשונית חדשה" href={j.url} target="_blank" rel="noreferrer">פתח משרה</a>}
                <StepButtons j={j} friends={cs[0] ? friendsOf(cs[0]) : []} />
                {j.applied && <FollowUp j={j} who={cs.find((c) => c.status === 'friend') ?? cs[0]} />}
                {!cs.some((c) => c.status === 'friend') && !j.closed && <GenericLetter j={j} company={f.company} />}
              </div>
            </div>
            {j.posterName && !cs.some((c) => c.name && c.name.toLowerCase() === j.posterName!.toLowerCase()) && (
              <div className="hx-jc">
                <b>{j.posterName}</b>
                <span className="mut">מפרסמת המודעה בלינקדאין</span>
                <span className="hx-pill">לא חברה</span>
                {j.posterUrl && <a className="hx-b" title="פותח את הפרופיל של מי שפרסמה את המודעה, בלשונית חדשה" href={j.posterUrl} target="_blank" rel="noreferrer">פתח פרופיל</a>}
                <PosterInMail j={j} />
              </div>
            )}
            {cs.length === 0 && <div className="hx-jc mut">אין בחברה הזאת אף לקוח (מגייס, HR או מנהל פיתוח). {f.company !== 'ללא שם חברה' && <a className="hx-b" title="חיפוש אנשים בחברה בלינקדאין, בלשונית חדשה" href={peopleAtCompanyHref(f.company, j.title) ?? undefined} target="_blank" rel="noreferrer">חפש מגייסים</a>}</div>}
            {cs.map((c) => (
              <div key={c.id} className="hx-jc">
                <b className={j.applied && c.contactedAt && c.lastJobDk === j.dk ? 'hx-via' : undefined}>{c.name || '(ללא שם)'}</b>
                <span className="mut">{c.title ?? ''}</span>
                <span className={'hx-pill ' + c.status}>{SL[c.status]}</span>
                {j.applied && c.contactedAt && c.lastJobDk === j.dk && <span className="hx-pill done" title="הוגשה דרכו, ופנית אליו על המשרה הזאת">הוגש דרכו</span>}
                {j.applied ? <span className="mut">{c.next ?? '—'}</span>
                  : c.next && /^(לשלוח|פנה ישירות)/.test(c.next)
                  ? <button className="hx-nbtn" title="פותח נוסח מוכן על המשרה הזאת, ושלחתי או לא לפנות" onClick={() => setAct(act === c.id + j.dk ? null : c.id + j.dk)}>{c.next}</button>
                  : <span className="mut">{c.next ?? '—'}</span>}
                {c.kind !== 'prior' && (j.applied || !(c.next && /^(לשלוח|פנה ישירות)/.test(c.next))) && (
                  <button className="hx-nbtn" title={c.status === 'friend' ? 'פותח נוסח הודעה מוכן ושם קובץ קורות החיים למשרה הזאת' : c.status === 'requested' ? 'כבר נשלחה לה בקשת חברות והיא עוד לא אושרה. פותח נוסח לפנייה נוספת, בדרך אחרת' : 'פותח נוסח בקשת חברות למשרה הזאת'} onClick={() => setAct(act === c.id + j.dk ? null : c.id + j.dk)}>{c.status === 'friend' ? 'הכן הודעה' : c.status === 'requested' ? 'פנייה נוספת' : 'הכן בקשת חברות'}</button>
                )}
                {act === c.id + j.dk && <ActionPanel c={c} forJob={j} onDone={() => setAct(null)} />}
              </div>
            ))}
          </div>
        );
      })}
      {rows.length === 0 && <div className="hx-empty">אין משרות שמתאימות לחיפוש.</div>}
      {rows.length > shown && <button className="hx-more" title="טוען עוד 60 משרות" onClick={() => setShown(shown + 60)}>הצג עוד</button>}
    </div>
  );
}

export default function ClientsTable(rawProps: { lazyRest?: boolean; clients: Client[]; packed?: import('@/lib/clients').PackedClient[]; pool?: ClientJob[]; feed: FeedItem[]; page?: 'clients' | 'with' | 'without'; initial?: { waiting?: boolean; replied?: boolean; accepted?: boolean; group?: Group } }) {
  const router = useRouter();
  // שאר הלקוחות (מעבר ל-150 הראשונים) נטענים ברקע, אחרי שהמסך כבר מוצג ואחרי כל רענון. הראשונים תמיד טריים מהשרת.
  const [rest, setRest] = useState<{ packed: import('@/lib/clients').PackedClient[]; pool: ClientJob[] } | null>(null);
  useEffect(() => {
    if (!rawProps.lazyRest) return;
    let dead = false;
    const run = () => fetch('/api/clients-rest', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (!dead && d?.packed) setRest(d); }).catch(() => {});
    const ric = (window as any).requestIdleCallback as ((f: () => void) => number) | undefined;
    if (ric) ric(run); else setTimeout(run, 300);
    return () => { dead = true; };
  }, [rawProps.lazyRest, rawProps.packed]);
  const unpacked = useMemo(() => {
    const head = rawProps.packed ? unpackClients(rawProps.packed, rawProps.pool ?? []) : rawProps.clients;
    if (!rawProps.lazyRest || !rest) return head;
    const have = new Set(head.map((c) => c.id));
    return [...head, ...unpackClients(rest.packed.filter((c) => !have.has(c.id)), rest.pool)];
  }, [rawProps.packed, rawProps.pool, rawProps.clients, rawProps.lazyRest, rest]);
  const props = { ...rawProps, clients: unpacked };
  const [pending, start] = useTransition();
  // 27.11.2026, שאול: "מעבר בין טאב לטאב בסימון משאיר את אותם פרטים". הרענון מהשרת לוקח כחמש שניות,
  // ובינתיים הטאב השני הראה את המצב הישן. הסימון נכתב מיד על אותם אובייקטים ששני התצוגות חולקות.
  const [ver, setVer] = useState(0);
  const undo = useRef(new Map<string, () => void>());
  const [last, setLast] = useState<{ jobId: string; kind: 'applied' | 'dismissed'; label: string } | null>(null);
  const lastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const local = (jobId: string, on: boolean, kind: 'applied' | 'dismissed' = 'applied', label = '') => {
    if (on) {
      const back: (() => void)[] = [];
      const mark = (j: import('@/lib/clients').ClientJob, c?: Client) => {
        const pa = j.applied, pj = j.stage, pc = c?.stage, pcl = j.closed, pr = j.closeReason;
        if (kind === 'applied') { j.applied = true; if (j.stage < 4) j.stage = 4; if (c && c.stage < 4) c.stage = 4; }
        else { j.closed = true; j.closeReason = 'לא מגיש'; }
        back.push(() => { j.applied = pa; j.stage = pj; j.closed = pcl; j.closeReason = pr; if (c && pc !== undefined) c.stage = pc; });
      };
      for (const c of props.clients) for (const j of c.jobs) if (j.id === jobId) mark(j, c);
      for (const f of props.feed) if (f.job.id === jobId) mark(f.job);
      undo.current.set(jobId, () => back.forEach((b) => b()));
      setLast({ jobId, kind, label });
      if (lastTimer.current) clearTimeout(lastTimer.current);
      lastTimer.current = setTimeout(() => setLast(null), 15000);
    } else { undo.current.get(jobId)?.(); undo.current.delete(jobId); setLast(null); }
    setVer((v) => v + 1);
    // המספר בתפריט לא נשאר ישן אחרי סימון (29.11.2026, שאול: "העדכון לא קורה מיידית").
    setTimeout(() => window.dispatchEvent(new Event('nav-counts-refresh')), 1500);
  };
  async function undoLast() {
    if (!last) return;
    const cur = last;
    local(cur.jobId, false);
    await Promise.allSettled([...inflight]);
    const r = await fetch(cur.kind === 'applied' ? '/api/applications/undo' : '/api/jobs/dismiss', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(cur.kind === 'applied' ? { id: cur.jobId } : { id: cur.jobId, undo: true }),
    }).catch(() => null);
    if (!r || !r.ok) { alert('הביטול לא נשמר. נסה שוב.'); start(() => router.refresh()); return; }
    start(() => router.refresh());
  }
  // 7.12.2026: כמה זמן לקח הרענון עצמו, כדי לדעת אם האיטיות בשרת, ברשת או בציור המסך. מוצג מתחת להודעה.
  const t0r = useRef(0);
  const [lastMs, setLastMs] = useState<number | null>(null);
  // המדידה מסתיימת כשהנתונים החדשים מהשרת מגיעים (props חדשים), לא כש-pending משתנה: router.refresh לא ממתין, ו-pending יכול לא להשתנות בכלל.
  const [rscInfo, setRscInfo] = useState('');
  useEffect(() => {
    if (!t0r.current) return;
    setLastMs(Date.now() - t0r.current); t0r.current = 0;
    try {
      const e = (performance.getEntriesByType('resource') as PerformanceResourceTiming[]).filter((x) => x.name.includes('_rsc=')).slice(-1)[0];
      if (e) setRscInfo(` · wait ${Math.round(e.responseStart - e.requestStart)}ms · download ${Math.round(e.responseEnd - e.responseStart)}ms · ${Math.round((e.encodedBodySize || 0) / 1024)}KB gz / ${Math.round((e.decodedBodySize || 0) / 1024)}KB`);
    } catch {}
  }, [rawProps.feed, rawProps.packed, rawProps.clients]);
  const refresh = () => { t0r.current = Date.now(); start(() => router.refresh()); window.dispatchEvent(new Event('nav-counts-refresh')); };
  const clients = useMemo(() => props.clients.slice(), [props.clients, ver]);
  const feed = useMemo(() => props.feed.filter((f) => !f.job.closed), [props.feed, ver]);
  return (
    <Refresh.Provider value={refresh}><Local.Provider value={local}>
      {pending && <div className="hx-toast">נשמר. מרענן את הרשימה…</div>}
      {rawProps.lazyRest && !rest && <div className="mut" style={{ fontSize: 12 }}>טוען את שאר הלקוחות ברקע. המספרים והחיפוש יושלמו עוד רגע.</div>}
      {lastMs !== null && <div dir="ltr" style={{ position: 'fixed', bottom: 10, left: '50%', transform: 'translateX(-50%)', zIndex: 60, background: '#0B1D33', color: '#fff', padding: '6px 12px', borderRadius: 6, fontSize: 12 }}>save {(lastSaveMs / 1000).toFixed(1)}s · refresh {(lastMs / 1000).toFixed(1)}s{rscInfo}</div>}
      {last && !pending && (
        <div className="hx-toast hx-undo">
          {last.kind === 'applied' ? 'סומנה כהוגשה' : 'סומנה כלא רלוונטית'}{last.label ? `: ${last.label}` : ''}.{' '}
          <button className="hx-b" title="מחזיר את המשרה בדיוק כמו שהייתה" onClick={undoLast}>בטל</button>
        </div>
      )}
      <Inner {...props} clients={clients} feed={feed} />
    </Local.Provider></Refresh.Provider>
  );
}

function Inner({ clients, feed, page = 'clients', initial }: { clients: Client[]; feed: FeedItem[]; page?: 'clients' | 'with' | 'without'; initial?: { waiting?: boolean; replied?: boolean; accepted?: boolean; group?: Group } }) {
  const [group, setGroup] = useState<Group | 'all'>(initial?.group ?? 'all');
  const [status, setStatus] = useState<'all' | keyof typeof SL>('all');
  const [withJob, setWithJob] = useState(false);
  const [onlyReplied, setOnlyReplied] = useState(!!initial?.replied);
  const [onlyWaiting, setOnlyWaiting] = useState(!!initial?.waiting);
  const [onlyAccepted, setOnlyAccepted] = useState(!!initial?.accepted);
  const [onlyApplied, setOnlyApplied] = useState(false);
  const [q, setQ] = useState('');
  // 27.11.2026, שאול: "פילטר ופילטר משני, הכל צריך להתעדכן". בתצוגת משרות הבוררים מסננים את המשרות לפי הלקוחות בחברה שלהן.
  const [jobGroup, setJobGroup] = useState<'all' | Group | 'none'>('all');
  const [view, setView] = useState<{ id: string; tab: 'jobs' | 'edit' } | null>(null);
  const toggle = (id: string, tab: 'jobs' | 'edit') => setView(view?.id === id && view.tab === tab ? null : { id, tab });
  const [act, setAct] = useState<string | null>(null);
  const [shown, setShown] = useState(40);
  const [newOnly, setNewOnly] = useState(page === 'with' || page === 'without');
  const [jstatus, setJstatus] = useState<'all' | keyof typeof SL | 'noclient'>('all');
  const [modeState, setModeRaw] = useState<'clients' | 'jobs'>('clients');
  // בשני הטאבים החדשים (עם חברים, ללא חברים) המסך הוא תמיד רשימת משרות. במסך הלקוחות הוא תמיד רשימת לקוחות.
  const mode: 'clients' | 'jobs' = page === 'clients' ? 'clients' : 'jobs';
  const [proc, setProc] = useState<'all' | 'open' | 'process'>('all');
  // הרענון אחרי שמירה טוען את המסך מחדש, והתצוגה חזרה ל"לפי לקוח" באמצע עבודה. זוכרים בלשונית.
    const setMode = (m: 'clients' | 'jobs') => { setModeRaw(m); try { sessionStorage.setItem('crm-mode', m); } catch {} };

  /** מי שמכירים בחברה של הלקוח: מגייסים ו-HR קודם, כי דרכם מגישים. */
  const friendsOf = (c: Client) => (!c.companyKey ? [] : clients.filter((x) => x.kind === 'contact' && x.companyKey === c.companyKey)
    .sort((a, b) => ['recruiter', 'dev', 'other'].indexOf(a.group) - ['recruiter', 'dev', 'other'].indexOf(b.group) || a.name.localeCompare(b.name)));

  const inGroup = useMemo(() => clients.filter((c) => group === 'all' || c.group === group), [clients, group]);
  // תנאי אחד לרשימה ולכל מספר על כל צ'יפ: המספר הוא מה שיוצג אם לוחצים עליו, עם כל שאר הסינונים הפעילים.
  const passes = (c: Client, o: { status?: 'all' | keyof typeof SL; withJob?: boolean; onlyReplied?: boolean } = {}) => {
    const st = o.status ?? status, wj = o.withJob ?? withJob, rp = o.onlyReplied ?? onlyReplied, s = q.trim().toLowerCase();
    return (st === 'all' || c.status === st)
      && (!wj || hasOpen(c))
      && (!rp || !!c.repliedAt)
      && (!onlyWaiting || isWaiting(c))
      && (!onlyAccepted || isAcceptedWaiting(c))
      && (!onlyApplied || (c.stage >= 4 && c.stage < 7))
      && (!s || matchQ(`${c.name} ${c.company ?? ''} ${c.title ?? ''} ${c.jobs.map((j) => `${j.title} ${j.location ?? ''}`).join(' ')}`, q));
  };
  const rows = useMemo(() => {
    return inGroup
      .filter((c) => passes(c))
      // מי שענה נשאר גבוה גם אחרי שטופל: ראשון מי שמחכה לך, אחריו הענייה האחרונה.
      .sort((a, b) => Number(b.urgent) - Number(a.urgent) || b.activityAt.localeCompare(a.activityAt) || a.name.localeCompare(b.name));
  }, [inGroup, status, withJob, onlyReplied, onlyWaiting, onlyApplied, q]);

  // אריח מציג בדיוק את המספר שעליו: לחיצה מנקה כל סינון אחר ומדליקה רק אותו. לחיצה נוספת מבטלת.
  const tile = (k: 'job' | 'wait' | 'applied') => {
    const cur = k === 'job' ? withJob : k === 'wait' ? onlyWaiting : onlyApplied;
    setStatus('all'); setOnlyReplied(false); setOnlyAccepted(false); setQ(''); setGroup('all');
    setWithJob(!cur && k === 'job'); setOnlyWaiting(!cur && k === 'wait'); setOnlyApplied(!cur && k === 'applied'); go(); setShown(40);
  };
  // 27.11.2026: בטלפון הרשימה יושבת מתחת למסך. לחיצה על אריח או סינון שלא מגלגלת אליה נראית כמו כפתור שלא עושה כלום.
  const listRef = useRef<HTMLDivElement>(null);
  const [jumpN, setJumpN] = useState(0);
  const go = () => setJumpN((n) => n + 1);
  useEffect(() => {
    if (jumpN === 0) return;
    listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [jumpN]);
  const clientById = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  // כל משרה שייכת בדיוק לסוג אחד ולסטטוס אחד, כדי שהפילוח יסתכם לסך הכל:
  // סוג לפי הקודם שיש בחברה (מגייס, אחריו מנהל פיתוח, אחריו אחר), סטטוס לפי הקרוב ביותר לחבר.
  const jfit = (f: FeedItem, g: 'all' | Group | 'none', st: 'all' | keyof typeof SL | 'noclient') => {
    const cs = f.clientIds.map((id) => clientById.get(id)).filter(Boolean) as Client[];
    const grp: Group | 'none' = cs.some((c) => c.group === 'recruiter') ? 'recruiter' : cs.some((c) => c.group === 'dev') ? 'dev' : cs.some((c) => c.group === 'other') ? 'other' : 'none';
    const stt: keyof typeof SL | 'noclient' = cs.length === 0 ? 'noclient' : cs.some((c) => c.status === 'friend') ? 'friend' : cs.some((c) => c.status === 'requested') ? 'requested' : 'none';
    return (g === 'all' || grp === g) && (st === 'all' || stt === st);
  };
  // "חבר" הוא לפחות איש אחד בחברה שהוא חבר בלינקדאין (28.11.2026, שאול: "חבר 1 ומעלה").
  const hasFriend = (f: FeedItem) => f.clientIds.some((id) => clientById.get(id)?.status === 'friend');
  const pageFeed0 = useMemo(() => page === 'with' ? feed.filter(hasFriend) : page === 'without' ? feed.filter((f) => !hasFriend(f)) : feed, [feed, page, clientById]);
  // החיפוש נכנס גם למספרים על הצ'יפים, כדי שהמספר יהיה מה שיוצג (קודם הם הראו 84 והרשימה 0).
  const pageFeed = useMemo(() => !q.trim() ? pageFeed0 : pageFeed0.filter((f) => matchQ(`${f.job.title} ${f.company} ${f.job.location ?? ''} ${f.clientIds.map((id) => { const c = clientById.get(id); return `${c?.name ?? ''} ${c?.title ?? ''}`; }).join(' ')}`, q)), [pageFeed0, q, clientById]);
  const pfit = (f: FeedItem, p: 'all' | 'open' | 'process') => p === 'all' || (p === 'open' ? !f.job.applied : f.job.applied);
  const isNew = (f: FeedItem) => !!f.job.seenAt && Date.now() - Date.parse(f.job.seenAt) < 3 * 864e5;
  const newCount = feed.filter((f) => isNew(f) && !f.job.applied).length;
  const jfeed = useMemo(() => (() => {
    const all = pageFeed.filter((f) => (!newOnly || isNew(f)) && pfit(f, proc) && jfit(f, jobGroup, jstatus));
    // 29.11.2026, שאול: קודם מה שלא הוגש, מהחדש לישן. מתחת, מה שהוגש, מהחדש לישן לפי מועד ההגשה. בסינון "הוגשו" קודם מי שמוכן לפולו אפ.
    const isSub = (f: FeedItem) => f.job.applied || f.job.priorApplied !== null || f.job.priorDismissed;
    return [...all.filter((f) => !isSub(f)), ...all.filter(isSub).sort((a, b) => (proc === 'process' ? Number(followDue(b.job).due) - Number(followDue(a.job).due) : 0) || (a.job.appliedDays ?? 999) - (b.job.appliedDays ?? 999))];
  })(), [pageFeed, jobGroup, jstatus, clientById, newOnly, proc]);
  const base = (newOnly ? pageFeed.filter(isNew) : pageFeed);
  const jgCount = (g: 'all' | Group | 'none') => base.filter((f) => pfit(f, proc) && jfit(f, g, jstatus)).length;
  const jsCount = (st: 'all' | keyof typeof SL | 'noclient') => base.filter((f) => pfit(f, proc) && jfit(f, jobGroup, st)).length;
  const procCount = (p: 'all' | 'open' | 'process') => base.filter((f) => pfit(f, p) && jfit(f, jobGroup, jstatus)).length;
  const cnt = (k: 'none' | 'requested' | 'friend') => inGroup.filter((c) => passes(c, { status: k })).length;
  const groupCount = (g: Group | 'all') => clients.filter((c) => (g === 'all' || c.group === g) && passes(c)).length;
  const total = cnt('none') + cnt('requested') + cnt('friend') || 1;
  const waiting = clients.filter(isWaiting).length;

  // 28.11.2026, שאול: "בלוק עם כל הדברים שמייצגים את המספר, והם לא נעלמים עד שאני מסיים". אותו תנאי בדיוק כמו המספר על הטאב (api/nav-counts).
  const isNow = (c: Client) => c.urgent || (!!c.acceptedAt && !!c.next?.startsWith('לשלוח'));
  const nowList = useMemo(() => clients.filter(isNow).sort((a, b) => Number(b.urgent) - Number(a.urgent) || b.activityAt.localeCompare(a.activityAt)), [clients]);
  // איפה נפתח הפאנל: בבלוק "מחכה לך עכשיו" או ברשימה. לפני כן הוא נפתח רק בבלוק, ולחיצה בשורה ברשימה לא הראתה כלום (29.11.2026).
  const [host, setHost] = useState(false);
  const renderRow = (c: Client, inBlock: boolean) => (
          <div key={(inBlock ? 'n:' : '') + c.id} data-act={c.activityAt} data-urgent={c.urgent ? 1 : 0} className={'hx-rowwrap' + (c.urgent ? ' urgent' : '')}>
            <div className="hx-row">
              <div className="hx-who">
                <b>{c.name || '(ללא שם)'}</b>
                {inBlock && <em className="hx-tag red" title={c.urgent ? 'ענה לך ומחכה למענה' : 'אישר את בקשת החברות שלך וממתין למכתב עם קורות חיים'}>{c.urgent ? 'ענה לך' : 'אישר חברות'}</em>}
                <span><CompanyLink name={c.company} site={c.website} />{c.company && c.title ? ' · ' : ''}{c.title}</span>
                {c.kind === 'prior' && <em className="hx-tag gray" title="קיבל בקשה או הודעה בגל מאי ולא אישר. לא מציעים פנייה נוספת">נשלחה במאי, לא אושרה</em>}
                {c.silentCount >= SILENT_LIMIT && <em className="hx-tag" title="הגשות לחברה הזאת שלא נענו. מעל 3 מומלץ לפנות ישירות">{c.silentCount} הגשות בלי מענה</em>}
              </div>
              <div><span className={'hx-pill ' + c.status} title={c.status === 'friend' ? 'חבר בלינקדאין' : c.status === 'requested' ? 'נשלחה בקשת חברות וממתינים לאישור' : 'עוד לא חבר ולא נשלחה בקשה'}>{SL[c.status]}</span></div>
              <div className="hx-jobs">
                {c.jobs.length
                  ? <button className="hx-jlink" title="פתח את המשרות של הלקוח" onClick={() => (setHost(inBlock), toggle(c.id, 'jobs'))}><b>{c.jobs.length}</b> <span>{c.jobs[0].title}</span></button>
                  : <span className="mut">אין משרה</span>}
              </div>
              <div className="hx-stage">
                <Bar stage={c.stage} />
                <small>{c.stage ? STAGES[c.stage - 1] : 'ממתין למשרה'}</small>
              </div>
              <div className={'hx-next' + (c.urgent || c.next?.startsWith('פנה ישירות') ? ' red' : '')}>
                {c.next && /^(לשלוח|פנה ישירות)/.test(c.next) && (c.jobs.length > 0 || c.kind === 'contact')
                  ? <button className="hx-nbtn" title={c.next?.startsWith('פנה ישירות') ? `הוגשו ${SILENT_LIMIT} הגשות ויותר בלי מענה. פנה ישירות למגייס במקום להגיש עוד` : 'פותח נוסח מוכן ושם הקובץ לצירוף, ושלחתי או לא לפנות'} onClick={() => { setHost(inBlock); setAct(act === c.id ? null : c.id); }}>{c.next}</button>
                  : c.urgent ? <button className="hx-nbtn" title="פותח את מה שהוא כתב לך ותשובה מוצעת" onClick={() => (setHost(inBlock), toggle(c.id, 'jobs'))}>{c.next}</button>
                  : c.skipped && c.kind === 'contact' ? <Unskip c={c} />
                  : c.snoozed && c.kind === 'contact' ? <Snooze c={c} undo />
                  : (c.next ?? '—')}
              </div>
              <div className="hx-gos">
                {c.kind === 'contact' && !c.urgent && !!c.next && !c.next.startsWith('מחכה') && <Snooze c={c} />}
                <button className={'hx-go' + (view?.id === c.id && view.tab === 'jobs' ? ' on' : '')} title="פותח את המשרות, התגובה והפעולות של הלקוח" onClick={() => (setHost(inBlock), toggle(c.id, 'jobs'))}>פעולות</button>
                <button className={'hx-go' + (view?.id === c.id && view.tab === 'edit' ? ' on' : '')} title="עריכת שם, תפקיד, חברה, טלפון, מייל והערה" onClick={() => (setHost(inBlock), toggle(c.id, 'edit'))}>עדכן פרטים</button>
              </div>
            </div>
            {act === c.id && inBlock === host && <ActionPanel c={c} onDone={() => setAct(null)} />}
            {view?.id === c.id && inBlock === host && view.tab === 'edit' && (
              <div className="hx-detail"><Editor key={c.id} c={c} /></div>
            )}
            {view?.id === c.id && inBlock === host && view.tab === 'jobs' && (
              <div className="hx-detail">
                <button className="hx-b hx-close" title="סוגר את הבלוק" onClick={() => { setView(null); setAct(null); }}>סגור ✕</button>
                {c.replyText && <ReplyBox c={c} />}
                <div className="hx-jl">
                  {c.jobs.length === 0 && (
                    <div className="hx-job">
                      <div className="mut">אין כרגע משרה מתאימה בחברה הזאת. כשתיכנס, הלקוח יעלה כאן לבד.</div>
                      {c.next?.startsWith('לשלוח') && (
                        <div className="hx-acts"><button className="hx-b main" title="מכין הודעת היכרות כללית, בלי משרה" onClick={() => { setHost(inBlock); setAct(c.id); }}>הכן הודעת היכרות</button></div>
                      )}
                    </div>
                  )}
                  {c.jobs.map((j) => (
                    <div key={j.id} className={"hx-job" + (j.priorApplied !== null ? " hx-prior" : "")}>
                      <div className="hx-jt"><b>{j.title}</b>{j.applied && c.contactedAt && c.lastJobDk === j.dk && <em className="hx-tag done" title="הגשת דרך האיש הזה, וסימנת שפנית אליו על המשרה הזאת">הוגשה דרכו</em>}{j.priorApplied !== null && <em className="hx-tag" title={j.priorSame ? "אותה חברה ואותו מספר דרישה בכותרת. החברה פרסמה את אותה משרה מחדש בלינקדאין במזהה חדש. הסימון לקריאה בלבד." : "הגשת כבר לחברה הזאת באותה כותרת בדיוק. כנראה אותה מודעה מלוח אחר. הסימון לקריאה בלבד."}>{j.priorSame ? 'אותה משרה, פורסמה מחדש' : 'כנראה אותה משרה'}</em>}{j.priorDismissed && <em className="hx-tag gray" title="ויתרת (לא מגיש) על משרה באותה חברה ובאותה כותרת, כנראה אותה מודעה מלוח אחר. הסימון לקריאה בלבד.">ויתרת על אותה משרה</em>}{j.viaRequest && <em className="hx-tag" title="משרה פתוחה בחברה של מגייסת שביקשת ממנה חברות. נמצאה אוטומטית בלוח הקריירה של החברה או בלינקדאין.">נמצאה על ידי בקשת חברות</em>}<span>{j.company}{j.applied && j.appliedDays !== null ? ` · הוגשה לפני ${j.appliedDays} ימים${j.silent ? ' · בלי מענה' : ''}` : (jobAge(j.posted, j.seenAt)?.label ? ` · ${jobAge(j.posted, j.seenAt)!.label}` : '')}</span></div>
                      <div className="hx-stage"><Bar stage={j.stage} /><small>{STAGES[j.stage - 1]}</small></div>
                      <div className="hx-acts">
                        {j.url && <a className="hx-b" title="פותח את המודעה בלשונית חדשה" href={j.url} target="_blank" rel="noreferrer">פתח משרה</a>}
                        <StepButtons j={j} friends={friendsOf(c)} />
                        {!j.applied && c.kind !== 'prior' && <button className="hx-b main" title={c.status === 'friend' ? 'פותח נוסח הודעה מוכן ושם קובץ קורות החיים למשרה הזאת' : c.status === 'requested' ? 'כבר נשלחה לה בקשת חברות והיא עוד לא אושרה. פותח נוסח לפנייה נוספת, בדרך אחרת' : 'פותח נוסח בקשת חברות מוכן למשרה הזאת'} onClick={() => { setHost(inBlock); setAct(c.id); }}>
                          {c.status === 'friend' ? 'הכן הודעה' : c.status === 'requested' ? 'פנייה נוספת' : 'הכן בקשת חברות'}</button>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
  );

  return (
    <>
      {/* 27.11.2026, שאול: "המידע ממש לא מאורגן". בתצוגת "לפי משרה" אין אריחי לקוחות, סרגל חברון ובוררי סוג: רק משרות. */}
      {mode === 'clients' && (<>
      <div className="hx-card hx-table hx-now">
        <div className="hx-cnt"><b>מחכה לך עכשיו</b> · {nowList.length}</div>
        <div className="hx-note">{nowList.length
          ? 'מי שענה לך ומי שאישר חברות וממתין למכתב. כל אחד נשאר כאן עד שתטפל בו, והרשימה גדלה וקטנה לפי מה שנכנס. אותו מספר שמופיע על הטאב.'
          : 'אין כרגע מי שענה או אישר חברות וממתין לך. כשיהיה, הוא יופיע כאן.'}</div>
        {nowList.map((c) => renderRow(c, true))}
      </div>
      <div className="hx-kpis">
        <button className={'hx-kpi hx-kpib' + (!withJob && !onlyWaiting && !onlyApplied && !onlyReplied && status === 'all' && !q && group === 'all' ? ' on' : '')} title="מנקה את כל הסינונים ומציג את כל הלקוחות" onClick={() => { setGroup('all'); setWithJob(false); setOnlyWaiting(false); setOnlyApplied(false); setOnlyReplied(false); setStatus('all'); setQ(''); go(); setShown(40); }}><small>כל הלקוחות</small><b>{clients.length}</b></button>
        <button className={'hx-kpi hx-kpib' + (withJob ? ' on' : '')} title="הצג רק לקוחות שיש משרה פתוחה בחברה שלהם. לחיצה נוספת מבטלת" onClick={() => tile('job')}><small>עם משרה פתוחה</small><b>{clients.filter(hasOpen).length}</b></button>
        <button className={'hx-kpi warn hx-kpib' + (onlyWaiting ? ' on' : '')} title="הצג רק מי שמחכה לפעולה שלך. לחיצה נוספת מבטלת" onClick={() => tile('wait')}><small>מחכים לפעולה שלך</small><b>{waiting}</b></button>
        <button className={'hx-kpi hx-kpib' + (onlyApplied ? ' on' : '')} title="הצג רק לקוחות שהוגשה דרכם משרה ועוד לא נסגרה. לחיצה נוספת מבטלת" onClick={() => tile('applied')}><small>הוגשה דרכם משרה</small><b>{clients.filter((c) => c.stage >= 4 && c.stage < 7).length}</b></button>
      </div>

      <div className="hx-card">
        <div className="hx-stack">
          {(['none', 'requested', 'friend'] as const).map((k) => (
            <i key={k} role="button" tabIndex={0} title={`הצג רק: ${SL[k]} (${cnt(k)}). לחיצה נוספת מבטלת`} style={{ flex: cnt(k) || 0.001, background: ({ none: '#B9CBDD', requested: '#A8690A', friend: '#12365E' })[k], cursor: 'pointer' }}
              onClick={() => { setStatus(status === k ? 'all' : k); go(); setShown(40); }} onKeyDown={(e) => { if (e.key === 'Enter') { setStatus(status === k ? 'all' : k); go(); setShown(40); } }} />
          ))}
        </div>
        <div className="hx-leg">
          <button className={'hx-legb' + (status === 'none' ? ' on' : '')} title="הצג רק: לא חבר. לחיצה נוספת מבטלת" onClick={() => { setStatus(status === 'none' ? 'all' : 'none'); go(); setShown(40); }}><u style={{ background: '#B9CBDD' }} />לא חבר {cnt('none')}</button>
          <button className={'hx-legb' + (status === 'requested' ? ' on' : '')} title="הצג רק: נשלחה בקשה. לחיצה נוספת מבטלת" onClick={() => { setStatus(status === 'requested' ? 'all' : 'requested'); go(); setShown(40); }}><u style={{ background: '#A8690A' }} />נשלחה בקשה {cnt('requested')}</button>
          <button className={'hx-legb' + (status === 'friend' ? ' on' : '')} title="הצג רק: חבר. לחיצה נוספת מבטלת" onClick={() => { setStatus(status === 'friend' ? 'all' : 'friend'); go(); setShown(40); }}><u style={{ background: '#12365E' }} />חבר {cnt('friend')}</button>
          <span className="mut">{Math.round((cnt('friend') / total) * 100)}% חברים</span>
        </div>
      </div>
      </>)}

      <div className="hx-card hx-filters">
        <input className="hx-search" placeholder="חיפוש לפי שם, חברה, תפקיד או משרה…" value={q}
          onChange={(e) => { setQ(e.target.value); setShown(40); }} />
        {page !== 'clients' && (<>
        <div className="hx-chips"><span className="lab">זמן</span>
          <button className={!newOnly ? 'on' : ''} title="כל המשרות מ-30 הימים האחרונים" onClick={() => { setNewOnly(false); go(); setShown(40); }}>הכול {base.length === 0 && !newOnly ? 0 : pageFeed.filter((f) => pfit(f, proc) && jfit(f, jobGroup, jstatus)).length}</button>
          <button className={newOnly ? 'on' : ''} title="רק משרות שנכנסו לחדר המצב ב-3 הימים האחרונים (72 שעות)" onClick={() => { setNewOnly(true); go(); setShown(40); }}>חדשות {pageFeed.filter((f) => isNew(f) && pfit(f, proc) && jfit(f, jobGroup, jstatus)).length}</button>
        </div>
        <div className="hx-chips"><span className="lab">מצב</span>
          {(['all', 'open', 'process'] as const).map((p) => (
            <button key={p} className={proc === p ? 'on' : ''} title={p === 'all' ? 'כל המשרות, כולל מי שכבר בתהליך' : p === 'open' ? 'משרות שעוד לא הוגשו אליהן' : 'משרות שהוגשו אליהן ב-30 הימים האחרונים ועוד פעילות. קודם מי שמוכן לפולו אפ, כלומר עבר שבוע'}
              onClick={() => { setProc(p); go(); setShown(40); }}>{p === 'all' ? 'הכול' : p === 'open' ? 'לטיפול' : 'הוגשו'} {procCount(p)}</button>
          ))}
        </div>
        </>)}
        {mode === 'clients' && (<>
        <div className="hx-chips"><span className="lab">סוג</span>
          {(['all', 'recruiter', 'dev', 'other'] as const).map((g) => (
            <button key={g} className={group === g ? 'on' : ''} title={g === 'all' ? 'כל סוגי הלקוחות' : `הצג לקוחות מסוג: ${GL[g]}`} onClick={() => { setGroup(g); go(); setShown(40); }}>
              {g === 'all' ? 'הכול' : GL[g]} {groupCount(g)}
            </button>
          ))}
        </div>
        <div className="hx-chips"><span className="lab">חברות</span>
          {(['all', 'none', 'requested', 'friend'] as const).map((s) => (
            <button key={s} className={status === s ? 'on' : ''} title={s === 'all' ? 'כל סטטוסי החברות' : `הצג רק: ${SL[s]}`} onClick={() => { setStatus(s); go(); setShown(40); }}>
              {s === 'all' ? 'הכול' : SL[s]} {s === 'all' ? inGroup.filter((c) => passes(c, { status: 'all' })).length : cnt(s)}
            </button>
          ))}
        </div>
        <div className="hx-chips"><span className="lab">סינון נוסף</span>
          <button className={onlyReplied ? 'on' : ''} title="הצג רק מי שענה לך" onClick={() => { setOnlyReplied(!onlyReplied); go(); setShown(40); }}>ענו לי {inGroup.filter((c) => passes(c, { onlyReplied: true })).length}</button>
          <button className={withJob ? 'on' : ''} title="הצג רק לקוחות שיש משרה פתוחה בחברה שלהם" onClick={() => { setWithJob(!withJob); go(); setShown(40); }}>רק עם משרה {inGroup.filter((c) => passes(c, { withJob: true })).length}</button>
        </div>
        </>)}
        {mode === 'jobs' && (<>
          <div className="hx-chips"><span className="lab">סוג</span>
            {(['all', 'recruiter', 'dev', 'other', 'none'] as const).map((g) => (
              <button key={g} className={jobGroup === g ? 'on' : ''} title={g === 'all' ? 'כל המשרות הפתוחות' : g === 'none' ? 'משרות בחברות שאין בהן אף לקוח' : `משרות שהסוג הקודם של הלקוחות בחברה הוא: ${GL[g]} (מגייס קודם, אחריו מנהל פיתוח, אחריו אחר)`}
                onClick={() => { setJobGroup(g); go(); setShown(40); }}>{g === 'all' ? 'הכול' : g === 'none' ? 'בלי לקוח' : GL[g]} {jgCount(g)}</button>
            ))}
          </div>
          <div className="hx-chips"><span className="lab">חברות</span>
            {(['all', 'none', 'requested', 'friend', 'noclient'] as const).map((st) => (
              <button key={st} className={jstatus === st ? 'on' : ''} title={st === 'all' ? 'כל המשרות' : st === 'noclient' ? 'משרות בחברות שאין בהן אף לקוח' : `משרות שהלקוח הקרוב ביותר בחברה שלהן במצב: ${SL[st]}`}
                onClick={() => { setJstatus(st); go(); setShown(40); }}>{st === 'all' ? 'הכול' : st === 'noclient' ? 'בלי לקוח' : SL[st]} {jsCount(st)}</button>
            ))}
          </div>
        </>)}
      </div>

      <div ref={listRef} style={{ scrollMarginTop: 8 }} />
      {false && mode === 'jobs' && (
        <button className="hx-b hx-back" title="חוזר לרשימת הלקוחות ומנקה את הסינונים" onClick={() => { setNewOnly(false); setJobGroup('all'); setJstatus('all'); setQ(''); go(); setMode('clients'); setShown(40); window.scrollTo({ top: 0 }); }}>← חזרה לכל הלקוחות</button>
      )}
      {mode === 'jobs' ? <JobsFeed page={page} feed={jfeed} clients={clients} q={q} filterNote={(newOnly ? ' נכנסו ב-3 הימים האחרונים (72 שעות).' : '') + (jobGroup === 'all' ? '' : jobGroup === 'none' ? ' סוג: חברות בלי לקוח.' : ` סוג: ${GL[jobGroup]}.`) + (jstatus === 'all' ? '' : jstatus === 'noclient' ? ' חברות: בלי לקוח.' : ` חברות: ${SL[jstatus]}.`)} shown={shown} setShown={setShown} friendsOf={friendsOf} /> : (
      <div className="hx-card hx-table">
        <div className="hx-cnt">מציג <b>{Math.min(shown, rows.length)}</b> מתוך <b>{rows.length}</b>
          {rows.length < inGroup.length && <span className="mut"> · {inGroup.length - rows.length} מוסתרים בגלל הסינון, מתוך {inGroup.length} בסוג הזה</span>}</div>
        <div className="hx-note">{(() => {
          const ds = rows.map((c) => c.activityAt).filter(Boolean).sort();
          const fmt = (d: string) => new Date(d).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric', year: '2-digit' });
          const days = (d: string) => { const n = Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 864e5)); return n > 365 ? `${(n / 365).toFixed(1)} שנים` : `${n} ימים`; };
          const range = ds.length ? `הפעילות האחרונה: מ-${fmt(ds[ds.length - 1])} (לפני ${days(ds[ds.length - 1])}) עד ${fmt(ds[0])} (לפני ${days(ds[0])}). ` : '';
          const f = [onlyWaiting && 'רק מי שמחכה לפעולה שלך', onlyApplied && 'רק מי שהוגשה דרכו משרה פתוחה', withJob && 'רק עם משרה פתוחה בחברה', onlyReplied && 'רק מי שענה', status !== 'all' && `חברות: ${SL[status]}`, q.trim() && `חיפוש: ${q.trim()}`].filter(Boolean).join(' · ');
          return `מסודר מהחדש לישן: קודם מי שמחכה לך, אחריו לפי הפעילות האחרונה (משרה חדשה, תגובה, אישור חברות או פנייה). ${range}משרות: רק מ-30 הימים האחרונים, פתוחות ולא נדחו. ${f ? 'סינון פעיל: ' + f : 'אין סינון פעיל.'}`;
        })()}</div>
        <div className="hx-head">
          <span>לקוח וחברה</span><span>חברות</span><span>משרות</span><span>שלב</span><span>הצעד הבא</span><span />
        </div>
        {rows.slice(0, shown).map((c) => renderRow(c, false))}
        {rows.length === 0 && <div className="hx-empty">אין לקוחות שמתאימים לסינון.</div>}
        {rows.length > shown && <button className="hx-more" title="טוען עוד 60 לקוחות" onClick={() => setShown(shown + 60)}>הצג עוד</button>}
      </div>
      )}
    </>
  );
}
