import { loadBlacklist } from '@/lib/blacklist';
import { companyKey } from '@/lib/contacts';
import { postingKey, reqNumber } from '@/lib/dedupe';

/**
 * רשימת הלקוחות של ה-CRM: אנשי קשר ומגייסים, החברה שלהם, והמשרות בחברה.
 *
 * 26.11.2026. שאול: "כל מידע קיים, זה רק איך להציג". לכן אין כאן טבלה חדשה
 * ואין כתיבה. הכול נגזר מ-contacts, gold_recruiters, matches ו-applications,
 * באותם תנאים שבהם משתמשים שאר המסכים. הסטטוסים לא נשמרים: הם מחושבים בכל
 * טעינה, כדי שלא יתנתקו מהמציאות כמו `manual_dup`.
 */
/** מעל מספר הגשות כזה בלי מענה לאותה חברה, ממליצים לפנות ישירות ולא להגיש עוד. */
export const SILENT_LIMIT = 3;
/** הערה שנכתבת על הגשה כשהמשרה עצמה נסגרה (ולא שנדחה). */
export const CLOSED_NOTE = 'המשרה נסגרה';
/** מי שאישר חברות וממתין למכתב עם קורות חיים. אותו תנאי בדיוק כמו הצעד הבא 'לשלוח הודעה' אחרי אישור: מקור אחד לבית ולמסך הלקוחות. */
export const isAcceptedWaiting = (c: Client) => c.kind === 'contact' && c.status === 'friend' && !!c.acceptedAt && Date.now() - Date.parse(c.acceptedAt) < 30 * 864e5 && !c.contactedAt && !c.repliedAt && !!c.next && !c.next.startsWith('מחכה');

export const STAGES = ['משרה פתוחה', 'נשלחה הודעה', 'ענתה', 'הוגשה', 'שיחה נקבעה', 'ראיון', 'נסגרה'] as const;

export type ClientJob = {
  id: string; title: string; company: string; url: string | null;
  stage: number; ageDays: number | null; applied: boolean;
  /** מפתח איחוד: מזהה לינקדאין כשיש, אחרת מזהה המשרה. */
  dk: string;
  /** מתי המשרה נראתה לראשונה, לסדר מהחדש לישן. */
  seenAt: string | null;
  /** תאריך הפרסום במקור (יום בלי שעה), כשהמקור מוסר אותו. */
  posted: string | null;
  /** הוגשה כבר משרה באותה חברה ובאותה כותרת (עותק אחר של אותה מודעה): תאריך ההגשה. סימון לקריאה בלבד, כמו במסכים האחרים. */
  priorApplied: string | null;
  /** ההגשה הקודמת נושאת אותו מספר דרישה בכותרת (באותה חברה): פורסמה מחדש, לא רק "כנראה". */
  priorSame: boolean;
  /** ויתרת (לא מגיש) על משרה באותה חברה ובאותה כותרת, מלוח אחר. מסומן ולא מוסתר. */
  priorDismissed: boolean;
  /** נמצאה בחברה של מגייסת שביקשו ממנה חברות (sync/requested_jobs.py). */
  viaRequest: boolean;
  /** מי שלינקדאין מציגה כמפרסמת המודעה (jobs.recruiter_name). לא איש קשר: אין לה שורה ב-contacts. */
  posterName: string | null;
  posterUrl: string | null;
  location: string | null;
  /** ימים מאז ההגשה, רק למשרה שהוגשה. */
  alsoDirect: boolean; viaInternal: boolean; appliedDays: number | null; appliedAt: string | null; followupAt: string | null; silent: boolean;
  /** מזהה שורת ההגשה, כדי לרשום ראיון או סגירה. */
  appId: string | null; closed: boolean;
  /** למה נסגרה: נדחה, המשרה נסגרה או הצעה. */
  closeReason: string | null;
};
export type Client = {
  id: string; kind: 'contact' | 'gold' | 'prior';
  name: string; title: string | null; company: string | null; companyKey: string; website?: string | null;
  profile: string | null; email: string | null; phone: string | null;
  group: 'recruiter' | 'dev' | 'other';
  status: 'none' | 'requested' | 'friend';
  jobs: ClientJob[]; stage: number;
  next: string | null; urgent: boolean; replyText: string | null; replyDraft?: string | null; replyUrl?: string | null;
  /** כמה הגשות לחברה הזאת נשארו בלי מענה. */
  silentCount: number;
  /** סומן "לא לפנות" (או ויתור בפנייה הרחבה): אין צעד הבא עד שמחזירים. */
  skipped?: boolean;
  /** "הסר לעכשיו": מוסתר מהרשימה עד שתיפתח בחברה משרה חדשה, אחרי הרגע שהוסר. */
  snoozed?: boolean;
  note: string | null; connectedOn: string | null; acceptedAt: string | null;
  contactedAt: string | null; repliedAt: string | null;
  /** המשרה (מפתח dk) שעליה סומן שפנית אליו. מציג ב"הוגשה דרך". */
  lastJobDk?: string | null;
  /** הפעילות האחרונה סביב הלקוח: משרה פתוחה חדשה, תגובה, אישור חברות או פנייה. */
  activityAt: string;
};

export const REC = /recruit|talent|\bhr\b|human resources|acquisition|sourcer|גיוס|משאבי אנוש|מגייס/i;
export const DEV = /\bcto\b|vp r&d|vp eng|head of (r&d|eng|dev)|engineering manager|director of eng|מנהל פיתוח|סמנכ"ל פיתוח|מנהל ה?מחקר|r&d manager/i;

async function pageAll(build: (from: number, to: number) => any, size = 1000, cap = 8000): Promise<any[]> {
  // 30.11.2026: כל עמוד הוא נסיעת רשת למסד. ארבעה עמודים יוצאים יחד במקום אחד אחרי השני, ועוצרים כשעמוד חזר חלקי.
  const out: any[] = [];
  const WAVE = 4;
  for (let from = 0; from < cap; from += size * WAVE) {
    const starts = Array.from({ length: WAVE }, (_, i) => from + i * size).filter((f) => f < cap);
    const results = await Promise.all(starts.map((f) => build(f, f + size - 1)));
    let last = false;
    for (const { data, error } of results) {
      if (error) throw new Error(error.message);
      out.push(...(data ?? []));
      if (!data || data.length < size) { last = true; break; }
    }
    if (last) break;
  }
  return out;
}

/** חברה עם משרה פתוחה ומתאימה, ובלי אף איש קשר, מגייס או בקשה במערכת. */
/** שורה במסך "לפי משרה": משרה פתוחה אחת, והלקוחות בחברה שלה. אין כאן עותק של מצב: המצב נשאר על הלקוח ועל המשרה. */
export type FeedItem = { job: ClientJob; key: string; company: string; clientIds: string[]; website?: string | null };
export type Orphan = { company: string; website?: string | null; jobs: { id: string; title: string; url: string | null; ageDays: number | null }[] };

export async function loadClients(sb: any): Promise<{ clients: Client[]; orphans: Orphan[]; feed: FeedItem[]; error?: string; perf?: Record<string, number> }> {
  // 7.12.2026: זמן כל שאילתה בנפרד, כדי שיהיה אפשר לראות מה איטי. מוצג ב-?perf=1.
  const perf: Record<string, number> = {};
  const T0 = Date.now();
  const tm = <X,>(name: string, p: Promise<X>): Promise<X> => { const t = Date.now(); return p.then((r) => { perf[name] = Date.now() - t; return r; }); };
  try {
    const since = new Date(Date.now() - 30 * 864e5).toISOString();
    const [bl, contacts, gold, matches, apps, aliasRows, dismissedRows, prior, siteRows] = await Promise.all([
      tm('blacklist', loadBlacklist(sb)),
      tm('contacts', pageAll((a, b) => sb.from('contacts')
        .select('id, full_name, title, company, company_key, linkedin_url, email, phone, note, connected_on, contacted_at, replied_at, '
          + 'reply_done_at, reply_text, reply_draft, reply_url, first_pitch_at, li_seen_at, invite_accepted_at, left_company_at, last_job_id, skipped_at, snoozed_at')
        .order('id').range(a, b))),
      tm('gold', pageAll((a, b) => sb.from('gold_recruiters')
        .select('id, company_id, full_name, headline, profile_url, contacted_at, skipped_at, companies(name)')
        .order('id').range(a, b))),
      // 7.12.2026, שאול: "כל שמירה לוקחת המון זמן". השאילתה הזאת עברה דרך matches (20,000 שורות, חמש גרסאות לכל משרה)
      // ולקחה בממוצע שנייה, עד שבע, ב-6,000 קריאות, ובכל שמירה היא רצה מחדש. התוצאה היא 131 משרות. עכשיו היא קוראת
      // ישירות מ-jobs, שהאינדקס שלה כבר מכסה את התנאים. אין אף משרה פתוחה בלי שורת התאמה (נמדד), ו-score.py משלים תוך שעה.
      tm('jobs', pageAll((a, b) => sb.from('jobs')
        .select('id, title, company, url, first_seen, posted, location, on_target, dismissed_at, closed_at, via_request, recruiter_name, recruiter_url')
        .eq('on_target', true).is('dismissed_at', null).is('closed_at', null)
        .gte('first_seen', since).order('id').range(a, b), 1000, 4000)
        .then((rows: any[]) => rows.map((j) => ({ jobs: j })))),
      tm('applications', pageAll((a, b) => sb.from('applications')
        .select('id, job_id, status, stage, sent_at, note, followup_at, channel, also_direct, jobs(id, title, company, url, first_seen, posted, via_request)').order('id').range(a, b))),
      tm('aliases', pageAll((a, b) => sb.from('company_aliases').select('alias_key, company_key').range(a, b))),
      tm('dismissed', pageAll((a, b) => sb.from('jobs').select('id, title, company').not('dismissed_at', 'is', null).gte('first_seen', since).order('id').range(a, b)).catch(() => [])),
      tm('prior', pageAll((a, b) => sb.from('prior_requests').select('slug, full_name, title, company, sent_on').order('slug').range(a, b)).catch(() => [])),
      // 9.12.2026, שאול: "לינק על כל שם חברה שיביא אותי לאתר הבית". כתובת האתר מהמאגר, לפי מפתח החברה.
      tm('sites', pageAll((a, b) => sb.from('companies').select('company_key, website').not('website', 'is', null).order('company_key').range(a, b)).catch(() => [])),
    ]);
    const siteBy = new Map<string, string>((siteRows as any[]).map((r) => [r.company_key, r.website]));

    const dismissedPosting = new Set<string>((dismissedRows as any[]).map((r) => postingKey(r.company, r.title)));
    const alias = new Map<string, string>(aliasRows.map((r: any) => [r.alias_key, r.company_key]));
    const keyOf = (name?: string | null) => { const k = companyKey(name); return k ? (alias.get(k) ?? k) : ''; };

    // משרות לפי חברה: פתוחות ומתאימות, ועוד כל משרה שהוגש אליה.
    const jobsByCo = new Map<string, Map<string, ClientJob>>();
    const dkById = new Map<string, string>();
    // אותה חברה ואותה כותרת כבר הוגשה (מודעה שהגיעה מלוח אחר בכתובת אחרת). מסומנת ולא מוסתרת: ההחלטה שלו.
    const appliedPosting = new Map<string, string>();
    const appliedIds = new Set<string>();
    const appliedReq = new Map<string, string>();
    for (const a of apps as any[]) {
      if (a.job_id) appliedIds.add(a.job_id);
      if (a.jobs?.company && a.jobs?.title) appliedPosting.set(postingKey(a.jobs.company, a.jobs.title), a.sent_at ?? '');
      const rn = reqNumber(a.jobs?.title); const ck = keyOf(a.jobs?.company);
      if (rn && ck) appliedReq.set(ck + '|' + rn, a.sent_at ?? '');
    }
    const put = (j: any, applied: boolean, status?: string | null, stage?: string | null, sentAt?: string | null, appId?: string | null, note?: string | null, followupAt?: string | null, internal = false, alsoDirect = false) => {
      if (!j?.id) return;
      // 7.12.2026: חברה ברשימה השחורה לא מוצגת. משרה שכבר הוגשה אליה נשארת, כי זה היסטוריה.
      if (!applied && bl.size && (bl.has(companyKey(j.company)) || bl.has(keyOf(j.company)))) return;
      // 27.11.2026: משרה בלי שם חברה (דיאלוג, SQLink) קיבלה מפתח ריק ונעלמה מהמסך. עכשיו כל אחת היא שורה נפרדת בחברות בלי איש קשר.
      const k = keyOf(j.company) || (applied ? '' : '__nc:' + j.id); if (!k) return;
      const m = jobsByCo.get(k) ?? new Map<string, ClientJob>();
      // אותה משרה בלינקדאין יכולה להיכנס פעמיים עם כותרת שונה ואותו מזהה בסוף הכתובת (AMAREL, 26.11.2026).
      const li = typeof j.url === 'string' ? j.url.match(/linkedin\.com\/jobs\/view\/[^?#]*?(\d{8,})\/?(?:[?#]|$)/) : null;
      const dk = li ? 'li:' + li[1] : j.id;
      dkById.set(j.id, dk);
      const prev = m.get(dk);
      const closed = applied && (status === 'rejected' || status === 'offer');
      const st = closed ? 7 : applied ? (stage === 'interview' || status === 'interview' ? 6 : stage === 'call' || status === 'conversation' ? 5 : 4) : 1;
      const closeReason = !closed ? null : status === 'offer' ? 'הצעה' : note === CLOSED_NOTE ? 'המשרה נסגרה' : 'נדחה';
      if (!prev || st > prev.stage) {
        m.set(dk, {
          id: j.id, dk, viaRequest: !!j.via_request, posterName: j.recruiter_name ?? null, posterUrl: j.recruiter_url ?? null, seenAt: j.first_seen ?? null, posted: j.posted ?? null, location: j.location ?? null,
          priorApplied: !applied && !appliedIds.has(j.id) ? (appliedPosting.get(postingKey(j.company, j.title)) ?? (reqNumber(j.title) ? appliedReq.get(keyOf(j.company) + '|' + reqNumber(j.title)) ?? null : null)) : null, priorSame: !applied && !appliedIds.has(j.id) && !!reqNumber(j.title) && appliedReq.has(keyOf(j.company) + '|' + reqNumber(j.title)), priorDismissed: !applied && !appliedIds.has(j.id) && dismissedPosting.has(postingKey(j.company, j.title)), title: j.title, company: j.company, url: j.url ?? null, applied, stage: st,
          appliedDays: applied && sentAt ? Math.max(0, Math.round((Date.now() - new Date(sentAt).getTime()) / 864e5)) : null,
          alsoDirect: applied && alsoDirect, viaInternal: applied && internal, appliedAt: applied ? (sentAt ?? null) : null, followupAt: applied ? (followupAt ?? null) : null,
          silent: applied && status === 'silent', appId: appId ?? null, closed, closeReason,
          ageDays: j.first_seen ? Math.max(0, Math.round((Date.now() - new Date(j.first_seen).getTime()) / 864e5)) : null,
        });
      }
      jobsByCo.set(k, m);
    };
    for (const m of matches) put(m.jobs, false);
    for (const a of apps) put(a.jobs, true, a.status, a.stage, a.sent_at, a.id, a.note, a.followup_at, a.channel === 'internal', !!a.also_direct);

    type Extra = 'note' | 'connectedOn' | 'acceptedAt' | 'contactedAt' | 'repliedAt';
    // מי שכבר קיבל ממנו פנייה ראשונה (גל מאי) או שיש איתו שיחה: לא מציעים לו הודעה כללית נוספת.
    const pitched = new Set<string>();
    // 26.11.2026, שאול: משרה אחת בחברה מוצעת לכל מי שמכיר שם, ומרגע שסימן "שלחתי" אצל אחד, אצל השאר הצעד נעלם.
    // רק פנייה שנרשמה עם משרה (last_job_id) סופרת. פנייה כללית בלי משרה לא מכסה אף משרה.
    const via = new Map<string, { id: string; name: string }>();
    const viaCo = new Map<string, { id: string; name: string }>();
    for (const c of contacts as any[]) {
      if (!c.contacted_at || !c.last_job_id || c.skipped_at || c.left_company_at) continue;
      const k = dkById.get(c.last_job_id) ?? c.last_job_id;
      if (!via.has(k)) via.set(k, { id: 'c:' + c.id, name: c.full_name ?? '' });
      // 29.11.2026, שאול: פנה למגייסת על משרה אחת ואין תגובה, ועכשיו יש משרה נוספת באותה חברה. לא פונים שוב לאחרים: כל משרה פתוחה בחברה מחכה, ורק שבועיים. אחרי זה הפולו אפ, ואז אפשר לעבור לאיש אחר.
      const ck = keyOf(c.company) || (c.company_key ?? '');
      if (ck && !c.replied_at && Date.now() - Date.parse(c.contacted_at) < 14 * 864e5 && !viaCo.has(ck)) viaCo.set(ck, { id: 'c:' + c.id, name: c.full_name ?? '' });
    }
    const mk = (base: Omit<Client, 'jobs' | 'stage' | 'next' | 'urgent' | 'companyKey' | 'silentCount' | 'activityAt' | Extra> & Partial<Pick<Client, Extra>> & { companyKey: string },
                contactedJobId: string | null, contacted: boolean, replied: boolean, urgent: boolean): Client => {
      const jobs = [...(jobsByCo.get(base.companyKey)?.values() ?? [])];
      for (const j of jobs) {
        if (j.stage === 1 && contacted && (!contactedJobId || contactedJobId === j.id)) j.stage = replied ? 3 : 2;
      }
      // מהחדש לישן (27.11.2026, שאול). הסדר לא משפיע על השלב, שמחושב בנפרד.
      // משרות פתוחות קודם (28.11.2026, שאול: "משרות פתוחות באותו אריח לא מוצגות ראשונות"), ובתוכן מהחדש לישן.
      const isOpenJob = (j: ClientJob) => !j.applied && !j.closed;
      jobs.sort((a, b) => Number(isOpenJob(b)) - Number(isOpenJob(a)) || (b.seenAt ?? '').localeCompare(a.seenAt ?? ''));
      // משרה שנסגרה לא מקדמת את הלקוח: הוא מתקדם לפי המשרה החיה הרחוקה ביותר.
      const live = jobs.filter((j) => !j.closed);
      const stage = live.length ? live.reduce((s, j) => Math.max(s, j.stage), 0) : jobs.length ? 7 : 0;
      const openAll = jobs.filter((j) => !j.applied);
      const covered = (j: ClientJob) => { const v = via.get(j.dk) ?? viaCo.get(base.companyKey); return !!v && v.id !== base.id; };
      const open = openAll.filter((j) => !covered(j));
      const coveredBy = openAll.length && !open.length ? (via.get(openAll[0].dk) ?? viaCo.get(base.companyKey))?.name ?? '' : '';
      const silentCount = jobs.filter((j) => j.silent).length;
      let next: string | null = null;
      if (base.kind === 'prior') next = null; // בקשה מלפני חודשים שלא אושרה: אין מה לעשות איתה מעבר לעקוב
      else if (urgent) next = 'ענתה: לענות לה';
      else if (silentCount >= SILENT_LIMIT && !(base.contactedAt ?? null)) next = 'פנה ישירות, לא להגיש עוד';
      else if (base.status === 'requested') next = 'מחכה לאישור חברות';
      else if (coveredBy) next = `מחכה: פנית דרך ${coveredBy}`;
      else if (open.length && base.status === 'none') next = 'לשלוח בקשת חברות';
      else if (open.length && !contacted) next = 'לשלוח הודעה';
      // מנהל פיתוח או מגייס/ת חבר בלי משרה פתוחה: הודעת היכרות כללית, שמבקשת שיזכור אותו. לא כשכבר פנה אליו.
      else if (!open.length && base.kind === 'contact' && (base.group === 'dev' || base.group === 'recruiter') && base.status === 'friend' && !contacted && !replied && !pitched.has(base.id)) next = 'לשלוח הודעה';
      // 28.11.2026, שאול: מי שאישר חברות מקבל מכתב עם קורות חיים. הצעד הבא הוא כאן ולא במסך מכרים הישן. גל מאי לא חוסם: מכתב תודה על אישור הוא לא הפנייה הראשונה.
      else if (base.kind === 'contact' && base.status === 'friend' && base.acceptedAt && Date.now() - Date.parse(base.acceptedAt) < 30 * 864e5 && !contacted && !replied) next = 'לשלוח הודעה';
      else if (open.length && contacted && !replied) next = 'מחכה לתשובה';
      const full = { note: null, connectedOn: null, acceptedAt: null, contactedAt: null, repliedAt: null, ...base };
      const newestOpen = jobs.filter((j) => !j.applied && !j.closed).map((j) => j.seenAt ?? '').sort().pop() ?? '';
      const activityAt = [newestOpen, full.repliedAt ?? '', full.acceptedAt ?? '', full.contactedAt ?? '', full.connectedOn ?? ''].sort().pop() ?? '';
      return { ...full, silentCount, jobs, stage, next, urgent, activityAt };
    };

    // 26.11.2026, שאול: ויתור על כל אנשי הקשר של חברה הוא ויתור על המשרה, לא על האנשים. חברה עם שניים ומעלה, כולם מסומנים.
    const coTotal = new Map<string, number>(); const coSkipped = new Map<string, number>();
    for (const c of contacts as any[]) {
      if (c.left_company_at) continue;
      const k = keyOf(c.company) || (c.company_key ?? ''); if (!k) continue;
      coTotal.set(k, (coTotal.get(k) ?? 0) + 1);
      if (c.skipped_at) coSkipped.set(k, (coSkipped.get(k) ?? 0) + 1);
    }
    const out: Client[] = [];
    for (const c of contacts as any[]) {
      if (c.first_pitch_at || c.li_seen_at) pitched.add('c:' + c.id);
      if (c.left_company_at) continue;
      const k = keyOf(c.company) || (c.company_key ?? '');
      const t = `${c.title ?? ''}`;
      const group = DEV.test(t) ? 'dev' : REC.test(t) ? 'recruiter' : 'other';
      const replied = !!c.replied_at;
      out.push(mk({
        id: 'c:' + c.id, kind: 'contact', name: c.full_name ?? '', title: c.title ?? null,
        company: c.company ?? null, companyKey: k, profile: c.linkedin_url ?? null,
        email: c.email ?? null, phone: c.phone ?? null, group, status: 'friend',
        replyText: replied && !c.reply_done_at ? (c.reply_text ?? null) : null,
        replyDraft: replied && !c.reply_done_at ? (c.reply_draft ?? null) : null,
        replyUrl: replied && !c.reply_done_at ? (c.reply_url ?? null) : null,
        note: c.note ?? null, connectedOn: c.connected_on ?? null, acceptedAt: c.invite_accepted_at ?? null,
        contactedAt: c.contacted_at ?? null, repliedAt: c.replied_at ?? null,
        lastJobDk: c.last_job_id ? (dkById.get(c.last_job_id) ?? c.last_job_id) : null,
      }, c.last_job_id ?? null, !!c.contacted_at, replied, replied && !c.reply_done_at));
      // "לא לפנות" נכתב ל-skipped_at. בלי זה הלחיצה לא שינתה כלום על המסך אחרי רענון (26.11.2026).
      // תגובה שממתינה לתשובה נשארת: היא קודמת לסימון.
      const last = out[out.length - 1];
      // ויתור על כולם חל רק כשיש משרה פתוחה: אז האנשים חוזרים לצעד הבא. בלי משרה פתוחה הוויתור נשאר.
      const waivedAll = (coTotal.get(k) ?? 0) >= 2 && coSkipped.get(k) === coTotal.get(k) && last.jobs.some((j) => !j.applied && !j.closed);
      if (c.skipped_at && !waivedAll) last.skipped = true;
      if (c.skipped_at && !waivedAll && !last.urgent) last.next = null;
      // 2.12.2026, שאול: "הסר לעכשיו". חוזר רק כשנכנסה משרה פתוחה, שלא הוגשה, ונראתה אחרי הרגע שהוסר. תגובה שממתינה קודמת.
      if (c.snoozed_at && !last.urgent && !last.skipped) {
        const back = last.jobs.some((j) => !j.applied && !j.closed && (j.seenAt ?? '') > c.snoozed_at);
        if (!back) { last.snoozed = true; last.next = null; }
      }
    }
    // אותו אדם כחבר וגם כבקשה: החבר גובר. זיהוי לפי פרופיל, ובלעדיו לפי שם וחברה.
    const slug = (u?: string | null) => { try { return decodeURIComponent((u ?? '').split('/in/')[1]?.split(/[/?#]/)[0] ?? '').toLowerCase(); } catch { return ''; } };
    const haveSlug = new Set(out.map((c) => slug(c.profile)).filter(Boolean));
    const haveNameCo = new Set(out.map((c) => `${c.name.trim().toLowerCase()}|${c.companyKey}`));
    for (const g of gold as any[]) {
      if (g.skipped_at) continue;
      if (haveSlug.has(slug(g.profile_url)) && slug(g.profile_url)) continue;
      if (haveNameCo.has(`${(g.full_name ?? '').trim().toLowerCase()}|${keyOf(g.companies?.name ?? '')}`)) continue;
      const name = g.companies?.name ?? '';
      out.push(mk({
        id: 'g:' + g.id, kind: 'gold', name: g.full_name ?? '', title: g.headline ?? null,
        company: name || null, companyKey: keyOf(name), profile: g.profile_url ?? null,
        email: null, phone: null, group: DEV.test(g.headline ?? '') ? 'dev' : 'recruiter',
        status: g.contacted_at ? 'requested' : 'none', replyText: null,
      }, null, false, false, false));
    }
    // גל מאי: מי שקיבל בקשה או הודעה לפני חודשים ולא אישר. מי שכבר חבר או בבקשה פעילה לא נכפל.
    const known = new Set(out.map((c) => slug(c.profile)).filter(Boolean));
    for (const r of prior as any[]) {
      if (known.has(r.slug)) continue;
      out.push(mk({
        id: 'p:' + r.slug, kind: 'prior', name: r.full_name ?? '', title: r.title ?? null,
        company: r.company ?? null, companyKey: keyOf(r.company ?? ''),
        profile: `https://www.linkedin.com/in/${encodeURIComponent(r.slug)}`,
        email: null, phone: null, group: DEV.test(r.title ?? '') ? 'dev' : REC.test(r.title ?? '') ? 'recruiter' : 'other',
        status: 'none', replyText: null, note: `בקשה או הודעה נשלחה ב-${r.sent_on ?? 'מאי'}, ולא אושרה`,
      }, null, false, false, false));
    }
    // 26.11.2026, שאול: משרה בחברה בלי אף לקוח לא יורדת בין הכיסאות. מחושב, לא נשמר.
    const haveCo = new Set(out.map((c) => c.companyKey).filter(Boolean));
    const orphans: Orphan[] = [];
    for (const [k, m] of jobsByCo) {
      if (haveCo.has(k)) continue;
      const open = [...m.values()].filter((j) => !j.applied && !j.closed);
      if (!open.length) continue;
      open.sort((a, b) => (a.ageDays ?? 999) - (b.ageDays ?? 999));
      orphans.push({ website: siteBy.get(k) ?? null, company: open[0].company || `ללא שם חברה (${open[0].title})`, jobs: open.map((j) => ({ id: j.id, title: j.title, url: j.url, ageDays: j.ageDays })) });
    }
    orphans.sort((a, b) => (a.jobs[0].ageDays ?? 999) - (b.jobs[0].ageDays ?? 999));
    // 27.11.2026, שאול: "אמת אחת". כל המשרות הפתוחות מהחדשה לישנה לפי תאריך הפרסום, וכל אחת
    // מצביעה על אותם לקוחות ואותה משרה שבמסך הלקוחות. לא נשמר ולא מחושב מצב נוסף.
    const byCo = new Map<string, string[]>();
    for (const c of out) if (c.companyKey) byCo.set(c.companyKey, [...(byCo.get(c.companyKey) ?? []), c.id]);
    const feed: FeedItem[] = [];
    for (const [k, m] of jobsByCo) for (const j of m.values()) {
      // 28.11.2026, שאול: משרה שכבר הוגשה ונמצאת בתהליך נשארת מוצגת, מוחשכת, כדי שיבין שהיא בטיפול. רק הגשות מ-30 הימים האחרונים.
      if (j.closed) continue;
      if (j.applied && (j.appliedDays === null || j.appliedDays > 30)) continue;
      feed.push({ job: j, key: k, company: j.company || 'ללא שם חברה', clientIds: byCo.get(k) ?? [], website: siteBy.get(k) ?? null });
    }
    const day = (j: ClientJob) => new Date(j.posted ? `${j.posted}T00:00:00` : (j.seenAt ?? 0)).setHours(0, 0, 0, 0);
    feed.sort((a, b) => day(b.job) - day(a.job) || (b.job.seenAt ?? '').localeCompare(a.job.seenAt ?? ''));
    perf.queries_done_at = perf.queries_done_at ?? 0; perf.total = Date.now() - T0;
    for (const c of out) if (c.companyKey) c.website = siteBy.get(c.companyKey) ?? null;
    return { clients: out, orphans, feed, perf };
  } catch (e: any) {
    return { clients: [], orphans: [], feed: [], error: String(e?.message ?? e) };
  }
}

/**
 * 7.12.2026, שאול: "כל שמירה לוקחת המון זמן". מסכי "לפי משרה" קיבלו את כל 2,800 הלקוחות, כל אחד עם עותק של משרות החברה
 * שלו: 3.3MB שנשלחים מחדש אחרי כל שמירה. הם צריכים רק את מי שמוצמד למשרה ברשימה, והמשרות כבר נמצאות ב-feed.
 */
export function slimForJobs(clients: Client[], feed: FeedItem[]): Client[] {
  const need = new Set<string>();
  for (const f of feed) for (const id of f.clientIds) need.add(id);
  return clients.filter((c) => need.has(c.id)).map((c) => ({ ...c, jobs: [] }));
}

/**
 * 7.12.2026: כל חברה עם N אנשי קשר שלחה N עותקים של אותן משרות. בשליחה לדפדפן כל משרה נשלחת פעם אחת (pool),
 * ולכל לקוח רק רשימת מפתחות. בצד הלקוח מחזירים אותה לצורה המקורית, ולכן שום רכיב לא משתנה.
 */
export type PackedClient = Omit<Client, 'jobs'> & { jobKeys: string[] };
export function packClients(clients: Client[]): { packed: PackedClient[]; pool: ClientJob[] } {
  const pool = new Map<string, ClientJob>();
  const packed = clients.map((c) => {
    const { jobs, ...rest } = c;
    for (const j of jobs) if (!pool.has(j.dk)) pool.set(j.dk, j);
    return { ...rest, jobKeys: jobs.map((j) => j.dk) };
  });
  return { packed, pool: [...pool.values()] };
}
export function unpackClients(packed: PackedClient[], pool: ClientJob[]): Client[] {
  const m = new Map(pool.map((j) => [j.dk, { ...j }]));
  return packed.map(({ jobKeys, ...rest }) => ({ ...rest, jobs: jobKeys.map((k) => m.get(k)!).filter(Boolean) }));
}
