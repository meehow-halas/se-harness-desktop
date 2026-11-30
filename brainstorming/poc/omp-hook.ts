// PoC: omp hook -> lokalny endpoint. Ładowany per sesja: omp --hook <ten plik>.
// Nie modyfikuje ~/.omp.
const URL_BASE = "http://127.0.0.1:47123/omp/";
const post = (ev: string, payload: unknown) =>
  fetch(URL_BASE + ev, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ev, ...(payload as object) }),
  }).catch(() => {});

export default function pocHook(pi: any) {
  pi.on("agent_start", () => post("agent_start", {}));
  pi.on("agent_end", (e: any) => post("agent_end", { willContinue: e?.willContinue ?? null }));
  pi.on("session_stop", (e: any) => post("session_stop", { stop_hook_active: e?.stop_hook_active ?? null }));
  pi.on("tool_approval_requested", (e: any) => post("tool_approval_requested", { toolName: e?.toolName }));
  pi.on("session_shutdown", () => post("session_shutdown", {}));
}
