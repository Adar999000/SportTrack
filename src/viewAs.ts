/**
 * Admin "view as a regular user" (client only). While on, the app treats the admin like a regular free user:
 * no admin screens or buttons, no Pro from the admin role, no admin-only unlocks. The server is unchanged, so this
 * grants or removes no real permission. Stored in sessionStorage (this tab only); a top bar offers the way out.
 */
import { t } from './i18n';

const KEY = 'konjo.viewAsUser';

export function viewAsUser(): boolean {
  try { return sessionStorage.getItem(KEY) === '1'; } catch { return false; }
}

/** Leave the mode without reloading (sign-out). */
export function clearViewAs(): void {
  try { sessionStorage.removeItem(KEY); } catch { /* ignore */ }
}

/** Turn the mode on/off and reload into the right screen. */
export function setViewAsUser(on: boolean): void {
  try { if (on) sessionStorage.setItem(KEY, '1'); else sessionStorage.removeItem(KEY); } catch { /* private mode: no-op */ }
  location.hash = on ? '#week' : '#admin';
  location.reload();
}

/** Show or remove the top bar ("תצוגה כמשתמש רגיל · יציאה"); only for a real admin with the mode on. */
export function syncViewAsBar(realAdmin: boolean): void {
  if (typeof document === 'undefined') return;
  const old = document.getElementById('view-as-bar');
  const want = realAdmin && viewAsUser();
  if (!want) { old?.remove(); return; }
  if (old) return;
  const bar = document.createElement('div');
  bar.id = 'view-as-bar';
  bar.className = 'view-as-bar';
  bar.setAttribute('role', 'status');
  const label = document.createElement('span');
  label.textContent = t('תצוגה כמשתמש רגיל');
  const exit = document.createElement('button');
  exit.type = 'button';
  exit.className = 'view-as-exit';
  exit.textContent = t('יציאה');
  exit.addEventListener('click', () => setViewAsUser(false));
  bar.append(label, ' · ', exit);
  document.body.prepend(bar);
}
