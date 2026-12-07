import Link from 'next/link';
import { serverClient } from '@/lib/server';
import { applyTarget } from '@/lib/apply';
import { jobAge } from '@/lib/age';
import { companyKey, contactsByCompanyKeys, type WarmContact } from '@/lib/contacts';
import { postingKey } from '@/lib/dedupe';
import Dismiss from '@/components/Dismiss';
import JobContacts from '@/components/JobContacts';
import WarmTabs from '@/components/WarmTabs';
import ReplyBanner, { type ReplyRow } from '@/components/ReplyBanner';
import AppliedList, { type AppliedRow } from '@/components/AppliedList';
import MarkApplied from '@/components/MarkApplied';
import MarkClosed from '@/components/MarkClosed';
import PriorApplied from '@/components/PriorApplied';
import { buildPriorIndex, priorApplication } from '@/lib/priorApplication';
import { cvFamilyForTitle } from '@/lib/outreach';
import LinkedinQueue from '@/components/LinkedinQueue';
import InviteQueue from '@/components/InviteQueue';
import PosterQueue, { type PosterRow } from '@/components/PosterQueue';
import { loadBlacklist, isBlacklisted } from '@/lib/blacklist';
import Refresh from '@/components/Refresh';
import WarmPicker, { type Pick } from '@/components/WarmPicker';

export const dynamic = 'force-dynamic';

// המסך הזה נולד ממדידה, 12.11.2026.
//
// 540 הגשות, 22 נפתחו על ידי מגייס, 2 הגיעו לשיחה. זה 0.4%. ובאותו זמן
// יש 771 משרות על המטרה שפתוחות ולא הוגש אליהן, מהן רק 13 מהשבוע האחרון:
// זאת ערימה, לא זרם. כלומר הצוואר אינו מציאת משרות אלא המרה.
//
// ולשאול יש 2,657 אנשי קשר מדרגה ראשונה ב-1,760 חברות, ו-382 מהמשרות
// הפתוחות הן בחברה שהוא מכיר בה מישהו. הוא הגיש אליהן קר.
//
// כל מה שצריך כבר היה בקוד, מקופל בתוך <details> מתחת לשורת משרה, במסך
// עם מאות שורות. המסך הזה לא מוסיף יכולת, הוא מוציא אותה החוצה.

// 15.11.2026. המסך נפל ב-"Application error", ו-Next מסתיר את ההודעה
// בבנייה לייצור: `error.tsx` קיבל רק digest ואת הטקסט הגנרי. שאול שאל
// "מה זה?" ולא הייתה לי תשובה, ושלוש השערות שבדקתי לא החזיקו.
//
// **כלי אבחון שאומר רק שמשהו נפל גרוע מכלי שחסר.** אותה שורה כבר כתובה
// כאן על `audit_sources.py` ועל הכלי `gates`. לכן העמוד תופס את החריגה
// בעצמו ומדפיס את ההודעה ואת העקבה, כמו ש-`matchErr` כבר עושה לשליפה
// אחת. זה מסך פרטי מאחורי התחברות, ואין כאן מה להדליף.
export default async function Warm(
  props: { searchParams: { all?: string; tab?: string } },
) {
  try {
    return await WarmBody(props);
  } catch (e: any) {
    return (
      <main style={{ padding: '18px 16px', maxWidth: 680, margin: '0 auto' }}>
        <h1 style={{ fontSize: '1.05rem', marginBottom: 6 }}>
          מסך מכרים נפל, וזאת הסיבה
        </h1>
        <p style={{ fontSize: '.82rem', color: 'var(--muted)', lineHeight: 1.6 }}>
          שום דבר לא נמחק ושום סימון לא אבד. תשלח לי את מה שכתוב למטה.
        </p>
        <pre
          style={{
            fontSize: '.72rem', whiteSpace: 'pre-wrap', direction: 'ltr',
            textAlign: 'left', background: 'var(--raised)',
            border: '1px solid var(--hair)', borderRadius: 6,
            padding: '9px 10px', marginTop: 10,
          }}
        >
          {String(e?.message ?? e)}
          {e?.stack ? '\n\n' + String(e.stack).slice(0, 1500) : ''}
        </pre>
      </main>
    );
  }
}

async function WarmBody({
  searchParams,
}: {
  searchParams: { all?: string; tab?: string };
}) {
  const sb = serverClient();
  // ברירת המחדל היא מי שעוד לא פנית אליו. "הכל" מראה גם את מי שכבר פנית.
  const showAll = searchParams.all === '1';

  const [{ data: appliedIdRows }, { data: appliedRows }, { data, error: matchErr }] =
    await Promise.all([
    // 14.11.2026, שאול: "המעבר צריך להיות מהיר כי כרגע הוא ממש איטי. ממש."
    //
    // זאת הייתה השליפה הכבדה כאן: כל 550 ההגשות, כל אחת עם join לטבלת
    // המשרות, בכל טעינה של המסך. מתוכן משתמשים בפרטים המלאים רק בשבעת
    // הימים האחרונים, כלומר בעשרות בודדות. כל השאר נדרש רק בשביל רשימת
    // המזהים של מה שהוגש.
    //
    // לכן שתי שליפות: עמודה אחת על הכל, ו-join רק על השבוע.
    sb.from('applications').select('job_id, sent_at'),
    sb.from('applications')
      .select('job_id, sent_at, cv_id, company, role, jobs(id, title, company, url, found_for)')
      .gte('sent_at', new Date(Date.now() - 7 * 864e5).toISOString()),
    sb
      .from('matches')
      .select(
        'score, cv_id, reasons, '
        + 'jobs!inner(id, title, company, source, location, url, first_seen, found_for, '
        + 'posted, on_target, dismissed_at, closed_at)'
      )
      .eq('jobs.on_target', true)
      .is('jobs.dismissed_at', null)
      // 27.11.2026: משרה שבדיקת החיות סגרה (`closed_at`) הוצגה כפתוחה בטאב "משרות פתוחות".
      .is('jobs.closed_at', null)
      // 14.11.2026: היה 3,000 שורות התאמה בלי גבול תאריך, שזה כל ההיסטוריה
      // עם join ומיון על טבלה מקושרת. היא נכשלה לסירוגין, והמסך הציג אפס
      // בכל הטאבים בלי שום שגיאה: בלינקדאין 130 הפך ל-0 ואז ל-3 בין שתי
      // טעינות. בדיוק המלכודת שמתועדת כאן, אפס שורות שנראה כמו "אין נתונים".
      //
      // ארבעים וחמישה יום ו-1,500 שורות: שאול אמר ב-14.11 "אני לא רוצה
      // להתעסק בחודש האחרון", ומשרה בת חודשיים ממילא נסגרה.
      .gte('jobs.first_seen', new Date(Date.now() - 45 * 864e5).toISOString())
      .order('first_seen', { ascending: false, referencedTable: 'jobs' })
      // 3,000 ולא 1,500: ה-limit חל על שורות ההתאמה ולא על משרות, וכל משרה
      // נושאת חמש גרסאות קורות חיים. 1,500 שורות הן בערך 300 משרות, כלומר
      // שבוע אחד, וזה מה שרוקן את הטאב "משרות פתוחות" מ-95 לאפס. גבול
      // התאריך של 45 יום הוא מה שמוריד את העומס, לא ה-limit.
      .limit(3000),
  ]);

  // ולא לבלוע את השגיאה. מסך ריק בלי הודעה הוא מה שגרם לשאול לחשוב
  // פעמיים השבוע שמשהו נמחק, כשבפועל שאילתה אחת נפלה.
  if (matchErr) {
    return (
      <main>
        <h2>דרך מישהו שאתה מכיר</h2>
        <div className="alert">
          <b>השליפה נכשלה, ולכן המסך הזה ריק ולא בגלל שאין עבודה.</b>
          <br />
          {matchErr.message}
          <br />
          נסה לרענן. אם זה חוזר, זאת תקלה במסד ולא במידע שלך.
        </div>
      </main>
    );
  }

  const appliedIds = new Set((appliedIdRows ?? []).map((a: any) => a.job_id));
  // 15.11.2026: אותה משרה מלוח אחר היא כתובת אחרת, ולכן שורה שהוגשה
  // מופיעה כאן כחדשה.
  //
  // **כאן זה לפי שבוע ולא לפי הכל, בכוונה.** המסך הזה נבנה ב-14.11 בלי
  // ה-join אל `jobs` על כל 550 ההגשות, אחרי ש"המעבר ממש איטי. ממש".
  // `appliedRows` כבר נושא את החברה והכותרת לשבוע האחרון, ולכן הסימון
  // כאן לא עולה בקשה אחת. מסך המשרות, הבית והרדאר מכסים את הכל.
  const priorIdx = buildPriorIndex(appliedRows as any);
  // 15.11.2026, שאול: **"אין לי מושג מתי נשלחו הקורות חיים ואולי זה
  // ממזמן"**, והוא סימן אנשים כ"מוותר" רק בגלל זה. נמדד: מתוך 556
  // הגשות, **436 בנות יותר מחודש** ורק 91 מהשבועיים האחרונים. כלומר
  // הוא צדק, ורוב התור באמת ישן.
  //
  // התאריך היה כאן כל הזמן: `sent_at` כבר נשלף בשורה הראשונה של
  // השליפה הכפולה, ופשוט לא הועבר הלאה.
  const appliedAtById = new Map<string, string>();
  for (const a of (appliedIdRows ?? []) as any[]) {
    if (!a?.job_id || !a?.sent_at) continue;
    const prev = appliedAtById.get(a.job_id);
    if (!prev || a.sent_at > prev) appliedAtById.set(a.job_id, a.sent_at);
  }

  // ── הגשה טרייה היא הסיבה לפנות, לא הסיבה להסתיר ────────────────────────
  //
  // 13.11.2026. שאול הגיש ל-Aidoc, ראה שבלוק אנשי הקשר נעלם, ואז: "למה
  // זה לא מופיע במכרים?"
  //
  // כי גם המסך הזה סינן החוצה כל משרה שהוגשה. זה היה הפוך מהכוונה: "הגשתי
  // היום למשרה הזאת אצלכם, תוכלי להעביר פנימה" היא הפנייה החזקה ביותר
  // שיש, הרבה מעבר ל"יש אצלכם משרה פתוחה".
  //
  // שלושים יום ולא תמיד: 238 הגשות מספטמבר כבר לא רלוונטיות, והן היו
  // מציפות את התור בפניות על משרות שמזמן נסגרו.
  // שלושים יום, ולא שבעה.
  //
  // 14.11.2026: קיצרתי את זה לשבעה בטעות, והטאב "משרות פתוחות" התרוקן.
  // השדה הזה אינו חלון התצוגה של "השבוע" אלא משהו אחר לגמרי: משרה שהוגשה
  // יורדת מרשימת הלידים, אלא אם ההגשה טרייה, ואז היא נשארת כדי שאפשר יהיה
  // לפנות עליה למכר. קיצור שלו מפיל קבוצות פרסום שלמות, כי די בעותק אחד
  // שהוגש ואינו טרי כדי להעיף את כל הקבוצה.
  const FRESH_DAYS = 30;
  const freshFrom = Date.now() - FRESH_DAYS * 864e5;
  const freshlyApplied = new Set(
    (appliedIdRows ?? [])
      .filter((a: any) => a.sent_at && new Date(a.sent_at).getTime() >= freshFrom)
      .map((a: any) => a.job_id)
  );

  // ── מי שפרסם משרה שהגשת אליה ───────────────────────────────────────────
  //
  // 13.11.2026. שאול: "על כל שליחה למשרה בלינקדאין אתה תמצא לי את המפרסם
  // ותכניס אותי לשליחת הודעה פרטית".
  //
  // רק הגשות, ורק משרות שיש להן מפרסם. אין מילוי אחורה: משרה שהוגשה לפני
  // שהעמודות נוספו תקבל מפרסם רק אם poster.py יגיע אליה, והוא רץ על שבוע
  // אחורה בלבד.
  const { data: postedRows } = await sb
    .from('applications')
    .select(
      'job_id, cv_id, sent_at, '
      + 'jobs!inner(id, title, company, url, found_for, recruiter_name, recruiter_url, '
      + 'poster_request_at, poster_sent_at, poster_replied_at, poster_skipped_at)'
    )
    .not('jobs.recruiter_name', 'is', null)
    .order('sent_at', { ascending: false })
    .limit(200);

  // האם שאול מחובר למפרסם. זה קובע איזו הודעה מוצגת: למחובר הודעה עם
  // קובץ, ולמי שלא פתק בבקשת חברות בלי קובץ. נשאל רק על המפרסמים שעל
  // המסך ולא על כל אנשי הקשר: משיכה של 2,657 שורות בכל רינדור היא בדיוק
  // מה שרוקן את תקציב ה-IO ב-12.11.
  const slugOf = (u?: string | null) =>
    ((u ?? '').match(/\/in\/([A-Za-z0-9\-_%]+)/)?.[1] ?? '').toLowerCase();
  const posterSlugs = [...new Set(
    (postedRows ?? []).map((a: any) => slugOf(a.jobs?.recruiter_url)).filter(Boolean)
  )];
  const { data: knownPosters } = posterSlugs.length
    ? await sb.from('contacts').select('linkedin_url, invite_accepted_at')
        .or(posterSlugs.map((s) => `linkedin_url.ilike.%/in/${s}%`).join(','))
    : { data: [] as any[] };
  const knownSlugs = new Set(
    (knownPosters ?? []).map((c: any) => slugOf(c.linkedin_url)).filter(Boolean)
  );
  // מי שאישר את בקשת החברות. זה מה שמעביר כרטיס מ"ממתין לאישור" אל "אישרו".
  const acceptedBySlug = new Map<string, string>();
  for (const c of (knownPosters ?? []) as any[]) {
    const sg = slugOf(c.linkedin_url);
    if (sg && c.invite_accepted_at) acceptedBySlug.set(sg, c.invite_accepted_at);
  }

  // כרטיס אחד לאדם ולא אחד למשרה. נמדד ב-13.11: מתוך 17 ההגשות שיש להן
  // מפרסם, שלושה אנשים פרסמו שתיים כל אחד. שני כרטיסים לאותו אדם היו
  // אומרים שתי בקשות חברות, ולינקדאין מאפשרת אחת.
  //
  // המשרות מגיעות ממוינות לפי תאריך הגשה יורד, ולכן הראשונה שנרשמת היא
  // האחרונה שהוגשה, וזאת שההודעה מדברת עליה.
  const postedWithPoster = new Set(
    ((postedRows ?? []) as any[])
      .filter((a) => a.jobs?.recruiter_name)
      .map((a) => a.job_id as string)
  );

  const byPoster = new Map<string, PosterRow>();
  for (const a of (postedRows ?? []) as any[]) {
    const slug = slugOf(a.jobs?.recruiter_url);
    if (!slug || !a.jobs?.recruiter_url) continue;
    const prev = byPoster.get(slug);
    if (prev) {
      prev.jobIds.push(a.jobs.id);
      if (a.jobs.title && !prev.alsoTitles.includes(a.jobs.title)
          && a.jobs.title !== prev.title) {
        prev.alsoTitles.push(a.jobs.title);
      }
      // הסטטוס הוא של האדם: די בכך שסומן על אחת מהמשרות שלו.
      prev.requestAt ??= a.jobs.poster_request_at ?? null;
      prev.sentAt ??= a.jobs.poster_sent_at ?? null;
      prev.repliedAt ??= a.jobs.poster_replied_at ?? null;
      prev.skippedAt ??= a.jobs.poster_skipped_at ?? null;
      continue;
    }
    byPoster.set(slug, {
      jobIds: [a.jobs.id],
      title: a.jobs.title,
      company: a.jobs.company ?? '',
      cvId: a.cv_id ?? null,
      foundFor: a.jobs.found_for ?? null,
      url: a.jobs.url ?? null,
      posterName: a.jobs.recruiter_name as string,
      posterUrl: a.jobs.recruiter_url as string,
      connected: knownSlugs.has(slug) || acceptedBySlug.has(slug),
      acceptedAt: acceptedBySlug.get(slug) ?? null,
      alsoTitles: [],
      appliedAt: a.sent_at ?? null,
      requestAt: a.jobs.poster_request_at ?? null,
      sentAt: a.jobs.poster_sent_at ?? null,
      repliedAt: a.jobs.poster_replied_at ?? null,
      skippedAt: a.jobs.poster_skipped_at ?? null,
    });
  }
  const posters: PosterRow[] = [...byPoster.values()];

  // שורה אחת למשרה, הגרסה שקיבלה את הניקוד הגבוה ביותר.
  const bl = await loadBlacklist(sb);
  const best = new Map<string, any>();
  for (const m of (data ?? []) as any[]) {
    const id = m.jobs?.id;
    if (!id) continue;
    if (isBlacklisted(bl, m.jobs.company) && !appliedIds.has(id)) continue;
    if (!best.has(id) || best.get(id).score < m.score) best.set(id, m);
  }

  // ואז שורה אחת לפרסום, כי אותה משרה מופיעה בכמה לוחות.
  const merged = new Map<string, any[]>();
  for (const m of best.values()) {
    const k = postingKey(m.jobs.company, m.jobs.title);
    const list = merged.get(k) ?? [];
    list.push(m);
    merged.set(k, list);
  }

  const postings = [...merged.values()]
    // הגשה ישנה יורדת, הגשה טרייה נשארת ונושאת איתה את הידיעה שהגשת.
    .filter((list) => !list.some(
      (m) => appliedIds.has(m.jobs.id) && !freshlyApplied.has(m.jobs.id)))
    .map((list) => {
      const order = [...list].sort((a, b) => {
        const indirect = (m: any) => (applyTarget(m.jobs)?.indirect ? 1 : 0);
        return indirect(a) - indirect(b)
          || new Date(b.jobs.first_seen).getTime() - new Date(a.jobs.first_seen).getTime();
      });
      return { ...order[0], copies: order };
    });

  // אנשי הקשר, לפי אותו מפתח חברה שמשמש בייבוא. בלעדיו "Qmarkets Ltd."
  // ו-"Qmarkets" הן שתי חברות.
  // 13.11.2026: גם החברות שהוגשו היום, ולא רק המשרות שעל המטרה. ההגשה
  // של Director of GenAI Operations ב-Aidoc לא נשאה אף אחת ממילות המפתח
  // של on_target, ולכן החברה שלה לא נכנסה לרשימת המפתחות בכלל, והסקשן
  // "הגשת היום" יצא ריק בזמן שיש שם שני אנשי קשר.
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayRows = (appliedRows ?? []).filter(
    (a: any) => a.sent_at && new Date(a.sent_at).getTime() >= todayStart.getTime());

  // 14.11.2026, שאול: "תתחיל מהשבוע האחרון ואם זה מסובך מעכשיו". שבוע
  // ולא חודש: הגשה מלפני חודשיים היא כבר לא משהו שמרימים, ורשימה של 326
  // שורות היא לא רשימת עבודה אלא עוד ערימה.
  const WEEK_DAYS = 7;
  const weekFrom = Date.now() - WEEK_DAYS * 864e5;
  const weekRows = (appliedRows ?? []).filter(
    (a: any) => a.sent_at && new Date(a.sent_at).getTime() >= weekFrom);

  const keys = [...new Set([
    ...postings.map((m) => companyKey(m.jobs.company)),
    ...weekRows.map((a: any) => companyKey(a.jobs?.company ?? a.company)),
  ].filter(Boolean))];
  const select = 'id, full_name, title, company_key, linkedin_url, email, phone, '
    + 'contacted_at, replied_at, skipped_at, left_company_at';
  const contacts = await contactsByCompanyKeys(sb, keys, select);

  // 12.11.2026. מפתח ריק אינו התאמה. 81 משרות פתוחות הגיעו בלי שם חברה,
  // ול-4 אנשי קשר אין שם חברה בייבוא, ושני הצדדים נורמלו לאותה מחרוזת
  // ריקה. התוצאה: ארבעת האנשים הותאמו לכל 81 המשרות, וזה היה רוב הרשימה
  // על המסך. מי שאין לו שם חברה לא מתאים לאף אחד, בשני הכיוונים.
  const warm = new Map<string, WarmContact[]>();
  // מי שסומן כמי שעזב את החברה יוצא מההתאמה. 14.11.2026: שלומי בלינקו ענה
  // "אני כבר לא עובד בחברה", והוא היה ממשיך להיות מוצע כדלת פנימה לעשר
  // המשרות הפתוחות שם. השורה עצמה נשארת באנשי הקשר, רק ההתאמה נפסקת.
  const leftCompany = new Set(
    (contacts as any[]).filter((c) => c.left_company_at).map((c) => c.id));
  // 15.11.2026: **ומי שוויתרת עליו יוצא גם הוא.** `skipped_at` נוסף
  // ב-13.11 ונשלף כאן מאז, אבל אף פעם לא סונן, ולכן הסימון לא עשה כלום.
  // שאול ביקש את הכפתור שוב היום, על גילה אייזקס, Office Manager במשרת
  // Software Project Manager. השורה הזאת היא מה שהופך את הלחיצה לאמיתית.
  const skipped = new Set(
    (contacts as any[]).filter((c) => c.skipped_at).map((c) => c.id));
  for (const c of contacts as any[]) {
    const k = (c.company_key ?? '').trim();
    if (!k || leftCompany.has(c.id) || skipped.has(c.id)) continue;
    const list = warm.get(k) ?? [];
    list.push(c);
    warm.set(k, list);
  }

  // ── מי שכבר קיבל ממך הודעה דרך טאב המפרסמים ────────────────────────────
  //
  // 14.11.2026. טליה נובק נינו פרסמה את שתי משרות מרטנס, שאול פנה אליה שם,
  // ואז היא הוצגה שוב בטאב "השבוע" כאילו לא פנה. אותו אדם, שני מסכים, ואף
  // אחד מהם לא ידע על השני. פנייה שלישית לאותו אדם באותו שבוע היא בדיוק מה
  // שגורם לו להפסיק לענות.
  //
  // ההצלבה לפי ה-slug של הפרופיל, כמו במקום היחיד האחר שמשווה פרופילים.
  //
  // **וזה חייב להישאר מעל "הגשת היום".** 15.11.2026: הבלוק ישב מתחתיו,
  // ו-`todayApplied` קורא ל-`alreadyMessaged` בתוך ה-`map` שלו. `const`
  // בתוך פונקציה נמצא ב-TDZ עד שורת ההגדרה שלו, ולכן הקריאה הפילה את כל
  // העמוד ב-`ReferenceError: Cannot access before initialization`.
  //
  // **והוא לא נפל במשך יום שלם.** הקולבק של `map` רץ רק כשיש שורות, ולכן
  // הבאג חיכה בשקט מ-14.11 עד הרגע שבו הייתה הגשה מהיום **בחברה שיש בה
  // מכר**. בדיוק אז, כששאול הגיש, המסך הזה מת לגמרי: לא טאב ריק אלא
  // Application error על כל העמוד, כולל התגובות שממתינות למענה.
  //
  // הלקח: סדר ההגדרות כאן אינו סגנון. בדיקה על מסך ריק אינה בדיקה.
  const messagedSlugs = new Set(
    posters
      .filter((r) => r.sentAt || r.requestAt)
      .map((r) => slugOf(r.posterUrl))
      .filter(Boolean)
  );
  const alreadyMessaged = (c: { linkedin_url?: string | null }) =>
    messagedSlugs.has(slugOf(c.linkedin_url));

  // ── הגשת היום ──────────────────────────────────────────────────────────
  //
  // 13.11.2026, שאול: "הוא צריך להופיע בסקשיין עליון. תחת הגשת היום."
  //
  // מה שהגשת היום ואתה מכיר שם מישהו הוא הדבר הדחוף ביותר על המסך הזה:
  // ההגשה טרייה בערימה, והפנייה הפנימית היא מה שמרים אותה משם. קבור
  // בתוך תור של 128 שורות הוא לא נמצא, וזה בדיוק מה שקרה עם Aidoc.
  const todaySeen = new Set<string>();
  const todayApplied = todayRows
    .map((a: any) => {
      const company = a.jobs?.company ?? a.company ?? '';
      return {
        id: a.job_id as string,
        title: a.jobs?.title ?? a.role ?? '',
        company,
        cvId: a.cv_id ?? null,
        url: a.jobs?.url ?? null,
        foundFor: a.jobs?.found_for ?? null,
        people: (warm.get(companyKey(company)) ?? []).filter((p) => !alreadyMessaged(p)),
        openCount: (warm.get(companyKey(company)) ?? [])
          .filter((p) => !p.contacted_at && !alreadyMessaged(p)).length,
      };
    })
    // רק כאלה שיש בהן למי לפנות. הגשה בלי מכר בחברה אינה פריט פעולה כאן.
    .filter((r) => r.people.length > 0)
    .filter((r) => (todaySeen.has(r.id) ? false : (todaySeen.add(r.id), true)));

  // הגשות השבוע שיש בהן למי לפנות, חוץ מאלה של היום שיושבות בטאב שלהן.
  // מי שכבר פנית אליו לא מופיע: הטאב הזה הוא רשימת עבודה, לא ארכיון.
  // כרטיס אחד לחברה ולא אחד למשרה: מרטנס הופיעה פעמיים עם אותו איש
  // קשר, כלומר שתי הודעות זהות לאותו אדם באותו יום.
  const weekSeen = new Map<string, AppliedRow>();
  const weekMapped = weekRows
    .map((a: any) => {
      const company = a.jobs?.company ?? a.company ?? '';
      const all = warm.get(companyKey(company)) ?? [];
      const sent = new Date(a.sent_at).getTime();
      return {
        key: companyKey(company) || (a.job_id as string),
        jobId: a.job_id as string,
        company,
        alsoTitles: [] as string[],
        title: a.jobs?.title ?? a.role ?? '',
        cvId: a.cv_id ?? null,
        url: a.jobs?.url ?? null,
        foundFor: a.jobs?.found_for ?? null,
        days: Math.max(0, Math.floor((Date.now() - sent) / 864e5)),
        sentAt: sent,
        // 14.11.2026: מי שפנית אליו נשאר בשורה ורק נצבע. שאול: "פניתי
        // וסימנתי וכלום לא קורה... צריך לצבוע אותה בצבע אחר. ולשמור אותה."
        // הסינון היחיד שנשאר הוא מי שכבר קיבל הודעה בטאב המפרסמים, כדי
        // לא לשלוח לאותו אדם פעמיים.
        people: all.filter((p) => !alreadyMessaged(p)),
        openCount: all.filter((p) => !p.contacted_at && !alreadyMessaged(p)).length,
      };
    })
    .filter((r) => r.people.length > 0 && !todaySeen.has(r.jobId))
    // מי שעוד מחכה למעלה, מה שטיפלת בו נשאר למטה כעדות ליום העבודה.
    // מהחדש לישן (27.11.2026). שורה שכבר טופלה יורדת למטה, כמו קודם, ובתוך כל חלק לפי תאריך ההגשה.
    .sort((a, b) => (b.openCount > 0 ? 1 : 0) - (a.openCount > 0 ? 1 : 0)
      || b.sentAt - a.sentAt);

  for (const r of weekMapped) {
    const prev = weekSeen.get(r.key);
    if (!prev) { weekSeen.set(r.key, r); continue; }
    if (r.title && r.title !== prev.title && !prev.alsoTitles.includes(r.title)) {
      prev.alsoTitles.push(r.title);
    }
  }
  const appliedWeek: AppliedRow[] = [...weekSeen.values()];

  // ── תגובות שממתינות לך ─────────────────────────────────────────────────
  //
  // 14.11.2026. ראשון על המסך, לפני כל טאב: 41 הודעות הביאו 3 תשובות,
  // ולכן תשובה אחת שווה בערך ארבע עשרה פניות חדשות. שאול איבד אחת
  // ל-33 יום ומצא אותה במקרה.
  const { data: replyRows } = await sb
    .from('contacts')
    .select('id, full_name, title, company, linkedin_url, reply_text, reply_url, '
            + 'reply_draft, replied_at, last_job_id, last_sent_text, last_sent_at')
    .not('replied_at', 'is', null)
    .is('reply_done_at', null)
    .order('replied_at', { ascending: true })
    .limit(20);

  // "אישר חברות". 15.11.2026, שאול: "מי שמאשר או מאשרת חברות, לשלוח לה או
  // לו מכתב להגשת קורות חיים".
  //
  // התור הוא בדיוק מי שאישר ועוד לא נשלח אליו. `contacted_at` הוא הסימון
  // שמוריד מכאן, ולכן אותו כפתור "שנשלח" שבכל שאר הטאבים.
  const { data: inviteRows } = await sb
    .from('contacts')
    .select('id, full_name, title, company, linkedin_url, invite_accepted_at')
    .not('invite_accepted_at', 'is', null)
    .is('contacted_at', null)
    .is('skipped_at', null)
    .order('invite_accepted_at', { ascending: false })
    .limit(50);

  const invites = ((inviteRows ?? []) as any[]).map((c) => ({
    id: c.id,
    name: c.full_name ?? '',
    title: c.title ?? null,
    company: c.company ?? null,
    profile: c.linkedin_url ?? null,
    days: c.invite_accepted_at
      ? Math.max(0, Math.floor(
          (Date.now() - new Date(c.invite_accepted_at).getTime()) / 864e5))
      : 0,
  }));

  const replyJobIds = [...new Set(
    ((replyRows ?? []) as any[]).map((r) => r.last_job_id).filter(Boolean))];
  const { data: replyJobs } = replyJobIds.length
    ? await sb.from('jobs').select('id, title, company, url').in('id', replyJobIds)
    : { data: [] as any[] };
  const jobById = new Map(((replyJobs ?? []) as any[]).map((j) => [j.id, j]));

  const replies: ReplyRow[] = ((replyRows ?? []) as any[]).map((r) => {
    const j = r.last_job_id ? jobById.get(r.last_job_id) : null;
    return {
      id: r.id,
      name: r.full_name,
      title: r.title ?? null,
      company: r.company ?? null,
      text: r.reply_text ?? null,
      // לא ליפול לפרופיל: כפתור שכתוב עליו "פתח את השיחה" ומגיע לפרופיל
      // הוא כפתור שמשקר. הפרופיל מוצג בנפרד וכגיבוי מוצהר.
      url: r.reply_url ?? null,
      profile: r.linkedin_url ?? null,
      jobTitle: j?.title ?? null,
      jobCompany: j?.company ?? null,
      jobUrl: j?.url ?? null,
      draft: r.reply_draft ?? null,
      sentText: r.last_sent_text ?? null,
      sentAt: r.last_sent_at ?? null,
      days: r.replied_at
        ? Math.max(0, Math.floor((Date.now() - new Date(r.replied_at).getTime()) / 864e5))
        : 0,
    };
  });

  // כמה הגשות מהשבוע לא קיבלו מפרסם. 14.11.2026: בלי המספר הזה, משרה
  // שהוגשה ואין לה מפרסם פשוט לא מופיעה בטאב, וזה נראה בדיוק כמו תקלה.
  const noPosterCount = weekRows.filter(
    (a: any) => (a.jobs?.url ?? '').includes('linkedin.com')
      && !postedWithPoster.has(a.job_id)
  ).length;

  const withContacts = postings
    .map((m) => {
      const k = companyKey(m.jobs.company);
      return { m, people: k ? warm.get(k) ?? [] : [] };
    })
    .filter((r) => r.people.length > 0);

  // התור: מה שכבר סומן לשליחה, כדי שהמסך ידע מה מצבו ולא יציע אותו שוב.
  // 12.11.2026: גם הנוסח וגם מצב הקובץ, כי הבדיקה עברה מהמייל למסך.
  // pdf_base64 עצמו לא נשלף: הוא מאות אלפי תווים, והמסך צריך רק לדעת
  // אם הוא קיים. הקובץ עצמו נמשך לפי דרישה מ-/api/outreach/cv.
  const { data: queued } = await sb
    .from('referrals')
    .select('id, contact_id, job_id, cv_id, status, subject, body');

  // 13.11.2026: הקובץ נקרא גם מ-cv_requests, ולא רק מההעתקה שבשורת
  // הפנייה. ההעתקה הזאת נעשית בתוך השולח, שרץ רק אחרי שהפנייה אושרה,
  // ולכן נוצר מעגל: הקובץ חיכה לאישור והאישור חיכה לקובץ. שלוש פניות
  // הציגו "קורות החיים עוד נוצרים" בזמן שהקובץ היה מוכן שעות קודם.
  // 13.11.2026: הקובץ המצורף הוא קובץ הבסיס של שאול לפי משפחת
  // התפקידים, ולא הגרסה שהמחולל כתב למשרה. לכן "מוכן לשליחה" נמדד מול
  // טבלת הגרסאות, לא מול תור הייצור. קודם זה נמדד מול cv_requests,
  // וזה היה חוסם שליחה כשקובץ הבסיס היה מוכן מזמן.
  const { data: cvFiles } = await sb
    .from('cvs')
    .select('id, filename, pdf_base64')
    .not('pdf_base64', 'is', null);
  const haveFile = new Map<string, string>();
  for (const c of (cvFiles ?? []) as any[]) haveFile.set(c.id, c.filename);

  // כותרת לכל משרה, כדי שגרסת קורות החיים של שורה בתור לא תיפול
  // בשקט ל-QA. 15.11.2026, שאול: "פעם שנייה היום".
  const titleByJob = new Map<string, string>();
  for (const m of (data ?? []) as any[]) {
    if (m.jobs?.id && m.jobs?.title) titleByJob.set(m.jobs.id, m.jobs.title);
  }

  const queuedBy = new Map<string, any>();
  for (const q of (queued ?? []) as any[]) {
    const byTitle = cvFamilyForTitle(titleByJob.get(q.job_id) ?? null);
    const name = haveFile.get(q.cv_id ?? '')
      ?? haveFile.get(byTitle ?? '')
      ?? haveFile.get('qa');
    queuedBy.set(`${q.contact_id}|${q.job_id}`, {
      id: q.id, status: q.status, subject: q.subject, body: q.body,
      filename: name ?? null,
      cvReady: !!name,
    });
  }

  // שורה אחת לאדם, לא שורה לכל צמד איש־משרה.
  //
  // 12.11.2026. מאחורי עשרים הפניות שהמסך הציע עמדו חמישה אנשים: כל אחד
  // הופיע על שלוש־ארבע משרות באותה חברה. "סמן הכל" היה שולח לאותו אדם
  // ארבעה מיילים נפרדים בתוך כמה שעות, וזה מה שהורג ערוץ חם. שאול בחר
  // מייל אחד לאדם, על המשרה שקיבלה את הניקוד הגבוה ביותר אצלו.
  //
  // שורה שכבר בתור גוברת על הבחירה הזאת, אחרת סימון שכבר יצא היה נעלם
  // מהמסך ברגע שמשרה חדשה יותר נכנסה לאותה חברה.
  const byContact = new Map<string, Pick>();
  for (const { m, people } of withContacts) {
    for (const c of people) {
      const pick: Pick = {
        contact: c,
        job: {
          id: m.jobs.id, title: m.jobs.title,
          company: m.jobs.company, cvId: m.cv_id ?? null,
          foundFor: m.jobs.found_for ?? null,
          url: m.jobs.url ?? null,
          applied: appliedIds.has(m.jobs.id),
          appliedAt: appliedAtById.get(m.jobs.id) ?? null,
          posted: m.jobs.posted ?? null,
          firstSeen: m.jobs.first_seen ?? null,
        },
        queued: queuedBy.get(`${c.id}|${m.jobs.id}`) ?? null,
        score: m.score ?? 0,
      };
      const prev = byContact.get(c.id);
      if (!prev) { byContact.set(c.id, pick); continue; }
      if (prev.queued) continue;
      if (pick.queued || pick.score > prev.score) byContact.set(c.id, pick);
    }
  }
  const picks: Pick[] = [...byContact.values()];

  const freshCount = withContacts.filter(
    (r) => !r.people.every((p) => p.contacted_at)
  ).length;

  const rows = (showAll
    ? withContacts
    : withContacts.filter((r) => !r.people.every((p) => p.contacted_at))
  ).sort((a, b) => {
    // מהחדש לישן (27.11.2026, שאול). עד היום: קודם מי שיש בו יותר אנשים שעוד לא פנית אליהם.
    return new Date(b.m.jobs.first_seen).getTime() - new Date(a.m.jobs.first_seen).getTime();
  });

  /**
   * שורה שאין בה למי לפנות יורדת מרשימת העבודה.
   *
   * 16.11.2026, שאול: **"ברגע שאני כותב לאנשי קשר ובוחר להתעלם מהאחרים
   * זה לא סוגר לי את המשימה."**
   *
   * הטאב כבר ספר נכון (`openCount > 0`), והרשימה מתחתיו הציגה את הכל.
   * לכן המסך אמר "היום 0" וכרטיס אחד בכל זאת ישב מתחתיו, וזה בדיוק
   * המצב שבו אי אפשר לדעת אם סיימת.
   *
   * **וזה לא סותר את ההחלטה של 14.11**, "מי שפנית אליו נשאר בשורה ורק
   * נצבע". היא על האדם בתוך הכרטיס, וזאת על הכרטיס עצמו. מה שטופל יורד
   * לבלוק מקופל למטה, כמו בטאב "השבוע", ולא נמחק.
   */
  const todayOpen = todayApplied.filter((r) => r.openCount > 0);
  const todayDone = todayApplied.filter((r) => r.openCount === 0);

  const todayCard = (r: typeof todayApplied[number]) => (
    <div
      key={r.id}
      style={{
        background: 'var(--raised)', border: '1px solid var(--hair)',
        borderRadius: 7, padding: 10,
      }}
    >
      <div style={{ fontWeight: 700, fontSize: '.86rem' }}>{r.company}</div>
      <div style={{ fontSize: '.78rem', color: 'var(--muted)' }}>{r.title}</div>
      <JobContacts
        contacts={r.people}
        job={{
          id: r.id, company: r.company, title: r.title, cvId: r.cvId,
          url: r.url, foundFor: r.foundFor, applied: true,
        }}
      />
    </div>
  );

  const todayPanel = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {todayOpen.length === 0 ? (
        <div className="empty">
          <strong>
            {todayDone.length > 0
              ? `סיימת את כל ${todayDone.length === 1 ? 'ההגשה של היום' : todayDone.length + ' ההגשות של היום'}`
              : 'לא הגשת היום למשרה בחברה שאתה מכיר בה מישהו'}
          </strong>
          <span>
            {todayDone.length > 0
              ? 'פנית או ויתרת על כל מי שאתה מכיר בחברות שהגשת להן היום.'
              : 'ברגע שתסמן משרה כהוגשה, אם אתה מכיר שם מישהו היא תופיע כאן עם ההודעה מוכנה.'}
          </span>
        </div>
      ) : todayOpen.map(todayCard)}

      {todayDone.length > 0 && (
        <details>
          <summary style={{ cursor: 'pointer', fontSize: '.78rem', color: 'var(--muted)' }}>
            ◀ טופלו היום ({todayDone.length})
          </summary>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
            {todayDone.map(todayCard)}
          </div>
        </details>
      )}
    </div>
  );

  const openJobsPanel = (
    <div>
      <div className="filters">
        <Link href="/warm" className={'filter' + (showAll ? '' : ' on')}>
          שלא פנית
          <span className="n">{freshCount}</span>
        </Link>
        <Link href="/warm?all=1" className={'filter' + (showAll ? ' on' : '')}>
          הכל
          <span className="n">{withContacts.length}</span>
        </Link>
      </div>

      {rows.length === 0 ? (
        <div className="empty">
          <strong>{withContacts.length === 0 ? 'אין כרגע משרה בחברה שאתה מכיר בה מישהו' : 'פנית לכולם'}</strong>
          <span>
            {withContacts.length === 0
              ? 'ברגע שתיכנס משרה בחברה כזאת היא תופיע כאן.'
              : 'אפשר לראות את מי שכבר פנית אליו בלשונית "הכל".'}
          </span>
        </div>
      ) : (
        <div className="rows">
          {rows.map(({ m, people }) => {
            const j = m.jobs;
            const open = people.filter((p) => !p.contacted_at).length;
            const t = applyTarget(j);
            return (
              <div className="row job" key={j.id}>
                <span className="grow">
                  {j.title}
                  <span className="sub">
                    {[j.company, j.location].filter(Boolean).join(' \u00b7 ')}
                  </span>
                  <span className="why">
                    <PriorApplied prior={priorApplication(priorIdx, j)} />
                    <span className="chip ok">
                      {open > 0
                        ? `${open} ${open === 1 ? 'מכר' : 'מכרים'} שלא פנית`
                        : 'פנית לכולם'}
                    </span>
                    {(() => {
                      const a = jobAge(j.posted, j.first_seen);
                      return a ? <span className={'chip ' + a.tone}>{a.label}</span> : null;
                    })()}
                    <span className="chip src">{j.source}</span>
                  </span>
                </span>
                <div className="cn-flow job-acts">

                {t && (
                  <a
                    className={'apply' + (t.indirect ? ' indirect' : '')}
                    href={t.href} target="_blank" rel="noreferrer"
                  >
                    {t.label}
                  </a>
                )}
                <MarkApplied id={j.id} cvId={m.cv_id} />
                <MarkApplied id={j.id} cvId={m.cv_id} internal />
                <MarkClosed id={j.id} ids={m.copies?.map((c: any) => c.jobs.id)} />
                <Dismiss id={j.id} ids={m.copies.map((c: any) => c.jobs.id)} noRefresh />

                <JobContacts
                  contacts={people}
                  job={{ id: j.id, company: j.company, title: j.title, cvId: m.cv_id,
                         url: j.url, foundFor: j.found_for,
                         applied: appliedIds.has(j.id) }}
                />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  // כל טאב הוא עבודה אחת, עם מספר שאומר כמה נשאר ומשפט שאומר מה עושים בו.
  // 14.11.2026, שאול: "שלא יהיו לי שאלות איפה זה ומה אני עושה עם זה".
  const tabs = [
    {
      id: 'today',
      label: 'היום',
      count: todayApplied.filter((r) => r.openCount > 0).length,
      note: 'הגשת היום לחברה שאתה מכיר בה מישהו. ההגשה עוד על השולחן אצלם, '
        + 'והודעה אחת היום מרימה אותה מהערימה. לחץ "פנייה" ליד מי שתבחר, '
        + 'העתק, צרף את הקובץ שרשום, ושלח בלינקדאין או במייל.',
      panel: todayPanel,
    },
    {
      id: 'week',
      label: 'השבוע',
      count: appliedWeek.filter((r) => r.openCount > 0).length,
      note: 'הגשות משבעת הימים האחרונים שעוד לא פנית לאף אחד בחברה שלהן. '
        + 'אותה עבודה בדיוק כמו בטאב "היום", רק על מה שפספסת. מעבר לשבוע '
        + 'כבר מאוחר מדי, ולכן זה לא מופיע כאן.',
      panel: <AppliedList rows={appliedWeek} />,
    },
    {
      id: 'email',
      label: 'במייל',
      count: picks.filter((p) => p.contact.email && !p.contact.contacted_at).length,
      note: 'האנשים היחידים שיש להם כתובת מייל שמורה. כאן המערכת שולחת בשבילך: '
        + 'קרא את ההודעה, לחץ "שלח אלי לבדיקה" אם אתה רוצה לראות אותה אצלך קודם, '
        + 'ואז "שלח". קורות החיים מצורפים אוטומטית.',
      panel: <WarmPicker picks={picks} />,
    },
    {
      id: 'linkedin',
      label: 'בלינקדאין',
      count: picks.filter((p) => !p.contact.email && !p.contact.contacted_at).length,
      note: 'לאלה אין כתובת מייל, ולכן השליחה היא שלך: העתק את ההודעה, צרף את '
        + 'הקובץ שרשום בשורה, שלח בלינקדאין, ואז סמן "שנשלח" כדי שירד מהתור. '
        + 'חמישה עשר ביום זה כל התור בשלושה שבועות.',
      panel: <LinkedinQueue picks={picks} />,
    },
    {
      id: 'invites',
      label: 'אישר חברות',
      count: invites.length,
      note: 'מי שאישר את בקשת החברות שלך בלינקדאין ועוד לא קיבל ממך כלום. '
        + 'האישור עצמו הוא העילה לכתוב, ולכן ההודעה כאן אישית ובלי משרה: '
        + 'תודה, שתי שורות עליך, ושאלה אם יש אצלם משהו פתוח. העתק, צרף את '
        + 'הקובץ שרשום, שלח בלינקדאין, וסמן "שנשלח".',
      panel: <InviteQueue rows={invites} />,
    },
    {
      id: 'posters',
      label: 'מפרסמים',
      count: posters.filter((r) => !r.sentAt && !r.skippedAt).length,
      note: 'מי שפרסם בלינקדאין משרה שהגשת אליה. זה לא מכר שלך אלא מי שמחזיק '
        + 'את המשרה עצמה. למי שאתה מחובר אליו שלח הודעה עם הקובץ, ולמי שלא '
        + 'שלח קודם בקשת חברות עם הפתק, והקובץ בהודעה אחרי שהיא תאושר.',
      panel: <PosterQueue rows={posters} noPoster={noPosterCount} />,
    },
    {
      id: 'open',
      label: 'משרות פתוחות',
      count: freshCount,
      note: 'משרות שעוד לא הגשת אליהן, בחברות שאתה מכיר בהן מישהו. כאן הסדר '
        + 'הפוך: קודם מגישים דרך הכפתור, ואז פונים למכר כדי שההגשה לא תישאר '
        + 'בערימה.',
      panel: openJobsPanel,
    },
  ];

  return (
    <main>
      <h2>דרך מישהו שאתה מכיר</h2>

      <p className="screen-note">
        ‏540 הגשות קרות הביאו 22 פתיחות ושתי שיחות. כל מה שכאן הוא בחברות שאתה
        מכיר בהן מישהו אישית. כל טאב הוא עבודה אחת, והמספר עליו הוא כמה נשאר בה.
        {' '}בכל טאב: מהחדש לישן לפי תאריך המשרה או ההגשה. מה שכבר טופל יורד למטה.
      </p>

      {/* 14.11.2026: חזרה לחדר המצב. שאול: "אלה שני המקומות שאני עובד
          איתם", ושני המעברים צריכים להיות לחיצה אחת ומיידיים. */}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '10px 0 12px' }}>
        <Link
          href="/"
          prefetch
          className="apply"
          style={{
            flex: 1, textAlign: 'center', padding: '.7em',
            fontSize: '.9rem', fontWeight: 800,
          }}
        >
          ← חזרה לחדר המצב
        </Link>
        <Refresh />
      </div>

      {/* ראשון, לפני הטאבים: תגובה שממתינה קודמת לכל פנייה שלא יצאה. */}
      <ReplyBanner rows={replies} />

      <WarmTabs tabs={tabs} initial={searchParams.tab} />
    </main>
  );
}
