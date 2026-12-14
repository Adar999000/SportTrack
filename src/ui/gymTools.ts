/** Gym tools: interval timer (HIIT, Tabata, EMOM) and the plate / percentage calculator. */
import { h, openSheet } from './dom';
import { icon } from './icons';
import { t, tr } from '../i18n';
import { track } from '../analytics';
import { DEFAULTS, buildPhases, normalize, phaseAt, totalSecs, type IntervalMode, type Phase } from '../intervals';
import { BAR_KG, percentTable, platesFor } from '../plates';
import { exerciseById, type Best } from '../strength';

const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
const MODES: [IntervalMode, string][] = [['hiit', 'HIIT'], ['tabata', 'טבטה'], ['emom', 'EMOM']];
const PHASE_NAMES: Record<Phase['kind'], string> = { prep: 'היכונו', work: 'עבודה', rest: 'מנוחה' };
const SOUND = 'mishmaat-timer-sound';

let audio: AudioContext | null = null;
/** A short beep; long = higher and longer (start of work). Muted when the user turned sound off. */
function beep(long = false): void {
  try {
    audio ??= new (window.AudioContext || (window as any).webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = long ? 880 : 660;
    g.gain.setValueAtTime(0.0001, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.25, audio.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + (long ? 0.45 : 0.15));
    o.connect(g).connect(audio.destination);
    o.start(); o.stop(audio.currentTime + (long ? 0.5 : 0.2));
  } catch { /* no audio */ }
}

export function openIntervalTimer(): void {
  let mode: IntervalMode = 'hiit';
  let cfg = { ...DEFAULTS.hiit };
  let sound = (() => { try { return localStorage.getItem(SOUND) !== 'off'; } catch { return true; } })();
  let timer: ReturnType<typeof setInterval> | undefined;
  const body = h('div', { class: 'stack it-body' });
  const stopAll = () => { clearInterval(timer); timer = undefined; };

  const num = (id: string, label: string, val: number, min: number, max: number, set: (n: number) => void, disabled = false) =>
    h('label', { class: 'field it-field', for: id }, h('span', null, label),
      h('input', { id, class: 'input', type: 'number', inputmode: 'numeric', min: String(min), max: String(max), value: String(val), disabled, onchange: (e: Event) => { set(Number((e.target as HTMLInputElement).value)); cfg = normalize(mode, cfg); drawSetup(); } }));

  function drawSetup() {
    stopAll();
    const phases = buildPhases(mode, cfg);
    body.replaceChildren(
      h('div', { class: 'seg it-modes', role: 'group', 'aria-label': t('סוג') }, MODES.map(([k, l]) =>
        h('button', { type: 'button', 'aria-pressed': String(mode === k), onclick: () => { mode = k; cfg = { ...DEFAULTS[k] }; drawSetup(); } }, t(l)))),
      h('p', { class: 'muted small' }, mode === 'tabata' ? t('20 שניות עבודה, 10 מנוחה, 8 סבבים.') : mode === 'emom' ? t('בתחילת כל דקה עושים את התרגיל, ונחים עד הדקה הבאה.') : t('עבודה ומנוחה לסירוגין, בזמנים שבוחרים.')),
      h('div', { class: 'it-grid' },
        mode === 'hiit' ? num('it-work', t('עבודה (שניות)'), cfg.work, 5, 600, (n) => { cfg.work = n; }) : '',
        mode === 'hiit' ? num('it-rest', t('מנוחה (שניות)'), cfg.rest, 0, 600, (n) => { cfg.rest = n; }) : '',
        num('it-rounds', mode === 'emom' ? t('דקות') : t('סבבים'), cfg.rounds, 1, 60, (n) => { cfg.rounds = n; }),
        num('it-prep', t('הכנה (שניות)'), cfg.prep, 0, 60, (n) => { cfg.prep = n; })),
      h('label', { class: 'it-sound' }, h('input', { type: 'checkbox', checked: sound, onchange: (e: Event) => { sound = (e.target as HTMLInputElement).checked; try { localStorage.setItem(SOUND, sound ? 'on' : 'off'); } catch { /* ignore */ } } }), ' ', t('צליל ורטט במעברים')),
      h('p', { class: 'muted' }, tr`זמן כולל: ${mmss(totalSecs(phases))}`),
      h('button', { class: 'btn btn-primary btn-lg', type: 'button', onclick: () => run(phases) }, icon('play', 18), ' ', t('התחלה')),
    );
  }

  function run(phases: Phase[]) {
    track('timer:' + mode);
    let elapsed = 0, last = Date.now(), paused = false, lastIdx = -1, lastLeft = -1;
    const phaseEl = h('p', { class: 'it-phase' });
    const big = h('div', { class: 'it-big', role: 'timer', 'aria-label': t('זמן שנשאר') });
    const roundEl = h('p', { class: 'it-round' });
    const live = h('p', { class: 'sr-only', 'aria-live': 'assertive' });
    const pauseBtn = h('button', { class: 'btn btn-lg', type: 'button' }, icon('pause', 18), ' ', t('השהיה')) as HTMLButtonElement;
    const stopBtn = h('button', { class: 'btn btn-primary btn-lg', type: 'button', onclick: () => { drawSetup(); } }, icon('close', 18), ' ', t('עצירה'));
    const wrap = h('div', { class: 'it-run' }, phaseEl, big, roundEl, live, h('div', { class: 'gym-bar it-ctrl' }, pauseBtn, stopBtn));
    pauseBtn.onclick = () => {
      paused = !paused; last = Date.now();
      pauseBtn.replaceChildren(icon(paused ? 'play' : 'pause', 18), ' ', paused ? t('המשך') : t('השהיה'));
      live.textContent = paused ? t('מושהה') : t('ממשיכים');
    };
    body.replaceChildren(wrap);
    stopBtn.focus();
    const tick = () => {
      if (!body.isConnected) { stopAll(); return; }
      const now = Date.now();
      if (!paused) elapsed += (now - last) / 1000;
      last = now;
      const at = phaseAt(phases, elapsed);
      if (!at) {
        stopAll();
        wrap.dataset.kind = 'done';
        phaseEl.textContent = t('סיימת!'); big.textContent = '0:00'; roundEl.textContent = '';
        live.textContent = t('האימון הסתיים');
        if (sound) { beep(true); navigator.vibrate?.([200, 100, 200, 100, 400]); }
        pauseBtn.hidden = true;
        stopBtn.replaceChildren(icon('refresh', 18), ' ', t('שוב'));
        return;
      }
      const ph = phases[at.index];
      if (at.index !== lastIdx) {
        lastIdx = at.index;
        wrap.dataset.kind = ph.kind;
        phaseEl.textContent = t(PHASE_NAMES[ph.kind]);
        roundEl.textContent = ph.kind === 'prep' ? tr`${ph.rounds} סבבים` : tr`סבב ${ph.round} מתוך ${ph.rounds}`;
        live.textContent = ph.kind === 'prep' ? t('היכונו') : tr`${t(PHASE_NAMES[ph.kind])}, סבב ${ph.round} מתוך ${ph.rounds}`;
        if (sound && lastLeft !== -1) { beep(ph.kind === 'work'); navigator.vibrate?.(ph.kind === 'work' ? [250] : [120, 80, 120]); }
      }
      if (at.left !== lastLeft) {
        lastLeft = at.left;
        big.textContent = mmss(at.left);
        if (sound && at.left <= 3 && at.left > 0) beep();
      }
    };
    tick();
    timer = setInterval(tick, 200);
  }

  drawSetup();
  openSheet(t('טיימר אינטרוולים'), body, { full: true });
}

/** Plates for a target on a 20 kg bar, and working weights from an estimated 1RM. */
export function openPlateCalc(best: Record<string, Best>): void {
  const body = h('div', { class: 'stack pc-body' });
  const input = h('input', { id: 'pc-kg', class: 'input', type: 'number', inputmode: 'decimal', min: '0', step: '2.5', value: '60' }) as HTMLInputElement;
  const out = h('div', { class: 'pc-out', 'aria-live': 'polite' });
  const drawPlates = () => {
    const r = platesFor(Number(input.value));
    out.replaceChildren(
      r.tooLight ? h('p', { class: 'muted' }, tr`פחות ממשקל המוט (${BAR_KG} ק"ג).`)
        : h('div', { class: 'pc-bar', role: 'img', 'aria-label': r.perSide.length ? tr`בכל צד: ${r.perSide.join(', ')} ק"ג` : t('מוט ריק') },
          h('span', { class: 'pc-sleeve' }), ...r.perSide.map((p) => h('span', { class: `pc-plate pc-p${String(p).replace('.', '_')}` }, String(p))), h('span', { class: 'pc-bar-end' })),
      r.perSide.length ? h('p', null, h('strong', null, t('בכל צד: ')), r.perSide.map((p) => `${p}`).join(' + '), ` ${t('ק"ג')}`) : '',
      !r.exact && !r.tooLight ? h('p', { class: 'muted small' }, tr`אי אפשר בדיוק. הכי קרוב: ${r.total} ק"ג.`) : '',
    );
  };
  input.oninput = drawPlates;
  drawPlates();
  const ids = Object.keys(best).filter((id) => best[id].kg > 0);
  const sel = h('select', { id: 'pc-ex', class: 'input' }, ids.map((id) => h('option', { value: id }, t(exerciseById(id)?.name ?? id)))) as HTMLSelectElement;
  const manual = h('input', { id: 'pc-1rm', class: 'input', type: 'number', inputmode: 'decimal', min: '0', step: '2.5', value: ids.length ? String(best[ids[0]].e1rm) : '100' }) as HTMLInputElement;
  const table = h('table', { class: 'pc-table' });
  const drawTable = () => {
    const rm = Number(manual.value) || 0;
    table.replaceChildren(
      h('caption', { class: 'sr-only' }, tr`אחוזים מ-1RM משוער של ${rm} ק"ג`),
      h('thead', null, h('tr', null, h('th', { scope: 'col' }, '%'), h('th', { scope: 'col' }, t('ק"ג')), h('th', { scope: 'col' }, t('פלטות בכל צד')))),
      h('tbody', null, percentTable(rm).map((r) => h('tr', null, h('td', null, `${r.pct}%`), h('td', null, String(r.kg)), h('td', { class: 'muted small' }, platesFor(r.kg).perSide.join(' + ') || '—')))));
  };
  sel.onchange = () => { manual.value = String(best[sel.value].e1rm); drawTable(); };
  manual.oninput = drawTable;
  drawTable();
  body.append(
    h('section', { class: 'stack' },
      h('h3', { class: 'card-title' }, t('מה להעמיס על המוט')),
      h('label', { class: 'field', for: 'pc-kg' }, h('span', null, tr`משקל כולל (מוט ${BAR_KG} ק"ג)`), input),
      out),
    h('section', { class: 'stack' },
      h('h3', { class: 'card-title' }, t('אחוזים מהשיא המשוער')),
      ids.length ? h('label', { class: 'field', for: 'pc-ex' }, h('span', null, t('תרגיל')), sel) : h('p', { class: 'muted small' }, t('אחרי אימון עם משקל נחשב כאן 1RM משוער. בינתיים אפשר להקליד.')),
      h('label', { class: 'field', for: 'pc-1rm' }, h('span', null, t('1RM משוער (ק"ג)')), manual),
      table),
  );
  track('gym:plates');
  openSheet(t('מחשבון משקלים'), body, { full: true });
}
