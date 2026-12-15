import { NextResponse, type NextRequest } from 'next/server';
import { serverClient } from '@/lib/server';

export const dynamic = 'force-dynamic';

/** מסמן דחייה שלא הותאמה כטופלה. השורה נשארת, כדי שריצה חוזרת לא תחזיר אותה. */
export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => null)) as { id?: unknown } | null;
  const id = typeof b?.id === 'string' ? b.id : '';
  if (!id) return NextResponse.json({ error: 'bad request' }, { status: 400 });
  const { error } = await serverClient()
    .from('rejection_unmatched').update({ dismissed_at: new Date().toISOString() }).eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
