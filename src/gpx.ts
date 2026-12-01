/** GPX 1.1 export of a recorded workout (Pro: "GPS export"). Points are [lat, lng, secondsFromStart]. */
export interface GpxInput { name: string; type: string; start: number; points: [number, number, number][] }

const esc = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]!));

export function toGpx(w: GpxInput): string {
  const pts = w.points
    .filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]))
    .map((p) => `      <trkpt lat="${p[0].toFixed(6)}" lon="${p[1].toFixed(6)}"><time>${new Date(w.start + (p[2] || 0) * 1000).toISOString()}</time></trkpt>`);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="Mishmaat" xmlns="http://www.topografix.com/GPX/1/1">',
    `  <metadata><name>${esc(w.name)}</name><time>${new Date(w.start).toISOString()}</time></metadata>`,
    `  <trk><name>${esc(w.name)}</name><type>${esc(w.type)}</type>`,
    '    <trkseg>',
    ...pts,
    '    </trkseg>',
    '  </trk>',
    '</gpx>',
    '',
  ].join('\n');
}

export const gpxFileName = (start: number) => `mishmaat-${new Date(start).toISOString().slice(0, 16).replace(/[:T]/g, '-')}.gpx`;
