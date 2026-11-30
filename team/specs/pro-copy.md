# Pro copy (T44)

Source of truth for Pro strings. Each string is written so the Hebrew reads the same for a man and a woman (neutral wording), so `he-fem` is the same as `he` and no `i18n-fem.ts` entry is needed. Placeholders in `{braces}` are filled in by the app or the server.

Status: copy only. The Pro subscription, Paddle integration and trial logic are not built yet. Every string here describes a planned behavior and must be checked against the feature before it ships.
Entries in `src/i18n-en.ts`: 0 added, 42 already existed.

## Pricing screen

| key (he) | he-fem | en |
|---|---|---|
| נסו 14 ימים בחינם | נסו 14 ימים בחינם | Try 14 days free |
| אחרי 14 ימים: {price} לחודש, רק אם בוחרים מסלול בתשלום. אין כרטיס אשראי לניסיון. | אחרי 14 ימים: {price} לחודש, רק אם בוחרים מסלול בתשלום. אין כרטיס אשראי לניסיון. | After 14 days: {price} a month. Cancel any time. |
| מה כלול ב-Pro | מה כלול ב-Pro | What's in Pro |
| הליבה נשארת חינמית: סימון, טבלה, סטטיסטיקה, קהילה ואתגרים. | הליבה נשארת חינמית: סימון, טבלה, סטטיסטיקה, קהילה ואתגרים. | The core stays free: marking, the table, statistics, community and challenges. |
| יכולות Pro נוספות (הרשימה תתעדכן לפני ההשקה) | יכולות Pro נוספות (הרשימה תתעדכן לפני ההשקה) | Extra Pro features (list to be confirmed before launch) |
| להתחיל ניסיון | להתחיל ניסיון | Start trial |
| להמשיך בחינם | להמשיך בחינם | Continue for free |
| תשלום מאובטח דרך Paddle | תשלום מאובטח דרך Paddle | Secure payment through Paddle |

## Upgrade prompts

| key (he) | he-fem | en |
|---|---|---|
| זה חלק מ-Pro. נסו 14 ימים בחינם, בלי כרטיס אשראי. | זה חלק מ-Pro. נסו 14 ימים בחינם, בלי כרטיס אשראי. | This is part of Pro. Try 14 days free, cancel any time. |
| לשדרוג ל-Pro | לשדרוג ל-Pro | Upgrade to Pro |

## Trial banner

| key (he) | he-fem | en |
|---|---|---|
| ניסיון Pro: נשארו {days} ימים | ניסיון Pro: נשארו {days} ימים | Pro trial: {days} days left |
| הניסיון מסתיים ב-{date} | הניסיון מסתיים ב-{date} | Trial ends {date} |
| לביטול: הגדרות ← מנוי | לביטול: הגדרות ← מנוי | To cancel: Settings → Subscription |

## Emails

| key (he) | he-fem | en |
|---|---|---|
| ניסיון Pro התחיל | ניסיון Pro התחיל | Your Pro trial has started |
| שלום {name}, ניסיון ה-Pro שלך התחיל ויימשך 14 ימים, עד {date}. אין צורך בכרטיס אשראי, ולא מתבצע חיוב אוטומטי. בסיום הניסיון החשבון יחזור לתוכנית החינמית, אלא אם בחרתם מסלול בתשלום. | שלום {name}, ניסיון ה-Pro שלך התחיל ויימשך 14 ימים, עד {date}. אין צורך בכרטיס אשראי, ולא מתבצע חיוב אוטומטי. בסיום הניסיון החשבון יחזור לתוכנית החינמית, אלא אם בחרתם מסלול בתשלום. | Hi {name}, your Pro trial has started and runs for 14 days, until {date}. After that, the subscription renews automatically at {price} a month unless cancelled. To cancel: Settings → Subscription. |
| נשארו 3 ימים לניסיון Pro | נשארו 3 ימים לניסיון Pro | 3 days left in your Pro trial |
| שלום {name}, נשארו 3 ימים לניסיון. ב-{date} הניסיון מסתיים והחשבון יחזור לתוכנית החינמית. כדי להמשיך ב-Pro, בחרו מסלול בתשלום: הגדרות ← מנוי. | שלום {name}, נשארו 3 ימים לניסיון. ב-{date} הניסיון מסתיים והחשבון יחזור לתוכנית החינמית. כדי להמשיך ב-Pro, בחרו מסלול בתשלום: הגדרות ← מנוי. | Hi {name}, 3 days are left in your trial. On {date} the subscription will be charged {price}. To cancel before then: Settings → Subscription. |
| הניסיון הסתיים | הניסיון הסתיים | Your trial has ended |
| שלום {name}, תקופת הניסיון הסתיימה והחשבון חזר לתוכנית החינמית. הליבה של האפליקציה נשארת חינמית. כדי להמשיך ב-Pro, בחרו מסלול בתשלום: הגדרות ← מנוי. | שלום {name}, תקופת הניסיון הסתיימה והחשבון חזר לתוכנית החינמית. הליבה של האפליקציה נשארת חינמית. כדי להמשיך ב-Pro, בחרו מסלול בתשלום: הגדרות ← מנוי. | Hi {name}, your trial has ended. If the subscription is active, the invoice was sent to you by Paddle. If it was cancelled, the core of the app stays free. |
| התשלום לא עבר | התשלום לא עבר | Payment didn't go through |
| שלום {name}, התשלום עבור המנוי לא עבר. עדכנו את אמצעי התשלום כדי להמשיך ב-Pro. אפשר לעדכן בכל עת. | שלום {name}, התשלום עבור המנוי לא עבר. עדכנו את אמצעי התשלום כדי להמשיך ב-Pro. אפשר לעדכן בכל עת. | Hi {name}, the subscription payment didn't go through. Update your payment method to continue with Pro. You can update it at any time. |

## FAQ (landing and Help)

| key (he) | he-fem | en |
|---|---|---|
| הליבה חינמית: סימון, טבלה, סטטיסטיקה, קהילה ואתגרים. Pro הוא מסלול בתשלום שבוחרים בו, {price} לחודש. ניסיון של 14 ימים בלי כרטיס אשראי. | הליבה חינמית: סימון, טבלה, סטטיסטיקה, קהילה ואתגרים. Pro הוא מסלול בתשלום שבוחרים בו, {price} לחודש. ניסיון של 14 ימים בלי כרטיס אשראי. | The core is free: marking, the table, statistics, community and challenges. Pro is {price} a month after a 14-day free trial. |
| כל הליבה חינמית, ולשימוש הבסיסי לא צריך מנוי. | כל הליבה חינמית, ולשימוש הבסיסי לא צריך מנוי. | Everything in the core is free, and basic use doesn't need a subscription. |
| כמה זה עולה? | כמה זה עולה? | How much does it cost? |
| הליבה חינמית: סימון, טבלה, סטטיסטיקה, קהילה ואתגרים. Pro הוא מסלול בתשלום שבוחרים בו, ויש ניסיון חינם של 14 ימים בלי כרטיס אשראי. המחיר מופיע במסך המנוי. | הליבה חינמית: סימון, טבלה, סטטיסטיקה, קהילה ואתגרים. Pro הוא מסלול בתשלום שבוחרים בו, ויש ניסיון חינם של 14 ימים בלי כרטיס אשראי. המחיר מופיע במסך המנוי. | The core is free: marking, the table, statistics, community and challenges. Pro is a paid subscription after a 14-day free trial. The price is shown on the subscription screen. |
| מה חינם? | מה חינם? | What's free? |
| איך מבטלים מנוי? | איך מבטלים מנוי? | How do I cancel my subscription? |
| מי גובה את התשלום? | מי גובה את התשלום? | Who charges the payment? |
| בכל עת, מתוך הגדרות ← מנוי. הביטול נכנס לתוקף בסוף תקופת החיוב, ובתוך 14 ימים מהעסקה אפשר לבטל לפי החוק. | בכל עת, מתוך הגדרות ← מנוי. הביטול נכנס לתוקף בסוף תקופת החיוב, ובתוך 14 ימים מהעסקה אפשר לבטל לפי החוק. | Any time, in Settings → Subscription. Cancellation takes effect at the end of the billing period, and within 14 days of the purchase you can cancel under the law. |
| Paddle. היא מטפלת בתשלום ובחשבוניות, ואנחנו לא רואים את פרטי הכרטיס. | Paddle. היא מטפלת בתשלום ובחשבוניות, ואנחנו לא רואים את פרטי הכרטיס. | Paddle. It handles payment and invoices, and we never see card details. |

## Legal pages (Terms, Privacy)

| key (he) | he-fem | en |
|---|---|---|
| מנוי Pro | מנוי Pro | Pro subscription |
| הליבה של האפליקציה, כולל סימון, טבלה, סטטיסטיקה, קהילה ואתגרים, נשארת חינמית. מנוי Pro בתשלום מוסיף יכולות נוספות ואינו נדרש לשימוש הבסיסי. | הליבה של האפליקציה, כולל סימון, טבלה, סטטיסטיקה, קהילה ואתגרים, נשארת חינמית. מנוי Pro בתשלום מוסיף יכולות נוספות ואינו נדרש לשימוש הבסיסי. | The core of the app, including marking, the table, statistics, community and challenges, stays free. The paid Pro subscription adds extra features and is not needed for basic use. |
| יש תקופת ניסיון חינם של 14 ימים, ללא צורך בכרטיס אשראי. בסיומה לא מתבצע חיוב אוטומטי: החשבון חוזר לתוכנית החינמית, אלא אם בחרתם מסלול בתשלום. | יש תקופת ניסיון חינם של 14 ימים, ללא צורך בכרטיס אשראי. בסיומה לא מתבצע חיוב אוטומטי: החשבון חוזר לתוכנית החינמית, אלא אם בחרתם מסלול בתשלום. | There is a 14-day free trial. At its end the subscription renews automatically and is charged, unless it was cancelled before then. |
| אפשר לבטל את המנוי בכל עת מתוך ההגדרות. הביטול נכנס לתוקף בתום תקופת החיוב הנוכחית. | אפשר לבטל את המנוי בכל עת מתוך ההגדרות. הביטול נכנס לתוקף בתום תקופת החיוב הנוכחית. | You can cancel the subscription at any time in Settings. Cancellation takes effect at the end of the current billing period. |
| בעסקה מרחוק ניתן לבטל את העסקה בתוך 14 ימים מיום העסקה, לפי חוק הגנת הצרכן. ביטול עשוי לכלול דמי ביטול בהתאם לחוק. במנוי שכבר החל לספק שירות בהסכמתכם, זכות הביטול עשויה להיות מוגבלת. הפרטים מופיעים במדיניות ההחזרים. | בעסקה מרחוק ניתן לבטל את העסקה בתוך 14 ימים מיום העסקה, לפי חוק הגנת הצרכן. ביטול עשוי לכלול דמי ביטול בהתאם לחוק. במנוי שכבר החל לספק שירות בהסכמתכם, זכות הביטול עשויה להיות מוגבלת. הפרטים מופיעים במדיניות ההחזרים. | In a distance transaction, the purchase can be cancelled within 14 days of the transaction under the Israeli Consumer Protection Law. Cancellation may include a cancellation fee as permitted by law. For a subscription that has already started providing the service with your consent, the right to cancel may be limited. Details are in the refund policy. |
| המוכר של המנוי הוא Paddle, שמטפלת בתשלום. החשבוניות מונפקות על ידי Paddle ונשלחות לאימייל שלכם. | המוכר של המנוי הוא Paddle, שמטפלת בתשלום. החשבוניות מונפקות על ידי Paddle ונשלחות לאימייל שלכם. | The seller of the subscription is Paddle, which handles payment. Invoices are issued by Paddle and sent to your email. |
| מדיניות החזרים | מדיניות החזרים | Refund policy |
| החזר מתבצע בהתאם לחוק הגנת הצרכן ולתנאים של Paddle. בביטול בתוך 14 ימים מיום העסקה מחזירים את התשלום, בניכוי דמי ביטול אם חלים. | החזר מתבצע בהתאם לחוק הגנת הצרכן ולתנאים של Paddle. בביטול בתוך 14 ימים מיום העסקה מחזירים את התשלום, בניכוי דמי ביטול אם חלים. | Refunds follow the Israeli Consumer Protection Law and Paddle's terms. A cancellation within 14 days of the transaction refunds the payment, minus a cancellation fee if one applies. |
| לבקשת החזר פנו דרך "פנייה למנהל" במסך "אני", וציינו את מספר החשבונית שנשלחה אליכם מ-Paddle. | לבקשת החזר פנו דרך "פנייה למנהל" במסך "אני", וציינו את מספר החשבונית שנשלחה אליכם מ-Paddle. | To request a refund, contact us through "Contact the admin" on the "Me" screen, and include the invoice number sent to you by Paddle. |
| תשלומים | תשלומים | Payments |
| התשלומים מתבצעים דרך Paddle. פרטי כרטיס האשראי נמסרים ישירות ל-Paddle, ואיננו רואים אותם ולא שומרים אותם. אנחנו מקבלים רק מידע על מצב המנוי, למשל פעיל, בוטל או תשלום שנכשל. | התשלומים מתבצעים דרך Paddle. פרטי כרטיס האשראי נמסרים ישירות ל-Paddle, ואיננו רואים אותם ולא שומרים אותם. אנחנו מקבלים רק מידע על מצב המנוי, למשל פעיל, בוטל או תשלום שנכשל. | Payments are processed by Paddle. Card details go directly to Paddle; we never see or store them. We only receive subscription status, for example active, cancelled or failed payment. |
| Paddle מטפלת גם בחשבוניות, ופועלת כמעבד התשלומים בעבורנו. | Paddle מטפלת גם בחשבוניות, ופועלת כמעבד התשלומים בעבורנו. | Paddle also handles invoices and acts as our payment processor. |
