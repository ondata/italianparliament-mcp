# Processo di release

Release manuale, senza CI. Distribuzione: **CLI/MCP su npm** come
[`@aborruso/italianparliament-mcp`](https://www.npmjs.com/package/@aborruso/italianparliament-mcp),
più server MCP HTTP su Cloudflare Worker, skill e pacchetto `.dxt`.

## Passi per una nuova versione `X.Y.Z`

1. **Allinea la versione in 5 punti** (devono restare identici):
   - `package.json` → campo `version`
   - `src/server.ts` → `version:` passato a `new McpServer(...)`
   - `src/worker.ts` → campo `version` dell'info endpoint **e** il contatore `tools:` (numero di tool registrati)
   - `src/core/client.ts` → stringa `User-Agent` (`italianparliament-mcp/X.Y.Z`)
   - `manifest.json` → campo `version` del pacchetto DXT

   Poi `node scripts/sync-plugin.mjs`: porta la stessa versione nel plugin Claude (`plugin/.claude-plugin/plugin.json`) e ricopia la skill MCP nel plugin. Il test `src/plugin-sync.test.ts` fallisce se non lo si fa.

2. **Build e type-check** (il type-check del MCP SDK richiede heap maggiorato):

   ```bash
   NODE_OPTIONS="--max-old-space-size=4096" npx tsc --noEmit
   npm run build         # CLI + MCP stdio (dist/cli.js, dist/index.js)
   npm run build:worker  # Cloudflare Worker (dist/worker.js)
   npm run test:record   # suite completa dal vivo + nuove fixture SPARQL (vedi sotto)
   npm run test:fails    # quali test sono rossi, dal report dell'ultima run
   ```

   `test:record` è la verifica live della release: interroga i due endpoint
   SPARQL reali (~7 minuti) e intanto salva ogni risposta in
   `test/fixtures/sparql/` (#117). Poi rigioca la suite sulle fixture appena
   salvate e cancella quelle che nessun test legge. **Non rilanciarla per
   scoprire quale test è rosso**: ogni run avvicina il `403` per volume del
   Senato, che non decade aspettando. Il report sta in `tmp/test-report.json`
   (non versionato) e `npm run test:fails` ne estrae i falliti. Se il Senato
   risponde 403, la registrazione smette di mandargli richieste. In quel caso,
   e ogni volta che la registrazione si ferma con test rossi (all'inizio
   cancella tutte le fixture), si ripristinano quelle committate e si tolgono
   le nuove rimaste a metà:

   ```bash
   git checkout -- test/fixtures/sparql && git clean -fq test/fixtures/sparql
   ```

   **Le fixture vanno committate con la release.** Il loro diff è il registro
   di cosa è cambiato alla fonte da una release all'altra. Sono `.json.gz`: per
   leggerne il diff in chiaro serve, una volta per clone,

   ```bash
   git config diff.gzip.textconv "gzip -dc"
   ```

   **Durante lo sviluppo si lavora sulle fixture, senza rete.** La CI fa lo
   stesso a ogni push:

   ```bash
   npm run test:replay                            # suite completa sulle fixture, ~2 s, zero rete
   npm run test:unit                              # solo i deterministici
   npm run test:tool -- "bill-progress|bill-text" # test live dei soli tool toccati (regex sul nome)
   npm run test:requests                          # quante richieste ha mandato l'ultima run, per endpoint
   ```

   Se si cambia la query di un tool, la replay fallisce dicendo quale fixture
   manca: si registra solo quel tool, dal vivo, e si toglie la fixture vecchia
   (`test:replay` nomina quelle che nessuno legge più):

   ```bash
   SPARQL_FIXTURES=record npm run test:tool -- "bill-progress"
   npm run test:replay   # fallisce elencando le fixture orfane: cancellarle
   ```

   In replay si saltano i 9 test che chiedono altro oltre a SPARQL (AKN su
   GitHub, HTML Camera, marcati `it.skipIf(NET_BLOCKED)`): girano solo dal
   vivo, con `test:tool` o `test:record`.

   Il contatore (`tmp/sparql-requests.json`, scritto a fine run) conta le
   richieste HTTP **viste dagli endpoint**, tentativi compresi: è il numero da
   tenere d'occhio sul Senato, che blocca per volume totale e non per
   frequenza. Annotare qui sotto il costo della suite completa a ogni release,
   così si vede se cresce.

   | Release | Test | Camera | Senato | Durata |
   |---|---|---|---|---|
   | v0.37.0 (2026-11-04) | 397/397 | 110 | 156 | 6 min |
   | v0.38.0 (2026-11-04) | 420/420 | 118 | 162 | 6,4 min |
   | v0.38.1 (2026-11-14) | 413/413 + 9 saltati, in replay | 0 | 0 | 1,3 s |

   v0.38.1 è uscita in replay, sulle fixture registrate la mattina stessa (420/420 dal vivo, 117 / 160): una seconda suite live nello stesso giorno avrebbe rischiato il 403 per volume del Senato, e da allora non era cambiato il codice dei tool.

3. **Aggiorna la documentazione**: `LOG.md` (voce in cima, data `YYYY-MM-DD`),
   `README.md`, e le skill in `skills/` se sono cambiati comandi/tool.
   Se in questo passo cambi `skills/italian-parliament-mcp/`, rilancia `node scripts/sync-plugin.mjs` e `npx vitest run src/plugin-sync.test.ts`: altrimenti il plugin esce con la copia vecchia della skill, e i test del passo 2 non lo vedono più.

4. **Commit e push** su `main`:

   ```bash
   git add -A
   git commit -m "feat(...): ..."
   git push origin main
   ```

5. **Tag annotato** e push del tag:

   ```bash
   git tag -a vX.Y.Z -m "vX.Y.Z — <sintesi>"
   git push origin vX.Y.Z
   ```

6. **GitHub Release** con note:

   ```bash
   gh release create vX.Y.Z --title "vX.Y.Z — <titolo>" --notes "..."
   ```

7. **Pubblicazione su npm** (CLI + MCP installabili globalmente):

   ```bash
   npm whoami                      # deve essere loggato (aborruso); altrimenti: npm login
   npm publish --access public     # scoped package → serve --access public
   ```

   **Il publish va lanciato dal terminale dell'utente, non dall'agente.** Dal
   2026 npm chiede la 2FA (chiave di sicurezza nel browser) a ogni `npm publish`:
   il CLI stampa un link da aprire e lo mostra solo nel terminale in cui gira. Se
   `npm whoami` dà `401`, prima `npm login` (anch'esso interattivo).

   **Un `409 Cannot publish over previously staged version "X.Y.Z"` non è un
   fallimento.** Visto in v0.37.0 (2026-11-04): un primo tentativo fermo
   all'`EOTP`, poi il publish dal terminale dell'utente ha risposto 409, e un
   minuto dopo il registry aveva la versione (`time.modified` successivo al
   409), con la scheda **Staged Packages** su npmjs.com vuota. È un ritardo di
   lettura dopo scrittura del registry, non una versione staged da approvare.
   Prima di rilanciare o di bumpare la versione, controllare senza cache:

   ```bash
   curl -s "https://registry.npmjs.org/@aborruso%2Fitalianparliament-mcp" | jq '{latest: .["dist-tags"].latest, has: (.versions | has("X.Y.Z")), modified: .time.modified}'
   ```

   Se la versione c'è, proseguire. Anche `npm install -g …@X.Y.Z --force` può
   rispondere `ETARGET No matching version` per un minuto dopo il publish
   (metadati in cache, visto in v0.38.0): `--prefer-online` lo risolve.

   **`PUT 202` con «Your package is being processed» è un publish riuscito**,
   ma la versione compare sul registry solo dopo qualche minuto: in v0.38.1
   (2026-11-14) circa due, e in quella finestra l'install rispondeva
   `ETARGET` anche con `--prefer-online`. Non rilanciare il publish: l'esito
   sta nell'ultimo log di npm con argv "publish" (`~/.npm/_logs/`), e il
   controllo con `curl` qui sopra va ripetuto finché `has` è `true`.

   **Il link 2FA va visto per intero**: lanciare `npm publish --access public`
   senza pipe. Con `2>&1 | tail` l'output non va a un terminale e npm
   maschera l'URL di autenticazione con `***` (visto in v0.38.0). Se non c'è e `npm stage list` la mostra,
   `npm stage approve <stage-id>` (chiede la 2FA).

   `prepublishOnly` (in `package.json`) ricostruisce `dist/` prima della
   pubblicazione. Il campo `files` include `dist`, `README.md`, `LICENSE`
   (così `dist/`, pur gitignored, finisce nel tarball). Verifica del contenuto
   prima di pubblicare: `npm pack --dry-run`.

   **Aggiorna la CLI locale** (l'install globale resta alla versione vecchia
   finché non lo rifai). **Pinna la versione esatta e usa `--force`**: subito
   dopo il publish npm può servire metadati stale dalla cache, e
   `npm install -g <pkg>` senza versione reinstalla la precedente (visto con
   0.19.0 → 0.20.0).

   ```bash
   npm install -g @aborruso/italianparliament-mcp@X.Y.Z --force --prefer-online   # pin versione + bypass cache
   hash -r; italianparliament --version 2>/dev/null   # verifica (deve stampare X.Y.Z)
   ```

8. **Deploy del Worker** su Cloudflare:

   ```bash
   npm run deploy        # = build:worker + wrangler deploy
   ```

   Verifica del deploy:

   ```bash
   curl -s -H "Cache-Control: no-cache" \
     "https://italianparliament-mcp.andy-pr.workers.dev/?t=$(date +%s)"   # version + tools
   ```

   **Il cache-buster serve, e non basta**: subito dopo il deploy l'info endpoint
   può rispondere con la versione *precedente* — sia per la cache CDN sia perché
   la nuova versione non è ancora propagata. Visto due volte di fila (0.29.0 →
   0.30.0 e 0.30.0 → 0.30.1): `wrangler` confermava l'upload, l'endpoint dava
   ancora la vecchia, e con il cache-buster la nuova compariva dopo **~20
   secondi**. Regola: prima di sospettare il deploy, verifica che il bundle
   locale sia giusto e poi riprova dopo mezzo minuto.

   **Una sola risposta giusta non basta**: in 0.32.1 la propagazione è stata *a
   chiazze*, non a gradino — richieste consecutive alternavano nuova e vecchia
   versione per circa un minuto (1 risposta su 8 ancora alla precedente), quindi
   fermarsi al primo `X.Y.Z` che compare porta a dire "propagato" troppo presto.
   Campiona più volte finché non sono tutte uguali:

   ```bash
   for i in $(seq 1 6); do
     curl -s -H 'Cache-Control: no-cache' \
       "https://italianparliament-mcp.andy-pr.workers.dev/?t=$(date +%s%N)" \
       | jq -r '.version'
     sleep 6
   done | sort | uniq -c
   ```

   ```bash
   grep -o '"0\.[0-9]*\.[0-9]*"' dist/worker.js | sort -u   # deve essere X.Y.Z
   ```

9. **Plugin Claude nella directory di Anthropic** (solo se in questa release è cambiato qualcosa in `plugin/`, cioè skill MCP, manifesto, README o icona; la versione del plugin cambia sempre col sync del passo 1):

   La directory non segue `main` ma un tag dedicato `plugin-vX.Y.Z`, così i push su `main` non creano versioni nuove del plugin mentre una è in revisione o in ricorso (un commit nuovo sul riferimento seguito annulla il ricorso aperto). Il primo è `plugin-v0.39.0` su `9d4c4f7`.

   ```bash
   git tag -a plugin-vX.Y.Z -m "plugin vX.Y.Z"
   git push origin plugin-vX.Y.Z
   ```

   Poi, nel portale (`claude.ai/directory/manage` → Submissions → il plugin → impostazioni della sorgente), sostituire il tag seguito con `plugin-vX.Y.Z` e rilanciare la validazione. Il marketplace `ondata/italianparliament-mcp` invece legge `main` e si aggiorna da solo per chi l'ha aggiunto con «Sync automatically».

## Note

- `dist/` è in `.gitignore` ma è incluso nel pacchetto npm via il campo `files`; per il repo gli artefatti sono ricostruiti, non versionati.
- Il comando CLI `bill-text fetch` è **solo locale** (usa `node:child_process`
  e un browser via `agent-browser`): non entra nel bundle del Worker, che
  espone solo i tool basati su SPARQL/URL.
- Convenzione versioni: pre-1.0. Bump *minor* (`0.X.0`) per nuove capacità
  utente, *patch* (`0.0.Z`) per fix.
