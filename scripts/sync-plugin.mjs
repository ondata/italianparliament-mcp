#!/usr/bin/env node
/**
 * Allinea la cartella del plugin Claude (`plugin/`) alle fonti del repo (#123).
 *
 * Un plugin non può puntare a file fuori dalla sua cartella, quindi la skill MCP
 * vive in due copie: l'originale in `skills/italian-parliament-mcp/` (quella che
 * si modifica) e la copia in `plugin/skills/`. Lo script ricopia la skill e la
 * LICENSE e scrive in `plugin/.claude-plugin/plugin.json` la versione di
 * package.json. Il test `src/plugin-sync.test.ts` fallisce se le copie divergono.
 *
 *   node scripts/sync-plugin.mjs
 */
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// fileURLToPath e non import.meta.dirname: quello esiste solo da Node 20.11,
// e il pacchetto dichiara node >= 18.
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const skill = "italian-parliament-mcp";
const dest = resolve(root, "plugin/skills", skill);

rmSync(dest, { recursive: true, force: true });
cpSync(resolve(root, "skills", skill), dest, { recursive: true });
cpSync(resolve(root, "LICENSE"), resolve(root, "plugin/LICENSE"));

const manifestPath = resolve(root, "plugin/.claude-plugin/plugin.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
manifest.version = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")).version;
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");

console.log(`plugin/ allineato: skill ${skill}, LICENSE, versione ${manifest.version}`);
