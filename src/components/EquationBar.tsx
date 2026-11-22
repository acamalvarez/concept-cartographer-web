import { useMemo } from "react";
import type { NeighborResult } from "../api/client.ts";
import { buildCategoryColorMap, DEFAULT_NODE_COLOR } from "../lib/colors.ts";
import {
  useCartographerStore,
  type EquationSign,
} from "../store/useCartographerStore.ts";

function SignToggle({
  activeSign,
  onChange,
}: {
  activeSign: EquationSign;
  onChange: (sign: EquationSign) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Click mode"
      className="flex shrink-0 gap-1 rounded-lg border border-zinc-800 bg-zinc-950/80 p-1"
    >
      <button
        type="button"
        aria-pressed={activeSign === "positive"}
        onClick={() => onChange("positive")}
        className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
          activeSign === "positive"
            ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/60"
            : "text-zinc-400 hover:bg-zinc-800/70 hover:text-zinc-200"
        }`}
      >
        + Add
      </button>
      <button
        type="button"
        aria-pressed={activeSign === "negative"}
        onClick={() => onChange("negative")}
        className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
          activeSign === "negative"
            ? "bg-rose-500/20 text-rose-300 ring-1 ring-rose-400/60"
            : "text-zinc-400 hover:bg-zinc-800/70 hover:text-zinc-200"
        }`}
      >
        - Subtract
      </button>
    </div>
  );
}

function NodePill({
  sign,
  label,
  onRemove,
}: {
  sign: EquationSign;
  label: string;
  onRemove: () => void;
}) {
  const isPositive = sign === "positive";
  const styles = isPositive
    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
    : "border-rose-500/40 bg-rose-500/15 text-rose-200";
  const prefix = isPositive ? "+" : "-";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${styles}`}
    >
      <span>
        {prefix} {label}
      </span>
      <button
        type="button"
        aria-label={`Remove ${label}`}
        onClick={onRemove}
        className="rounded-full px-1 text-current/70 transition hover:bg-white/10 hover:text-white"
      >
        ×
      </button>
    </span>
  );
}

function NeighborsRow({
  neighbors,
  colorMap,
}: {
  neighbors: NeighborResult[];
  colorMap: Record<string, string>;
}) {
  return (
    <div className="border-b border-zinc-800/80 px-3 py-2.5">
      <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium tracking-wider text-zinc-400 uppercase">
        <span>Nearest Neighbors (384D Cosine)</span>
        <span className="text-amber-300/90">Gold marker = projection</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {neighbors.map((neighbor, index) => {
          const isTop = index === 0;
          const pct = `${(neighbor.similarity * 100).toFixed(1)}%`;
          return (
            <div
              key={neighbor.id}
              className={`flex items-center gap-2 rounded-lg border px-2.5 py-1 text-xs ${
                isTop
                  ? "border-amber-400/50 bg-amber-500/15 text-amber-100"
                  : "border-zinc-800 bg-zinc-950/70 text-zinc-200"
              }`}
            >
              <span
                className={`text-[10px] font-semibold ${
                  isTop ? "text-amber-300" : "text-zinc-500"
                }`}
              >
                #{index + 1}
              </span>
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{
                  backgroundColor:
                    colorMap[neighbor.category] ?? DEFAULT_NODE_COLOR,
                }}
              />
              <span className="font-medium">{neighbor.label}</span>
              <span
                className={`font-mono text-[11px] ${
                  isTop ? "text-amber-300" : "text-zinc-400"
                }`}
              >
                {pct}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function EquationBar() {
  const dataset = useCartographerStore((s) => s.dataset);
  const positiveIds = useCartographerStore((s) => s.positiveIds);
  const negativeIds = useCartographerStore((s) => s.negativeIds);
  const activeSign = useCartographerStore((s) => s.activeSign);
  const arithmeticResult = useCartographerStore((s) => s.arithmeticResult);
  const arithmeticLoading = useCartographerStore((s) => s.arithmeticLoading);
  const arithmeticError = useCartographerStore((s) => s.arithmeticError);
  const setActiveSign = useCartographerStore((s) => s.setActiveSign);
  const removeNodeFromEquation = useCartographerStore(
    (s) => s.removeNodeFromEquation,
  );
  const clearEquation = useCartographerStore((s) => s.clearEquation);
  const runArithmetic = useCartographerStore((s) => s.runArithmetic);

  const labelById = useMemo(() => {
    const map: Record<string, string> = {};
    if (dataset) {
      for (const node of dataset.nodes) {
        map[node.id] = node.label;
      }
    }
    return map;
  }, [dataset]);

  const colorMap = useMemo(() => {
    if (!dataset) return {};
    return buildCategoryColorMap(dataset.nodes.map((node) => node.category));
  }, [dataset]);

  if (!dataset) return null;

  const hasSelection = positiveIds.length > 0 || negativeIds.length > 0;
  const canCompute = positiveIds.length > 0 && !arithmeticLoading;
  const canClear =
    hasSelection || arithmeticResult !== null || arithmeticError !== null;

  return (
    <section
      aria-label="Vector arithmetic equation builder"
      className="pointer-events-auto w-full max-w-3xl rounded-xl border border-zinc-800/90 bg-zinc-900/85 text-zinc-100 shadow-2xl backdrop-blur-md"
    >
      {arithmeticResult && arithmeticResult.neighbors.length > 0 && (
        <NeighborsRow
          neighbors={arithmeticResult.neighbors}
          colorMap={colorMap}
        />
      )}

      {arithmeticError && (
        <div className="border-b border-rose-500/30 bg-rose-950/60 px-3 py-2 text-xs text-rose-200">
          {arithmeticError}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5 p-2.5">
        <SignToggle activeSign={activeSign} onChange={setActiveSign} />

        <div className="flex min-h-8 flex-1 flex-wrap items-center gap-1.5">
          {!hasSelection ? (
            <span className="px-1 text-xs text-zinc-500">
              Click spheres to build an equation (e.g. A - B + C)
            </span>
          ) : (
            <>
              {positiveIds.map((id) => (
                <NodePill
                  key={`pos-${id}`}
                  sign="positive"
                  label={labelById[id] ?? id}
                  onRemove={() => removeNodeFromEquation(id)}
                />
              ))}
              {negativeIds.map((id) => (
                <NodePill
                  key={`neg-${id}`}
                  sign="negative"
                  label={labelById[id] ?? id}
                  onRemove={() => removeNodeFromEquation(id)}
                />
              ))}
            </>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            disabled={!canCompute}
            onClick={() => void runArithmetic()}
            className="rounded-lg bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-200 ring-1 ring-amber-400/60 transition hover:bg-amber-500/30 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {arithmeticLoading ? "Computing..." : "Compute"}
          </button>
          <button
            type="button"
            disabled={!canClear}
            onClick={clearEquation}
            className="rounded-lg border border-zinc-700/80 bg-zinc-800/70 px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-zinc-700/80 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Clear
          </button>
        </div>
      </div>
    </section>
  );
}
