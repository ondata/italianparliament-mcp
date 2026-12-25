import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Il controllo automatico della directory dei plugin Claude rifiuta i testi
// (README, skill, descrizioni dei tool) che spiegano come superare le difese di
// un sito, per esempio il filtro anti-bot di www.senato.it. Per quelle pagine si
// danno i link all'utente: nessuna istruzione per aggirarle.
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const BYPASS = /supera(re)?\s+(l'|il\s+)?(aws\s+)?waf|clear the waf|browser reale|real browser|browser-capable|bill-text fetch|come-scaricare/i;

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : [p];
  });

describe("testi inviati alla directory senza istruzioni di aggiramento", () => {
  const texts = [
    ...files(resolve(root, "plugin")).filter((f) => /\.(md|json)$/.test(f)),
    resolve(root, "src/tools/bill-text.ts"),
  ];
  for (const f of texts) {
    it(f.slice(root.length + 1), () => {
      const hit = readFileSync(f, "utf8").match(BYPASS);
      expect(hit?.[0], "istruzione per superare un filtro anti-bot").toBeUndefined();
    });
  }

  it("il plugin dichiara chi lo pubblica nel nome mostrato", () => {
    const m = JSON.parse(readFileSync(resolve(root, "plugin/.claude-plugin/plugin.json"), "utf8"));
    expect(m.displayName).toMatch(/ by onData$/);
  });
});
