/**
 * An icon for every level: a medallion in the tier's colour (bronze 1–4, silver 5–8, gold 9–11, legend 12–15+)
 * with a symbol that fits the level's name. Decorative; the number and name are always written next to it.
 */
import { h } from './dom';

const SYMBOL = ['🌱', '👣', '🎯', '⚔️', '🏅', '⚙️', '🔩', '🛡️', '💠', '💎', '🦁', '🥋', '👑', '🔥', '🏆'];
export const levelSymbol = (n: number) => SYMBOL[Math.min(SYMBOL.length, Math.max(1, n)) - 1];
const tier = (n: number) => (n <= 4 ? 'bronze' : n <= 8 ? 'silver' : n <= 11 ? 'gold' : 'legend');

export function levelBadge(n: number, size: 'sm' | 'md' | 'lg' = 'md'): HTMLElement {
  return h('span', { class: `lv-badge lv-${tier(n)} lv-${size}`, 'aria-hidden': 'true' }, levelSymbol(n));
}
