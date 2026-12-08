import { useEffect, useMemo, useRef, useState } from "react";
import {
  useCartographerStore,
  type ProjectionMode,
} from "../store/useCartographerStore.ts";

interface ProjectionOption {
  id: ProjectionMode;
  label: string;
  subtitle: string;
}

const PROJECTION_OPTIONS: readonly ProjectionOption[] = [
  {
    id: "umap",
    label: "UMAP",
    subtitle: "Preserves local clusters & topology",
  },
  {
    id: "pca",
    label: "PCA",
    subtitle: "Preserves global linear variance",
  },
];

const COPIED_RESET_MS = 2000;

function ProjectionButton({
  option,
  active,
  onSelect,
}: {
  option: ProjectionOption;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onSelect}
      className={`flex flex-1 flex-col rounded-lg px-3 py-2 text-left transition ${
        active
          ? "bg-sky-500/20 text-zinc-50 ring-1 ring-sky-400/60 shadow-sm"
          : "text-zinc-400 hover:bg-zinc-800/70 hover:text-zinc-200"
      }`}
    >
      <span className="text-xs font-semibold tracking-wide">
        {option.label}
      </span>
      <span
        className={`mt-0.5 text-[11px] leading-snug ${
          active ? "text-sky-200/90" : "text-zinc-500"
        }`}
      >
        {option.subtitle}
      </span>
    </button>
  );
}

function TopologySection() {
  const loops = useCartographerStore((s) => s.dataset?.loops ?? null);
  const showTopology = useCartographerStore((s) => s.showTopology);
  const persistenceThreshold = useCartographerStore(
    (s) => s.persistenceThreshold,
  );
  const setShowTopology = useCartographerStore((s) => s.setShowTopology);
  const setPersistenceThreshold = useCartographerStore(
    (s) => s.setPersistenceThreshold,
  );

  const { totalLoops, maxPersistence, visibleCount } = useMemo(() => {
    const list = loops ?? [];
    let maxVal = 0;
    let visible = 0;
    for (const loop of list) {
      if (loop.persistence > maxVal) {
        maxVal = loop.persistence;
      }
      if (loop.persistence >= persistenceThreshold) {
        visible += 1;
      }
    }
    return {
      totalLoops: list.length,
      maxPersistence: maxVal,
      visibleCount: showTopology ? visible : 0,
    };
  }, [loops, persistenceThreshold, showTopology]);

  const sliderDisabled = !showTopology || totalLoops === 0;
  const sliderMax = maxPersistence > 0 ? maxPersistence : 1;

  return (
    <div className="mt-3 border-t border-zinc-800/80 pt-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[11px] font-medium tracking-wider text-zinc-400 uppercase">
          Topology (TDA)
        </span>
        <span className="text-[11px] font-medium text-sky-300/90 tabular-nums">
          {visibleCount} / {totalLoops} loops
        </span>
      </div>

      <div className="flex items-center justify-between rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-2.5 py-2">
        <label
          htmlFor="toggle-topology-loops"
          className="cursor-pointer text-xs font-medium text-zinc-200"
        >
          Show 1D Loops
        </label>
        <button
          id="toggle-topology-loops"
          type="button"
          role="switch"
          aria-checked={showTopology}
          onClick={() => setShowTopology(!showTopology)}
          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
            showTopology ? "bg-sky-500" : "bg-zinc-700"
          }`}
        >
          <span
            className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
              showTopology ? "translate-x-4.5" : "translate-x-1"
            }`}
          />
        </button>
      </div>

      <div className="mt-2.5">
        <div className="mb-1 flex items-center justify-between text-xs">
          <label
            htmlFor="persistence-threshold-slider"
            className={sliderDisabled ? "text-zinc-500" : "text-zinc-300"}
          >
            Persistence Threshold (ε)
          </label>
          <span
            className={`font-mono text-[11px] tabular-nums ${
              sliderDisabled ? "text-zinc-600" : "text-sky-300"
            }`}
          >
            {persistenceThreshold.toFixed(2)}
          </span>
        </div>
        <input
          id="persistence-threshold-slider"
          type="range"
          min={0}
          max={sliderMax}
          step={0.01}
          disabled={sliderDisabled}
          value={Math.min(persistenceThreshold, sliderMax)}
          onChange={(event) =>
            setPersistenceThreshold(Number.parseFloat(event.target.value))
          }
          className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-zinc-800 accent-sky-400 disabled:cursor-not-allowed disabled:opacity-45"
        />
      </div>
    </div>
  );
}

function ShareViewButton() {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        setCopied(false);
        timerRef.current = null;
      }, COPIED_RESET_MS);
    } catch {
      // Clipboard API may be unavailable in non-secure contexts.
    }
  };

  return (
    <div className="mt-3 border-t border-zinc-800/80 pt-3">
      <button
        type="button"
        onClick={() => void handleShare()}
        className={`w-full rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
          copied
            ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-200"
            : "border-zinc-700/80 bg-zinc-800/70 text-zinc-200 hover:border-sky-400/50 hover:bg-sky-500/15 hover:text-sky-100"
        }`}
      >
        {copied ? "Copied!" : "Share View"}
      </button>
    </div>
  );
}

export function ControlPanel({
  onOpenCustomCorpus,
}: {
  onOpenCustomCorpus: () => void;
}) {
  const projection = useCartographerStore((s) => s.projection);
  const setProjection = useCartographerStore((s) => s.setProjection);

  return (
    <aside
      aria-label="Projection and topology controls"
      className="pointer-events-auto w-72 rounded-xl border border-zinc-800/90 bg-zinc-900/80 p-3 text-zinc-100 shadow-xl backdrop-blur-md"
    >
      <div className="mb-2 text-[11px] font-medium tracking-wider text-zinc-400 uppercase">
        3D Projection
      </div>
      <div
        role="group"
        aria-label="Projection mode"
        className="flex gap-1.5 rounded-lg border border-zinc-800/80 bg-zinc-950/70 p-1"
      >
        {PROJECTION_OPTIONS.map((option) => (
          <ProjectionButton
            key={option.id}
            option={option}
            active={projection === option.id}
            onSelect={() => setProjection(option.id)}
          />
        ))}
      </div>
      <TopologySection />
      <div className="mt-3 border-t border-zinc-800/80 pt-3">
        <button
          type="button"
          onClick={onOpenCustomCorpus}
          className="w-full rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 transition hover:border-sky-400/70 hover:bg-sky-500/25 hover:text-sky-100"
        >
          + Custom Corpus
        </button>
      </div>
      <ShareViewButton />
    </aside>
  );
}
