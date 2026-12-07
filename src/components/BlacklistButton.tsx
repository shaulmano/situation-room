'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

// כפתור אחד, פעולה אחת: מוסיף את החברה לרשימה השחורה. מחזיר (restore) מוציא אותה.
export default function BlacklistButton({ company, restoreKey, cls }: { company?: string; restoreKey?: string; cls?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const restore = !!restoreKey;
  async function go(e: React.MouseEvent) {
    e.preventDefault(); e.stopPropagation();
    setBusy(true); setErr('');
    try {
      const r = await fetch('/api/blacklist', { method: restore ? 'DELETE' : 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify(restore ? { key: restoreKey } : { company }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'שגיאה');
      try { sessionStorage.removeItem('navCounts'); } catch {}
      router.refresh();
    } catch (x: any) { setErr(String(x?.message ?? x)); setBusy(false); }
  }
  return (
    <>
      <button type="button" className={cls ?? "hx-b hx-bl"} disabled={busy}
        title={restore ? 'מחזיר את החברה להצגת משרות בכל המסכים' : 'לא מעוניין לקבל משרות מהחברה הזאת. היא עוברת לרשימה השחורה ולא תוצג עוד באף מסך משרות'}
        onClick={go}>{busy ? '...' : restore ? 'החזר להצגת משרות' : 'לא מעוניין לקבל משרות מהם'}</button>
      {err && <span className="hx-err">{err}</span>}
    </>
  );
}
