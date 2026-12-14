/** Multi-week program card on the gym home: choose a program, see the week, start the next workout. */
import { h, confirmButton } from './dom';
import { icon } from './icons';
import { t, tr } from '../i18n';
import { track } from '../analytics';
import { WHERE_NAMES, exerciseById, type StrengthSession } from '../strength';
import { HASH } from './router';
import { PROGRAMS, getProgram, nextSession, position, programById, saveProgram, startProgram, targetFor } from '../programs';

export function programCard(all: StrengthSession[], startSession: (s: StrengthSession) => void, redraw: () => void): HTMLElement {
  const st = getProgram();
  const p = st ? programById(st.programId) : undefined;
  if (!st || !p) {
    return h('section', { class: 'card stack prog-card' },
      h('h2', { class: 'card-title' }, icon('flag', 18), ' ', t('תוכניות של 8 שבועות')),
      h('p', { class: 'muted small' }, t('שלושה אימונים בשבוע. אחרי כל אימון שבו השלמת את כל הסטים, האימון הבא מציע 2.5 ק"ג יותר או עוד חזרה.')),
      h('div', { class: 'gym-tpls' }, PROGRAMS.map((x) => h('div', { class: 'gym-tpl prog-option' },
        h('strong', null, t(x.name)),
        h('span', { class: 'muted small' }, t(x.hint)),
        x.places
          ? h('div', { class: 'prog-places' }, (['gym', 'home'] as const).map((w) =>
            h('button', { class: 'btn btn-primary', type: 'button', 'aria-label': tr`התחלת ${t(x.name)}: ${t(WHERE_NAMES[w])}`, onclick: () => { saveProgram(startProgram(x.id, Date.now(), w)); track('gym:program:' + x.id + ':' + w); redraw(); } },
              icon(w === 'gym' ? 'barbell' : 'bodyweight', 16), ' ', t(WHERE_NAMES[w]))))
          : h('button', { class: 'btn btn-primary', type: 'button', 'aria-label': tr`התחלת ${t(x.name)}`, onclick: () => { saveProgram(startProgram(x.id)); track('gym:program:' + x.id); redraw(); } }, icon('play', 16), ' ', t('התחלה'))))),
      h('a', { class: 'link-btn', href: HASH.plans }, icon('run', 16), ' ', t('לריצה: התוכנית "מ-0 ל-5 ק"מ" עם GPS')));
  }
  const pos = position(st, p);
  const pct = Math.round((st.done.length / pos.total) * 100);
  if (pos.finished) {
    return h('section', { class: 'card stack prog-card' },
      h('h2', { class: 'card-title' }, icon('trophy', 18), ' ', t(p.name)),
      h('p', null, tr`סיימת את כל ${pos.total} האימונים. כל הכבוד!`),
      h('div', { class: 'gym-bar' },
        h('button', { class: 'btn btn-primary', type: 'button', onclick: () => { saveProgram(null); redraw(); } }, t('בחירת תוכנית חדשה'))));
  }
  const tpl = pos.next!;
  const go = () => {
    const ses = nextSession(st, p, all, `${t(tpl.name)} · ${tr`שבוע ${pos.week}`}`);
    if (ses) startSession(ses);
  };
  return h('section', { class: 'card stack prog-card' },
    h('div', { class: 'tracker-head' },
      h('h2', { class: 'card-title' }, icon('flag', 18), ' ', t(p.name)),
      h('span', { class: 'prog-week' }, tr`שבוע ${pos.week} מתוך ${p.weeks}`)),
    p.places && st.place ? h('p', { class: 'muted small' }, icon(st.place === 'gym' ? 'barbell' : 'bodyweight', 14), ' ', t(WHERE_NAMES[st.place])) : '',
    h('div', { class: 'bar', role: 'progressbar', 'aria-label': t('התקדמות בתוכנית'), 'aria-valuemin': '0', 'aria-valuemax': String(pos.total), 'aria-valuenow': String(st.done.length) },
      h('span', { style: { width: pct + '%' } })),
    h('p', { class: 'muted small' }, tr`${st.done.length} מתוך ${pos.total} אימונים · אימון ${pos.session} מתוך ${p.perWeek} השבוע`),
    h('h3', { class: 'prog-next-title' }, tr`האימון הבא: ${t(tpl.name)}`),
    h('ul', { class: 'prog-next' }, tpl.ex.map((e) => {
      const tg = targetFor(st, e.id, e.reps, all);
      const ex = exerciseById(e.id);
      return h('li', null, h('span', null, t(ex?.name ?? e.id)),
        h('b', { class: 'small' }, tg.kg > 0 ? tr`${e.sets} × ${tg.reps} · ${tg.kg} ק"ג` : tr`${e.sets} × ${tg.reps}`));
    })),
    h('div', { class: 'gym-bar' },
      h('button', { class: 'btn btn-primary btn-lg', type: 'button', onclick: go }, icon('play', 18), ' ', t('התחלת האימון הבא')),
      confirmButton(t('עצירת התוכנית'), t('לעצור את התוכנית? ההתקדמות תימחק.'), () => { saveProgram(null); track('gym:program:stop'); redraw(); }, 'btn')),
  );
}

