import { readJsonResponse } from "./json-response";
import { workspaceSession, currentWorkspace } from "./workspace-api";
export async function api<T = any>(
  path: string,
  body?: unknown,
  method = "POST",
): Promise<T> {
  await workspaceSession(currentWorkspace());
  let r: Response;
  try {
    r = await fetch(
      "/api" + path,
      body === undefined
        ? undefined
        : {
            method,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          },
    );
  } catch {
    throw new Error(
      "Cannot reach the API. Check your connection and try again.",
    );
  }
  return readJsonResponse<T>(r, "/api" + path);
}
