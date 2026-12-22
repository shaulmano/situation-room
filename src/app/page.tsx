import { loadBlacklist, isBlacklisted } from '@/lib/blacklist';
import Link from 'next/link';
import { serverClient } from '@/lib/server';
import { goldKeySet, goldGenericMessage } from '@/lib/gold';
import { applyTarget, directLinks } from '@/lib/apply';
import { jobAge, byPublished } from '@/lib/age';
import { companyKey, type WarmContact, contactsByCompanyKeys } from '@/lib/contacts';
import { duplicateCandidates, postingKey } from '@/lib/dedupe';
import Dismiss from '@/components/Dismiss';
import DismissAll from '@/components/DismissAll';
import JobBrief from '@/components/JobBrief';
import JobContacts from '@/components/JobContacts';
import MarkApplied from '@/components/MarkApplied';
import CopyGeneric from '@/components/CopyGeneric';
import CopyNote from '@/components/CopyNote';
import { connectNote } from '@/lib/outreach';
import { cvFileFor } from '@/lib/outreach';
import MarkClosed from '@/components/MarkClosed';
import PriorApplied from '@/components/PriorApplied';
import DuplicateCheck from '@/components/DuplicateCheck';
import { loadApplied, priorApplication } from '@/lib/priorApplication';
import { DAILY_TARGET, RECRUITERS_ONLY, bucketOf, eligible, fetchPool, israelDayStart, type ReachContact } from '@/lib/wideReach';
import { loadJobConnect } from '@/lib/jobConnect';
import { internalApplied } from '@/lib/internalApplied';
import { goldBlue } from '@/lib/goldCount';
import { friendsCount, foundCompaniesCount } from '@/lib/friends';
import { warmTodayCount } from '@/lib/warmCount';
import { loadClients, isAcceptedWaiting } from '@/lib/clients';
import { loadExperiment } from '@/lib/experiment';

export const dynamic = 'force-dynamic';

const ago = (days: number) => new Date(Date.now() - days * 864e5).toISOString();

// The checkpoint the whole plan is measured against.
const CHECKPOINT = new Date('2026-10-15T00:00:00+03:00');
const CONVERSATION_TARGET = 3;

// A connections export is a manual errand at LinkedIn's end, so the app asks
// for a fresh one once a month and otherwise stays quiet about it.
const IMPORT_STALE_DAYS = 30;

export default async function Dashboard({
  searchParams,
}: {
  searchParams?: { source?: string; manual?: string; perf?: string };
}) {
  const t0 = Date.now();
  const sb = serverClient();
  const source = searchParams?.source ?? '';
  // 10.11.2026: שאול ביקש תג ידני על כל משרה שהגיעה מהחיפוש הממוקד, ופילטר
  // ידני, והוא מסתכל כאן. שניהם היו קיימים רק במסך המשרות.
  const onlyManual = searchParams?.manual === '1';

  // 13.11.2026: שאילתת אנשי הקשר ירדה מכאן יחד עם הבאנר. היא רצה בכל
  // טעינה של דף הבית ושימשה רק לספירה שעל הבאנר, ודף הבית הוא המסך
  // שנטען הכי הרבה. המסך "מכרים" שואל אותה בעצמו.
  const [convos, weekApps, needsReply, silent, lastSent, applied, wideToday, lastImport, upcoming] = await Promise.all([
    // 9.11.2026: קודם נספר הסטטוס הנוכחי בלבד, ולכן דחייה אחרי ראיון מחקה
    // את הראיון מהמניין והאריח נשאר אפס גם אחרי ששאול סימן. stage מחזיק את
    // השלב הרחוק ביותר שההגשה הגיעה אליו, והוא לא נמחק.
    sb.from('applications').select('id', { count: 'exact', head: true })
      .not('stage', 'is', null),
    sb.from('applications').select('id', { count: 'exact', head: true }).gte('sent_at', ago(7)),
    sb.from('events').select('id', { count: 'exact', head: true }).eq('classification', 'info_request'),
    sb.from('applications').select('id', { count: 'exact', head: true }).eq('status', 'silent'),
    sb.from('applications').select('sent_at').order('sent_at', { ascending: false }).limit(1),
    loadApplied(sb),
    // 15.11.2026: המכסה היומית של הפנייה הרחבה. ראה src/app/reach.
    //
    // 18.11.2026: **ויתור נספר גם הוא.** האריח כאן מראה את אותו מספר
    // שהמסך מראה, ולכן הוא חייב לספור את אותן החלטות, אחרת האריח יאמר
    // "נשארו 7" והמסך יאמר "סיימת".
    sb.from('contacts').select('id', { count: 'exact', head: true })
      .or('wide_sent_at.gte.' + israelDayStart()
          + ',wide_skipped_at.gte.' + israelDayStart()),
    sb.from('contacts').select('imported_at').order('imported_at', { ascending: false }).limit(1),
    // שיחות וראיונות שנקבעו. מה שהיה אתמול נשאר יום אחד נוסף, כדי שראיון
    // שהתקיים הבוקר לא ייעלם מהמסך לפני שנרשם מה קרה בו.
    sb.from('applications')
      .select('id, company, role, next_at, next_kind')
      .not('next_at', 'is', null)
      .gte('next_at', ago(1))
      .order('next_at', { ascending: true })
      .limit(5),
    // 12.11.2026: המספר שהוביל לבניית מסך /warm. 540 הגשות קרות הביאו
    // שתי שיחות, ובאותו זמן מחצית מהמשרות הפתוחות הן בחברה ששאול מכיר
    // בה מישהו. זה האריח שאמור להזיז אותו לשם.
    //
    // **הסדר כאן חייב להתאים לסדר הפירוק למעלה, אחד לאחד.** 12.11.2026:
    // השאילתה הזאת נשתלה באמצע הרשימה ופורקה בסוף, וכל התוצאות מאותה
    // נקודה זזו במקום אחד. הבאנר של השיחות הציג את אנשי הקשר כראיונות
    // מתוזמנים, עם "Invalid Date" על כל שורה, בדיוק במסך הבית.
    sb.from('contacts').select('company_key', { count: 'exact', head: false })
      .is('contacted_at', null).limit(5000),
  ]);

  const appliedIds = new Set(applied.rows.map((a: any) => a.job_id).filter(Boolean));
  // כמה פניות רחבות נשארו להיום. ראה src/lib/wideReach.
  // 30.11.2026: הספירה מגיעה מאותה רשימת לקוחות שהמסך מציג (isAcceptedWaiting), ולא משאילתה נפרדת. שאילתה נפרדת ספרה מי שאישר לפני יותר מ-30 יום והמסך לא הראה אותו, והאריח אמר 1 מול מסך ריק.
  // 30.11.2026, שאול: "כל העמודים צריכים להיטען תוך שתי שניות". כל קריאה אל המסד עולה זמן רשת, והן רצו אחת אחרי השנייה. כל מה שלא תלוי באחר רץ עכשיו יחד.
  const [goldBlueRes, warmToday, cl, connectRes, jobConnect, radarOpen, dupPool, internalN, reachPool, friendsN, foundN] = await Promise.all([
    goldBlue(sb),
    warmTodayCount(sb),
    loadClients(sb),
    sb.from('gold_recruiters').select('id', { count: 'exact', head: true }).is('contacted_at', null).is('skipped_at', null),
    // 26.11.2026: גם חברות עם משרה פתוחה ובלי איש קשר, ראה src/lib/jobConnect.
    loadJobConnect(sb),
    sb.from('jobs').select('id, company, title').eq('seo', true).is('dismissed_at', null).is('closed_at', null).limit(500),
    sb.from('jobs')
      .select('id, title, company, source, location, url, posted, first_seen, found_for')
      .is('dismissed_at', null)
      .gte('first_seen', ago(60))
      .limit(3000),
    internalApplied(sb),
    // 1.12.2026: האריח סופר את מי שאפשר באמת לפנות אליו, כמו המסך. המכסה לבדה אמרה 25 מול מאגר ריק.
    fetchPool(sb),
    friendsCount(sb),
    foundCompaniesCount(sb),
  ]);
  const goldReady: number | null = goldBlueRes ? goldBlueRes.n : null;
  const goldPostingKeys = goldBlueRes?.postingKeys ?? new Set<string>();
  const connectWaiting = connectRes.count;
  const reachEligible = ((reachPool.data ?? []) as unknown as ReachContact[])
    .filter((c) => eligible(c) && (!RECRUITERS_ONLY || bucketOf(c.title) === 'recruiter')).length;
  const reachLeft = Math.max(0, Math.min(DAILY_TARGET - (wideToday.count ?? 0), reachEligible));
  const acceptedWaiting: number | null = cl.error ? null : cl.clients.filter(isAcceptedWaiting).length;
  // 28.11.2026, שאול: "כל המידע של מטלות להיום עובר לדף הבית". אותו חישוב בדיוק כמו שהיה במסך המטלות:
  // לקוחות שמחכים לך לפי סוג, כמו בטבלת הלקוחות, ובסדר דחיפות.
  const waitList = (g: string) => cl.clients.filter((c) => c.group === g && !!c.next && !c.next.startsWith('מחכה'));
  const waitIn = (g: 'recruiter' | 'dev' | 'other') => (cl.error ? null : waitList(g).length);
  const repliedIn = (g: string) => waitList(g).filter((c) => c.urgent).length;
  const taskTotal = (waitIn('recruiter') ?? 0) + (waitIn('dev') ?? 0) + (waitIn('other') ?? 0) + (warmToday ?? 0)
    + Math.min(jobConnect.left, jobConnect.rows.length) + reachLeft;
  // 15.11.2026: "יש לי תחושה שהגשתי כבר למשרות האלו". אותה משרה מלוח אחר
  // היא כתובת אחרת, ולכן מזהה לבדו לא תופס אותה. ראה priorApplication.ts.
  const priorIdx = applied.idx;

  // 15.11.2026, שאול: "יש משרות כפולות בחדר מצב ומתחת לרדאר (אלו אותן משרות)
  // תשאיר אותן רק במתחת לרדאר".
  //
  // נמדד באותו רגע: תשע משרות פתוחות במתחת לרדאר, וכל ארבע עשרה שורות הרדאר
  // נושאות שורת התאמה, ולכן כולן הופיעו גם כאן. **ושש מהן קיימות פעמיים
  // ממש**: הסריקה הרגילה מצאה את אותה משרה בלינקדאין, בכתובת אחרת. הזיהוי
  // במערכת הוא לפי כתובת, ולכן שתי כתובות הן שתי שורות.
  //
  // **לכן הסינון הוא לפי מפתח הפרסום ולא לפי הדגל `seo`.** סינון על הדגל
  // לבדו היה משאיר כאן את התאומה מלינקדאין, ושאול היה ממשיך לראות את אותה
  // משרה בשני המסכים ולחשוב שהתיקון לא עבד.
  //
  // ולמה הרדאר מנצח ולא הסריקה: בכל תשעת הצמדים שנמדדו התאומה היא מלינקדאין
  // ואף אחת מהן אינה נושאת מפרסם, ולכן אין כאן מסלול "מפרסמים" שנאבד.
  //
  // **רק שורות רדאר פתוחות מסתירות.** שורה שהוא סגר במתחת לרדאר מפסיקה
  // להסתיר, כי הסתרה לנצח על סמך שורה סגורה היא בדיוק החור השקט שהמסכים
  // האלה כבר נפלו בו פעמיים.
  const blAll = await loadBlacklist(sb);
  const radarRows = (radarOpen.data ?? []).filter((j: any) => !appliedIds.has(j.id) && !isBlacklisted(blAll, j.company));
  const radarKeys = new Set(radarRows.map((j: any) => postingKey(j.company, j.title)));
  const radarCount = radarRows.length;
  const experimentCount = (await loadExperiment(sb, applied)).rows.length;

  /**
   * כל מה שפתוח על הלוח, לצורך בדיקת כפילות בלבד.
   *
   * 17.11.2026. הדף הזה מציג את היום בלבד, והתאומה של משרה שנכנסה הבוקר
   * יכולה להיות מלפני שבוע. בדיקה מול מה שמוצג על המסך הייתה מפספסת
   * בדיוק את המקרה שבגללו זה נבנה: Infinidat הבוקר, מול תאומה מ-15.11.
   *
   * שליפה אחת, שדות קטנים, ובלי `matches`: זאת בדיקה על קיום שורה ולא
   * על ניקוד, ומשרה בלי שורת התאמה היא עדיין משרה שקיימת.
   */
  const dupCards = (dupPool.data ?? [])
    .filter((j: any) => !appliedIds.has(j.id))
    .map((j: any) => ({ jobs: j }));

  // Today first; a week is the fallback, not the default. This page answers
  // "what is there to do this morning", anything older belongs on /jobs.
  async function freshJobs(days: number) {
    const { data } = await sb
      .from('matches')
      .select(
        'score, cv_id, reasons, ' +
        'jobs!inner(id, title, company, source, location, url, first_seen, posted, on_target, dismissed_at, found_for, manual, manual_dup, recruiter_name, recruiter_url)'
      )
      .eq('jobs.on_target', true)
      .is('jobs.dismissed_at', null)
      // משרה שהאימות מצא סגורה לא מוצגת (21.11.2026: כ-350 נסגרו בלילה אחד)
      .is('jobs.closed_at', null)
      .gte('jobs.first_seen', ago(days))
      .order('first_seen', { ascending: false, referencedTable: 'jobs' })
      .limit(900);

    const bl = await loadBlacklist(sb);
    const best = new Map<string, any>();
    for (const m of (data ?? []) as any[]) {
      const id = m.jobs?.id;
      if (!id) continue;
      if (isBlacklisted(bl, m.jobs.company)) continue;
      if (!best.has(id) || best.get(id).score < m.score) best.set(id, m);
    }
    // One row per posting, not per board: the same job reaches the feed from
    // three boards at once, and the extra copies were being closed by hand.
    const merged = new Map<string, any[]>();
    for (const m of best.values()) {
      const k = postingKey(m.jobs.company, m.jobs.title);
      const list = merged.get(k) ?? [];
      list.push(m);
      merged.set(k, list);
    }

    return [...merged.entries()]
      // מה שפתוח במתחת לרדאר לא מוצג כאן, על כל עותקיו.
      .filter(([k]) => !radarKeys.has(k))
      // 13.12.2026, שאול: משרה שמוצגת בחברות זהב לא מוצגת כאן. אותו חישוב של המסך (goldBlue).
      .filter(([k]) => !goldPostingKeys.has(k))
      .map(([, list]) => list)
      .filter((list) => !list.some((m) => appliedIds.has(m.jobs.id)))
      .map((list) => {
        const order = [...list].sort((a, b) => {
          const indirect = (m: any) => (applyTarget(m.jobs)?.indirect ? 1 : 0);
          return indirect(a) - indirect(b) ||
            new Date(b.jobs.first_seen).getTime() - new Date(a.jobs.first_seen).getTime();
        });
        return { ...order[0], copies: order };
      })
      .sort((a, b) => byPublished(a.jobs, b.jobs));
  }

  // Today only, with no fallback to the week. A quiet day should read as a
  // quiet day; padding it with older rows is how this page turned into a
  // second jobs list in the first place.
  // All of today, not a preview of it. Eight was an arbitrary cut that hid 39
  // of the 47 jobs found this morning.
  let picked = await freshJobs(1);

  // Which boards today's rows came from, counted per board. A row that three
  // boards listed counts once under each, because the question the filter
  // answers is "show me what this board brought", and that job is one of them.
  const sourcesOf = (m: any): string[] => [
    ...new Set<string>(
      m.copies.map((c: any) => (c.jobs.source as string) || '').filter(Boolean)
    ),
  ];
  const sourceCounts = picked.reduce<Record<string, number>>((acc, m) => {
    for (const s of sourcesOf(m)) acc[s] = (acc[s] ?? 0) + 1;
    return acc;
  }, {});
  const SOURCES = Object.entries(sourceCounts).sort((a, b) => b[1] - a[1]);

  const isManual = (m: any) => m.copies.some((c: any) => c.jobs.manual);
  const manualCount = picked.filter(isManual).length;
  if (onlyManual) picked = picked.filter(isManual);
  if (source) picked = picked.filter((m) => sourcesOf(m).includes(source));
  const rows = picked;
  // שלוש הקריאות הבאות לא תלויות זו בזו, ולכן יוצאות יחד לפני שממתינים לאף אחת.
  const keys = [...new Set(rows.map((m) => companyKey(m.jobs.company)).filter(Boolean))];
  const goldKeysP = goldKeySet(sb, rows.flatMap((m: any) => m.copies.map((c: any) => companyKey(c.jobs.company))));
  const contactsP = keys.length > 0
    ? contactsByCompanyKeys(sb, keys, 'id, full_name, title, linkedin_url, email, phone, contacted_at, company_key')
    : Promise.resolve([] as any[]);

  // כמה מהמשרות שעל המסך הן בחברה שיש בה איש קשר שעוד לא פנית אליו.
  // נספר מתוך מה שכבר נטען, בלי שאילתה נוספת.

  // Every copy of every row on screen, so closing the set closes the duplicates
  // too instead of leaving them to come back tomorrow under another board.
  const allIds = rows.flatMap((m) => m.copies.map((c: any) => c.jobs.id as string));

  // Which of today's rows already has a tailored CV waiting, in one lookup.
  // Without this the only way to find a finished CV is to open every row.
  // The table arrives with migration 0005, so a missing table reads as "none"
  // rather than taking the screen down with it.
  const cvStatus = new Map<string, string>();
  if (rows.length > 0) {
    const { data: reqs } = await sb
      .from('cv_requests')
      .select('job_id, status, created_at')
      .in('job_id', allIds)
      .order('created_at', { ascending: false });

    for (const r of (reqs ?? []) as any[]) {
      if (!cvStatus.has(r.job_id)) cvStatus.set(r.job_id, r.status);
    }
  }

  // The people Shaul already knows at today's companies, in one lookup.
  const warm = new Map<string, WarmContact[]>();
  if (keys.length > 0) {
    const contacts = await contactsP;

    const wanted = new Set(keys);
    for (const c of contacts as any[]) {
      if (!c.company_key || !wanted.has(c.company_key)) continue;
      const list = warm.get(c.company_key) ?? [];
      list.push(c);
      warm.set(c.company_key, list);
    }
  }

  const goldKeys = await goldKeysP;
  const last = lastSent.data?.[0]?.sent_at;
  const daysQuiet = last ? Math.floor((Date.now() - new Date(last).getTime()) / 864e5) : null;
  const daysLeft = Math.max(0, Math.ceil((CHECKPOINT.getTime() - Date.now()) / 864e5));

  const importedAt = lastImport.data?.[0]?.imported_at;
  const importAge = importedAt
    ? Math.floor((Date.now() - new Date(importedAt).getTime()) / 864e5)
    : null;
  const importStale = importAge === null || importAge >= IMPORT_STALE_DAYS;

  const perf = searchParams?.perf === '1';
  return (
    <>
      {/* Every tile leads to the rows it counted: a number you cannot open is
          a number you have to take on faith. */}
      {/* מה שנקבע בא לפני מה שנספר. שאול ביקש שכל מה שהוא צריך לעשות יהיה
          מול העיניים ולא בפעמון, ומשהו להיום הוא משימה רגילה ולא אדומה. */}
      {/* 12.11.2026: המספר שמוביל למסך הפניות דרך מכרים. הוא יושב כאן, מעל
          הכל, כי הוא הערוץ שהמדידה אמרה שהוא היחיד שמניב, ולא עוד אריח. */}
      {/* 13.11.2026: הבאנר ירד מכאן. שאול: "אני רוצה את הטאב הזה כולל
          הבאנר שעשית במקום אחד, ולא על דף הבית, אני רוצה טאב יעודי
          בשבילו". הכל יושב עכשיו במסך "מכרים", שיש לו לשונית משלו
          בשורה התחתונה. */}

      {(upcoming.data ?? []).length > 0 && (
        <div className="rows" style={{ marginBottom: 14 }}>
          {(upcoming.data as any[]).map((u) => {
            const at = new Date(u.next_at);
            const mins = (at.getTime() - Date.now()) / 6e4;
            const today = at.toDateString() === new Date().toDateString();
            const when = at.toLocaleString('he-IL', {
              weekday: 'short', day: 'numeric', month: 'numeric',
              hour: '2-digit', minute: '2-digit',
            });
            return (
              <Link className="row" key={u.id} href="/applications?status=conversation">
                <span className={'chip ' + (mins < 0 ? 'warn' : today ? 'ok' : 'mute')}>
                  {u.next_kind === 'interview' ? 'ראיון' : 'שיחה'}
                </span>
                <span className="grow">
                  {u.company ?? u.role}
                  <span className="sub">
                    {[u.role, when].filter(Boolean).join(' · ')}
                    {mins < 0 ? ' · לרשום מה קרה' : ''}
                  </span>
                </span>
              </Link>
            );
          })}
        </div>
      )}

      <div className="kpis k4">
        <Link className="kpi hero" href="/applications?status=conversation">
          {/* היעד היה ל-15/10 והתאריך עבר. אריח שמראה "0 ימים נותרו" לנצח
              הוא לא מדידה, ולכן אחרי שהתאריך חלף הוא מציג רק את המספר. */}
          <div className="kpi-l">
            שיחות וראיונות שהתקיימו{daysLeft > 0 ? ` · יעד ${CONVERSATION_TARGET} עד 15/10` : ''}
          </div>
          <div className="kpi-v">{convos.count ?? 0}</div>
          {daysLeft > 0 && <div className="kpi-foot">{daysLeft} ימים נותרו</div>}
        </Link>
        <Link className="kpi" href="/applications?range=week">
          <div className="kpi-l">הגשות השבוע</div>
          <div className="kpi-v">{weekApps.count ?? 0}</div>
        </Link>
        <Link className="kpi" href="/replies">
          <div className="kpi-l">דורש מענה</div>
          <div className="kpi-v">{needsReply.count ?? 0}</div>
        </Link>
        <Link className="kpi" href="/applications?status=silent">
          <div className="kpi-l">ללא מענה</div>
          <div className="kpi-v">{silent.count ?? 0}</div>
        </Link>
        <Link className="kpi" href="/applications">
          <div className="kpi-l">הוגשו פנימית</div>
          <div className="kpi-v">{internalN.week}</div>
        </Link>
      </div>

      {daysQuiet !== null && daysQuiet > 14 && (
        <div className="alert">
          <b>{daysQuiet} ימים מאז ההגשה האחרונה.</b>{' '}
          נקודת הבדיקה מודדת שיחות, ואין ממה שיצמחו.
        </div>
      )}

      {importStale && (
        <p className="screen-note" style={{ marginTop: 14 }}>
          {importAge === null
            ? 'אנשי הקשר שלך מלינקדאין עדיין לא הועלו, ולכן אף משרה לא מראה מי מכיר שם.'
            : `הקשרים מלינקדאין עודכנו לפני ${importAge} ימים.`}{' '}
          <Link href="/settings">עדכון בהגדרות ←</Link>
        </p>
      )}

      {/* 14.11.2026, שאול: "אני רוצה כפתור בולט של מכרים כאן שיקח אותי
          ישר למכרים לטאב היום... אלה שני המקומות שאני עובד איתם."
          prefetch: המסך הזה נטען לפני הלחיצה, בזמן שהוא קורא את חדר המצב,
          ולכן המעבר מיידי במקום להמתין לשליפות של מכרים. */}

      <div className="screen-head">
        <h2>{source || 'חדשות היום'}</h2>
        {/* 15.11.2026: הקישור "מתחת לרדאר" ירד מכאן. שאול: "ביקשתי קובייה
            פה ולא קישור". שתי כניסות לאותו מסך, קישור קטן למעלה וקובייה
            למטה, הן גם כפילות וגם הסיבה שהקובייה נקראה כקישור. */}
        <span className="more-group">
          <Link className="more" href="/jobs">כל המשרות ←</Link>
        </span>
      </div>

      {/* Shown even for a single source: on a day when one board brought the
          whole screen, hiding the row hides the only way to reach "close all
          of them", which is the day it is most wanted. */}
      {SOURCES.length > 0 && (
        <div className="filters">
          {SOURCES.length > 1 && (
            <a href="/" className={'filter' + (source || onlyManual ? '' : ' on')}>
              כל המקורות
              <span className="n">{Object.values(sourceCounts).reduce((a, b) => a + b, 0)}</span>
            </a>
          )}
          {/* ידני: מה שהגיע מהחיפוש הממוקד על התפקידים של שאול, להבדיל
              מהסריקה הרחבה. נפרד משבבי המקורות, כי המשרה עדיין שייכת
              ללוח שממנו הגיעה. */}
          {manualCount > 0 && (
            <a
              href={onlyManual ? '/' : '/?manual=1'}
              className={'filter' + (onlyManual ? ' on' : '')}
            >
              ידני
              <span className="n">{manualCount}</span>
            </a>
          )}
          {SOURCES.map(([src, n]) => (
            // A selected chip clears itself, so one chip is still a working
            // toggle when there is no "all sources" chip to go back to.
            <a
              key={src}
              href={source === src ? '/' : `/?source=${encodeURIComponent(src)}`}
              className={'filter' + (source === src ? ' on' : '')}
            >
              {src}
              <span className="n">{n}</span>
            </a>
          ))}
        </div>
      )}

      {/* Only under a filter. On the unfiltered screen this would be a button
          that empties the day, one tap away from everything else. */}
      {source && rows.length > 0 && (
        <div className="scanbar">
          <DismissAll ids={allIds} label={source} />
        </div>
      )}

      {/* 14.11.2026, שאול סימן את הרווח הזה בצילום: "שים לי קובייה לחיצה
          לקישור פה". שורת השבבים נשברת לשתי שורות ומשאירה חצי שורה ריקה,
          והקישור הקטן למעלה לא נראה כמו משהו שלוחצים עליו.

          15.11.2026, שאול שוב, על אותו מקום: "ביקשתי קובייה פה ולא קישור".
          הסיבה שזה נקרא כקישור היא צבעים ולא מבנה: הרקע היה `--raised`
          על עמוד `--ground`, כלומר לבן על כמעט לבן, המסגרת `--hair` כמעט
          בלתי נראית, והקו התחתון של העוגן נשאר. עכשיו זאת קובייה בטיפול
          של `.kpi.hero`, עם מסגרת בצבע המבטא ועם מספר, שהוא גם מה שממלא
          את הרווח שהוא סימן באדום. */}
      {/* 23.11.2026, שאול: "זה צריך להיות חלק מהמטה ולהחזיק את מספר הפריטים שמחכים".
          היה כפתור רחב מעל הרשימה, ועכשיו אריח כמו השאר ועם המספר. */}
      <p className="screen-note"><b>מטלות להיום</b>{taskTotal > 0 ? ` · נשארו ${taskTotal} פעולות, מסודרות לפי דחיפות` : ' · אין כרגע מטלות פתוחות'}. כל אריח מוביל למסך שמציג בדיוק את מה שהוא סופר.</p>
      {perf && <div dir="ltr" style={{ fontSize: 12, color: '#7E8FA3', margin: '8px 0' }}>server data: {Date.now() - t0}ms</div>}
      <div className="tile-grid">
      <Link className="radar-tile" href="/clients?waiting=1&group=recruiter">
        <span className="rt-t">
          <b>לקוחות: מגייסות ו-HR שמחכים לך ←</b>
          <span>{waitIn('recruiter') === 0 ? 'אין כרגע מי שמחכה לך' : 'הצעד הבא ברשימת הלקוחות'}{repliedIn('recruiter') ? ` · מהם ${repliedIn('recruiter')} ענו לך` : ''}</span>
        </span>
        <span className="rt-n">{waitIn('recruiter') ?? '←'}</span>
      </Link>

      <Link className="radar-tile" href="/clients?waiting=1&group=dev">
        <span className="rt-t">
          <b>לקוחות: מנהלי פיתוח שמחכים לך ←</b>
          <span>{waitIn('dev') === 0 ? 'אין כרגע מי שמחכה לך' : 'הצעד הבא ברשימת הלקוחות'}{repliedIn('dev') ? ` · מהם ${repliedIn('dev')} ענו לך` : ''}</span>
        </span>
        <span className="rt-n">{waitIn('dev') ?? '←'}</span>
      </Link>

      <Link className="radar-tile" href="/clients?waiting=1&group=other">
        <span className="rt-t">
          <b>לקוחות: אחרים שמחכים לך ←</b>
          <span>{waitIn('other') === 0 ? 'אין כרגע מי שמחכה לך' : 'הצעד הבא ברשימת הלקוחות'}{repliedIn('other') ? ` · מהם ${repliedIn('other')} ענו לך` : ''}</span>
        </span>
        <span className="rt-n">{waitIn('other') ?? '←'}</span>
      </Link>

      {/* 24.11.2026, שאול: "מי אישר אותי", מתחת למכרים. */}
      <Link className="radar-tile" href="/clients?accepted=1">
        <span className="rt-t">
          <b>מי אישר אותי ←</b>
          <span>
            {acceptedWaiting === null ? 'מי שאישר את בקשת החברות שלך'
              : acceptedWaiting === 0 ? 'אין כרגע מי שאישר וממתין לקורות חיים'
              : 'אישרו חברות, ומחכים להודעה עם קורות החיים'}
          </span>
        </span>
        <span className="rt-n">{acceptedWaiting ?? '←'}</span>
      </Link>

      <Link className="radar-tile" href="/warm?tab=today">
        <span className="rt-t">
          <b>מכרים: מה לעשות היום ←</b>
          <span>
            {warmToday === null ? 'הגשות של היום שיש בהן מי שאתה מכיר'
              : warmToday === 0 ? 'אין כרגע תגובה או פנייה שמחכות'
              : 'תגובות והגשות של היום שמחכות לך'}
          </span>
        </span>
        <span className="rt-n">{warmToday ?? '←'}</span>
      </Link>

      {/* 20.11.2026: חברות זהב, המסך העיקרי. נוסף לשאר ולא במקומו. */}
      <Link className="radar-tile" href="/gold">
        <span className="rt-t">
          <b>חברות זהב ←</b>
          <span>{goldReady === null ? 'חברות שיש בהן מי שאתה מכיר' : goldReady === 0 ? 'אין כרגע משרה עם איש גיוס מאומת' : 'משרות מוכנות לפנייה'}</span>
        </span>
        <span className="rt-n">{goldReady ?? '★'}</span>
      </Link>

      <Link className="radar-tile" href="/friends">
        <span className="rt-t">
          <b>החברים שלי בלינקדאין ←</b>
          <span title="סופר כל חבר ב-contacts. מתעדכן כשחברות מאושרת ונקלטת, בסריקה היומית של מיילי האישור">פילוח לפי תחום החברה שבה הם עובדים</span>
        </span>
        <span className="rt-n">{friendsN ?? '←'}</span>
      </Link>

      <Link className="radar-tile" href="/friends?found=1">
        <span className="rt-t">
          <b>משרות בחברות של חברים ←</b>
          <span title="בדיקה אוטומטית בלילה על דפי הקריירה. מוצגות חברות שיש בהן חברים שעוד לא כתבת להם">{foundN === null ? 'נבדק בלילה' : foundN === 0 ? 'עוד לא נמצאה משרה מתאימה' : 'חברות עם משרה מתאימה שנמצאה'}</span>
        </span>
        <span className="rt-n">{foundN ?? '←'}</span>
      </Link>

      <Link className="radar-tile" href="/reach">
        <span className="rt-t">
          <b>פנייה רחבה ←</b>
          <span>
            {reachLeft > 0
              ? `${reachLeft} פניות לאנשי קשר, בלי קשר למשרה פתוחה`
              : reachEligible === 0 ? 'אין כרגע מי שזכאי לפנייה, המאגר ריק' : 'סיימת את המכסה של היום'}
          </span>
        </span>
        <span className="rt-n">{reachLeft}</span>
      </Link>

      <Link className="radar-tile" href="/connect">
        <span className="rt-t">
          <b>בקשות חברות ←</b>
          <span>מגייסים בחברות שאינך מחובר אליהן</span>
        </span>
        <span className="rt-pair">
          <span className="rt-col"><span className="rt-n">{Math.min(jobConnect.left, jobConnect.rows.length)}</span><small>לפי משרה</small></span>
          <span className="rt-col"><span className="rt-n">{connectWaiting ?? 0}</span><small>נמצאו</small></span>
        </span>
      </Link>

      <Link className="radar-tile" href="/experiment">
        <span className="rt-t">
          <b>ניסוי ←</b>
          <span>משרות בתוליות שהניסוי מצא לראשונה, בלי הוגשו וויתרתי</span>
        </span>
        <span className="rt-n">{experimentCount}</span>
      </Link>

      <Link className="radar-tile" href="/radar">
        <span className="rt-t">
          <b>מתחת לרדאר ←</b>
          <span>משרות מעמודי הקריירה של החברות, שלא הגיעו לאף לוח</span>
        </span>
        <span className="rt-n">{radarCount}</span>
      </Link>
      </div>

      <p className="screen-note">
        {rows.length > 0
          ? source
            ? `${rows.length} מ־${source} היום, ולא הגשת אליהן. מהחדש לישן.`
            : `${rows.length} נסרקו היום ולא הגשת אליהן. מהחדש לישן לפי תאריך הפרסום, ובתוך אותו יום לפי מועד הכניסה.`
          : 'הסריקה של היום לא החזירה משרות חדשות על המטרה.'}
        {' '}הוגשו פנימית: <b>{internalN.today}</b> היום, <b>{internalN.week}</b> בשבוע, <b>{internalN.total}</b> בסך הכל.
      </p>

      {rows.length === 0 ? (
        <div className="empty">
          {source ? (
            <>
              <b>אין משרות מ־{source} היום</b>
              <Link href="/">חזרה לכל המקורות</Link>
            </>
          ) : (
            <>
              <b>אין חדש היום</b>
              <Link href="/jobs?days=7">הצג את השבוע</Link> · או בדוק במסך המקורות אם מקור הפסיק להחזיר.
            </>
          )}
        </div>
      ) : (
        <div className="rows">
          {rows.map((m) => {
            const j = m.jobs;
            const why: string[] = (m.reasons ?? []).slice(0, 2);
            const t = applyTarget(j);
            return (
              <div className="row job" key={j.id}>
                <span className="grow">
                  {j.title}
                  <span className="sub">
                    {[j.company, j.location].filter(Boolean).join(' · ')}
                  </span>
                  <span className="why">
                      <PriorApplied prior={priorApplication(priorIdx, j)} />
                    {/* 10.11.2026: התיוג היה רק במסך המשרות, ושאול מסתכל
                        כאן. שינוי לא נגמר עד שהוא בכל המסכים, וזה כלל
                        שהוא עצמו ביקש. */}
                    {m.copies.some((c: any) => c.jobs.manual) && (
                      <span className="chip warn">ידני</span>
                    )}
                    {m.copies.some((c: any) => goldKeys.has(companyKey(c.jobs.company))) && (
                      <span className="chip gold-chip">חברות זהב</span>
                    )}
                    {/* 17.11.2026: השבב "כפול" הוסר מכאן. `manual_dup` נדלק
                        כשהחיפוש הממוקד מוצא משרה שהבוט כבר הביא, כלומר הוא
                        שאלה על הסורקים ולא על שאול, ועל המסך הוא נקרא
                        כאזהרה שאין מאחוריה כלום: באותו בוקר הוא סימן ארבע
                        משרות חדשות, ולאף אחת מהן לא הייתה תאומה. העמודה
                        נשארת למדידה. במקומו: DuplicateCheck למטה. */}
                    {(() => {
                      const found = m.copies
                        .map((c: any) => c.jobs.found_for)
                        .find(Boolean);
                      return found
                        ? <span className="chip ok">{found}</span>
                        : null;
                    })()}
                    {[...new Set(m.copies.map((c: any) => c.jobs.source))].map((src) => (
                      <span className="chip src" key={src as string}>{src as string}</span>
                    ))}
                    {(() => {
                      const a = jobAge(j.posted, j.first_seen);
                      return a ? <span className={`chip age ${a.tone}`}>{a.label}</span> : null;
                    })()}
                    {(() => {
                      const rj = m.copies.map((c: any) => c.jobs).find((x: any) => x.recruiter_url);
                      return rj ? (
                        <a className="chip ok" href={rj.recruiter_url} target="_blank" rel="noreferrer">
                          מפרסם: {rj.recruiter_name || 'פתח פרופיל'}
                        </a>
                      ) : null;
                    })()}
                    {why.map((r) => <span className="chip ok" key={r}>{r}</span>)}
                    <span className="chip mute">{m.cv_id}</span>
                  </span>
                </span>
                <div className="cn-flow job-acts">
                {t && (
                  <a
                    className={'apply' + (t.indirect ? ' indirect' : '')}
                    href={t.href} target="_blank" rel="noreferrer"
                    title={t.indirect ? 'המקור חסום מאחורי הרשמה, פותח חיפוש למשרה הזו' : undefined}
                  >
                    {t.label}
                  </a>
                )}
                {directLinks(j).map((d) => (
                  <span key={d.label} style={{ display: 'contents' }}>
                  <a
                    className="apply indirect"
                    href={d.href} target="_blank" rel="noreferrer"
                  >
                    {d.label}
                  </a>
                  {d.label === 'מגייסים' && <CopyNote text={connectNote(j.title, j.company)} />}
                  </span>
                ))}
                <CopyGeneric
                  text={goldGenericMessage(j.company, { title: j.title, url: j.url, foundFor: j.found_for }, m.cv_id)}
                  file={cvFileFor(m.cv_id, j.title)} jobId={j.id}
                />
                <MarkApplied id={j.id} cvId={m.cv_id} />
                <MarkApplied id={j.id} cvId={m.cv_id} internal />
                <MarkClosed id={j.id} ids={m.copies.map((c: any) => c.jobs.id)} />
                <Dismiss id={j.id} ids={m.copies.map((c: any) => c.jobs.id)} />
                <DuplicateCheck
                  title={j.title}
                  candidates={duplicateCandidates(dupCards, { jobs: j })}
                />
                <JobContacts
                  contacts={warm.get(companyKey(j.company)) ?? []}
                  job={{ company: j.company, title: j.title, cvId: m.cv_id,
                         url: j.url, foundFor: j.found_for }}
                />
                <JobBrief
                  job={{
                    id: j.id, title: j.title, company: j.company,
                    url: j.url, cvId: m.cv_id,
                  }}
                  cvStatus={
                    (m.copies
                      .map((c: any) => cvStatus.get(c.jobs.id))
                      .find(Boolean) as any) ?? null
                  }
                />
                </div>
              </div>
            );
          })}
        </div>
      )}

    </>
  );
}
