import { describe, it, expect } from "vitest";
import { cameraSenatoRssUrl, CAMERA_RSS_LOOKUP_OPTS } from "./bill-progress.js";
import type { snQuery } from "../core/client.js";

// Deterministico, zero rete: la query al Senato è iniettata (come in
// withSenatoLaw). Protegge il contratto del lookup facoltativo del feed
// (#121, review PR #122): un tentativo, timeout breve, e vuoto (non
// eccezione) quando il Senato non risponde.
const fake = (impl: () => Promise<unknown>) => {
  const calls: unknown[][] = [];
  const fn = ((...args: unknown[]) => {
    calls.push(args);
    return impl();
  }) as unknown as typeof snQuery;
  return { fn, calls };
};

const bindings = (uris: string[]) => ({
  head: { vars: ["a"] },
  results: { bindings: uris.map((u) => ({ a: { type: "uri", value: u } })) },
});

describe("cameraSenatoRssUrl", () => {
  it("una sola fase C.<n> → feed del DDL Senato", async () => {
    const q = fake(async () => bindings(["http://dati.senato.it/ddl/59741"]));
    await expect(cameraSenatoRssUrl("19", "2715", q.fn)).resolves.toBe(
      "https://www.senato.it/feed-rss/documenti/ddl/rss/59741/19",
    );
  });

  it("interroga il Senato con un solo tentativo e timeout breve", async () => {
    const q = fake(async () => bindings([]));
    await cameraSenatoRssUrl("19", "2715", q.fn);
    expect(q.calls).toHaveLength(1);
    expect(q.calls[0][1]).toEqual(CAMERA_RSS_LOOKUP_OPTS);
    expect(CAMERA_RSS_LOOKUP_OPTS.maxRetries).toBe(1);
    expect(CAMERA_RSS_LOOKUP_OPTS.timeoutMs).toBeLessThanOrEqual(10_000);
  });

  it("Senato che non risponde → stringa vuota, nessuna eccezione", async () => {
    const q = fake(async () => {
      throw new Error("SPARQL request failed after 1 attempts");
    });
    await expect(cameraSenatoRssUrl("19", "2715", q.fn)).resolves.toBe("");
  });

  it("fase assente o ambigua → stringa vuota", async () => {
    await expect(
      cameraSenatoRssUrl("19", "2715", fake(async () => bindings([])).fn),
    ).resolves.toBe("");
    await expect(
      cameraSenatoRssUrl(
        "19",
        "2715",
        fake(async () =>
          bindings(["http://dati.senato.it/ddl/1", "http://dati.senato.it/ddl/2"]),
        ).fn,
      ),
    ).resolves.toBe("");
  });
});
