import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * אבחון זמני, 30.11.2026: באיזה אזור רצה הפונקציה וכמה זמן לוקחת קריאה אחת אל Supabase משם.
 * בלי התחברות ובלי נתונים: שאילתה אנונימית שמחזירה כלום, והמטרה היא רק זמן הרשת. מוחקים אחרי המדידה.
 */
export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const one = async (path: string) => {
    const s = performance.now();
    const r = await fetch(url + path, { headers: { apikey: key }, cache: 'no-store' });
    await r.text();
    return Math.round(performance.now() - s);
  };
  const rest: number[] = [];
  for (let i = 0; i < 5; i++) rest.push(await one('/rest/v1/jobs?select=id&limit=1'));
  const auth = await one('/auth/v1/health');
  return NextResponse.json({ region: process.env.VERCEL_REGION ?? null, restMs: rest, authMs: auth });
}
