export const runtime = 'edge';
export const preferredRegion = ['dub1'];
export const dynamic = 'force-dynamic';
// אבחון זמני (30.11.2026): זמן קריאה אל Supabase מאזור dub1. נמחק אחרי המדידה.
export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const ms: number[] = [];
  for (let i = 0; i < 4; i++) {
    const s = Date.now();
    const x = await fetch(url + '/rest/v1/jobs?select=id&limit=1', { headers: { apikey: key }, cache: 'no-store' });
    await x.text();
    ms.push(Date.now() - s);
  }
  return Response.json({ asked: 'dub1', ran: process.env.VERCEL_REGION ?? null, ms });
}
