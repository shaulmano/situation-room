import { serverClient } from '@/lib/server';
import { loadFriends } from '@/lib/friends';
import FriendsView from '@/components/FriendsView';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const sb = serverClient();
  const { rows, error } = await loadFriends(sb);
  return (
    <>
      <div className="hx-top"><h1>החברים שלי בלינקדאין</h1><span className="mut">{rows.length} חברים, לפי תחום החברה שבה הם עובדים</span></div>
      {error && <div className="hx-err">שגיאה בשליפה: {error}</div>}
      <FriendsView rows={rows} />
    </>
  );
}
