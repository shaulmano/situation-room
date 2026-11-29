import { NextResponse, type NextRequest } from 'next/server';
import { serverClient } from '@/lib/server';

// פולו אפ למשרה שהוגשה (29.11.2026). רושם מתי נשלח, כדי שהכפתור לא יחזור על עצמו
// עד שיעבור שבוע נוסף. undo מחזיר לריק.
export async function POST(req: NextRequest) {
  const { id, undo } = await req.json();
  if (!id) return NextResponse.json({ error: 'missing id' }, { status: 400 });
  const sb = serverClient();
  const { error } = await sb.from('applications').update({ followup_at: undo ? null : new Date().toISOString() }).eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
