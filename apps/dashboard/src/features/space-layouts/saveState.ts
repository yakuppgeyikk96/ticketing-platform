import { ApiError } from "../../api/client.ts";

// A save the server refused because the version is no longer what the editor
// opened. Retrying the same save can never succeed; the user has to load the
// current version. Every other failure (network, validation, 5xx) is retryable.
export type SaveBlock = "changed" | "not-draft";

const blockByProblemType: Record<string, SaveBlock> = {
  "/problems/layout-version-changed": "changed",
  "/problems/layout-version-not-draft": "not-draft",
};

// Keyed by problem type, not by status: both blocks are 409s, and a future 409
// of another kind must not be mistaken for either.
export function saveBlock(error: unknown): SaveBlock | null {
  if (!(error instanceof ApiError)) return null;
  return blockByProblemType[error.problem.type] ?? null;
}
