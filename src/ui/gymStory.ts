/**
 * Strength-workout story: draws a 1080×1920 picture (name, exercises, volume, PRs, muscle map)
 * and opens the regular story composer with it as a photo story, so it goes through the same post flow.
 */
import { isRTL, lang, t, tr } from '../i18n';
import { M_NAMES, gymStoryOf, listSessions, type GymStory, type M, type StrengthSession } from '../strength';
import { BODY_SHAPES } from './bodyMap';
import { currentUser } from '../session';
import { track } from '../analytics';
import { toast } from './dom';

const W = 1080, H = 1920;
const INK = '#14160f', LIME = '#c6f432', RED = '#e8462e', SOFT = 'rgba(255,122,89,.5)';
const FONT = 'system-ui, -apple-system, "Segoe UI", Rubik, Heebo, Arial, sans-serif';

const fmtVol = (kg: number) => (kg >= 1000 ? (kg / 1000).toFixed(1) + 'K' : String(Math.round(kg)));

function drawFigure(ctx: CanvasRenderingContext2D, map: typeof BODY_SHAPES.FRONT, st: GymStory, x: number, y: number, k: number) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(k, k);
  ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 1;
  const sil = new Path2D(BODY_SHAPES.SIL); ctx.fill(sil); ctx.stroke(sil);
  (Object.keys(map) as M[]).forEach((m) => {
    ctx.fillStyle = st.primary.includes(m) ? RED : st.secondary.includes(m) ? SOFT : 'rgba(255,255,255,.12)';
    for (const [tag, a] of map[m]!) {
      const n = (key: string) => Number(a[key]);
      if (tag === 'path') ctx.fill(new Path2D(a.d));
      else if (tag === 'ellipse') { ctx.beginPath(); ctx.ellipse(n('cx'), n('cy'), n('rx'), n('ry'), 0, 0, Math.PI * 2); ctx.fill(); }
      else { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(n('x'), n('y'), n('width'), n('height'), n('rx') || 0); else ctx.rect(n('x'), n('y'), n('width'), n('height')); ctx.fill(); }
    }
  });
  ctx.restore();
}

/** One line of text, shrunk until it fits the width. */
function fitText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, size: number, weight = 800) {
  let s = size;
  do { ctx.font = `${weight} ${s}px ${FONT}`; s -= 4; } while (ctx.measureText(text).width > max && s > 28);
  ctx.fillText(text, x, y);
}

/** The story picture as a JPEG data URL. */
function gymStoryImage(st: GymStory, who: string, when: Date): string {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = INK; ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W / 2, 900, 80, W / 2, 900, 700);
  glow.addColorStop(0, 'rgba(198,244,50,.16)'); glow.addColorStop(1, 'rgba(198,244,50,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
  ctx.direction = isRTL ? 'rtl' : 'ltr';
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = LIME; ctx.font = `700 44px ${FONT}`;
  ctx.fillText(t('אימון כוח'), W / 2, 200);
  ctx.fillStyle = '#fff';
  fitText(ctx, st.name, W / 2, 310, W - 160, 96);

  const k = 3.4, figW = 100 * k, gap = 70, x0 = (W - figW * 2 - gap) / 2;
  drawFigure(ctx, BODY_SHAPES.FRONT, st, x0, 400, k);
  drawFigure(ctx, BODY_SHAPES.BACK, st, x0 + figW + gap, 400, k);
  ctx.fillStyle = 'rgba(255,255,255,.75)';
  fitText(ctx, st.primary.map((m) => t(M_NAMES[m])).join(' · '), W / 2, 1150, W - 160, 40, 600);

  const col = (i: number) => W / 2 + (i - 1) * 330 * (isRTL ? -1 : 1);
  const stat = (i: number, v: string, label: string) => {
    ctx.fillStyle = i === 2 && st.prs ? LIME : '#fff'; ctx.font = `800 120px ${FONT}`; ctx.fillText(v, col(i), 1400);
    ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.font = `600 40px ${FONT}`; ctx.fillText(label, col(i), 1460);
  };
  stat(0, String(st.exercises), t('תרגילים'));
  stat(1, fmtVol(st.volume), t('ק"ג נפח'));
  stat(2, String(st.prs), t('שיאים'));
  ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.font = `600 44px ${FONT}`;
  ctx.fillText(tr`${st.sets} סטים`, W / 2, 1580);

  ctx.fillStyle = LIME; ctx.font = `800 52px ${FONT}`;
  ctx.fillText('Konjo', W / 2, 1760);
  ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.font = `500 36px ${FONT}`;
  ctx.fillText(`${who} · ${when.toLocaleDateString(lang === 'en' ? 'en-GB' : 'he-IL', { day: 'numeric', month: 'short' })}`, W / 2, 1820);
  return c.toDataURL('image/jpeg', 0.86);
}

/** "Share as a story" for a finished strength session. */
export async function shareGymStory(s: StrengthSession): Promise<void> {
  try {
    const st = gymStoryOf(s, listSessions());
    const img = gymStoryImage(st, currentUser()?.name ?? '', new Date(s.start));
    const { openStoryComposer } = await import('./storiesView');
    openStoryComposer({ tpl: 'photo', bg: 'ink' }, () => track('gym:story'), [img]);
  } catch (e: any) { toast(e?.message || t('לא הצלחנו ליצור את התמונה')); }
}
