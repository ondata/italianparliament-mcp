import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// La skill MCP vive in due copie (#123): l'originale in skills/ e quella nel
// plugin Claude, perché un plugin non può puntare fuori dalla sua cartella.
// Se si modifica una sola copia, questo test lo dice: allineare con
// `node scripts/sync-plugin.mjs`.
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SYNC = "node scripts/sync-plugin.mjs";

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : [p];
  });

describe("plugin Claude allineato alle fonti", () => {
  it("la skill nel plugin è identica a skills/italian-parliament-mcp", () => {
    const src = resolve(root, "skills/italian-parliament-mcp");
    const dst = resolve(root, "plugin/skills/italian-parliament-mcp");
    const rel = (base: string) => files(base).map((f) => relative(base, f)).sort();
    expect(rel(dst), `file diversi: lancia ${SYNC}`).toEqual(rel(src));
    for (const f of rel(src)) {
      expect(readFileSync(join(dst, f), "utf8"), `${f} diverso: lancia ${SYNC}`).toBe(
        readFileSync(join(src, f), "utf8"),
      );
    }
  });

  it("versione del plugin = versione del pacchetto, LICENSE uguale", () => {
    const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
    const manifest = JSON.parse(
      readFileSync(resolve(root, "plugin/.claude-plugin/plugin.json"), "utf8"),
    );
    expect(manifest.version, `lancia ${SYNC}`).toBe(pkg.version);
    expect(readFileSync(resolve(root, "plugin/LICENSE"), "utf8")).toBe(
      readFileSync(resolve(root, "LICENSE"), "utf8"),
    );
  });
});
