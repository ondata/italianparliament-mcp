import { afterEach, describe, expect, it, vi } from "vitest";
import { billProgressTool } from "./bill-progress.js";
import { CAMERA_ENDPOINT, ELI_DL_ENDPOINT } from "../core/endpoints.js";

/**
 * /sparql della Camera risponde `status`, il resto passa (rete o fixture).
 * 404 e non 503: è un guasto visto davvero (28/12/2026) e non fa ritentare,
 * quindi il test non aspetta il backoff.
 */
function cameraDown(status = 404) {
  const original = globalThis.fetch;
  const urls: string[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = String(input);
    urls.push(url);
    if (url.startsWith(`${CAMERA_ENDPOINT}?`)) return new Response("", { status });
    return original(input, init);
  });
  return { eliCalls: () => urls.filter((u) => u.startsWith(ELI_DL_ENDPOINT)).length };
}

const run = (input: Record<string, unknown>) =>
  billProgressTool.execute(billProgressTool.inputSchema.parse(input));
const act = (id: string) => ({ uri: `http://dati.camera.it/ocd/attocamera.rdf/${id}` });

describe("bill-progress: riserva ELI-DL quando /sparql della Camera non risponde", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("dà le stesse date della timeline OCD e avvisa sulla fonte", async () => {
    cameraDown();
    const r = await run(act("ac19_703-B"));
    expect(r.rows.map((x) => x.status_date)).toEqual([
      "2025-07-09",
      "2025-07-11",
      "2025-07-22",
      "2025-07-31",
      "2025-11-03",
      "2025-11-05",
      "2025-11-13",
    ]);
    expect(r.rows[0]).toMatchObject({ phase: "C.703-B", presentation_date: "2025-07-09" });
    expect(r.rows[6].status).toMatch(/^Approvato definitivamente/);
    // Il numero di legge continua ad arrivare dal repertorio Senato.
    expect(r.rows[6].law_number).not.toBe("");
    expect(r.notice).toContain("ELI-DL");
    expect(r.notice).toContain("C.703 → S.1055 → C.703-B");
    // Il riscontro usa il numero della lettura al Senato, non quello Camera.
    expect(r.notice).toContain("--number 1055 --branch S");
    expect(r.notice).not.toContain("--number 703");
  }, 60000);

  it("senza lettura al Senato rimanda alla scheda ufficiale, non a un numero", async () => {
    cameraDown();
    const r = await run(act("ac19_1003"));
    expect(r.rows.length).toBeGreaterThan(0);
    expect(r.notice).toContain("scheda ufficiale (html_url)");
    expect(r.notice).not.toContain("--branch S");
  }, 60000);

  it("applica filtri di data e paginazione, e un vuoto da filtro resta spiegato", async () => {
    cameraDown();
    const page = await run({ ...act("ac19_703-B"), dateFrom: "2025-07-11", limit: 2, offset: 1 });
    expect(page.rows.map((x) => x.status_date)).toEqual(["2025-07-22", "2025-07-31"]);
    const empty = await run({ ...act("ac19_703-B"), dateFrom: "2030-01-01" });
    expect(empty.rows).toEqual([]);
    expect(empty.hint).toContain("ELI-DL");
  }, 60000);

  it("atto assente da ELI-DL: errore originale, non un vuoto", async () => {
    cameraDown();
    await expect(run(act("ac19_999999"))).rejects.toThrow("status 404");
  }, 60000);

  it("fuori dalla XIX legislatura e su 400 ELI-DL non viene interrogato", async () => {
    const leg18 = cameraDown();
    await expect(run(act("ac18_2617"))).rejects.toThrow("status 404");
    expect(leg18.eliCalls()).toBe(0);
    vi.restoreAllMocks();
    const bad = cameraDown(400);
    await expect(run(act("ac19_703-B"))).rejects.toThrow("status 400");
    expect(bad.eliCalls()).toBe(0);
  }, 60000);
});
