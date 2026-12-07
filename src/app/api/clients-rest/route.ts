import { NextResponse } from 'next/server';
import { serverClient } from '@/lib/server';
import { loadClients, packClients } from '@/lib/clients';

export const dynamic = 'force-dynamic';

// 7.12.2026, שאול: רענון אחרי שמירה במסך לקוחות לקח 4 שניות. הדף נשלח עם ה-150 הראשונים בלבד,
// ושאר הלקוחות נטענים כאן ברקע, ולא חוסמים את הרענון.
export async function GET() {
  const { clients, error } = await loadClients(serverClient());
  if (error) return NextResponse.json({ error }, { status: 500 });
  const { packed, pool } = packClients(clients);
  return NextResponse.json({ packed, pool });
}
