import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  streamCustomDataset,
  type CustomPipelineStage,
} from "../api/client.ts";
import { useCartographerStore } from "../store/useCartographerStore.ts";

const MIN_ITEMS = 10;
const MAX_ITEMS = 300;

interface PipelineStep {
  id: CustomPipelineStage;
  label: string;
}

const PIPELINE_STEPS: readonly PipelineStep[] = [
  { id: "embedding", label: "Embedding" },
  { id: "manifold", label: "Manifold" },
  { id: "topology", label: "Topology" },
];

function parseConceptLines(rawText: string): string[] {
  return rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function getStepStatus(
  stepId: CustomPipelineStage,
  activeStage: CustomPipelineStage | null,
): "pending" | "active" | "done" {
  if (!activeStage) return "pending";
  const stepIndex = PIPELINE_STEPS.findIndex((s) => s.id === stepId);
  const activeIndex = PIPELINE_STEPS.findIndex((s) => s.id === activeStage);
  if (stepIndex < activeIndex) return "done";
  if (stepIndex === activeIndex) return "active";
  return "pending";
}

function ProgressTracker({
  activeStage,
  statusMessage,
}: {
  activeStage: CustomPipelineStage | null;
  statusMessage: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-lg border border-sky-500/30 bg-sky-950/30 p-3"
    >
      <ol className="flex items-center justify-between gap-2">
        {PIPELINE_STEPS.map((step, index) => {
          const status = getStepStatus(step.id, activeStage);
          return (
            <li key={step.id} className="flex flex-1 items-center gap-2">
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                  status === "done"
                    ? "bg-emerald-500/25 text-emerald-300 ring-1 ring-emerald-400/60"
                    : status === "active"
                      ? "animate-pulse bg-sky-500/30 text-sky-200 ring-1 ring-sky-400"
                      : "bg-zinc-800 text-zinc-500 ring-1 ring-zinc-700"
                }`}
              >
                {status === "done" ? "✓" : index + 1}
              </span>
              <span
                className={`text-xs font-medium ${
                  status === "done"
                    ? "text-emerald-200"
                    : status === "active"
                      ? "text-sky-200"
                      : "text-zinc-500"
                }`}
              >
                {step.label}
              </span>
            </li>
          );
        })}
      </ol>
      {statusMessage && (
        <p className="mt-2.5 text-xs text-sky-200/90">{statusMessage}</p>
      )}
    </div>
  );
}

export function CustomCorpusModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const setDataset = useCartographerStore((s) => s.setDataset);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState("Custom Corpus");
  const [rawText, setRawText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [activeStage, setActiveStage] = useState<CustomPipelineStage | null>(
    null,
  );
  const [statusMessage, setStatusMessage] = useState("");
  const [error, setError] = useState<string | null>(null);

  const items = useMemo(() => parseConceptLines(rawText), [rawText]);
  const count = items.length;
  const isCountValid = count >= MIN_ITEMS && count <= MAX_ITEMS;

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      const parsed = parseConceptLines(content);
      setRawText(parsed.join("\n"));
      const baseName = file.name.replace(/\.(txt|md)$/i, "").trim();
      if (baseName && name.trim() === "Custom Corpus") {
        setName(baseName);
      }
      setError(null);
    } catch {
      setError("Failed to read uploaded file.");
    } finally {
      event.target.value = "";
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isCountValid || submitting) return;

    setSubmitting(true);
    setError(null);
    setActiveStage("embedding");
    setStatusMessage(`Submitting ${count} concepts...`);

    try {
      const dataset = await streamCustomDataset(
        name.trim() || "Custom Corpus",
        items,
        (stage, message) => {
          setActiveStage(stage);
          setStatusMessage(message);
        },
      );
      setDataset(dataset);
      setSubmitting(false);
      setActiveStage(null);
      setStatusMessage("");
      onClose();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to process custom corpus.";
      setError(message);
      setSubmitting(false);
      setActiveStage(null);
      setStatusMessage("");
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-corpus-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/75 p-4 backdrop-blur-sm"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-900 p-5 text-zinc-100 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2
              id="custom-corpus-title"
              className="text-base font-semibold tracking-tight text-zinc-50"
            >
              Custom Corpus
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Paste one concept per line or upload a .txt / .md file.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg px-2 py-1 text-sm text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-40"
          >
            ✕
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="custom-corpus-name"
              className="mb-1.5 block text-xs font-medium text-zinc-300"
            >
              Dataset Name
            </label>
            <input
              id="custom-corpus-name"
              type="text"
              maxLength={120}
              disabled={submitting}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Custom Corpus"
              className="w-full rounded-lg border border-zinc-700/90 bg-zinc-950/80 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-sky-400 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="custom-corpus-items"
                className="text-xs font-medium text-zinc-300"
              >
                Concepts (newline-separated)
              </label>
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,.md,text/plain,text/markdown"
                  disabled={submitting}
                  onChange={(e) => void handleFileChange(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-md border border-zinc-700 bg-zinc-800/80 px-2.5 py-1 text-[11px] font-medium text-zinc-200 transition hover:border-sky-400/60 hover:text-sky-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Upload .txt / .md
                </button>
              </div>
            </div>

            <textarea
              id="custom-corpus-items"
              rows={8}
              disabled={submitting}
              value={rawText}
              onChange={(event) => setRawText(event.target.value)}
              placeholder={"Quantum entanglement\nGeneral relativity\nBlack hole horizon\n..."}
              className="w-full resize-y rounded-lg border border-zinc-700/90 bg-zinc-950/80 p-3 font-mono text-xs leading-relaxed text-zinc-100 placeholder-zinc-600 focus:border-sky-400 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            />

            <div className="mt-1.5 flex items-center justify-between text-[11px]">
              <span
                className={
                  count === 0
                    ? "text-zinc-500"
                    : isCountValid
                      ? "text-emerald-300"
                      : "text-amber-300"
                }
              >
                {count < MIN_ITEMS
                  ? `Enter at least ${MIN_ITEMS} concepts`
                  : count > MAX_ITEMS
                    ? `Limit is ${MAX_ITEMS} concepts`
                    : "Ready to map"}
              </span>
              <span
                className={`font-mono tabular-nums ${
                  count > MAX_ITEMS ? "text-rose-400" : "text-zinc-400"
                }`}
              >
                {count} / {MAX_ITEMS}
              </span>
            </div>
          </div>

          {submitting && (
            <ProgressTracker
              activeStage={activeStage}
              statusMessage={statusMessage}
            />
          )}

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-xs text-rose-200"
            >
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="rounded-lg border border-zinc-700 bg-zinc-800/80 px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:bg-zinc-700/80 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!isCountValid || submitting}
              className="rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:bg-zinc-700 disabled:text-zinc-400"
            >
              {submitting ? "Mapping..." : "Map Corpus"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
