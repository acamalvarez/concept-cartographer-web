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

export function ControlPanel() {
  const projection = useCartographerStore((s) => s.projection);
  const setProjection = useCartographerStore((s) => s.setProjection);

  return (
    <aside
      aria-label="Projection controls"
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
    </aside>
  );
}
