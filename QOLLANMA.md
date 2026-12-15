# Xusayin Detailing — foydalanish qo'llanmasi

Bu qo'llanma dasturlashni bilmaydigan odam uchun yozilgan. Har bir qadamni ketma-ket bajaring.

Ilova manzili: **https://xusayin-detailing.vercel.app**

---

## 1-qism. Botni ilovaga ulash (bir marta qilinadi)

Ilova joylashtirilganda bot **o'zi sozlanadi**: chat pastidagi «Yozilish» tugmasi, buyruqlar va xabarlarni qabul qilish avtomatik o'rnatiladi. Sizdan faqat quyidagilar kerak.

### 1.1. Bot tokenini Vercel'ga qo'shish

1. Bu havolani oching (Vercel akkauntingiz bilan kiring):
   **https://vercel.com/fatih-f2dc/xusayin-detailing/settings/environment-variables**
   Havola ochilmasa: **vercel.com** → **xusayin-detailing** loyihasi → yuqorida **Settings** → chapda **Environment Variables**.
2. **Add Environment Variable** (yoki **Add New**) tugmasini bosing.
3. **Key** maydoniga yozing: `BOT_TOKEN`
4. **Value** maydoniga @BotFather bergan tokenni qo'ying. U `1234567890:AAH...` ko'rinishida bo'ladi. Boshida va oxirida bo'sh joy qolmasin.
5. **Environments** bo'limida faqat **Production** belgilangan bo'lsin.
6. **Sensitive** tugmasi bo'lsa, uni yoqing: token yashirin saqlanadi.
7. **Save** tugmasini bosing.
8. Menga «tokenni qo'shdim» deb yozing. Ilovani qayta joylashtiraman va bot shu zahoti ishlay boshlaydi.
   O'zingiz ham qila olasiz: loyihada **Deployments** → eng yuqoridagi deploy yonidagi **⋯** → **Redeploy** → **Redeploy**.

> ⚠️ Tokenni hech kimga yubormang va chatga yozmang. Uni faqat Vercel'ga qo'yasiz.
>
> Yangi sozlama faqat **qayta joylashtirilgandan** (Redeploy) keyin kuchga kiradi.

### 1.2. Tekshirish

1. Telegram'da botingizni oching.
2. **Start** (yoki `/start`) ni bosing — bot salomlashadi va «🚗 Ilovani ochish» tugmasini yuboradi.
3. Yozish maydonining chap tomonida **«Yozilish»** tugmasi paydo bo'ladi. Uni bosing — ilova ochiladi.

### 1.3. (Tavsiya etiladi) Botning «Asosiy ilova»sini yoqish

Bu bot profilida katta «Ochish» tugmasini chiqaradi va ilovani havola orqali ulashish imkonini beradi.

1. Telegram'da **@BotFather** ni oching.
2. `/mybots` yozing → botingizni tanlang.
3. **Bot Settings** → **Configure Mini App** → **Enable Mini App** ni bosing.
4. BotFather manzil so'raydi — yuboring: `https://xusayin-detailing.vercel.app`

### 1.4. (Ixtiyoriy) Bot rasmi va nomi

@BotFather'da: `/setuserpic` — logotip qo'yish, `/setname` — bot nomini o'zgartirish.

---

## 2-qism. Birinchi sozlash (10 daqiqa)

1. Botda **«Yozilish»** tugmasini bosing.
2. Pastki menyuda **«Boshqaruv»** bo'limi bor — u faqat sizga (va xodimlarga) ko'rinadi. Uni oching.
3. Yuqorida **«Sozlashni yakunlang»** ro'yxati turadi. Har bir bandni bosib to'ldiring:
   - **Manzil va telefon** — manzil, mo'ljal, xarita havolasi (Google yoki Yandex xaritadan «Ulashish» → havolani nusxalang), telefon, Telegram va Instagram, logotip.
   - **Zakalat uchun karta** — karta raqami, karta egasining ismi, bank. Karta kiritilmaguncha mijozlardan zakalat so'ralmaydi.
   - **Ish vaqti** — har bir kun uchun ochilish/yopilish vaqti, dam olish kunlari, bir vaqtda nechta mashina qabul qilinadi.
4. **Xizmat va narxlar** bo'limini oching. Ilovada namunaviy xizmatlar va narxlar bor — **ularni albatta tekshirib, o'z narxlaringizga o'zgartiring**:
   - xizmatni bosing → har bir mashina turi uchun narx (Sedan va Krossover) va ish davomiyligini kiriting → **Saqlash**.
   - Keraksiz xizmatni o'chirish yoki yangisini qo'shish mumkin (pastdagi tugma).
5. **Portfolio** — eng yaxshi ishlaringizning «oldin / keyin» suratlarini qo'shing. Mijozlar ularni «Ishlar» bo'limida ko'radi.

---

## 3-qism. Kundalik ish

### Yangi yozuv kelganda

1. Mijoz ilovada mashinasini, xizmatni va vaqtni tanlaydi.
2. Zakalatni kartangizga o'tkazadi va chek rasmini yuboradi.
3. Sizga botda **chek rasmi** va ikkita tugma keladi: **«✅ To'lov tasdiqlandi»** va **«❌ Rad etish»**.
4. Bank ilovangizda pul kelganini tekshiring → **«✅ To'lov tasdiqlandi»** ni bosing.
5. Mijozga «Yozuvingiz tasdiqlandi» xabari avtomatik boradi.

Zakalat o'chirilgan bo'lsa, botda **«Tasdiqlash»** va **«Bekor qilish»** tugmalari keladi.

### Mashina kelganda

1. **Boshqaruv** → **Bugungi jadval** → yozuvni oching.
2. Pastdagi **«Ishni boshlash»** ni bosing — mijozga «Ish boshlandi» xabari boradi.
3. Ish tugagach, **Foto-hisobot** bo'limida 📷 belgisini bosib, rasmlarni yuklang → **«Mijozga yuborish»**.
4. **«Ish tayyor»** ni bosing — mijozga «Mashinangiz tayyor» xabari, qolgan to'lov summasi va baho berish tugmasi boradi.

### Avtomatik eslatmalar

- Har kuni kechqurun (taxminan soat 19:00 da) ertangi mijozlarga eslatma boradi.
- Sizga esa ertangi yozuvlar ro'yxati keladi.

### Telefon orqali yoki to'g'ridan-to'g'ri kelgan mijoz

**Boshqaruv** → **Yangi yozuv** → mijoz ismi, telefoni, mashinasi, xizmatlar va vaqtni kiriting → **Yozuvni saqlash**.

### Mijoz yozuvni bekor qilsa

- Qoidaga ko'ra zakalat qaytarilishi kerak bo'lsa, sizga **«Zakalatni qaytarish kerak»** xabari keladi.
- Pulni mijozga qaytaring → yozuvni oching → **«Zakalat qaytarildi»** ni bosing.

---

## 4-qism. Xodimlar

1. **Boshqaruv** → **Xodimlar** → **«Xodim taklif qilish»**.
2. Rolni tanlang:
   - **Administrator** — yozuvlar, to'lovlar, xizmatlar, sozlamalar (kartani o'zgartira olmaydi, «Kirim-chiqim»ni ko'rmaydi).
   - **Usta** — kunlik jadval, ishni boshlash/yakunlash, foto-hisobot.
3. Chiqqan havolani xodimga Telegram orqali yuboring.
4. Xodim havolani ochib, **Start** ni bossa — jamoaga qo'shiladi. Sizga xabar keladi.

Rolni o'zgartirish yoki xodimni olib tashlash: **Xodimlar** → xodimni bosing → kerakli rolni yoki **«Xodimlikdan chiqarish»** ni tanlang.

---

## 5-qism. Ommaviy xabar (aksiya, yangilik)

1. **Boshqaruv** → **Xabar yuborish**.
2. Matnni yozing, xohlasangiz rasm qo'shing.
3. Avval **«Avval o'zimga sinab ko'rish»** ni bosing — xabar qanday ko'rinishini tekshiring.
4. **«Yuborish»** ni bosing.

> Juda tez-tez yubormang — mijozlar botni bloklab qo'yishi mumkin. Haftasiga 1 martadan oshmagani yaxshi.

---

## 6-qism. Qoidalarni o'zgartirish

**Boshqaruv** → **Sozlamalar**:

- **Zakalat** — yoqish/o'chirish; miqdori: «Mijoz tanlaydi» (eng kam summani belgilaysiz), «Foiz» yoki «Aniq summa»; to'lov uchun beriladigan vaqt.
- **Bekor qilish qoidasi** — «Muddatidan oldin — qaytariladi» (necha soat oldin), «Qaytarilmaydi, ko'chirish mumkin» yoki «Qaytarilmaydi». Mijoz qoidani yozilishdan oldin ko'radi.
- **Xabarnomalar** — eslatmalar va baho so'rashni yoqish/o'chirish.
- **Ilova rangi** — ilovaning asosiy rangi.

O'zgartirgandan keyin pastdagi **«Saqlash»** tugmasini bosing.

---

## 7-qism. Statistika

**Boshqaruv** → **Statistika**: tushum, bajarilgan ishlar, o'rtacha chek, yangi mijozlar, bekor qilinganlar, kunlik grafik, eng ko'p daromad keltirgan xizmatlar. Yuqorida davrni tanlang: 7 kun, 30 kun, shu oy yoki 90 kun.

---

## 8-qism. Kirim-chiqim (foyda hisobi)

**Boshqaruv** → **Kirim-chiqim**. Bu bo'limni faqat siz (egasi) ko'rasiz — administrator va ustalar ko'rmaydi.

### Kirim o'zi yoziladi

- **Xizmatlar** — yozuv **«Bajarildi»** bo'lishi bilan uning summasi kirimga tushadi (ish kuni bo'yicha).
- **Ushlab qolingan zakalat** — mijoz kelmasa yoki zakalat qaytarilmasdan bekor qilinsa, zakalat ham kirim bo'ladi.
- Boshqa pul tushgan bo'lsa (masalan, avtokosmetika sotdingiz) — uni qo'lda qo'shasiz (pastda).

### Chiqim qo'shish

1. Pastdagi **«Chiqim qo'shish»** tugmasini bosing.
2. Summani yozing.
3. Bo'limni tanlang: **Materiallar**, **Ish haqi**, **Ijara**, **Kommunal**, **Jihozlar**, **Reklama**, **Soliq** yoki **Boshqa**.
4. Sanani tanlang (**Bugun**, **Kecha** yoki **Boshqa kun**), xohlasangiz izoh yozing (masalan: «3M pasta, 2 dona»).
5. **Saqlash** ni bosing.

Qo'lda kirim qo'shish ham shu yerda: oynaning tepasida **Kirim** ni tanlang.
Xato yozdingizmi? **Amaliyotlar** ro'yxatida o'sha qatorni bosing — summani, bo'limni yoki sanani o'zgartirasiz yoki 🗑 bilan o'chirasiz.

### Bo'limlar

Sarlavha yonidagi o'ng yuqori tugma → **Bo'limlar**: yangi bo'lim qo'shish (nomi va belgisi), nomini o'zgartirish yoki o'chirish. O'chirilgan bo'limning eski chiqimlari hisobotda saqlanib qoladi.

### Hisobotda nimalar bor

- **Sof foyda** = kirim − chiqim. O'tgan oyning (yilning) xuddi shu kunlari bilan solishtirib, o'sish yoki kamayishni ko'rsatadi.
- **Umumiy hisob** — ilova ishlay boshlaganidan beri jami kirim, chiqim va foyda.
- **Grafik** — har kuni (yoki har oyi) qancha kirim (yashil, yuqoriga) va chiqim (to'q sariq, pastga) bo'lgani. Ustunni bosing — aniq summalar chiqadi. **Jadval** tugmasi — shu raqamlar jadval ko'rinishida.
- **Chiqimlar bo'limlar bo'yicha** — pul eng ko'p nimaga ketayotgani. Qatorni bosing — aniq summa va ulushi.
- **Kirim manbalari** — xizmatlar, zakalatlar va boshqa kirimlar.
- **Amaliyotlar** — barcha kirim va chiqimlar kunma-kun. Xizmat qatorini bossangiz — o'sha yozuv ochiladi.

Tepada **Oy** yoki **Yil** ni tanlang, ‹ › bilan oldingi davrlarga o'ting. Davr nomini bossangiz — joriy oy (yoki yil)ga qaytadi.

---

## 9-qism. Mashina turlari va rasmlari

### Ikki xil tur: Sedan va Krossover

Narx mashina turiga qarab hisoblanadi. Turlar ikkita: **Sedan** va **Krossover**. Katta jiplar (Tahoe, Land Cruiser) va minivenlar (Damas, Carnival) ham **Krossover** narxida hisoblanadi.

Oldin «Jip / SUV» yoki «Miniven» tanlangan eski yozuvlar va saqlangan mashinalar avtomatik **Krossover** ga o'tkazilgan, ularning alohida narxlari o'chirilgan. **Boshqaruv** → **Xizmat va narxlar** da har bir xizmatning Krossover narxini bir marta tekshirib chiqing.

### Haqiqiy mashina rasmlari

Mijoz mashina modelini yozganda (masalan «Cobalt», «кобальт», «Gentra», «Tracker 2») ilova shu mashinaning **haqiqiy rasmini** ko'rsatadi va turini o'zi tanlaydi. O'zbekistonda ko'p uchraydigan 120 ga yaqin model uchun rasm bor. Rasm quyidagi joylarda chiqadi:

- yozilishda: model tanlanganda, «Xizmatlar» qadamida (tepadagi mashina qatori) va oxirgi «Tekshirib oling» sahifasida;
- «Yozuvlarim» va admin paneldagi yozuv sahifasida;
- «Profil» → **Mashinalarim** ro'yxatida.

Ro'yxatda yo'q model yozilsa, tanlangan turning namunaviy rasmi chiqadi: Sedan uchun Cobalt, Krossover uchun Tracker 2.

Rasmlar Wikimedia Commons'dagi erkin litsenziyali fotolardan olingan. Ulardan foydalanish sharti — mualliflarni ko'rsatish. Mualliflar ro'yxati **Profil** sahifasining pastidagi **«Rasmlar manbalari»** havolasida turadi, uni olib tashlamang. Yangi model rasmini qo'shish kerak bo'lsa, menga yozing.

---

## Muammo bo'lsa

| Muammo | Yechim |
|---|---|
| Bot javob bermayapti | **Boshqaruv** → **Sozlamalar** → **«Botni qayta sozlash»** |
| Bot tokenini almashtirdingiz | Vercel → **Settings** → **Environment Variables** → `BOT_TOKEN` ni tahrirlang → **Deployments** → oxirgi deploy yonidagi **⋯** → **Redeploy** |
| Yana bir egasi qo'shish kerak | Uni **Administrator** qilib taklif qiling (4-qism) |
| «Boshqaruv» bo'limi ko'rinmayapti | Ilovani yopib, qayta oching. Baribir ko'rinmasa — Telegram ID raqamingiz to'g'ri kiritilganini tekshirish kerak (botda `/id` yozing va menga yuboring) |

> Eslatma: Vercel'ning bepul (Hobby) tarifi tijorat maqsadlari uchun mo'ljallanmagan. Biznes uchun **Vercel Pro** (oyiga 20 $) tarifiga o'tish tavsiya etiladi.
