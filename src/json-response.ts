/** JSON endpoints require a body; text resources and SSE use separate readers. */
export async function readJsonResponse<T = any>(response: Response, path: string): Promise<T> {
  const context = `${path} (HTTP ${response.status})`;
  let body: string;
  try {
    body = await response.text();
  } catch {
    throw new Error(`${context}: response interrupted. Check the API server and retry.`);
  }
  if (!body.trim())
    throw new Error(`${context}: empty response; expected JSON. Check the API server and proxy.`);
  const type = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (type !== "application/json" && !type?.endsWith("+json"))
    throw new Error(`${context}: expected JSON, received ${type || "no Content-Type"}. Check the API path and proxy.`);
  let data: any;
  try {
    data = JSON.parse(body);
  } catch {
    throw new Error(`${context}: invalid JSON response. Check the API server logs.`);
  }
  if (!response.ok) {
    const details = Array.isArray(data?.details)
      ? data.details.map((d: any) => `${d.path?.join(".") || "Request"}: ${d.message}`).join("; ")
      : "";
    throw new Error(`${context}: ${data?.code ? data.code + ": " : ""}${data?.error || "Request failed"}${details ? ": " + details : ""}`);
  }
  if (data === null)
    throw new Error(`${context}: missing JSON result.`);
  return data as T;
}
