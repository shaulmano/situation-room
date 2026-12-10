import { NextResponse, type NextRequest } from 'next/server';
import { serverClient } from '@/lib/server';

export const dynamic = 'force-dynamic';

/** סוגר משרות ברשימה של חברה: הכתובות נשמרות ב-closed_urls ולא חוזרות. משרה חדשה (כתובת אחרת) כן תופיע. */
export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => null)) as { companyKey?: unknown; urls?: unknown } | null;
  const key = typeof b?.companyKey === 'string' ? b.companyKey : '';
  const urls = Array.isArray(b?.urls) ? (b!.urls as unknown[]).filter((u): u is string => typeof u === 'string' && !!u) : [];
  if (!key || !urls.length) return NextResponse.json({ error: 'bad request' }, { status: 400 });
  const sb = serverClient();
  const { data: cur, error: e1 } = await sb.from('company_job_checks').select('closed_urls').eq('company_key', key).maybeSingle();
  if (e1) return NextResponse.json({ error: e1.message }, { status: 500 });
  if (!cur) return NextResponse.json({ error: 'no such check' }, { status: 404 });
  const merged = [...new Set([...(Array.isArray((cur as any).closed_urls) ? (cur as any).closed_urls : []), ...urls])];
  const { error } = await sb.from('company_job_checks').update({ closed_urls: merged }).eq('company_key', key);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
