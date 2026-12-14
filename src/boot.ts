/**
 * App entry: load the English dictionary only for English users (Hebrew users never download it), then start
 * the app. It must finish before src/main.ts and its imports run, because many labels are translated at import time.
 */
import { lang, setEnglish } from './i18n';

async function start(): Promise<void> {
  if (lang === 'en') {
    try { setEnglish((await import('./i18n-en')).EN); } catch { /* offline without the chunk: Hebrew strings */ }
  }
  await import('./main');
}
void start();
