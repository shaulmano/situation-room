import { NextResponse, type NextRequest } from 'next/server';
import { serverClient } from '@/lib/server';

export const dynamic = 'force-dynamic';

/** ויתור על חברה אחרי שנמצאה בה משרה, או ביטול הוויתור. ברמת החברה ולא ברמת המשרה: "אני לא רוצה את החברה". */
export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => null)) as { companyKey?: unknown; dismissed?: unknown } | null;
  const key = typeof b?.companyKey === 'string' ? b.companyKey : '';
  if (!key || typeof b?.dismissed !== 'boolean') return NextResponse.json({ error: 'bad request' }, { status: 400 });
  const { data, error } = await serverClient().from('company_job_checks')
    .update({ dismissed_at: b.dismissed ? new Date().toISOString() : null }).eq('company_key', key).select('company_key');
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data?.length) return NextResponse.json({ error: 'no such check' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
