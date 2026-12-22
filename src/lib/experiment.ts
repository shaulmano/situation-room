import { isBlacklisted, loadBlacklist } from '@/lib/blacklist';
import { loadApplied, priorApplication } from '@/lib/priorApplication';

/**
 * קוביית "ניסוי", 22.12.2026. שאול: "לא משרות שקיימות מהסריקה האחרת,
 * ולא משרות שהוגשו, ולא משרות שויתרתי. רק משרות בתוליות שפעם ראשונה
 * מצאת."
 *
 * "בתולית" נקבע בכתיבה: `jobs.experiment_at` נכתב בטריגר רק ברגע שהשורה
 * נוצרת תחת לוח שסומן `boards.experiment` (מיגרציה 0112). כאן רק מסננים
 * החוצה מה שהוגש, מה שנדחה ומה שנסגר. המסך והאריח בבית קוראים מכאן,
 * ולכן הם תמיד מראים אותו מספר.
 */
export type ExperimentJob = {
  id: string; title: string; company: string | null; source: string | null;
  location: string | null; url: string; first_seen: string | null; posted: string | null;
  found_for: string | null; experiment_at: string;
};

export async function loadExperiment(sb: any, loaded?: { rows: any[]; idx: any }) {
  const { data, error } = await sb
    .from('jobs')
    .select('id, title, company, source, location, url, first_seen, posted, found_for, experiment_at')
    .not('experiment_at', 'is', null)
    .is('dismissed_at', null)
    .is('closed_at', null)
    .order('first_seen', { ascending: false })
    .limit(500);
  const ap = loaded ?? (await loadApplied(sb));
  const appliedIds = new Set(ap.rows.map((a: any) => a.job_id).filter(Boolean));
  const bl = await loadBlacklist(sb);
  const rows = ((data ?? []) as ExperimentJob[]).filter(
    (j) => !appliedIds.has(j.id) && !isBlacklisted(bl, j.company) && !priorApplication(ap.idx, j)?.exact,
    // הגשה לאותה חברה בתפקיד אחר היא ידיעה ולא סיבה להסתיר: זאת משרה אחרת.
  );
  return { rows, error: error?.message ?? null, idx: ap.idx };
}
