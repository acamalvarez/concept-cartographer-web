const CATEGORY_PALETTE = [
  "#38bdf8", // sky
  "#f43f5e", // rose
  "#f59e0b", // amber
  "#a78bfa", // violet
  "#34d399", // emerald
  "#facc15", // yellow
  "#e879f9", // fuchsia
  "#22d3ee", // cyan
  "#fb923c", // orange
  "#4ade80", // green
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
