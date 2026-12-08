/** @type {import('next').NextConfig} */
// 8.12.2026: מסכי האתר דינמיים ומתעדכנים מהמסד. ברירת המחדל של Next 14.2 שומרת
// דף דינמי 30 שניות בדפדפן, ולכן ויתור בזהב לא הופיע בדף הבית עד סגירה ופתיחה.
export default { reactStrictMode: true, experimental: { staleTimes: { dynamic: 0, static: 0 } } };
