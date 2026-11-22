import { create } from "zustand";
import { fetchDataset, type DatasetResponse } from "../api/client.ts";

export type ProjectionMode = "umap" | "pca";

interface CartographerState {
  dataset: DatasetResponse | null;
  loading: boolean;
  error: string | null;
  projection: ProjectionMode;
  hoveredNodeIndex: number | null;
  selectedNodeIds: string[];
  setProjection: (projection: ProjectionMode) => void;
  setHoveredNodeIndex: (index: number | null) => void;
  loadDataset: (id: string) => Promise<void>;
}

export const useCartographerStore = create<CartographerState>((set) => ({
  dataset: null,
  loading: false,
  error: null,
  projection: "umap",
  hoveredNodeIndex: null,
  selectedNodeIds: [],

  setProjection: (projection) => set({ projection }),
  setHoveredNodeIndex: (index) => set({ hoveredNodeIndex: index }),

  loadDataset: async (id) => {
    set({ loading: true, error: null, hoveredNodeIndex: null });
    try {
      const dataset = await fetchDataset(id);
      set({ dataset, loading: false, selectedNodeIds: [] });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to load dataset";
      set({ error: message, loading: false });
    }
  },
}));
