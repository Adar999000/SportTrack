// Renders the social share images from the current app screenshots in public/install/ (1200x630):
//   public/og.jpg     Hebrew (default page, og:image in index.html)
//   public/og-en.jpg  English (src/i18n.ts applyDocumentLang switches og:image when the language is English)
// Run install-shots.cjs first when the app changed. Usage: node scripts/team-cards/og.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const img = (f) => 'data:image/webp;base64,' + fs.readFileSync(path.join(ROOT, 'public', 'install', f)).toString('base64');
const logo = '<svg viewBox="0 0 100 100" width="64" height="64"><rect width="100" height="100" rx="24" fill="#c8f04a"/><circle cx="50" cy="50" r="30" fill="none" stroke="#15160f" stroke-width="7" opacity=".18"/><circle cx="50" cy="50" r="30" fill="none" stroke="#15160f" stroke-width="7" stroke-dasharray="150 200" stroke-linecap="round" transform="rotate(-90 50 50)"/><circle cx="50" cy="50" r="19" fill="none" stroke="#ff5a7a" stroke-width="6" stroke-dasharray="80 200" stroke-linecap="round" transform="rotate(-90 50 50)"/><path d="M42 50 l6 6 l11 -12" fill="none" stroke="#15160f" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const TEXT = {
  he: { lang: 'he', dir: 'rtl', brand: 'Konjo · משמעת אישית', h1a: 'ההרגלים שלך.', h1b: 'החברים שדוחפים.', lead: 'ארוחות, אימונים ומשקל בהקשה אחת. חינם.', pills: ['אימוני GPS', 'סטוריז', 'אתגרים וליגות', 'עוזר AI'], out: 'og.jpg' },
  en: { lang: 'en', dir: 'ltr', brand: 'Konjo · Habits & friends', h1a: 'Your habits.', h1b: 'Your friends push you.', lead: 'Meals, workouts and weight in one tap. Free.', pills: ['GPS workouts', 'Stories', 'Challenges & leagues', 'AI assistant'], out: 'og-en.jpg' },
};
const page = (L) => `<!doctype html><html lang="${L.lang}" dir="${L.dir}"><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Heebo:wght@500;800;900&display=swap">
<style>
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;overflow:hidden;font-family:'Heebo',Arial,sans-serif;color:#f3f2ec;position:relative;
 background:radial-gradient(60% 80% at 25% 40%,rgba(198,244,50,.16),transparent 70%),repeating-linear-gradient(-60deg,rgba(255,255,255,.035) 0 2px,transparent 2px 22px),#14160f}
.copy{position:absolute;right:70px;top:70px;width:600px}
.brand{display:flex;align-items:center;gap:16px;font-size:34px;font-weight:800}
h1{font-size:64px;font-weight:900;line-height:1.05;margin-top:34px}
h1 span{color:#c6f432;display:block}
p{font-size:30px;margin-top:22px;opacity:.9;font-weight:500}
.pills{display:flex;flex-wrap:wrap;gap:12px;margin-top:30px}
.pills b{border:2px solid rgba(243,242,236,.5);border-radius:999px;padding:8px 22px;font-size:25px;font-weight:800}
.phone{position:absolute;border-radius:34px;border:8px solid #0b0c08;overflow:hidden;box-shadow:0 30px 60px -20px rgba(0,0,0,.8),0 0 0 2px rgba(255,255,255,.12)}
.phone img{display:block;width:100%}
.p1{left:40px;top:90px;width:250px;transform:rotate(-6deg)}
.p2{left:230px;top:30px;width:270px;transform:rotate(4deg)}
</style></head><body>
<div class="phone p1"><img src="${img('chat.webp')}"></div>
<div class="phone p2"><img src="${img('today.webp')}"></div>
<div class="copy">
 <div class="brand">${logo}<span>${L.brand}</span></div>
 <h1>${L.h1a}<span>${L.h1b}</span></h1>
 <p>${L.lead}</p>
 <div class="pills">${L.pills.map((x) => `<b>${x}</b>`).join('')}</div>
</div></body></html>`;
(async () => {
  const browser = await chromium.launch();
  for (const key of Object.keys(TEXT)) {
    const L = TEXT[key];
    const pg = await browser.newPage({ viewport: { width: 1200, height: 630 } });
    await pg.setContent(page(L), { waitUntil: 'networkidle' });
    await pg.evaluate(() => document.fonts.ready);
    await pg.screenshot({ path: path.join(ROOT, 'public', L.out), type: 'jpeg', quality: 88 });
    await pg.close();
    console.log('wrote public/' + L.out);
  }
  await browser.close();
})();
