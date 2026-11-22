// Reserved for equation interactions: emerald (+), rose (-), amber/gold (resultant).
const CATEGORY_PALETTE = [
  "#38bdf8", // sky
  "#e879f9", // fuchsia
  "#c49a6c", // mocha
  "#94a3b8", // slate
  "#a78bfa", // violet
  "#60a5fa", // blue
  "#f0abfc", // orchid
  "#a8a29e", // stone
  "#818cf8", // indigo
  "#7dd3fc", // ice
] as const;

export const DEFAULT_NODE_COLOR = "#e4e4e7";

export function buildCategoryColorMap(
  categories: Iterable<string>,
): Record<string, string> {
  const uniqueSorted = [...new Set(categories)].sort();
  const colorMap: Record<string, string> = {};
  uniqueSorted.forEach((category, index) => {
    colorMap[category] = CATEGORY_PALETTE[index % CATEGORY_PALETTE.length];
  });
  return colorMap;
}
