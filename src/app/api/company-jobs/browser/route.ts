import { NextResponse, type NextRequest } from 'next/server';
import { serverClient } from '@/lib/server';
import { companyKey } from '@/lib/contacts';

export const dynamic = 'force-dynamic';

/**
 * 9.12.2026. בדיקת משרה בדפדפן אמיתי. POST מפעיל את jobcheck.yml על הראנר ורושם שורה "running",
 * GET מחזיר את המצב. הראנר כותב את התוצאה ל-company_job_checks.
 */
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null);
  const company = typeof b?.company === 'string' ? b.company.trim() : '';
  if (!company) return NextResponse.json({ error: 'bad request' }, { status: 400 });
  const key = (typeof b?.companyKey === 'string' && b.companyKey) || companyKey(company);
  const token = process.env.GITHUB_DISPATCH_TOKEN;
  if (!token) return NextResponse.json({ error: 'no token' }, { status: 500 });
  const sb = serverClient();
  const { data: co } = await sb.from('companies').select('careers_url, website').eq('company_key', key).limit(1);
  const c: any = (co ?? [])[0] ?? {};
  const urls: string[] = [];
  if (c.careers_url) urls.push(c.careers_url);
  if (c.website) {
    const w = /^https?:/.test(c.website) ? c.website : 'https://' + c.website;
    const base = w.replace(/\/+$/, '');
    urls.push(base + '/careers', base + '/jobs');
  }
  const now = new Date().toISOString();
  if (!urls.length) {
    await sb.from('company_job_checks').upsert({ company_key: key, company, status: 'unread', jobs: [], note: 'אין כתובת אתר או דף קריירה במאגר', requested_at: now, checked_at: now });
    return NextResponse.json({ ok: true });
  }
  const { error } = await sb.from('company_job_checks').upsert({ company_key: key, company, status: 'running', jobs: [], note: null, requested_at: now, checked_at: null });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const r = await fetch('https://api.github.com/repos/shaulmano/situation-room/actions/workflows/jobcheck.yml/dispatches', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json' },
    body: JSON.stringify({ ref: 'main', inputs: { company_key: key, company, urls: urls.join(' ') } }),
  }).catch(() => null);
  if (!r || !r.ok) {
    await sb.from('company_job_checks').update({ status: 'error', note: 'הפעלת הראנר נכשלה', checked_at: new Date().toISOString() }).eq('company_key', key);
    return NextResponse.json({ error: 'dispatch failed' }, { status: 502 });
  }
  return NextResponse.json({ ok: true, key });
}

export async function GET(req: NextRequest) {
  const key = req.nextUrl.searchParams.get('key') || '';
  const name = req.nextUrl.searchParams.get('company') || '';
  const k = key || companyKey(name);
  const { data } = await serverClient().from('company_job_checks').select('status, jobs, note, checked_at, requested_at').eq('company_key', k).limit(1);
  return NextResponse.json({ row: (data ?? [])[0] ?? null });
}
