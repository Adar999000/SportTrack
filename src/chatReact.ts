/**
 * WhatsApp-style reactions: the assistant reacts to what you wrote with one emoji (😔 👍 ❤️ 💪 🔥 😂 😋 🙏).
 * Decided locally from the words (no AI call, no cost). Returns null when nothing fits, so not every message gets one.
 */
const RULES: [RegExp, string][] = [
  [/חח|😂|🤣|lol|haha|\bxd\b/i, '😂'],
  [/לא עוזר|קשה לי|עצוב|מבאס|נמאס|מדוכא|עייף|עייפה|כואב|נפצעתי|פציעה|חולה|לא הצלחתי|פספסתי|נשברתי|התייאשתי|\bsad\b|tired|exhausted|hurts?|injur|sick|missed|gave up|struggl|not helping|depress/i, '😔'],
  [/אוהב|אוהבת|בת זוג|בן זוג|אשתי|בעלי|חתונה|טיול|נוסע|נוסעת|חופשה|משפחה|הילדים|\blove\b|partner|girlfriend|boyfriend|wife|husband|wedding|\btrip\b|vacation|holiday|family/i, '❤️'],
  [/התאמנתי|אימון|חדר כושר|משקולות|סקוואט|לחיצת|\bgym\b|workout|trained|lifting|squat|bench/i, '💪'],
  [/שיא|הצלחתי|סיימתי|ירדתי|רצתי|ניצחתי|עמדתי ב|רצף|\bPR\b|record|did it|finished|nailed|lost \d|\bran\b|streak/i, '🔥'],
  [/אכלתי|ארוחה|פיצה|המבורגר|שוקולד|גלידה|עוגה|\bate\b|pizza|burger|chocolate|ice cream|cake/i, '😋'],
  [/תודה|תודות|thank/i, '🙏'],
  [/^(אוקי|אוקיי|סבבה|מעולה|יופי|בסדר|אחלה|קיבלתי|הבנתי|ok|okay|great|cool|nice|got it)\b|זול|הגיוני|מסכים|מסכימה|sounds good|makes sense|agree/i, '👍'],
];

export function reactionFor(text: string): string | null {
  const s = text.trim();
  if (!s) return null;
  for (const [re, emoji] of RULES) if (re.test(s)) return emoji;
  return null;
}
