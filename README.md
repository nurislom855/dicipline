# Odatlar Reytingi

Kundalik odatlarni belgilash, ball yig'ish va foydalanuvchilar reytingi.

## Bo'limlar
Bugun · Ibodat (5 vaqt namoz, salovat, istig'for) · Fanlarim (2 ta shaxsiy fan va taymer) · Vazifalar · Hisobot · Reyting · Yutuqlar · Profil

Uyqu: har kunning uyqusi o'sha kunga yoziladi, 00:00 dan keyin yotilsa ham (masalan, 30-noyabr 01:30 → 29-noyabr).

## Texnologiya
Oddiy HTML/CSS/JS va [Supabase](https://supabase.com) (kirish va baza). Yig'ish (build) kerak emas.

## Ishga tushirish
1. Baza sxemasi: `supabase/schema.sql` (yangi loyihada SQL Editor orqali bir marta ishga tushiriladi).
2. `config.js` ga loyiha URL va publishable kalitini yozing.
3. Supabase → Authentication → URL Configuration: sayt manzilini **Site URL** ga yozing.
4. Email tasdiqlash: o'z SMTP serveringizni ulang yoki Email provider sozlamasida **Confirm email** ni o'chiring.
5. Lokal sinov: `python3 -m http.server`
6. GitHub Pages: Settings → Pages → Deploy from a branch → `main` / `(root)`.

## Xavfsizlik
- Row Level Security yoqilgan: har kim faqat o'z ma'lumotini o'zgartiradi.
- Ball bazada hisoblanadi, oxirgi 7 kunnigina belgilash mumkin (Toshkent vaqti).
- Ism va kundalik natijalar barcha ro'yxatdan o'tganlarga ko'rinadi. Vazifalar va ibodat yozuvlari shaxsiy.
