import { create } from "zustand";
import {
  computeArithmetic,
  fetchDataset,
  type ArithmeticResponse,
  type DatasetResponse,
} from "../api/client.ts";

export type ProjectionMode = "umap" | "pca";
export type EquationSign = "positive" | "negative";

interface CartographerState {
  dataset: DatasetResponse | null;
  loading: boolean;
  error: string | null;
  projection: ProjectionMode;
  showTopology: boolean;
  persistenceThreshold: number;
  hoveredNodeIndex: number | null;
  positiveIds: string[];
  negativeIds: string[];
  activeSign: EquationSign;
  arithmeticResult: ArithmeticResponse | null;
  arithmeticLoading: boolean;
  arithmeticError: string | null;
  setProjection: (projection: ProjectionMode) => void;
  setShowTopology: (show: boolean) => void;
  setPersistenceThreshold: (threshold: number) => void;
  setHoveredNodeIndex: (index: number | null) => void;
  setActiveSign: (sign: EquationSign) => void;
  addNodeToEquation: (id: string) => void;
  removeNodeFromEquation: (id: string) => void;
  clearEquation: () => void;
  setDataset: (dataset: DatasetResponse) => void;
  runArithmetic: () => Promise<void>;
  loadDataset: (id: string) => Promise<void>;
}

export const useCartographerStore = create<CartographerState>((set, get) => ({
  dataset: null,
  loading: false,
  error: null,
  projection: "umap",
  showTopology: true,
  persistenceThreshold: 0,
  hoveredNodeIndex: null,
  positiveIds: [],
  negativeIds: [],
  activeSign: "positive",
  arithmeticResult: null,
  arithmeticLoading: false,
  arithmeticError: null,

  setProjection: (projection) => set({ projection }),
  setShowTopology: (showTopology) => set({ showTopology }),
  setPersistenceThreshold: (persistenceThreshold) =>
    set({ persistenceThreshold }),
  setHoveredNodeIndex: (index) => set({ hoveredNodeIndex: index }),
  setActiveSign: (activeSign) => set({ activeSign }),

  addNodeToEquation: (id) => {
    const { positiveIds, negativeIds, activeSign } = get();
    if (positiveIds.includes(id) || negativeIds.includes(id)) {
      return;
    }
    if (activeSign === "positive") {
      set({
        positiveIds: [...positiveIds, id],
        arithmeticResult: null,
        arithmeticError: null,
      });
    } else {
      set({
        negativeIds: [...negativeIds, id],
        arithmeticResult: null,
        arithmeticError: null,
      });
    }
  },

  removeNodeFromEquation: (id) => {
    const { positiveIds, negativeIds } = get();
    set({
      positiveIds: positiveIds.filter((item) => item !== id),
      negativeIds: negativeIds.filter((item) => item !== id),
      arithmeticResult: null,
      arithmeticError: null,
    });
  },

  clearEquation: () =>
    set({
      positiveIds: [],
      negativeIds: [],
      arithmeticResult: null,
      arithmeticLoading: false,
      arithmeticError: null,
    }),

  setDataset: (dataset) =>
    set({
      dataset,
      loading: false,
      error: null,
      hoveredNodeIndex: null,
      persistenceThreshold: 0,
      positiveIds: [],
      negativeIds: [],
      arithmeticResult: null,
      arithmeticLoading: false,
      arithmeticError: null,
    }),

  runArithmetic: async () => {
    const { dataset, positiveIds, negativeIds } = get();
    if (!dataset) return;
    if (positiveIds.length === 0) {
      set({ arithmeticError: "Add at least one positive node to compute." });
      return;
    }

    set({ arithmeticLoading: true, arithmeticError: null });
    try {
      const result = await computeArithmetic({
        dataset_id: dataset.dataset_id,
        positive_ids: positiveIds,
        negative_ids: negativeIds,
        top_k: 5,
        exclude_inputs: true,
      });
      set({ arithmeticResult: result, arithmeticLoading: false });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to compute arithmetic";
      set({
        arithmeticError: message,
        arithmeticLoading: false,
        arithmeticResult: null,
      });
    }
  },

  loadDataset: async (id) => {
    set({ loading: true, error: null, hoveredNodeIndex: null });
    try {
      const dataset = await fetchDataset(id);
      set({
        dataset,
        loading: false,
        positiveIds: [],
        negativeIds: [],
        arithmeticResult: null,
        arithmeticLoading: false,
        arithmeticError: null,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to load dataset";
      set({ error: message, loading: false });
    }
  },
}));
