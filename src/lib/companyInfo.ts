/**
 * 9.12.2026, שאול: "אני לא ממש יודע את התחום ולכן צריך חידוד יותר לעומק", "לינק לחברה לאתר הבית שלהם",
 * "עדיפות לחברות SAAS ואבטחת מידע". הקטגוריה מגיעה מרשם החברות (techmap) ואינה מתארת מה החברה עושה,
 * ולכן כל קטגוריה נושאת הסבר קצר בעברית. **זה הסבר של הקטגוריה ולא של החברה**: אין במסד תיאור לכל חברה.
 */
export const CATEGORY_HE: Record<string, string> = {
  'Cybersecurity': 'אבטחת מידע וסייבר: מוצרים שמגנים על ארגונים מתקיפות, זליגת מידע וגניבת זהויות',
  'Cloud Computing': 'תשתיות וכלי ענן לארגונים, בדרך כלל מוצר תוכנה שנמכר במנוי (SaaS)',
  'Productivity': 'תוכנה לארגונים ולעבודה (בדרך כלל SaaS): ניהול, שיתוף פעולה, אוטומציה ותהליכים',
  'AI/ML': 'בינה מלאכותית ולמידת מכונה: מוצרים וכלים שמבוססים על מודלים',
  'Fintech': 'טכנולוגיה פיננסית: תשלומים, אשראי, ביטוח, בנקאות והשקעות',
  'AdTech': 'טכנולוגיית פרסום: קמפיינים, מדידה ורכישת מדיה דיגיטלית',
  'E-commerce & Retail': 'מסחר אלקטרוני וקמעונאות: חנויות מקוונות ופתרונות למוכרים',
  'Health': 'בריאות ורפואה דיגיטלית: מכשור, תוכנה רפואית וטיפול מרחוק',
  'Sustainable Technology': 'טכנולוגיה ירוקה: אנרגיה, מים, חקלאות ואיכות סביבה',
  'Robotics & Automation': 'רובוטיקה ואוטומציה תעשייתית',
  'Digital Media': 'מדיה דיגיטלית: תוכן, וידאו ופלטפורמות פרסום',
  'Automotive': 'רכב וטכנולוגיית תחבורה',
  'Aerospace': 'תעופה וחלל והגנה',
  'IoT': 'מכשירים מחוברים ואיסוף נתונים מהשטח',
  'Telecommunications': 'תקשורת ורשתות',
  'Gaming': 'משחקים',
  'Semiconductors': 'שבבים וחומרה',
  'AR/VR': 'מציאות מדומה ומוגברת',
};
export function categoryBlurb(category?: string | null): string | null {
  return category ? (CATEGORY_HE[category] ?? null) : null;
}
/** סדר עדיפות: 0 סייבר, 1 SaaS וענן, 2 AI ופינטק, 3 השאר. השוואה בין שורות בלבד, לא מסנן אף אחת. */
export function sectorPriority(category?: string | null): number {
  if (category === 'Cybersecurity') return 0;
  if (category === 'Cloud Computing' || category === 'Productivity') return 1;
  if (category === 'AI/ML' || category === 'Fintech') return 2;
  return 3;
}
export const PRIORITY_NOTE = 'סדר: קודם סייבר, אחר כך SaaS וענן, אחר כך AI ופינטק, ואז השאר. בתוך כל קבוצה מהחדש לישן.';
/** כתובת תקינה לפתיחה בלשונית חדשה, ושם מארח להצגה. מחזיר null כשאין אתר. */
export function siteInfo(website?: string | null): { href: string; host: string } | null {
  const w = (website ?? '').trim();
  if (!w) return null;
  const href = /^https?:\/\//i.test(w) ? w : 'https://' + w;
  try { return { href, host: new URL(href).hostname.replace(/^www\./, '') }; } catch { return null; }
}

/** שם קצר בעברית לתחום, לגרפים ולשבבים. */
export const CATEGORY_SHORT: Record<string, string> = {
  'Cybersecurity': 'סייבר', 'Cloud Computing': 'ענן', 'Productivity': 'תוכנה לארגונים (SaaS)', 'AI/ML': 'AI',
  'Fintech': 'פינטק', 'AdTech': 'AdTech', 'E-commerce & Retail': 'מסחר אלקטרוני', 'Health': 'בריאות',
  'Sustainable Technology': 'טכנולוגיה ירוקה', 'Robotics & Automation': 'רובוטיקה ואוטומציה', 'Digital Media': 'מדיה דיגיטלית',
  'Automotive': 'רכב', 'Aerospace': 'תעופה וחלל', 'IoT': 'IoT', 'Telecommunications': 'תקשורת', 'Gaming': 'משחקים',
  'Semiconductors': 'שבבים', 'AR/VR': 'AR/VR',
};
export const UNKNOWN_SECTOR = 'לא ידוע';
