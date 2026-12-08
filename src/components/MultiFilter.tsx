'use client';
import { useEffect, useRef, useState } from 'react';

export const UNK = 'לא ידוע';

/**
 * פילטר עמודה עם בחירה מרובה (6.12.2026). ריק = הכל. הרשימה נפתחת במיקום קבוע
 * ולא בתוך הטבלה, כי העטיפה של הטבלה גוללת ותחתוך אותה.
 */
// סדר טבעי לטווחי גודל ("1-10", "11-50", "1,001+"): לפי המספר הראשון, לא לפי כמה יש מכל אחד.
const lead = (v: string) => { const m = v.replace(/,/g, '').match(/\d+/); return m ? Number(m[0]) : Infinity; };

export default function MultiFilter({ label, value, onChange, values, natural }: {
  label: string; value: string[]; onChange: (v: string[]) => void; values: string[]; natural?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top?: number; bottom?: number; left: number; w: number; maxH: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);

  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  // ערך שנבחר ונגמר (נשלחה בקשה, למשל) נשאר ברשימה עם 0, כדי שאפשר יהיה לבטל אותו
  for (const v of value) if (!counts.has(v)) counts.set(v, 0);
  const opts = [...counts.entries()].sort((a, b) => (a[0] === UNK ? 1 : b[0] === UNK ? -1 : natural ? lead(a[0]) - lead(b[0]) : b[1] - a[1] || a[0].localeCompare(b[0])));

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      const t = e.target as Node;
      if (box.current?.contains(t) || btn.current?.contains(t)) return;
      setOpen(false);
    };
    const shut = (e?: Event) => { if (e && e.target instanceof Node && box.current?.contains(e.target)) return; setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('touchstart', close);
    window.addEventListener('resize', shut);
    window.addEventListener('scroll', shut, true);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('touchstart', close);
      window.removeEventListener('resize', shut);
      window.removeEventListener('scroll', shut, true);
    };
  }, [open]);

  function toggle() {
    if (!open && btn.current) {
      const r = btn.current.getBoundingClientRect();
      const w = Math.max(r.width, 210);
      // 8.12.2026, שאול: הרשימה נחתכה בתחתית המסך ולא הראתה את שאר האפשרויות. פותחים כלפי מעלה כשאין מקום מתחת,
      // והגובה מוגבל למקום שיש, עם גלילה בתוך הרשימה.
      const below = window.innerHeight - r.bottom - 12, above = r.top - 12, up = below < 240 && above > below;
      const left = Math.max(4, Math.min(r.right - w, window.innerWidth - w - 4));
      const room = up ? above : below;
      setPos(up ? { bottom: window.innerHeight - r.top + 2, left, w, maxH: Math.max(120, Math.min(320, room - 44)) }
                : { top: r.bottom + 2, left, w, maxH: Math.max(120, Math.min(320, room - 44)) });
    }
    setOpen(!open);
  }
  const flip = (v: string) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  const text = value.length === 0 ? `הכל (${values.length})` : value.length === 1 ? value[0] : `${value.length} נבחרו`;

  return (
    <>
      <button ref={btn} type="button" className={'cn-sel' + (value.length ? ' on' : '')} onClick={toggle}
        title={`סינון לפי ${label}. אפשר לבחור כמה ערכים`} aria-haspopup="listbox" aria-expanded={open}>
        <span className="cn-sel-t">{text}</span><span aria-hidden>▾</span>
      </button>
      {open && pos && (
        <div ref={box} className="cn-pop" style={{ top: pos.top, bottom: pos.bottom, left: pos.left, width: pos.w }} role="listbox" aria-multiselectable="true">
          <div className="cn-pop-h">
            <button type="button" className="cn-pop-b" onClick={() => onChange([])} disabled={!value.length}>נקה בחירה</button>
          </div>
          <div className="cn-pop-l" style={{ maxHeight: pos.maxH }}>
            {opts.map(([v, n]) => (
              <label key={v} className="cn-pop-i">
                <input type="checkbox" checked={value.includes(v)} onChange={() => flip(v)} />
                <span className="cn-pop-v" title={v}>{v}</span>
                <span className="cn-pop-n">{n}</span>
              </label>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
