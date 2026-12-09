/**
 * Portrait atlas layout: which file holds an officer's portrait and where its tile sits, as fractions of the image.
 * Pure data with no catalog import, so another game (three-kingdoms-defense) can reuse the same portraits.
 * Must match portraitStyle in heroPortrait.ts.
 */
export type PortraitAtlas = "original" | "expanded" | "expansion2" | "expansion3" | "expansion4" | "expansion5";

const FILES: Record<PortraitAtlas, string> = {
  original: "/art/three-kingdoms-card/heroes.webp",
  expanded: "/art/three-kingdoms-card/heroes-expanded.webp",
  expansion2: "/art/three-kingdoms-card/heroes-expansion-2.webp",
  expansion3: "/art/three-kingdoms-card/heroes-expansion-3.webp",
  expansion4: "/art/three-kingdoms-card/heroes-expansion-4.webp",
  expansion5: "/art/three-kingdoms-card/heroes-expansion-5.webp",
};
/** Columns × rows of the evenly divided atlases. */
const GRID: Partial<Record<PortraitAtlas, [number, number]>> = {
  original: [3, 2], expansion2: [4, 3], expansion3: [4, 4], expansion4: [4, 2], expansion5: [4, 4],
};
// heroes-expanded.webp (1145 × 1374) has measured, uneven cell boundaries; tiles are square (height capped at width).
const EXPANDED_W = 1145, EXPANDED_H = 1374;
const expandedX = [0, 230, 459, 687, 915, 1145];
const expandedY = [0, 220, 440, 664, 883, 1103, 1374];

/** The tile of one portrait: image URL and rectangle as fractions (0..1) of the image size. */
export function atlasTile(atlas: PortraitAtlas, tile: number): { src: string; x: number; y: number; w: number; h: number } {
  const grid = GRID[atlas];
  if (grid) {
    const [cols, rows] = grid;
    return { src: FILES[atlas], x: (tile % cols) / cols, y: Math.floor(tile / cols) / rows, w: 1 / cols, h: 1 / rows };
  }
  const col = tile % 5, row = Math.floor(tile / 5);
  const x = expandedX[col], y = expandedY[row], width = expandedX[col + 1] - x, height = Math.min(expandedY[row + 1] - y, width);
  return { src: FILES.expanded, x: x / EXPANDED_W, y: y / EXPANDED_H, w: width / EXPANDED_W, h: height / EXPANDED_H };
}
