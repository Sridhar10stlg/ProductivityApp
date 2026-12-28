// Finds the rows of a worksheet that are filled green. SheetJS (community edition) does not hand out cell fills, so this
// reads them from the workbook's own XML: sheet -> cell style -> fill -> colour (an rgb value, or a theme colour with a tint).
import * as XLSX from 'xlsx';

export interface FillColor {
  rgb?: string; // "RRGGBB" or "AARRGGBB"
  theme?: number;
  tint?: number;
}

function hslOf(r: number, g: number, b: number) {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === rn ? ((gn - bn) / d + (gn < bn ? 6 : 0)) : max === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4;
  return { h: h * 60, s, l };
}

// "Green" in the loose sense a person means it: a green hue that is visibly coloured and not white
export function isGreenRgb(hex: string, tint = 0): boolean {
  const v = hex.length === 8 ? hex.slice(2) : hex;
  if (!/^[0-9a-fA-F]{6}$/.test(v)) return false;
  const { h, s, l: l0 } = hslOf(parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16));
  const l = tint < 0 ? l0 * (1 + tint) : l0 * (1 - tint) + tint; // Excel applies the tint to the lightness
  return h >= 70 && h <= 170 && s >= 0.12 && l >= 0.2 && l <= 0.97;
}

export function isGreenFill(color: FillColor, themeColors: string[]): boolean {
  if (color.rgb) return isGreenRgb(color.rgb, color.tint ?? 0);
  if (color.theme !== undefined && themeColors[color.theme]) return isGreenRgb(themeColors[color.theme], color.tint ?? 0);
  return false;
}

const attr = (tag: string, name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1];
const unescapeXml = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

function colLetters(ref: string): number {
  let n = 0;
  for (const ch of /^[A-Z]+/.exec(ref)?.[0] ?? '') n = n * 26 + (ch.charCodeAt(0) - 64);
  return n; // A = 1
}

// Excel's theme colour numbers: 0 lt1, 1 dk1, 2 lt2, 3 dk2, then accent1..6, hyperlink, followed hyperlink.
// The theme file lists them in the order dk1, lt1, dk2, lt2, accent1..6, ...
function themePalette(xml: string): string[] {
  const scheme = /<a:clrScheme[\s\S]*?<\/a:clrScheme>/.exec(xml)?.[0] ?? '';
  const colors = [...scheme.matchAll(/<a:(dk1|lt1|dk2|lt2|accent[1-6]|hlink|folHlink)>\s*<a:(?:srgbClr val|sysClr [^>]*?lastClr)="([0-9A-Fa-f]{6})"/g)].map((m) => m[2]);
  if (colors.length < 10) return [];
  const [dk1, lt1, dk2, lt2, ...rest] = colors;
  return [lt1, dk1, lt2, dk2, ...rest];
}

/**
 * 1-based numbers of the rows in `sheetName` whose cells (the first `maxCol` columns) are mostly filled green.
 * Returns an empty set for anything it cannot read, so a file without fills simply has no highlighted rows.
 */
export function greenRowNumbers(buffer: Buffer, sheetName: string, maxCol = 8): Set<number> {
  const out = new Set<number>();
  try {
    const wb = XLSX.read(buffer, { type: 'buffer', bookFiles: true, bookSheets: false });
    const files = (wb as unknown as { files?: Record<string, { content?: Uint8Array }> }).files;
    if (!files) return out;
    const text = (path: string) => {
      const f = files[path.replace(/^\//, '')];
      return f?.content ? Buffer.from(f.content).toString('utf8') : '';
    };

    // sheet name -> file
    const book = text('xl/workbook.xml');
    const sheetTag = [...book.matchAll(/<sheet\b[^>]*>/g)].map((m) => m[0]).find((t) => unescapeXml(attr(t, 'name') ?? '') === sheetName);
    const rid = sheetTag ? attr(sheetTag, 'r:id') : undefined;
    if (!rid) return out;
    const relTag = [...text('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b[^>]*>/g)].map((m) => m[0]).find((t) => attr(t, 'Id') === rid);
    const target = relTag ? attr(relTag, 'Target') : undefined;
    if (!target) return out;
    const sheetXml = text(target.startsWith('/') ? target.slice(1) : `xl/${target}`);

    // fills that are green, then the cell styles that use them
    const palette = themePalette(text('xl/theme/theme1.xml'));
    const styles = text('xl/styles.xml');
    const fillsXml = /<fills\b[\s\S]*?<\/fills>/.exec(styles)?.[0] ?? '';
    const greenFill = [...fillsXml.matchAll(/<fill>([\s\S]*?)<\/fill>/g)].map((m) => {
      const pattern = /<patternFill\b[^>]*>/.exec(m[1])?.[0] ?? '';
      if (!pattern.includes('solid')) return false;
      const fg = /<fgColor\b[^>]*\/?>/.exec(m[1])?.[0];
      if (!fg) return false;
      const theme = attr(fg, 'theme');
      const tint = attr(fg, 'tint');
      return isGreenFill({ rgb: attr(fg, 'rgb'), theme: theme !== undefined ? Number(theme) : undefined, tint: tint !== undefined ? Number(tint) : 0 }, palette);
    });
    const xfs = /<cellXfs\b[\s\S]*?<\/cellXfs>/.exec(styles)?.[0] ?? '';
    const greenStyle = new Set<number>();
    [...xfs.matchAll(/<xf\b[^>]*?(?:\/>|>[\s\S]*?<\/xf>)/g)].forEach((m, i) => {
      const fillId = Number(attr(/<xf\b[^>]*>/.exec(m[0])?.[0] ?? '', 'fillId') ?? 0);
      if (greenFill[fillId]) greenStyle.add(i);
    });
    if (greenStyle.size === 0) return out;

    for (const row of sheetXml.matchAll(/<row\b[^>]*\br="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) {
      let cells = 0;
      let green = 0;
      for (const c of row[2].matchAll(/<c\b[^>]*>/g)) {
        const ref = attr(c[0], 'r');
        if (!ref || colLetters(ref) > maxCol) continue;
        cells++;
        const s = attr(c[0], 's');
        if (s !== undefined && greenStyle.has(Number(s))) green++;
      }
      if (cells > 0 && green * 2 >= Math.min(cells, maxCol) && green >= 3) out.add(Number(row[1]));
    }
  } catch {
    /* an unreadable style sheet just means no row is treated as highlighted */
  }
  return out;
}
