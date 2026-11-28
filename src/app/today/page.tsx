import { redirect } from 'next/navigation';

// 28.11.2026, שאול: "כל המידע של מטלות להיום יהיה בדף הבית". המסך נמחק, והקישור הישן מוביל לבית.
export default function Today() {
  redirect('/');
}
