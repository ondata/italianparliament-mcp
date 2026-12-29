---
name: italian-parliament-mcp
description: Query Italian Parliament open data (Camera dei Deputati, Senato della Repubblica) via the italianparliament MCP tools. Use for any question on Italian MPs and senators, bills (ddl, proposte di legge, decreti legge), their iter, votes, speeches, parliamentary groups, committees, government members, Atti del Governo and oversight acts (interrogazioni). Also use to follow a bill or an Atto del Governo step by step; the tools return the Senato iter RSS feed (rss_url). Prefer these tools over web search for Italian parliamentary data.
compatibility: Requires the italianparliament MCP server (remote endpoint https://italianparliament-mcp.andy-pr.workers.dev/mcp, or the local server from the npm package) configured in the AI client
metadata:
  author: aborruso
  version: "1.6"
---

# Italian Parliament MCP Skill

Query Italian Parliament open data through the `italianparliament-mcp` MCP server.

## When to use

Activate this skill when the user asks questions like:
- "Quanti deputati ha il gruppo FDI?"
- "Chi ha fatto più interrogazioni in questa legislatura?"
- "Come ha votato X nella seduta Y?"
- "Quali leggi ha proposto il governo Meloni?"

## Available tools

See [tool reference](references/tools.md) for the full list with parameters and examples.

## Workflow

### 1. Identify the right tool

| User intent | Tool |
|---|---|
| Cerca un parlamentare per nome | `search` |
| Scheda deputato | `deputy` |
| Scheda senatore | `senator` |
| Carriera persona (legislature + governo) | `person-career` |
| Risolvi URI persona → nome (batch, Camera+Senato) | `people` |
| Lista deputati/senatori | `deputies` / `senators` |
| Gruppi parlamentari Camera | `groups` / `group-members` |
| Gruppi parlamentari Senato | `senato-groups` / `senator-group-members` |
| Disegni di legge Camera | `bills` / `bill` |
| Iter DDL (Camera con `uri`, Senato lista/`ddlUri`) | `bill-progress` |
| Seguire un provvedimento, avvisi a ogni passaggio (feed RSS) | `bill-progress` / `documents` → campo `rss_url` |
| Firmatari di un DDL (Camera o Senato, `billUri`) | `bill-signatories` |
| Testo integrale di un DDL (articolato) | `bill-text` |
| DDL di un parlamentare come primo firmatario | `member-bills` |
| Relatori di un DDL (Camera o Senato) | `bill-rapporteurs` |
| Membri di una commissione Senato | `committee-members` |
| Sedute di commissione su un DDL Senato, o attività di una commissione (Camera+Senato) | `committee-sessions` |
| Audizioni delle commissioni (solo Camera) | `audizioni` |
| Interrogazioni, interpellanze, mozioni | `aic` (Camera **e Senato**, filtro `chamber`) / `sindacato-ispettivo` (repertorio Senato) |
| Interrogazioni del Senato **per argomento** | `aic` con `keyword` (+ `chamber: "senato"`), non `sindacato-ispettivo` |
| Votazioni Camera | `votes` / `vote-detail` |
| Votazioni Senato | `senato-votes` / `senato-vote-detail` |
| Presenze/assenze aggregate di un parlamentare per legislatura | `attendance` (Camera) / `senato-attendance` (Senato) |
| Interventi in aula | `speeches` |
| Emendamenti Senato | `amendments` |
| Emendamenti Camera (proposte emendative) | `camera-amendments` |
| Documenti parlamentari Senato | `documents` |
| Governi e ministri | `governments` / `gov-members` |
| Legislature | `legislatures` |
| Commissioni Camera e Senato | `committees` |
| Incarichi parlamentari Camera | `roles` |
| Sedute Camera | `sessions` |
| Query SPARQL libera (Camera, Senato, o `eli-dl`: iter dei due rami, sperimentale, solo leg. 19, può essere in ritardo) | `sparql` |
| Ranking attività parlamentare | `rank` (persone) / `group-rank` (gruppi) |

### 2. Default legislature

The current legislature is **19** (XIX). Use it as default when the user does not specify.

### 3. Handle ambiguous names

Use `search` first to resolve a name to a URI before calling `deputy` or `senator`.

### 4. Keyword search: use the formal term

`keyword` filters (on `bills`, `aic`, `committee-sessions`, …) do a **literal match** on the act's **formal title**, not a semantic search. Journalistic wording rarely matches the legal wording, so an empty result is almost always a lexical mismatch, **not** missing data.

- Use the **normative term**: `elezione` not `elettorale`; `disabilità`/`portatori di handicap` not `fuorisede`.
- **Decree-law conversions: search by decree number.** The formal title always starts with «Conversione in legge del decreto-legge <date>, n. <number>…», so the number (e.g. `keyword: "127"`, ideally with a date range around the presentation) is a more reliable hook than any thematic synonym — the journalistic name of the measure ("riforma della Maturità") often never appears in the title.
- Try **several synonyms and word roots** (e.g. `elett` → elettorale/elettori, `elez` → elezione/elezioni — note: plural `elezioni` won't match a title with singular `elezione`, but the root does) before concluding. An empty result ≠ absent data — reformulate 2-3 times first.
- **`sindacato-ispettivo` (Senato) is not searchable by topic, but `aic` is — for Senato acts too.** The Senato LOD exposes no subject/text for these acts (only type, number, date, signatories), so don't promise thematic searches on that tool. The way in is `aic`: the Camera dataset publishes ~160,000 **Senato** sindacato ispettivo acts (URIs ending in `_S`) *with* the full text in `description`, so `aic --keyword <topic> --chamber senato` answers "what did senators ask about X". Don't answer "not searchable" any more — search there. Caveat: an absence in `aic` doesn't prove the Senato act doesn't exist (the two sets aren't perfectly aligned), and in leg. 17 the 4.5% of acts without `ocd:ramo` fall outside the `chamber` filter.
- **`audizioni --committeeName` is literal**: it matches a substring against the official `rdfs:label` of the committee, which is the full formal name. "Covid" finds nothing — use "emergenza sanitaria" or "SARS-CoV-2". If a lookup returns empty, first inspect the actual labels with `committees list --chamber camera` + grep, then retry with the exact name.
- **Question time by venue (`aic`)**: `type` also matches the act's label, and the venue is regular in the label, so no dedicated field is needed. `aic --type "immediata in assemblea"` = question time in Aula; `aic --type "immediata in commissione"` = in committee (combine with `keyword` for a topic).
- **On Senato tools, a short root pays twice**: besides matching more word forms, it keeps the request under the size limit (see below). In `senato-votes` the keyword is interpolated **three times** (vote label, bill title, short title), so a long multi-word phrase grows the query fast.

### 5. Two different failures, one 403 (Senato only)

The Senato endpoint accepts a request up to **2047 bytes** of URL and rejects longer ones, but answers `403` both in that case and when requests come too close together — with an identical error page. Tell them apart, because the right reaction is the opposite:

- Error message **"Query troppo lunga per l'endpoint del Senato"** (raised before going out to the network): shorten the `keyword` — a short root is enough, the match is by substring — or narrow the date range. Retrying the same call is pointless.
- A bare **`403` from the endpoint**: too many requests in a short time. Wait a few minutes; do not retry in a burst. The server already spaces its own Senato calls by 2s — the block comes from several tool calls stacking up.

This limit is **Senato only**: the Camera endpoint accepts far larger requests. Never report either failure to the user as "the data is not available": nothing has been proven about the data.

### 6. Output format

Tools return CSV or JSONL. For display, format results as markdown tables. For analysis, summarize key figures.

## Common patterns

**Find and profile an MP**
1. `search` with the name → get URI
2. `deputy` or `senator` with the URI

**Ranking by activity**
Use `rank` with `rankBy`: `aic-primo-firmatario`, `aic-cofirmatario`, `bills-primo-firmatario`, `bills-cofirmatario`, `speeches`, `sindacato-ispettivo`, `ddl-senato`.

**Group composition (Camera)**
1. `groups` → get group URI
2. `group-members` with the URI and legislature

**Group composition (Senato)**
1. `senato-groups` → get list with sigla and member count, pick group URI
2. `senator-group-members` with the URI and legislature

**Who voted how (Camera)**
1. `votes` → get vote URI
2. `vote-detail` with the URI
   - **Secret ballot — a secret vote is secret, in any chamber or context:** by definition the individual choice is **never** recorded at the source, so never infer or invent how someone voted on a secret ballot; report "scelta individuale non registrata (scrutinio segreto)". How it surfaces on Camera (`secret_vote=true`): `vote-detail` shows in `vote` only `Ha votato` / `Non ha votato` / `Astensione`, never `Favorevole`/`Contrario` (a normal vote has `Favorevole`/`Contrario`). Same principle at the Senato (`type=segreta`, see below), where it surfaces as presence-only rows.

**Who voted how (Senato)**
1. `senato-votes` → get vote URI (filter by `ddlUri` for votes on a bill, or by date)
2. `senato-vote-detail` with the URI. Each row includes the senator's `group_label` at the vote date, so the group breakdown comes directly (no need to cross-reference).
   - **When is the individual choice available?** Only for *merit* votes (`type` from `senato-votes` = `elettronica`, `nominale con appello`, `controprova`). For `segreta` (secret ballot) and `verifica numero legale` (quorum count) the source does **not** record the individual choice — `senato-vote-detail` returns only presence rows (`Presente non votante`, `In congedo/missione`), never an expressed choice (neither `Favorevole`, nor `Contrario`, nor `Astenuto`). That's correct: report "scelta individuale non registrata (voto segreto / verifica del numero legale)", don't infer the vote on those two types.

**Iter completo di una legge (Camera → Senato → pubblicazione)**
Non generare la timeline a memoria: costruiscila dai tool, passo per passo. `bill-progress` è la spina dorsale.
1. `bills` con `keyword` → individua l'atto Camera (URI, es. `ac19_2911`).
2. `bill-progress` con `uri` = atto Camera → iter con le **date reali** di ogni fase (assegnazione, esame in commissione, approvazione/trasmissione, approvazione definitiva, legge).
3. Aggancia il ramo Senato con `bill-progress` + `number` + `branch: S`. **Attenzione: il numero non si conserva tra i rami** (C.2669 → S.1924), quindi il numero Camera non è il numero Senato. Due esiti possibili, entrambi gestiti: se non esiste un `S.<numero>`, il tool risale da sé all'`osr:idDdl` e restituisce **tutte le fasi del DDL nei due rami** (è quello che vuoi, e ti dà il `ddlUri` della fase Senato); se invece un `S.<numero>` esiste, ricordati che può essere un **atto completamente diverso** (`S.1511` ≠ fase Senato di `C.1511`) — controlla che il titolo sia lo stesso prima di usarlo, o cercalo per titolo con `keyword`.
4. Voti: Senato `senato-votes` con `ddlUri` (+ caveat fiducia sotto). Camera: **parti da `votes` + `billCode`**, non da `keyword` — prende voto finale, fiducia, ordini del giorno ed emendamenti collegati all'atto nel grafo, che la ricerca per parola chiave manca (la descrizione di una votazione è spesso solo un codice, `EM 1.1077`). Tre avvertenze: è il numero dell'**atto Camera**, non quello del decreto-legge (il DL 100/2026 è il C.3053), quindi parti dall'atto trovato al punto 1; il numero base copre le varianti (`2790` → 2790-bis); e un risultato pieno **non è per forza completo** — restano fuori i voti a codice secco delle sedute in cui la fonte non ha popolato il riferimento all'atto, cosa che capita a sedute intere e sui provvedimenti più contesi (C.2822, legge elettorale: `billCode` dà 28 votazioni, le 12 della seduta del 14/7/2026 col famoso 188-187 sulle preferenze non ci sono). Su un esame in Aula lungo, incrocia sempre con l'**intervallo di date** letto da `bill-progress` e leggi `vote-detail`, invece di dedurre il conteggio.
5. Contenuto: `bill-text` — il testo **non** è nei metadati; se non lo recuperi, non descrivere il contenuto della legge.

**Seguire un provvedimento (notifiche a ogni passaggio)**
Domande tipo: «come seguo questo ddl?», «avvisami quando passa in Aula o al Senato», «c'è un feed per l'Atto del Governo n. 476?». La risposta è il feed RSS dell'iter sul sito del Senato, nel campo `rss_url`.
1. Individua l'atto: Camera → `bills` con `keyword`, poi `bill-progress` con `uri`; Senato → `bill-progress` con `keyword` o `number` + `branch: S`; Atti del Governo e altri atti non legislativi → `documents` (filtra per `type` e cerca il numero).
2. Leggi `rss_url`. Per un atto Camera è il feed della scheda che il Senato tiene per ogni atto Camera dalla presentazione: copre i passaggi alla Camera (commissione → Aula, voto finale), spesso prima del dato aperto (C.2715: il feed aveva il voto finale del 1/12, la timeline Camera era ferma al 19/10).
3. **Ogni lettura ha il suo feed.** Il feed di una fase si ferma quando l'atto passa all'altra Camera: la lettura successiva è una scheda nuova con un feed nuovo (C.2715 → feed 59741; S.2116, la lettura al Senato dello stesso testo → feed 60650). Per avere tutte le fasi con il loro `rss_url`: `bill-progress` con `number` + `branch: S` sul numero di partenza. **Controlla il titolo**: le fasi dello stesso testo arrivano solo se non esiste un `S.<numero>` omonimo; se esiste, è un atto diverso (C.1511 e S.1511 della XVIII non c'entrano l'uno con l'altro) e il suo feed è quello sbagliato. In quel caso cerca la fase per titolo con `keyword`. Dopo un passaggio di Camera, l'utente deve iscriversi anche al feed della nuova fase.
4. L'utente si iscrive con un lettore RSS o un bot Telegram di feed (`/add <rss_url>`).

Limiti da dire: `rss_url` vuoto non significa «nessun feed» (lookup non riuscito o atto appena presentato: rimanda alla scheda Senato, pulsante «Segui l'iter»); gli atti presentati da uno o due giorni non hanno ancora il feed; `www.senato.it` è dietro un filtro anti-bot, quindi un fetch diretto del feed torna vuoto e non è verificato che ogni lettore o bot riesca a scaricarlo; le voci hanno la data dell'evento, non l'ora di pubblicazione. La Camera non ha un feed per singolo atto.

**Il feed come fonte più fresca e più dettagliata.** Oltre a servire per le notifiche, il feed è utile per rispondere quando:
- la timeline del tool sembra ferma: su C.2715 il feed aveva il voto finale del 1/12 mentre `bill-progress` lato Camera era fermo al 19/10. Se l'ultimo stato è vecchio rispetto a una notizia, controlla il feed prima di dire che il passaggio non è avvenuto;
- servono le **assegnazioni di un Atto del Governo**: il feed distingue la commissione che vota il parere («sede consultiva») da quelle che danno solo osservazioni, mentre `documents` può dire ancora «da assegnare» (AG 476);
- servono dettagli di seduta che i tool non espongono: esito dei pareri delle commissioni consultive (es. parere sulla copertura finanziaria, art. 81 Cost.), esito della sede referente («concluso l'esame, proposto testo modificato»), fasi della discussione in Aula (discussione generale, articoli, voto finale con «effettuato coordinamento»), audizioni informali sul provvedimento.

Se non riesci a leggere il feed, dillo e passa `rss_url` all'utente, che lo apre nel suo browser.

Cita il feed come fonte e la data della voce (è la data dell'evento, non di pubblicazione). Non dedurre da un'assenza nel feed: gli atti presentati da uno o due giorni non hanno ancora il feed, e alcune voci hanno campi sporchi (es. un cofirmatario «On. Maurizio null»).

**Obiettivi giornalistici derivabili senza tool dedicato**
Alcune analisi ricorrenti (es. i **dissidenti/ribelli** che votano contro la linea del proprio gruppo) non hanno un tool dedicato ma si ricavano combinando i tool esistenti. Vedi [obiettivi giornalistici](references/obiettivi-giornalistici.md) per le ricette (ingredienti, passi, scelte analitiche, limiti).

> **Confidence votes:** at the source a *fiducia* has an empty `ddlUri` (the bill link is only in the `label` text, e.g. "Disegno di legge n.1933. Votazione questione di fiducia."), but `senato-votes list --ddlUri <uri>` **now includes it anyway**: it resolves the DDL's seduta dates and re-links the fiducia voted that day. Still verify `ddlUri` on any "final" vote found by date: it may belong to a different act (unified text).

> **Legislatura dedotta:** `audizioni` (dalle date), `senato-attendance` (dalle legislature in cui il senatore ha voti) e `senato-votes` (dalle sedute dell'intervallo) non richiedono `legislature`: indicarla sbagliata è il modo tipico di ottenere un vuoto che sembra assenza di dato. In `group-rank` invece va indicata per le legislature passate, perché lì non c'è nulla da cui dedurla.

> **Legislatura in `senato-votes`:** non passarla quando la ricerca è per data o per DDL — viene dedotta (dalle sedute dell'intervallo, o dal DDL), quindi una ricerca sul 9/12/2020 trova da sola la leg. 18. Va indicata solo se l'intervallo copre due legislature: in quel caso il tool si ferma e lo dice, perché lo stesso numero di DDL esiste in entrambe e i risultati non sarebbero confrontabili.

**Read the actual text of a bill (articolato)**

The full text is **not** in the SPARQL data — only metadata. `bill-text` returns the direct links to the text, each with a `format` (html/pdf/urn) and an `auth` field:
1. `bill-text` with the bill URI (`http://dati.senato.it/ddl/<N>` or a Camera atto URI) → list of resources.
2. `auth=none` (Camera): the orchestrator can fetch the page directly. For a Camera bill, the `kind=versione` rows are the successive versions of the text (introduced, committee text `_A`, ...) with a `date`: HTML pages that can be fetched directly, the explanatory report under the `#RL` anchor and the articles under `#PD`. Available from legislature 16.
3. `auth=browser` (Senato): these pages cannot be downloaded automatically. Give the links to the user, who opens them in their own browser, and do not describe the content of a text you could not read.

The `did` is the number `<N>` in the Senato DDL URI (`dati.senato.it/ddl/<N>`), same as `?did=` in the scheda URL.

## Grounding (non inventare)

Ricostruendo iter, voti o schede il rischio è la **confabulazione su scheletro reale**: partire da un dato corretto e riempire i buchi con valori plausibili ma falsi (voti, date, firmatari, contenuti). I tool restituiscono il dato giusto; il difetto nasce da come li si combina e interpreta. Regole:

- **Riporta solo ciò che un tool ha restituito.** Se un voto, un firmatario, una data o un contenuto non è nell'output, dì "non disponibile" — non completare con numeri o nomi verosimili.
- **Un elenco che riempie `limit` è tagliato: non presentarlo come completo.** Quando succede, l'ultima riga della risposta non è un record JSON ma un avviso in chiaro (`AVVISO: risultato troncato…`). Gli elenchi sono ordinati per data decrescente, quindi su un filtro per intervallo a mancare sono i **giorni più vecchi**: non concludere che in quei giorni non sia successo nulla, e non contare le righe ricevute come se fossero il totale. Chiedi il totale vero con `countOnly: true`, poi alza `limit` (max 1000), pagina con `offset` o restringi le date. Su intervalli lunghi 1000 righe possono coprire un solo mese: `aic` sul 2025 sono 11.649 righe reali.
- **Aggancia gli atti per identificatore, non per keyword — ma non trasportare il numero da un ramo all'altro.** Per la fase Senato di un atto Camera usa `bill-progress` con `number` + `branch: S`: se non esiste un DDL con quel numero al Senato il tool ti dà tutte le fasi del provvedimento (numerazione diversa, stesso `idDdl`). Non concludere mai "il Senato non ha ancora l'atto" da un vuoto su quel numero, e verifica il titolo quando un `S.<numero>` esiste: potrebbe essere un altro atto.
- **Se `bill-progress` lato Camera avvisa che la timeline viene da ELI-DL**, l'endpoint SPARQL della Camera non risponde: le date sono buone, ma mancano forse gli ultimi giorni. Prima di dire a che punto è la legge, controlla come indica l'avviso: scheda ufficiale (`html_url`) e, se c'è, la lettura al Senato con il **suo** numero. Il numero Camera cercato al Senato può dare un'altra legge.
- **Una navetta finisce su un altro atto: l'ultimo stato di quello di partenza non è lo stato attuale.** Alla Camera la lettura successiva di un testo tornato modificato è un atto **variante** con suffisso (`C.703` → `C.703-B`). La timeline di `C.703` si chiude con `Approvato, segue Navette` nel febbraio 2024, ma la legge è stata approvata definitivamente nel novembre 2025 su `C.703-B`. `bill-progress` sonda le varianti e le dichiara nell'avviso: **finché quell'avviso compare, l'iter non è concluso** — richiamalo con l'URI indicato prima di scrivere che un provvedimento è fermo o decaduto. `-B`/`-C`/`-D` sono letture successive, `-A` è il testo della commissione.
- **Un vuoto con filtro di date ora è spiegato: leggilo.** Sui tool Camera (`aic`, `votes`), quando il risultato è vuoto e c'era un intervallo di date, l'avviso dice fino a quando quell'area di dati è stata caricata. Due letture opposte, da non confondere: "la finestra non è ancora coperta da un caricamento" = può essere dato non ancora pubblicato, verifica alla fonte e **non** dire che non è avvenuto nulla; "la finestra è coperta" = il ritardo è escluso, la causa è nei filtri o è un'assenza strutturale, quindi non attribuirla alla latenza. Le aree hanno freschezze diverse (a fine luglio 2026: atti e interrogazioni al 28/07, votazioni al 24/07, sedute e interventi d'Aula fermi al 18/06), quindi lo stesso giorno può essere coperto per un tool e non per un altro. Il Senato non ha questo segnale.
- **Distingui "Dato" (da tool) da "Sintesi/interpretazione" (tua).** Le deduzioni (es. entrata in vigore calcolata, sigle di gruppo espanse) vanno dichiarate come tali.
- **Cita per riga**: l'URL della votazione/atto/scheda accanto al dato, non un'unica fonte cumulativa in fondo.
- **Sedute di un atto: un vuoto e una riga falsa non si somigliano.** Nel LOD Senato esiste la risorsa `intervento/null`, in cui la fonte fa collassare tutti gli interventi privi di id: è collegata a 36.853 sedute, quindi il percorso atto→intervento→seduta la attraversa e generava **righe false** (18.945 sedute per uno schema di decreto del 2026, incluse sedute del 1996). Ora `committee-sessions --ddl-uri` la esclude, e quando resta a mani vuote distingue due casi opposti nel messaggio: "non ancora esaminato" oppure "esaminato, ma la seduta non è deducibile dal grafo perché l'unico intervento collegato è privo di identità" — nel secondo caso **non** dire che l'esame non c'è stato, e passa al bollettino delle Giunte e Commissioni o segui la commissione per date con `--committee-uri`.
- **Atti del Governo: la commissione assegnataria non è nel LOD.** Sui documenti `Atto del Governo sottoposto a parere parlamentare` ci sono numero, tipo, stato, data e PDF (`url`), ma nessuna assegnazione all'organo: «quale commissione lo sta esaminando» va letto dal bollettino o dalla scheda su senato.it, non dedotto.
- **Senato: "non trovo il voto" spesso significa "quel voto non ha numeri".** L'Aula del Senato vota *normalmente* per alzata di mano (art. 113 c.2 del Regolamento) e quel voto non produce conteggi, quindi non esiste come votazione nel dato: `senato-votes` elenca le sole votazioni **elettroniche**, come dichiara senato.it. Se un provvedimento risulta approvato ma `senato-votes` è vuoto, **cambia domanda**: «con quali numeri è passato?» non ha risposta, «quando e con quale esito?» ce l'ha piena via `bill-progress` con `ddlUri` (campi `status` e `status_date`). Non dedurre un conteggio, e non presentarlo come dato mancante o censurato. Eccezione: i voti finali su leggi costituzionali, elettorali, di delega, di bilancio e di conversione in materia di ordine pubblico sono **sempre** elettronici (art. 120 c.3) — lì un'assenza è davvero anomala. Seconda spiegazione non-buco, da escludere prima di parlare di dato mancante: la **votazione finale può essere preclusa**. Se l'Aula approva un emendamento interamente sostitutivo, il voto finale non si tiene, quindi nel LOD non c'è alcuna "Votazione finale" (DDL costituzionale S.1440, seduta del 9/9/2020: ci sono pregiudiziale, sospensiva ed emendamento del relatore approvato 125-0-84 — e quel voto **è** l'approvazione, come la stampa riportò). La preclusione non è modellata nel LOD: sta scritta nel feed RSS dell'iter (colonna `rss_url`).
