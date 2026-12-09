import { siteInfo } from '@/lib/companyInfo';

/** שם חברה שהוא קישור לאתר הבית שלה (לשונית חדשה). בלי כתובת במאגר: טקסט רגיל. 9.12.2026, שאול. */
export default function CompanyLink({ name, site }: { name: string | null | undefined; site?: string | null }) {
  if (!name) return null;
  const si = siteInfo(site);
  if (!si) return <>{name}</>;
  return <a href={si.href} target="_blank" rel="noreferrer" title={`פותח את אתר הבית של ${name} (${si.host}) בלשונית חדשה`} onClick={(e) => e.stopPropagation()}>{name}</a>;
}
