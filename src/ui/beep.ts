/** Short beeps for timers (interval timer, run coach). Silent when audio is unavailable. */
let audio: AudioContext | null = null;
/** A short beep; long = higher and longer (start of work). Muted when the user turned sound off. */
export function beep(long = false): void {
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
