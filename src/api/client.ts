import type { components, paths } from "./schema.d.ts";

export type Point3D = components["schemas"]["Point3D"];
export type ConceptNode = components["schemas"]["ConceptNode"];
export type TopologicalLoop = components["schemas"]["TopologicalLoop"];
export type NeighborResult = components["schemas"]["NeighborResult"];
export type ArithmeticRequest =
  paths["/api/arithmetic"]["post"]["requestBody"]["content"]["application/json"];
export type ArithmeticResponse =
  paths["/api/arithmetic"]["post"]["responses"][200]["content"]["application/json"];
export type DatasetResponse =
  paths["/api/datasets/{dataset_id}"]["get"]["responses"][200]["content"]["application/json"];

const API_BASE_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:8000"
).replace(/\/+$/, "");

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: unknown };
    if (typeof body.detail === "string") {
      return body.detail;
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
