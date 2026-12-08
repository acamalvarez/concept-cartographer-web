import type { components, paths } from "./schema.d.ts";

export type Point3D = components["schemas"]["Point3D"];
export type ConceptNode = components["schemas"]["ConceptNode"];
export type TopologicalLoop = components["schemas"]["TopologicalLoop"];
export type NeighborResult = components["schemas"]["NeighborResult"];
export type ArithmeticRequest =
  paths["/api/arithmetic"]["post"]["requestBody"]["content"]["application/json"];
export type ArithmeticResponse =
  paths["/api/arithmetic"]["post"]["responses"][200]["content"]["application/json"];
export type CustomDatasetRequest =
  paths["/api/custom"]["post"]["requestBody"]["content"]["application/json"];
export type DatasetResponse =
  paths["/api/datasets/{dataset_id}"]["get"]["responses"][200]["content"]["application/json"];

export type CustomPipelineStage = "embedding" | "manifold" | "topology";

type CustomStreamEvent =
  | { stage: CustomPipelineStage; message: string }
  | { stage: "complete"; data: DatasetResponse }
  | { stage: "error"; message: string };

const API_BASE_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:8000"
).replace(/\/+$/, "");

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as {
      detail?: unknown;
      error?: unknown;
    };
    if (typeof body.detail === "string") {
      return body.detail;
    }
    if (Array.isArray(body.detail) && body.detail.length > 0) {
      const first = body.detail[0] as { msg?: unknown };
      if (typeof first.msg === "string") {
        return first.msg;
      }
    }
    if (typeof body.error === "string") {
      return body.error;
    }
  } catch {
    // Fall back to HTTP status text when response body is not JSON.
  }
  return `Request failed with status ${response.status}`;
}

export async function fetchDataset(
  datasetId: string,
): Promise<DatasetResponse> {
  const url = `${API_BASE_URL}/api/datasets/${encodeURIComponent(datasetId)}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response));
  }
  return (await response.json()) as DatasetResponse;
}

export async function computeArithmetic(
  payload: ArithmeticRequest,
): Promise<ArithmeticResponse> {
  const response = await fetch(`${API_BASE_URL}/api/arithmetic`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response));
  }
  return (await response.json()) as ArithmeticResponse;
}

function parseSseBlock(block: string): CustomStreamEvent | null {
  const dataLines = block
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trimStart());
  if (dataLines.length === 0) return null;
  return JSON.parse(dataLines.join("\n")) as CustomStreamEvent;
}

export async function streamCustomDataset(
  name: string,
  items: string[],
  onProgress: (stage: CustomPipelineStage, message: string) => void,
): Promise<DatasetResponse> {
  const payload: CustomDatasetRequest = { name, items };
  const response = await fetch(`${API_BASE_URL}/api/custom`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response));
  }
  if (!response.body) {
    throw new Error("Streaming response body is unavailable.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let completedDataset: DatasetResponse | null = null;

  const processBlock = (block: string) => {
    const event = parseSseBlock(block);
    if (!event) return;
    if (event.stage === "complete") {
      completedDataset = event.data;
    } else if (event.stage === "error") {
      throw new Error(event.message || "Custom pipeline failed.");
    } else {
      onProgress(event.stage, event.message);
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (value) {
      buffer += decoder.decode(value, { stream: !done }).replace(/\r\n/g, "\n");
      const blocks = buffer.split("\n\n");
      buffer = blocks.pop() ?? "";
      for (const block of blocks) {
        processBlock(block);
      }
    }
    if (done) break;
  }

  const trailing = buffer.trim();
  if (trailing) {
    processBlock(trailing);
  }

  if (!completedDataset) {
    throw new Error("Stream ended before returning a completed dataset.");
  }
  return completedDataset;
}
