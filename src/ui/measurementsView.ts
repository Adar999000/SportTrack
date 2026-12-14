/** Body measurements: a quick entry form, and a chart with the change since the first entry for every measure. */
import { t, tr } from '../i18n';
import { formatShort, todayISO } from '../dates';
import { changeFromFirst, deleteMeasurement, listMeasurements, METRIC_INFO, METRICS, saveMeasurement, series, type Metric, type Point } from '../measurements';
import { confirmButton, h, s, toast } from './dom';
import { icon } from './icons';

/** Signed number with a left-to-right mark so the sign stays on the left inside Hebrew text. */
const sign = (n: number) => '\u200E' + (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toFixed(1);

/** A small line chart (SVG): points joined by a line, first and latest values labelled. */
function miniChart(points: Point[], unit: string, label: string): SVGElement {
  const W = 300, H = 110, px = 14, py = 14;
  const vals = points.map((p) => p.value);
  const lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
  const x = (i: number) => px + (points.length === 1 ? (W - 2 * px) / 2 : (i / (points.length - 1)) * (W - 2 * px));
  const y = (v: number) => H - py - ((v - lo) / span) * (H - 2 * py);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'm-chart', role: 'img', 'aria-label': `${label}: ${points.map((p) => `${formatShort(p.date)} ${p.value}${unit}`).join(', ')}` });
  svg.append(s('polyline', { class: 'm-line', fill: 'none', points: points.map((p, i) => `${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ') }));
  points.forEach((p, i) => svg.append(s('circle', { class: 'm-dot', cx: x(i).toFixed(1), cy: y(p.value).toFixed(1), r: 4 })));
  return svg;
}

export function measurementsPanel(): HTMLElement {
  const root = h('div', { class: 'stack meas' });
  const date = h('input', { class: 'input', id: 'ms-date', type: 'date', value: todayISO(), max: todayISO() }) as HTMLInputElement;
  const inputs = Object.fromEntries(METRICS.map((m) => [m, h('input', { class: 'input', id: 'ms-' + m, type: 'text', inputmode: 'decimal', dir: 'ltr', autocomplete: 'off' }) as HTMLInputElement])) as Record<Metric, HTMLInputElement>;

  const draw = () => {
    const list = listMeasurements();
    const form = h('form', { class: 'card stack ms-form', novalidate: true, onsubmit: (e: Event) => {
      e.preventDefault();
      const ok = saveMeasurement(date.value || todayISO(), Object.fromEntries(METRICS.map((m) => [m, inputs[m].value])));
      if (!ok) { toast(t('כתבו לפחות מדידה אחת תקינה')); return; }
      METRICS.forEach((m) => (inputs[m].value = ''));
      toast(t('המדידה נשמרה'));
      draw();
    } },
      h('h2', { class: 'card-title' }, t('מדידה חדשה')),
      h('label', { class: 'field', for: 'ms-date' }, h('span', { class: 'label' }, t('תאריך')), date),
      h('div', { class: 'ms-fields' }, METRICS.map((m) => h('label', { class: 'field', for: 'ms-' + m },
        h('span', { class: 'label' }, t(METRIC_INFO[m].name), ' (', METRIC_INFO[m].unit === 'cm' ? t('ס"מ') : '%', ')'), inputs[m]))),
      h('button', { class: 'btn btn-primary', type: 'submit' }, icon('check', 18), ' ', t('שמירת מדידה')),
      h('p', { class: 'hint' }, t('אפשר למלא רק מה שמודדים. מדידה נוספת באותו תאריך משלימה את הקודמת.')));

    const charts = METRICS.map((m) => {
      const pts = series(list, m);
      if (!pts.length) return '';
      const info = METRIC_INFO[m], unit = info.unit === 'cm' ? ' ' + t('ס"מ') : '%';
      const ch = changeFromFirst(pts);
      const cls = ch ? (ch.delta < 0 ? 'good' : ch.delta > 0 ? 'bad' : '') : '';
      return h('section', { class: 'card stack m-card', 'aria-label': t(info.name) },
        h('div', { class: 'row-between' },
          h('h2', { class: 'card-title' }, t(info.name)),
          h('b', { class: 'm-now' }, pts[pts.length - 1].value + unit)),
        ch
          ? h('p', { class: 'm-change ' + cls }, h('b', null, sign(ch.delta) + unit), ' ', tr`מאז ${formatShort(ch.first.date)} (${sign(ch.pct)}%)`)
          : h('p', { class: 'muted' }, t('מדידה אחת. עוד אחת, ויופיעו גרף והשינוי.')),
        pts.length ? miniChart(pts, unit, t(info.name)) : '');
    });

    const history = list.length
      ? h('details', { class: 'card ms-history' }, h('summary', null, t('כל המדידות')),
          h('ul', { class: 'plain-list' }, [...list].reverse().map((x) => h('li', { class: 'row-between' },
            h('span', null, h('b', null, formatShort(x.date)), ' ', METRICS.filter((m) => x.values[m] !== undefined).map((m) => `${t(METRIC_INFO[m].name).replace(/ \(.*$/, '')} ${x.values[m]}`).join(' · ')),
            confirmButton(t('מחיקה'), t('הקש שוב למחיקה'), () => { deleteMeasurement(x.date); toast(t('המדידה נמחקה')); draw(); }, 'btn')))))
      : '';

    root.replaceChildren(form, ...(list.length ? charts : [h('section', { class: 'card empty-state' }, h('span', { class: 'empty-ico', 'aria-hidden': 'true' }, icon('stats', 34)),
        h('p', { class: 'muted' }, t('עוד אין מדידות. אחרי המדידה הראשונה יופיעו כאן גרפים ושינוי לאורך זמן.')),
        h('button', { class: 'btn btn-primary', type: 'button', onclick: () => { const f = document.getElementById('ms-waist') as HTMLInputElement | null; f?.scrollIntoView({ block: 'center' }); f?.focus(); } }, icon('edit', 18), ' ', t('למדוד עכשיו')))]), history);
  };
  draw();
  return root;
}
