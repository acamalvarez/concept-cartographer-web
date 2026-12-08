import { useMemo, useState } from "react";
import { ControlPanel } from "./components/ControlPanel.tsx";
import { CustomCorpusModal } from "./components/CustomCorpusModal.tsx";
import { EquationBar } from "./components/EquationBar.tsx";
import { Scene3D } from "./components/Scene3D.tsx";
import { useUrlSync } from "./hooks/useUrlSync.ts";
import { buildCategoryColorMap } from "./lib/colors.ts";
import { useCartographerStore } from "./store/useCartographerStore.ts";

interface LegendItem {
  category: string;
  color: string;
}

function DatasetHud({
  name,
  nodeCount,
  legend,
}: {
  name: string;
  nodeCount: number;
  legend: LegendItem[];
}) {
  return (
    <aside className="pointer-events-auto rounded-xl border border-zinc-800/90 bg-zinc-900/80 px-4 py-3 text-zinc-100 shadow-xl backdrop-blur-md">
      <div className="flex items-baseline justify-between gap-4">
        <h1 className="text-sm font-semibold tracking-tight">{name}</h1>
        <span className="text-xs text-zinc-400">{nodeCount} nodes</span>
      </div>
      <ul className="mt-2.5 flex flex-col gap-1.5">
        {legend.map(({ category, color }) => (
          <li
            key={category}
            className="flex items-center gap-2 text-xs text-zinc-300"
          >
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: color }}
            />
            <span>{category}</span>
          </li>
        ))}
      </ul>
    </aside>
  );
}

function StatusBanner({
  loading,
  error,
  onRetry,
}: {
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  if (loading) {
    return (
      <div className="pointer-events-auto rounded-xl border border-zinc-800 bg-zinc-900/85 px-4 py-3 text-xs text-zinc-300 backdrop-blur-md">
        Loading dataset...
      </div>
    );
  }
  if (!error) return null;
  return (
    <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-rose-500/40 bg-rose-950/80 px-4 py-3 text-xs text-rose-100 backdrop-blur-md">
      <span>Error: {error}</span>
      <button
        type="button"
        onClick={onRetry}
        className="rounded-md bg-rose-500/20 px-2 py-1 font-medium text-rose-100 transition hover:bg-rose-500/30"
      >
        Retry
      </button>
    </div>
  );
}

export default function App() {
  const initialDatasetId = useUrlSync();
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const dataset = useCartographerStore((s) => s.dataset);
  const loading = useCartographerStore((s) => s.loading);
  const error = useCartographerStore((s) => s.error);
  const loadDataset = useCartographerStore((s) => s.loadDataset);

  const legend = useMemo<LegendItem[]>(() => {
    if (!dataset) return [];
    const colorMap = buildCategoryColorMap(
      dataset.nodes.map((node) => node.category),
    );
    return Object.entries(colorMap).map(([category, color]) => ({
      category,
      color,
    }));
  }, [dataset]);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-zinc-950">
      <Scene3D />
      <div className="pointer-events-none fixed top-4 left-4 z-10 flex flex-col gap-2">
        {dataset ? (
          <DatasetHud
            name={dataset.name}
            nodeCount={dataset.nodes.length}
            legend={legend}
          />
        ) : (
          <StatusBanner
            loading={loading}
            error={error}
            onRetry={() => void loadDataset(initialDatasetId)}
          />
        )}
      </div>
      <div className="pointer-events-none fixed top-4 right-4 z-10">
        <ControlPanel onOpenCustomCorpus={() => setCustomModalOpen(true)} />
      </div>
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-10 flex justify-center px-4">
        <EquationBar />
      </div>
      <CustomCorpusModal
        open={customModalOpen}
        onClose={() => setCustomModalOpen(false)}
      />
    </main>
  );
}
