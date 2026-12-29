import {
  CAMERA_ENDPOINT,
  SENATO_ENDPOINT,
  ELI_DL_ENDPOINT,
  DEFAULT_TIMEOUT_MS,
  DEFAULT_MAX_RETRIES,
} from "./endpoints.js";
import type { SparqlResults } from "./types.js";

export class SparqlError extends Error {
  constructor(
    message: string,
    public readonly endpoint: string,
    public readonly status?: number,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = "SparqlError";
  }
}

// Il Senato non documenta soglie di rate limit (chiesto via email al
// Webmaster il 2026-07-06, risposta: "per ragioni di sicurezza non possiamo
// fornire dettagli"). Un burst di ~9 query dirette in pochi minuti ha
// bloccato l'endpoint con un 403 il 2026-07-08. Throttle prudenziale:
// almeno 2s tra l'inizio di due richieste Senato consecutive, in coda
// sequenziale così protegge anche chiamate concorrenti. Solo Senato: la
// Camera non ha mai mostrato lo stesso comportamento.
// Attenzione: è stato di MODULO, quindi vale per processo. La suite di test
// gira perciò in un processo unico con moduli condivisi (`vitest.config.ts`):
// coi worker paralleli ogni file avrebbe la propria catena e il throttle non
// proteggerebbe nulla.
let senatoMinIntervalMs = 2000;
let senatoThrottleChain: Promise<void> = Promise.resolve();
let senatoLastCallAt = 0;

/** Solo per i test: in replay delle fixture (#117) nessuna richiesta va in rete, l'attesa è inutile. */
export function setSenatoMinIntervalForTests(ms: number): void {
  senatoMinIntervalMs = ms;
}

function throttleSenato(): Promise<void> {
  const next = senatoThrottleChain.then(async () => {
    const wait = senatoLastCallAt + senatoMinIntervalMs - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    senatoLastCallAt = Date.now();
  });
  senatoThrottleChain = next;
  return next;
}

/**
 * Richieste HTTP inviate per endpoint nel processo corrente, tentativi
 * compresi: è ciò che l'endpoint vede, ed è su quel volume totale che il
 * Senato blocca l'IP (non decade aspettando, serve un IP nuovo). La suite di
 * test lo scrive a fine run in `tmp/sparql-requests.json` (`src/test-setup.ts`)
 * per sapere quanto costa ogni run e quali test sono voraci.
 */
export const requestCounts = { camera: 0, senato: 0, "eli-dl": 0 };

async function sparqlRequest(
  endpoint: string,
  query: string,
  timeoutMs: number,
  maxRetries: number,
): Promise<SparqlResults> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      if (endpoint === SENATO_ENDPOINT) requestCounts.senato++;
      else if (endpoint === CAMERA_ENDPOINT) requestCounts.camera++;
      else if (endpoint === ELI_DL_ENDPOINT) requestCounts["eli-dl"]++;
      const params = new URLSearchParams({
        query,
        format: "application/json",
      });
      const url = `${endpoint}?${params.toString()}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
      let res: Response;
      try {
        res = await fetch(url, {
          method: "GET",
          headers: {
            Accept: "application/json",
            "User-Agent": "italianparliament-mcp/0.39.2",
          },
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeoutId);
      }
      if (!res.ok) {
        if (res.status >= 400 && res.status < 500 && res.status !== 429) {
          throw new SparqlError(
            `SPARQL request failed with status ${res.status}`,
            endpoint,
            res.status,
          );
        }
        throw new Error(`HTTP ${res.status}`);
      }
      return (await res.json()) as SparqlResults;
    } catch (err) {
      if (err instanceof SparqlError) throw err;
      lastErr = err;
      if (attempt === maxRetries) break;
      // Backoff esponenziale con tetto a 2s: 250, 500, 1000, 2000ms (~4s totali
      // su 5 tentativi) per superare i flap transitori dell'endpoint Camera.
      const delayMs = Math.min(2000, 250 * 2 ** (attempt - 1));
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw new SparqlError(
    `SPARQL request failed after ${maxRetries} attempts`,
    endpoint,
    undefined,
    lastErr,
  );
}

export function cdQuery(
  query: string,
  opts: { timeoutMs?: number; maxRetries?: number } = {},
): Promise<SparqlResults> {
  return sparqlRequest(
    CAMERA_ENDPOINT,
    query,
    opts.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    opts.maxRetries ?? DEFAULT_MAX_RETRIES,
  );
}

export async function snQuery(
  query: string,
  opts: { timeoutMs?: number; maxRetries?: number } = {},
): Promise<SparqlResults> {
  await throttleSenato();
  return sparqlRequest(
    SENATO_ENDPOINT,
    query,
    opts.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    opts.maxRetries ?? DEFAULT_MAX_RETRIES,
  );
}

/**
 * Endpoint ELI-DL. Il filtro di sicurezza della Camera risponde 403 ad alcune
 * query legittime, compreso un esempio con COUNT e GROUP BY pubblicato nel
 * laboratorio stesso (2026-12-29): il messaggio lo dice, perché un 403 nudo si
 * legge come IP bloccato.
 */
export async function elQuery(
  query: string,
  opts: { timeoutMs?: number; maxRetries?: number } = {},
): Promise<SparqlResults> {
  try {
    return await sparqlRequest(
      ELI_DL_ENDPOINT,
      query,
      opts.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      opts.maxRetries ?? DEFAULT_MAX_RETRIES,
    );
  } catch (err) {
    if (err instanceof SparqlError && err.status === 403) {
      throw new SparqlError(
        "Query rifiutata dal filtro di sicurezza della Camera (403). Succede con query di aggregazione (COUNT, GROUP BY), anche con un esempio ufficiale del laboratorio ELI-DL. Non significa che il dato manchi.",
        err.endpoint,
        403,
        err,
      );
    }
    throw err;
  }
}
