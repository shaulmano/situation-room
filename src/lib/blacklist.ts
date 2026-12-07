import { companyKey } from '@/lib/contacts';

// 7.12.2026, שאול: חברה ברשימה השחורה לא מוצגת בשום מסך משרות. כשל בשליפה מחזיר קבוצה ריקה,
// כלומר מציגים הכול, כי הסתרת משרות בגלל תקלה גרועה מהצגת משרה של חברה שנחסמה.
export async function loadBlacklist(sb: any): Promise<Set<string>> {
  try {
    const { data, error } = await sb.from('company_blacklist').select('company_key');
    if (error) return new Set();
    return new Set((data ?? []).map((r: any) => r.company_key));
  } catch { return new Set(); }
}
export const isBlacklisted = (bl: Set<string>, company?: string | null, ...extra: string[]) => {
  if (!bl.size) return false;
  const k = companyKey(company);
  return (!!k && bl.has(k)) || extra.some((e) => !!e && bl.has(e));
};
