// The referral message, assembled per job so that nothing has to be written
// from scratch. Shaul messages people he already knows, on LinkedIn or by
// email, and asks them to refer him internally. In English: the names, the
// companies and the job titles are all English anyway, and a Hebrew sentence
// with an English title glued into it reads worse than either language alone.
//
// 13.11.2026: the public Supabase bucket and cvUrl were removed. They pointed
// at three files uploaded on 29.9, six weeks before the versions were updated,
// and the two newest versions had no file there at all, so a Release Manager
// referral would have linked to the QA CV. The CV is attached now, from the
// row in cvs, and the only link in this file is gone.
//
// שם הקובץ שיש לשאול אצלו, בטלפון ובמחשב, לכל משפחת תפקידים.
//
// 13.11.2026, שאול: "את כל הקבצים יש לי גם בטלפון וגם במחשב, אתה לא
// צריך לשים כלום, אולי על כל מייל או הודעה לכתוב לי איזה קובץ לצרף
// בדיוק כמו שאנחנו עושים עם פייסבוק". זה מחליף גם את הקישור לדלי וגם
// את הרעיון לשמור את הקבצים במסד.
//
// השמות הם כפי שהקבצים נקראים אצלו. שינוי שם אצלו מחייב שינוי כאן.
//
// 24.11.2026, שאול: "change the file within the site for every job". קובץ אחד
// מאוחד לכל המשרות, Shaul_Mano.pdf. המפה נשארת כדי שהניקוד והכותרת ימשיכו
// להבדיל בין משפחות, ואם יחזרו קבצים נפרדים מחליפים רק את הערכים כאן.
const ONE_CV = 'Shaul_Mano.pdf';
const FILE_NAME: Record<string, string> = {
  qa: ONE_CV,
  program: ONE_CV,
  // 13.11.2026, שאול: "Project and release מחליף את Delivery".
  delivery: ONE_CV,
  release: ONE_CV,
  'project-release-manager': ONE_CV,
};

export function cvFileName(cvId?: string | null): string {
  return FILE_NAME[cvId ?? ''] ?? FILE_NAME.qa;
}

// משפחת קורות החיים לפי כותרת המשרה.
//
// 15.11.2026, שאול: "למה אתה כותב לי לצרף קוח של QA כאשר זאת משרת
// PROGRAM?" על Israel I&M Senior Project Manager ב-RINA.
//
// במסד הניקוד נכון, program מקבל 35 ו-qa מקבל 22, ובכל זאת על המסך
// הופיע קובץ ה-QA. **הסיבה היא ש-`cvFileName` נפל ל-qa בשקט** על כל
// מזהה שאינו במפה, ריק בכלל. נפילה שקטה לברירת מחדל היא בדיוק סוג
// השקט שהפיל כאן דברים לאורך כל 2026: אין שגיאה, יש קובץ לא נכון.
//
// מעכשיו הכותרת מכריעה כשהיא אומרת משהו ברור. זאת ההודעה שהוא עומד
// לשלוח על אותה משרה, ולכן הקובץ לא יכול לסתור אותה, בלי קשר למה
// שהשתבש בדרך.
const TITLE_FAMILY: [RegExp, string][] = [
  [/\b(qa|q\.a|quality|testing|test)\b|אבטחת איכות|בדיקות/i, 'qa'],
  [/\brelease\b|configuration\s*&?\s*release/i, 'release'],
  [/\b(delivery|professional services|implementation)\b/i, 'delivery'],
  // 22.11.2026: \b לא עובד לפני אותיות עבריות ב-JavaScript, ולכן "מנהל.ת פרויקטים" לא הותאם אף פעם.
  [/\b(project|program|programme|pmo)|תוכנית|פרויקט/i, 'program'],
];

export function cvFamilyForTitle(title?: string | null): string | null {
  const t = (title ?? '').trim();
  if (!t) return null;
  for (const [re, fam] of TITLE_FAMILY) {
    if (re.test(t)) return fam;
  }
  return null;
}

/**
 * הקובץ לצרף להודעה על משרה מסוימת.
 *
 * `cvId` הוא בחירת הניקוד, והוא עדיף כל עוד הוא לא סותר את הכותרת:
 * הניקוד יודע להבדיל בין program ל-project-release-manager, והכותרת
 * לא. אבל כשהוא סותר, או כשאין אותו, הכותרת מנצחת.
 */
export function cvFileFor(cvId: string | null | undefined, title?: string | null): string {
  const byTitle = cvFamilyForTitle(title);
  const known = cvId && FILE_NAME[cvId] ? cvId : null;
  if (!byTitle) return cvFileName(known);
  if (!known) return FILE_NAME[byTitle];
  // project-release-manager ו-program הם שניהם משפחת הפרויקטים.
  const famOf = (id: string) => (id === 'project-release-manager' ? 'program' : id);
  const agree = famOf(known) === byTitle
    || (byTitle === 'program' && famOf(known) === 'program');
  return agree ? FILE_NAME[known] : FILE_NAME[byTitle];
}

// כתובת המודעה, בצורה שאפשר לשלוח.
//
// 13.11.2026. לוחות ישראליים מקודדים את הכותרת בעברית לתוך הכתובת,
// והתוצאה היא עשר שורות של %D7%9E%D7%A0. שאול ראה את זה בהודעה
// שהמתינה לשליחה: "אתה צוחק עלי? כזה מייל אתה רוצה שאשלח?"
//
// בלינקדאין יש צורה קנונית קצרה: המזהה המספרי בסוף הכתובת מספיק,
// והיא נפתחת בדיוק לאותה מודעה. בלוחות אחרים מפענחים את הקידוד, מה
// שמחזיר עברית קריאה במקום סימנים.
export function cleanJobUrl(url?: string | null): string {
  const raw = (url ?? '').trim();
  if (!raw) return '';
  const li = raw.match(/linkedin\.com\/jobs\/view\/(?:.*?-)?(\d{6,})/);
  if (li) return `https://www.linkedin.com/jobs/view/${li[1]}`;
  try {
    const decoded = decodeURIComponent(raw);
    if (decoded.length < raw.length) return decoded;
  } catch {
    // כתובת עם קידוד שבור נשארת כמו שהיא.
  }
  return raw;
}

// שם החברה באנגלית.
//
// 13.11.2026. לוחות ישראליים מפרסמים שם דו לשוני: "Clal Insurance &
// Finance- כלל ביטוח ופיננסים", או "מרטנס | Mertens - מקבוצת מלם תים".
// בתוך הודעה באנגלית זה נראה שבור.
//
// ניקוי חד פעמי במסד כבר נוסה באותו יום, והסריקה הבאה כתבה מעליו את
// השם המקורי. לכן הניקוי קורה כאן, בכל בנייה של הודעה, ולא בנתונים.
//
// מחלקים לפי מפרידים ובוחרים את הקטע עם הכי הרבה אותיות לטיניות.
// חברה ששמה עברי בלבד נשארת כמו שהיא: תרגום שלה הוא ניחוש, ושם חברה
// שגוי גרוע משם בעברית.
export function englishCompany(name?: string | null): string {
  const raw = (name ?? '').trim();
  if (!raw || !/[A-Za-z]/.test(raw)) return raw;
  const parts = raw.split(/\s*[|\u2013\u2014\u00b7/]\s*|\s+-\s+|-\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length < 2) return raw;
  const latin = (s: string) => (s.match(/[A-Za-z]/g) ?? []).length;
  const best = parts.reduce((a, b) => (latin(b) > latin(a) ? b : a));
  return latin(best) ? best : raw;
}

// כותרת המשרה באנגלית.
//
// 13.11.2026, שאול: "הכל צריך להיות באנגלית, אם אתה מזהה עברית פשוט
// תתרגם לאנגלית". הפנייה לרייצ'ל בכלל יצאה עם "I'm attaching my CV for
// the מנהל.ת פרויקטים ארגון ושיטות position", עברית בתוך משפט באנגלית.
//
// שלושה מקורות, לפי סדר אמינות, ולא ניחוש:
//   1. הכותרת עצמה, כשהיא כבר לטינית.
//   2. foundFor, שם התפקיד באנגלית שבו המשרה נמצאה בחיפוש. זה המידע
//      הכי אמין שיש: זה בדיוק מה שהמערכת חיפשה כשהיא מצאה אותה.
//   3. טבלת ביטויים לכותרות שחוזרות בלוחות הישראליים.
// ואם כל אלה נכשלו, שם משפחת התפקידים לפי גרסת קורות החיים.
const HE = /[\u0590-\u05FF]/;

const HE_TITLE: Array<[RegExp, string]> = [
  [/ארגון\s*ו?שיטות/, 'Organization and Methods'],
  [/אבטחת\s*איכות/, 'QA'],
  [/בקרת\s*איכות/, 'Quality Control'],
  [/ראש\s*צוות/, 'Team Lead'],
  [/מנהל[\/.]?ת?\s*צוות/, 'Team Lead'],
  [/מנהל[\/.]?ת?\s*תוכני(ו?ת|ה)/, 'Program Manager'],
  [/מנהל[\/.]?ת?\s*פרויקטים/, 'Project Manager'],
  [/מנהל[\/.]?ת?\s*פרויקט/, 'Project Manager'],
  [/מנהל[\/.]?ת?\s*איכות/, 'Quality Manager'],
  [/מנהל[\/.]?ת?\s*שחרור(ים)?/, 'Release Manager'],
  [/מנהל[\/.]?ת?\s*תפעול/, 'Operations Manager'],
  [/מנהל[\/.]?ת?\s*פיתוח/, 'Development Manager'],
  [/מנהל[\/.]?ת?\s*מוצר/, 'Product Manager'],
];

const FAMILY: Record<string, string> = {
  qa: 'QA Manager',
  program: 'Project Manager',
  delivery: 'Delivery Manager',
  release: 'Release Manager',
  'project-release-manager': 'Project and Release Manager',
};

export function englishTitle(opts: {
  jobTitle: string;
  foundFor?: string | null;
  cvId?: string | null;
}): string {
  const raw = shortTitle(opts.jobTitle ?? '');
  if (raw && !HE.test(raw)) return raw;

  const found = (opts.foundFor ?? '').trim();
  if (found && !HE.test(found)) return found;

  for (const [re, en] of HE_TITLE) {
    if (re.test(opts.jobTitle ?? '')) {
      // "מנהל פרויקטים ארגון ושיטות" הוא שני ביטויים, ומחברים אותם
      // בסדר האנגלי: התחום ואחריו התפקיד.
      const domain = HE_TITLE.find(
        ([r, e]) => e !== en && r.test(opts.jobTitle ?? '') && !e.includes('Manager') && !e.includes('Lead'),
      );
      return domain ? `${domain[1]} ${en}` : en;
    }
  }
  // 15.11.2026: גם כאן נפילה שקטה ל-QA, והפעם היא קובעת את **נוסח
  // ההודעה** ולא רק את הקובץ. משרת Program בלי מזהה גרסה הייתה
  // מתוארת לנמען כ-QA Manager.
  return FAMILY[opts.cvId ?? '']
    ?? FAMILY[cvFamilyForTitle(opts.jobTitle) ?? '']
    ?? FAMILY.qa;
}

// מי שהוא עצמו מגייס.
//
// 12.11.2026 בלילה, שאול: "תסביר לי את הקונפליקט שאני מרגיש". מתוך
// ארבע הפניות שהיו בתור, שתיים היו לאנשים שהם עצמם מגייסים, וההודעה
// ביקשה מהם להעביר את קורות החיים למגייסים. זה נשמע כאילו לא טרחת
// לבדוק למי אתה כותב, וזה ההפך ממה שפנייה דרך מכר אמורה להשיג.
//
// למגייסת לא מבקשים להעביר הלאה. היא היעד, ומבקשים ממנה להסתכל.
const RECRUITER_RE = new RegExp(
  [
    'talent acquisition', 'recruit', 'sourcer', 'sourcing',
    'human resources', '\\bhr\\b', 'hrbp', 'people partner',
    'people operations', 'staffing',
    'גיוס', 'מגייס', 'מגייסת', 'משאבי אנוש',
  ].join('|'),
  'i',
);

export function isRecruiter(title?: string | null): boolean {
  return RECRUITER_RE.test(title ?? '');
}

// First name only. "Hi Yotam Cohen" reads like a form letter, which is the one
// thing this message cannot afford.
function firstName(full: string): string {
  return (full ?? '').trim().split(/\s+/)[0] ?? '';
}

// Boards publish titles like "Technical Program Manager Silicon Design
// Services and Strategic Extended Workforce". A whole line of corporate
// wording inside a three-line message buries the ask, so the title is cut at
// the first comma or bracket and capped at six words.
function shortTitle(title: string): string {
  const head = (title ?? '').split(/[,|(\u2013\u2014-]/)[0].trim();
  const words = head.split(/\s+/).filter(Boolean);
  return words.length > 6 ? words.slice(0, 6).join(' ') : head;
}

// 29.11.2026. איפה הוגשה המועמדות, לפי הכתובת של המודעה. הנוסח למגייסת
// אומר "הגשתי דרך לינקדאין" או "דרך קומיט", ואת זה אי אפשר לנחש: הכתובת
// היא הראיה היחידה. אתר החברה עצמו הוא ברירת המחדל.
export function appliedVia(url?: string | null): string {
  const u = (url ?? '').toLowerCase();
  if (u.includes('linkedin.com')) return 'LinkedIn';
  if (u.includes('comeet.')) return 'Comeet';
  if (u.includes('greenhouse.io')) return 'Greenhouse';
  if (u.includes('lever.co')) return 'Lever';
  if (u.includes('smartrecruiters.com')) return 'SmartRecruiters';
  if (u.includes('myworkdayjobs.com')) return 'Workday';
  return 'the company website';
}

export function referralMessage(opts: {
  contactName: string;
  company: string;
  jobTitle: string;
  cvId?: string | null;
  // התפקיד של איש הקשר עצמו, לא של המשרה. הוא קובע איזו בקשה מתאימה.
  contactTitle?: string | null;
  // שם התפקיד באנגלית שבו המשרה נמצאה בחיפוש.
  foundFor?: string | null;
  // הקישור למודעה עצמה.
  jobUrl?: string | null;
  attached?: boolean;
  /** המשרה כבר הוגשה. מוסיף את העובדה הזאת, כי היא הקרס החזק ביותר. */
  applied?: boolean;
  /** חברת השמה. שם אין "פנימית": הם המגייסים, ולא עובדים אצל המעסיק. */
  agency?: boolean;
  /** 29.11.2026: שני נוסחים לבחירה. direct = הגשתי דרך האתר, standard = הנוסח הרגיל. בלי ערך, הבחירה אוטומטית. */
  style?: 'direct' | 'standard';
}): string {
  // 12.11.2026, שאול הכתיב את המבנה מילה במילה: "הי שם, ראיתי שאתה
  // עובד בחברת שם החברה, אני מצרף את הקורות חיים שלי למשרת שם המשרה
  // ואשמח באם תוכל להעביר אותם פנימית למגייסים הרלוונטיים. המון תודה,
  // שאול."
  //
  // 13.11.2026: המשפט השלישי משתנה כשאיש הקשר הוא עצמו מגייס. אותו
  // מבנה, אותה פתיחה ואותה סגירה, רק הבקשה מתאימה למי שקורא אותה.
  const title = englishTitle(opts);
  const company = englishCompany(opts.company);
  // 13.11.2026. שאול הגיש ל-Aidoc, בלוק המכרים נעלם, והוא שאל "למה זה
  // לא מופיע במכרים?". משרה שהוגשה הוסרה משני המסכים, וזה היה הפוך
  // מהכוונה: מועמדות שכבר בתוך המערכת היא בדיוק מה שמכר יכול להרים.
  // בלי המשפט הזה הוא לא יודע שיש מה להרים.
  // 14.11.2026. שאול הצביע על SQLink: עשרה אנשי קשר, תשעה מהם מגייסים של
  // חברת ההשמה עצמה, וההודעה ביקשה מהם "להעביר פנימית למגייסים
  // הרלוונטיים". הם המגייסים הרלוונטיים, ואין אצלם "פנימית": הם לא
  // עובדים אצל המעסיק אלא מאיישים אצלו.
  const ask = opts.agency
    ? (opts.applied
        ? `I applied to the ${title} position you posted. I'm attaching my CV, and I would be glad to talk about whether it's a fit.`
        // בלי "I saw" פעמיים ברצף: השורה שמעל כבר פותחת ב-"I saw that you
        // work at". שתי אותן שתי מילים בשתי שורות עוקבות נקראות כמו תבנית.
        : `I'm interested in the ${title} position you're advertising. I'm attaching my CV, and I would be glad to talk about whether it's a fit.`)
    : opts.applied
    ? (isRecruiter(opts.contactTitle)
        ? `I applied to the ${title} position and I'm attaching my CV, so you have it directly.`
        : `I applied to the ${title} position, and I'm attaching my CV in case you can pass it on internally to the relevant recruiters.`)
    : (isRecruiter(opts.contactTitle)
        ? `I'm attaching my CV for the ${title} position, and I would be glad if you could take a look.`
        : `I'm attaching my CV for the ${title} position, and I would be glad if you could pass it on internally to the relevant recruiters.`);
  // 13.11.2026: הקישור למודעה. שלושת האנשים הראשונים שענו שאלו את אותה
  // שאלה בדיוק, "על איזו משרה", ואחד מהם כתב במפורש "if you can attach
  // the specific role you are interested in that will help". שם התפקיד
  // לבדו לא הספיק להם: בחברה גדולה יש כמה משרות דומות, והם צריכים
  // לדעת על איזו מודעה להעביר את הקובץ.
  //
  // בשורה נפרדת ולא בתוך המשפט, כדי שאפשר יהיה להעתיק אותה או ללחוץ
  // עליה בלי לקרוא את כל ההודעה.
  const link = cleanJobUrl(opts.jobUrl);
  // 29.11.2026, שאול: הגשתי דרך האתר ואני כותב למגייסת, אז הנוסח אחר.
  // בלי "ראיתי שאתה עובד ב...", ועם המקום שבו הוגש והקישור בשורה אחת.
  if (!opts.agency && (opts.style === 'direct' || (opts.applied && !opts.style && isRecruiter(opts.contactTitle)))) {
    const where = appliedVia(opts.jobUrl);
    return [
      `Hi ${firstName(opts.contactName)},`,
      `I applied to the ${title} position via ${where}${link ? ` ${link}` : ''}`,
      `I'm attaching my CV personally.`,
      `I would be glad if you could take a look.`,
      'Thanks,',
      'Shaul',
    ].join('\n');
  }
  const lines = [
    `Hi ${firstName(opts.contactName)},`,
    `I saw that you work at ${company}.`,
    ask,
  ];
  if (link) lines.push('', `The role: ${link}`);
  lines.push('', 'Thanks a lot,', 'Shaul');
  return lines.join('\n');
}

// ── פנייה למי שפרסם את המודעה ────────────────────────────────────────────────
//
// 13.11.2026, שאול: "על כל שליחה למשרה בלינקדאין אתה תמצא לי את המפרסם
// ותכניס אותי לשליחת הודעה פרטית".
//
// שתי הודעות שונות, ולא אחת, כי לינקדאין מתנהגת אחרת בכל מקרה: למי שאתה
// מחובר אליו אפשר לשלוח הודעה עם קובץ מצורף, ולמי שלא אפשר רק פתק בבקשת
// חברות, בלי קובץ ובמגבלת 200 תווים.

/** משווה שתי כתובות פרופיל: il.linkedin.com ו-www.linkedin.com הם אותו אדם. */
export function sameProfile(a?: string | null, b?: string | null): boolean {
  const norm = (u?: string | null) => (u ?? '')
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^[a-z]{2}\./, '')
    .replace(/^www\./, '')
    .split('?')[0]
    .replace(/\/+$/, '');
  const x = norm(a);
  return !!x && x === norm(b);
}

/** פתק בבקשת חברות. לינקדאין חותכת ב-200 תווים, ואין אפשרות לצרף קובץ. */
export function posterNote(opts: {
  contactName: string;
  company: string;
  jobTitle: string;
  foundFor?: string | null;
  cvId?: string | null;
}): string {
  const title = englishTitle(opts);
  const company = englishCompany(opts.company);
  // בלי בקשה ובלי קובץ: הפתק הזה קונה רק את החיבור. הבקשה עצמה נשלחת
  // בהודעה שאחריו, וכך היא לא נחתכת באמצע ולא נקראת כנדנוד.
  const note = `Hi ${firstName(opts.contactName)}, I applied to the ${title} role you posted at ${company}. Connecting so I can share my background with you directly. Thanks, Shaul`;
  return note.length <= 200 ? note
    : `Hi ${firstName(opts.contactName)}, I applied to the ${title} role you posted. Connecting so I can share my background directly. Thanks, Shaul`.slice(0, 200);
}

/** הודעה מלאה, למי ששאול כבר מחובר אליו. כאן אפשר לצרף את הקובץ. */
export function posterMessage(opts: {
  contactName: string;
  company: string;
  jobTitle: string;
  foundFor?: string | null;
  cvId?: string | null;
  jobUrl?: string | null;
  /** משרות נוספות של אותו מפרסם שהוגש אליהן. */
  alsoTitles?: string[];
}): string {
  const title = englishTitle(opts);
  const company = englishCompany(opts.company);
  const lines = [
    `Hi ${firstName(opts.contactName)},`,
    `I saw that you posted the ${title} position at ${company}, and I applied to it today.`,
    // הבקשה למפרסם היא להסתכל, לא להעביר הלאה: הוא זה שמחזיק את המשרה.
    `I'm attaching my CV, and I would be glad if you could take a look.`,
  ];
  // אותו אדם פרסם כמה משרות שהוגש אליהן. הודעה אחת שמזכירה את כולן, ולא
  // שתי הודעות לאותו אדם באותו יום.
  // דרך אותו ניקוי: בלעדיו ההודעה אמרה "Senior Project Manager" בשורה
  // אחת ו-"Technology Project Manager (38055)" בשורה אחרת, כלומר מספר
  // דרישה פנימי של החברה בתוך הודעה אישית.
  const also = (opts.alsoTitles ?? [])
    .filter(Boolean)
    .map((t) => englishTitle({ jobTitle: t }));
  if (also.length) {
    lines.push('', `I also applied to ${also.join(' and ')}, if either is a better fit.`);
  }
  const link = cleanJobUrl(opts.jobUrl);
  if (link) lines.push('', `The role: ${link}`);
  lines.push('', 'Thanks a lot,', 'Shaul');
  return lines.join('\n');
}

/**
 * המכתב למי שאישר בקשת חברות.
 *
 * 24.11.2026, שאול: ההודעה נקראה כמו של מנהל QA ולא עוזרת לו כשהוא מחפש
 * מנהל פרויקטים או שחרורים. הנוסח פותח עכשיו בניהול פרויקטים, תוכניות ושחרורים,
 * ו-QA הוא החצי השני.
 *
 * 15.11.2026, שאול: "מי שמאשר או מאשרת חברות, לשלוח לה או לו מכתב להגשת
 * קורות חיים כמו שאני שולח לכולם. המכתב צריך להיות יותר אישי עם התעניינות
 * למקרה שיש להם משרות פתוחות".
 *
 * **למה זה לא `referralMessage` ולא `posterMessage`.** שם יש משרה קונקרטית
 * שהוא הגיש אליה, וההודעה נשענת עליה. כאן אין משרה בכלל: האדם אישר בקשה
 * ותו לא, והעילה לכתוב היא האישור עצמו. הודעה שתמציא משרה תישמע מזויפת.
 *
 * ולכן המבנה הפוך: קודם תודה על האישור, אחר כך מי הוא בשתי שורות, ורק
 * אז השאלה. הקובץ מצורף בלי להתנות אותו בכלום, כדי שגם מי שלא עונה יישאר
 * איתו ביד.
 *
 * מגייסת מקבלת "אם יש אצלכם משהו פתוח", וכל אחד אחר מקבל "אם אתה שומע על
 * משהו". לבקש ממי שאינו מגייס משרה שאין לו זה לבקש ממנו טובה שהוא לא
 * יכול לתת.
 */
export function inviteMessage(opts: {
  contactName: string;
  title?: string | null;
}): string {
  const recruiter = isRecruiter(opts.title);
  const lines = [
    `Hi ${firstName(opts.contactName)},`,
    '',
    'Thanks for connecting.',
    '',
    // 9.12.2026, שאול: ההצגה מתואמת לקורות החיים החדשים. בלי שנות ניסיון, ועם התפקיד כפי שהוא שם:
    // QA Manager, Program Operations ב-Qmarkets.
    'A short introduction: I am a QA, project management and delivery leader in enterprise SaaS '
      + 'and cybersecurity. Most recently I was QA Manager, Program Operations '
      + 'at Qmarkets, owning delivery across 3+ product lines and a live '
      + 'portfolio of 70-120 enterprise customers, from quality and releases '
      + 'through customer implementations.',
    '',
    recruiter
      ? 'I am looking for my next role now: project, program or release '
        + 'management, or QA leadership. If anything open on your side could '
        + 'be a fit, I would be glad to hear about it.'
      : 'I am looking for my next role now: project, program or release '
        + 'management, or QA leadership. If you happen to hear of something '
        + 'that fits, I would appreciate you keeping me in mind.',
    '',
    // 9.12.2026, שאול: ההצעה לליווי חלקי (שנוספה ב-2.12) הוסרה גם מהמכתב הזה.
    'My CV is attached either way.',
    '',
    'Thanks,',
    'Shaul',
  ];
  return lines.join('\n');
}

/**
 * 9.12.2026, שאול: ליד "פתח" במסך החברים, כפתור "שלח הודעה" עם נוסח לשליחת קורות חיים למקרה שיש להם משרה.
 * הנמען כבר חבר, ולכן אין "Thanks for connecting" (זה של מי שאישר זה עתה). טיוטה בלבד: שום דבר לא נשלח בשמו.
 * מגייס: "אם יש אצלכם משהו פתוח". כל אחד אחר: "אם אתה שומע על משהו". שם החברה נכנס רק כשהוא ידוע.
 */
export function friendMessage(opts: { contactName: string; title?: string | null; company?: string | null; job?: string | null }): string {
  const recruiter = isRecruiter(opts.title);
  const co = (opts.company ?? '').trim();
  return [
    `Hi ${firstName(opts.contactName)},`,
    '',
    'I hope you are doing well. I am looking for my next role: project, program or release management, or QA leadership, '
      + 'in enterprise SaaS and cybersecurity. Most recently I was QA Manager, Program Operations at Qmarkets.',
    '',
    opts.job && co
      ? `I saw that ${co} has an open ${opts.job.trim()} position, and it looks like a close fit for my background. If you can pass my CV along or point me to the right person, I would be grateful.`
      : recruiter
      ? `If there is an open position${co ? ` at ${co}` : ' on your side'} that could fit, I would be glad to hear about it.`
      : `If there is an open position${co ? ` at ${co}` : ''} that could fit, or you happen to hear of one, I would appreciate you keeping me in mind.`,
    '',
    'I am attaching my CV.',
    '',
    'Thanks,',
    'Shaul',
  ].join('\n');
}

/**
 * הערה לבקשת חברות למי שמגייס בחברה (24.11.2026). הנמען הוא איש HR או מגייס.
 * **היא לא מציינת את שם המשרה**: המשרה שהובילה לחברה יכולה להיות Product
 * או כל דבר אחר, והפנייה היא על מה ששאול מחפש, ניהול תוכניות, פרויקטים,
 * שחרורים או הנהגת איכות. שאול: "המשרה פרודקט אבל הפניה למגייסת היא לא
 * פרודקט". לינקדאין מגבילה ל-200 תווים בחשבון חינמי.
 */
/**
 * הערה לבקשת חברות כשהמשרה כבר הוגשה דרך האתר (29.11.2026, שאול: שני נוסחים
 * לבחירה בכל מקום שמבקשים חברות). היא כן מציינת את המשרה, כי יש עליה הגשה.
 * עד 200 תווים.
 */
export function connectNoteApplied(title?: string | null, company?: string | null, url?: string | null): string {
  const t = englishTitle({ jobTitle: title ?? '' });
  const co = (company ?? '').trim();
  const via = appliedVia(url);
  const end = ` My profile: ${MY_PROFILE}. Thanks, Shaul`;
  const withCo = `Hi, I applied to the ${t} position${co ? ` at ${co}` : ''} via ${via}. Connecting so I can send my CV personally.${end}`;
  if (withCo.length <= 200) return withCo;
  const noCo = `Hi, I applied to the ${t} position via ${via}. Connecting so I can send my CV personally.${end}`;
  if (noCo.length <= 200) return noCo;
  return `Hi, I applied to the ${t} position via ${via}.${end}`.slice(0, 200);
}

/**
 * הודעה פרימיום (InMail) למי שפרסמה את המודעה ואינה חברה (29.11.2026, שאול).
 * שני נוסחים: applied = הגשתי דרך האתר, interest = מתעניין במשרה. לא כתוב
 * שהקובץ מצורף, כי לא ידוע שאפשר לצרף קובץ ל-InMail: "אשמח לשלוח".
 */
export function inmailMessage(opts: {
  posterName: string; jobTitle: string; jobUrl?: string | null; foundFor?: string | null;
  style: 'applied' | 'interest';
}): string {
  const title = englishTitle({ jobTitle: opts.jobTitle, foundFor: opts.foundFor });
  const link = cleanJobUrl(opts.jobUrl);
  const first = firstName(opts.posterName);
  if (opts.style === 'applied') {
    return [
      `Hi ${first},`,
      `I applied to the ${title} position via ${appliedVia(opts.jobUrl)}${link ? ` ${link}` : ''}`,
      `I'm happy to send you my CV personally.`,
      `I would appreciate it if you could take a look.`,
      'Thanks,',
      'Shaul',
    ].join('\n');
  }
  return [
    `Hi ${first},`,
    `I saw the ${title} position you posted${link ? ` ${link}` : ''}`,
    `I'm interested in it and would be glad to send you my CV personally.`,
    'Thanks,',
    'Shaul',
  ].join('\n');
}

/** 2.12.2026, שאול: "בבקשת חברות תוסיף את הפרופיל לינקדאין שלי". */
export const MY_PROFILE = 'linkedin.com/in/shaul-mano-0a7a392';

export function connectNote(_title?: string | null, company?: string | null): string {
  const co = (company ?? '').trim();
  // 2.12.2026, "תן לי אופטימיזציה": מי שמקבל בקשה מחליט בשנייה. קודם מי אתה ובאיזה ותק, אחר כך הסיבה הקונקרטית
  // (החברה שלו מגייסת), ואז מה מציעים. הפרופיל והחתימה תמיד שלמים, ומקצרים את הסיבה ולא אותם.
  const who = "Hi, I'm a QA, project management and delivery leader in enterprise SaaS";
  const end = ` Profile: ${MY_PROFILE}. Thanks, Shaul`;
  const variants = [
    co ? `${who} and saw ${co} is hiring. Glad to connect and send my CV.${end}` : '',
    `${who}, looking for my next role. Glad to connect and send my CV.${end}`,
    `${who}. Glad to connect and send my CV.${end}`,
  ].filter(Boolean);
  return variants.find((x) => x.length <= 200) ?? variants[variants.length - 1].slice(0, 200);
}
