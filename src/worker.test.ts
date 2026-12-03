import { describe, it, expect } from "vitest";
import worker from "./worker.js";

// Verifica del dominio per la directory dei plugin OpenAI (#128): il Worker
// serve il codice esatto letto dal segreto OPENAI_APPS_CHALLENGE. Zero rete.
const challenge = (env?: { OPENAI_APPS_CHALLENGE?: string }, method = "GET") =>
  worker.fetch(
    new Request("https://example.workers.dev/.well-known/openai-apps-challenge", { method }),
    env,
  );

describe("worker: /.well-known/openai-apps-challenge", () => {
  it("con il segreto impostato restituisce il codice esatto, senza a capo", async () => {
    const res = await challenge({ OPENAI_APPS_CHALLENGE: "abc123-token\n" });
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toMatch(/^text\/plain/);
    expect(await res.text()).toBe("abc123-token");
  });

  it("senza segreto (o vuoto) risponde 404", async () => {
    expect((await challenge()).status).toBe(404);
    expect((await challenge({ OPENAI_APPS_CHALLENGE: "  " })).status).toBe(404);
  });

  it("solo GET: un POST sulla stessa rotta non restituisce il codice", async () => {
    const res = await challenge({ OPENAI_APPS_CHALLENGE: "abc123-token" }, "POST");
    expect(res.status).toBe(404);
  });

  it("le altre rotte non cambiano: / risponde con le info del server", async () => {
    const res = await worker.fetch(new Request("https://example.workers.dev/"));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ mcp_endpoint: "/mcp" });
  });
});
