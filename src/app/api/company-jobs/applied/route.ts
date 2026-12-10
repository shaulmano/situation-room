import { createHash } from 'crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { serverClient } from '@/lib/server';

export const dynamic = 'force-dynamic';

/**
 * סימון "הגשתי" למשרה שנמצאה בבדיקת חברות החברים. 10.12.2026, שאול: "אם הגשתי דרך זה מאיפה אני מסמן".
 * המשרה הזאת לא בהכרח נמצאת ב-`jobs` (היא נקראה מלוח הגיוס של החברה), ולכן קודם נרשמת שם, ואחר כך הגשה
 * ב-`applications`, באותו מבנה של /api/jobs/applied: אותו מזהה כפילות, ולכן סימון כפול אינו יוצר שורה שנייה.
 * המשרה נרשמת בלי `seo` ובלי `on_target`: היא לא צריכה להופיע ברדאר או בלוח המשרות, רק להיות מזוהה בהגשות.
 */
export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => null)) as { url?: unknown; title?: unknown; company?: unknown } | null;
  const url = typeof b?.url === 'string' ? b.url.trim() : '';
  const title = typeof b?.title === 'string' ? b.title.trim().slice(0, 200) : '';
  const company = typeof b?.company === 'string' ? b.company.trim().slice(0, 120) : '';
  if (!url || !title || !company) return NextResponse.json({ error: 'bad request' }, { status: 400 });

  const sb = serverClient();
  let { data: job } = await sb.from('jobs').select('id').eq('url', url).maybeSingle();
  if (!job) {
    const id = createHash('sha1').update(url).digest('hex').slice(0, 32);
    const { error: insErr } = await sb.from('jobs').insert({
      id, title, company, source: 'בדיקת חברים', url,
      first_seen: new Date().toISOString(), last_seen: new Date().toISOString(),
      on_target: false, seo: false, found_for: 'בדיקת חברים',
    });
    if (insErr && !insErr.message.includes('duplicate')) return NextResponse.json({ error: insErr.message }, { status: 500 });
    job = { id };
  }
  const { error } = await sb.from('applications').insert({
    job_id: job.id, cv_id: null, company, role: title, channel: 'form',
    sent_at: new Date().toISOString(), status: 'sent', gmail_thread_id: `manual:${job.id}`,
  });
  if (error && !error.message.includes('duplicate')) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
