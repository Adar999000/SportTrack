/** A friendly "nothing here yet" block: icon, title, one or two lines, and clear actions. */
import { h } from './dom';
import { icon } from './icons';

export function emptyState(ic: string, title: string, text: string, ...actions: (HTMLElement | '')[]): HTMLElement {
  return h('div', { class: 'empty-state' },
    h('span', { class: 'empty-ic', 'aria-hidden': 'true' }, icon(ic, 30)),
    h('h3', { class: 'empty-title' }, title),
    h('p', { class: 'muted' }, text),
    h('div', { class: 'empty-actions' }, ...actions));
}
