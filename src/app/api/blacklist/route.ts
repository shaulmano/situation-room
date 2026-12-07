import { NextResponse, type NextRequest } from 'next/server';
import { serverClient } from '@/lib/server';
import { companyKey } from '@/lib/contacts';

export const dynamic = 'force-dynamic';

// POST {company} מוסיף לרשימה השחורה. DELETE {key} מחזיר להצגה.
export async function POST(req: NextRequest) {
  const { company } = await req.json();
  const name = String(company ?? '').trim();
  const key = companyKey(name);
  if (!name || !key) return NextResponse.json({ error: 'missing company' }, { status: 400 });
  const { error } = await serverClient().from('company_blacklist')
    .upsert({ company_key: key, company_name: name }, { onConflict: 'company_key' });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, key });
}

export async function DELETE(req: NextRequest) {
  const { key } = await req.json();
  if (!key) return NextResponse.json({ error: 'missing key' }, { status: 400 });
  const { data, error } = await serverClient().from('company_blacklist').delete().eq('company_key', key).select('company_key');
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data?.length) return NextResponse.json({ error: 'not in blacklist' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
