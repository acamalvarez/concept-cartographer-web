import { useEffect, useState } from "react";
import {
  useCartographerStore,
  type ProjectionMode,
} from "../store/useCartographerStore.ts";

const DEFAULT_DATASET_ID = "coffee";

interface ParsedUrlState {
  datasetId: string;
  projection?: ProjectionMode;
  showTopology?: boolean;
  persistenceThreshold?: number;
}

function parseUrlState(search: string): ParsedUrlState {
  const params = new URLSearchParams(search);
  const rawDataset = params.get("dataset")?.trim();
  const datasetId = rawDataset || DEFAULT_DATASET_ID;

  const rawAlgo = params.get("algo");
  const projection: ProjectionMode | undefined =
    rawAlgo === "umap" || rawAlgo === "pca" ? rawAlgo : undefined;

  const rawTda = params.get("tda");
  const showTopology: boolean | undefined =
    rawTda === "1" ? true : rawTda === "0" ? false : undefined;

  const rawEps = params.get("eps");
  let persistenceThreshold: number | undefined;
  if (rawEps !== null && rawEps.trim() !== "") {
    const parsed = Number.parseFloat(rawEps);
    if (Number.isFinite(parsed) && parsed >= 0) {
      persistenceThreshold = parsed;
    }
  }

  return { datasetId, projection, showTopology, persistenceThreshold };
}

function formatThresholdParam(threshold: number): string {
  if (threshold <= 0) return "0";
  return Number(threshold.toFixed(4)).toString();
}

function buildSearchString(
  datasetId: string,
  projection: ProjectionMode,
  showTopology: boolean,
  persistenceThreshold: number,
): string {
  const params = new URLSearchParams();
  params.set("dataset", datasetId);
  params.set("algo", projection);
  params.set("tda", showTopology ? "1" : "0");
  params.set("eps", formatThresholdParam(persistenceThreshold));
  return `?${params.toString()}`;
}

export function useUrlSync(): string {
  const [initialState] = useState<ParsedUrlState>(() =>
    parseUrlState(window.location.search),
  );

  const datasetId = useCartographerStore((s) => s.dataset?.dataset_id ?? null);
  const projection = useCartographerStore((s) => s.projection);
  const showTopology = useCartographerStore((s) => s.showTopology);
  const persistenceThreshold = useCartographerStore(
    (s) => s.persistenceThreshold,
  );
  const loadDataset = useCartographerStore((s) => s.loadDataset);

  useEffect(() => {
    const store = useCartographerStore.getState();
    if (initialState.projection !== undefined) {
      store.setProjection(initialState.projection);
    }
    if (initialState.showTopology !== undefined) {
      store.setShowTopology(initialState.showTopology);
    }
    if (initialState.persistenceThreshold !== undefined) {
      store.setPersistenceThreshold(initialState.persistenceThreshold);
    }
    void loadDataset(initialState.datasetId);
  }, [initialState, loadDataset]);

  useEffect(() => {
    if (!datasetId) return;
    const nextSearch = buildSearchString(
      datasetId,
      projection,
      showTopology,
      persistenceThreshold,
    );
    if (window.location.search === nextSearch) return;
    const nextUrl = `${window.location.pathname}${nextSearch}${window.location.hash}`;
    window.history.replaceState(null, "", nextUrl);
  }, [datasetId, projection, showTopology, persistenceThreshold]);

  return initialState.datasetId;
}
