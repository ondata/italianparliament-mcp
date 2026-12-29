# italianparliament-mcp

[![npm version](https://img.shields.io/npm/v/@aborruso/italianparliament-mcp)](https://www.npmjs.com/package/@aborruso/italianparliament-mcp)
[![GitHub](https://img.shields.io/badge/github-ondata%2Fitalianparliament--mcp-blue?logo=github)](https://github.com/ondata/italianparliament-mcp)
[![Ask DeepWiki](https://deepwiki.com/badge.svg)](https://deepwiki.com/ondata/italianparliament-mcp)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Newsletter](https://img.shields.io/badge/newsletter-ondata-FF6719?logo=substack)](https://ondata.substack.com/)

Strumento per interrogare i dati aperti del Parlamento italiano — Camera dei Deputati (`dati.camera.it`) e Senato della Repubblica (`dati.senato.it`).

Pensato per giornalisti, ricercatori e analisti parlamentari: ogni comando restituisce dati strutturati (CSV o JSONL) pronti per l'analisi.

> ⚠️ **Nota sulla copertura**: al momento lo strumento è testato e verificato soprattutto sulla **legislatura corrente (la 19)**. Gli endpoint espongono anche i dati delle legislature precedenti e molti comandi accettano `--legislature <n>`, ma la copertura storica è meno battuta: su legislature passate possono emergere lacune o campi non popolati.

> 🌌 **[Il cielo del Parlamento](https://ondata.github.io/italianparliament-mcp/)** — la pagina che racconta il progetto: ogni stella è un parlamentare in carica, ogni tappa una legislatura dal 1848. I dati arrivano in tempo reale dal server MCP, a ogni visita.
>
> 📊 **[KPI: l'attività parlamentare](https://ondata.github.io/italianparliament-mcp/kpi.html)** — chi lavora di più, chi controlla di più, rappresentanza di genere, presenza in Aula, audizioni per commissione. Snapshot statico, rigenerato a mano dai dati aperti (gli endpoint SPARQL bloccano le richieste da CI).

Usabile in tre modi:

- **Da terminale** — `italianparliament <risorsa> <azione>` (CLI installabile via npm)
- **Da Claude** — come MCP server integrato in Claude Desktop o Claude Code
- **Da remoto** — come MCP server HTTP su Cloudflare Worker (`https://italianparliament-mcp.andy-pr.workers.dev`)

> ✅ **La copertura completa dei tool si ha solo in locale**, per un tool soltanto: `bill-text fetch` (testo dei DDL Senato) richiede un browser reale per superare l'AWS WAF di `senato.it`, quindi è CLI-only e non è nel bundle del Worker, che per quei testi emette solo i link. Tutto il resto funziona anche da remoto, `camera-amendments` incluso: il blocco anti-bot di `documenti.camera.it` sul range IP datacenter di Cloudflare Workers (issue [#28](https://github.com/ondata/italianparliament-mcp/issues/28)) non è più attivo — verificato sul Worker live il 09.08.2026. Il Worker resta il modo più semplice per provare lo strumento senza installare nulla.

## Installazione

### Come CLI (consigliato — disponibile in tutto il sistema)

```bash
npm install -g @aborruso/italianparliament-mcp
```

Poi:

```bash
italianparliament --help
italianparliament guide                       # flusso tipico di utilizzo
italianparliament search find --name schlein
```

> Per scaricare il **testo dei DDL del Senato** (`bill-text fetch`) servono anche [`agent-browser`](https://www.npmjs.com/package/agent-browser) e `lit` (liteparse) installati.

### Come server MCP (Claude Desktop / Claude Code)

- **Locale (consigliato)**: dopo l'installazione globale, configura il comando `italianparliament-mcp` (trasporto stdio) nel client MCP — unica modalità con copertura completa dei tool (vedi nota sopra).
- **Remoto** (più semplice da provare, nessuna installazione): usa l'endpoint `https://italianparliament-mcp.andy-pr.workers.dev/mcp`.

### Come plugin Claude (claude.ai, Claude Desktop, Cowork, Claude Code)

Il modo più semplice in Claude: il **plugin** mette insieme il connettore remoto (l'endpoint qui sopra) e la skill `italian-parliament-mcp`, che si aggiungono con un'azione sola. In claude.ai o in Claude Desktop apri **Plugins → Add → Add marketplace**, inserisci `ondata/italianparliament-mcp`, aggiungi il plugin **Italian Parliament** e collega il connettore dalla pagina del plugin. In Claude Code:

```
/plugin install italianparliament --marketplace ondata/italianparliament-mcp
```

Il plugin sta nella cartella [`plugin/`](plugin/). La skill al suo interno è una copia di `skills/italian-parliament-mcp/`: si modifica l'originale e si allinea con `node scripts/sync-plugin.mjs` (un test fallisce se le due copie divergono).

### Da sorgente (sviluppo)

```bash
git clone https://github.com/ondata/italianparliament-mcp
cd italianparliament-mcp
npm install
npm run build
node dist/cli.js --help
```

## Uso con un agente AI (skill)

Lo strumento **dà il meglio guidato da un agente AI**. Il repo include due Agent Skill che insegnano all'agente a orchestrarlo passo passo:

- **`italian-parliament-cli`** — uso da riga di comando (pipeline, export CSV/JSONL, scripting).
- **`italian-parliament-mcp`** — uso via server MCP (conversazione).

Le skill funzionano con diversi agenti (Claude Code, OpenCode, Codex, Copilot e altri). Installazione cross-agent in un comando con [`skills`](https://github.com/vercel-labs/skills):

```bash
npx skills add ondata/italianparliament-mcp --skill italian-parliament-cli
npx skills add ondata/italianparliament-mcp --skill italian-parliament-mcp
```

In alternativa, copia la cartella `skills/<nome>/` e registrala secondo la documentazione del tuo agente.

> **Consiglio: usa CLI e MCP in coppia con la skill.** La skill incapsula il *workflow* (scoperta → URI → dettaglio, catene tra comandi); MCP e CLI sono i due motori sotto: l'**MCP** per l'uso conversazionale, la **CLI** per pipeline/export e per le funzioni che da server sarebbero bloccate (es. `bill-text fetch`, che supera l'AWS WAF del Senato). Tenere entrambe dà all'agente sia la modalità conversazionale sia quella da terminale; gli affordance `guide` e `which` rendono inoltre la CLI scopribile anche a freddo.

## Cosa puoi fare

### Parlamentari

| Comando | Cosa fa |
|---------|---------|
| `deputies list` | Lista deputati Camera, filtrabile per legislatura, circoscrizione, genere, data e luogo di nascita (comune/provincia/regione) |
| `senators list` | Lista senatori, filtrabile per legislatura, genere, data e città di nascita |
| `search find` | Cerca un parlamentare per nome in Camera, Senato o entrambi. Ranking automatico: match esatto sul cognome e preferenza per la legislatura corrente portano in cima il risultato più pertinente |
| `deputy show` | Scheda di un deputato: nome, genere, data/luogo nascita, lista elezione, data elezione, convalida, commissioni |
| `senator show` | Scheda di un senatore: nome, genere, data/luogo nascita, regione elezione, tipo elezione, data mandato |
| `person-career show` | Carriera unificata di una persona: tutti i mandati da deputato (per legislatura) e gli incarichi di governo, con link Wikidata. Risolve doppio incarico parlamento+governo e carriera multi-legislatura |
| `people resolve` | Risolve in batch una lista di URI persona (anche misti Camera + Senato) nei rispettivi nomi, con una query per endpoint. Dà i nominativi agli URI "nudi" restituiti dai tool relazionali senza una chiamata `deputy`/`senator` per ciascuno |

### Attivita legislativa — Camera

| Comando | Cosa fa |
|---------|---------|
| `bills list` | Disegni di legge Camera, filtrabile per legislatura, natura (`--natura`: `costituzionale`, `ordinari`, `disegno`, `proposta`), iniziativa, data (`--date-from`/`--date-to`) |
| `bill show` | Scheda di un atto Camera (titolo, tipo, data, iniziativa, primo firmatario, cofirmatari) |
| `member-bills list` | DDL presentati come primo firmatario da un deputato o senatore (Camera e Senato) |
| `aic list` | Atti di indirizzo e controllo (interrogazioni, interpellanze, mozioni), filtrabile per data, tipo (`--type`, es. `immediata` per question time) e parola chiave a confini di parola (`--keyword`) |
| `votes list` | Votazioni Camera con contatori (favorevoli, contrari, astenuti), filtrabile per data, tipo fiducia (`--confidence-vote`), atto collegato (`--bill-code`, il numero dell'**atto Camera** — il DL 100/2026 è il C.3053 — varianti incluse: `2790` prende anche il 2790-bis). Per mozioni e risoluzioni espone il codice AIC (`aic_code`) e il link alla scheda (`aic_link`) |
| `vote-detail show` | Come ha votato ogni singolo deputato in una votazione, con nome e gruppo |
| `attendance show` | Presenze e assenze di un deputato nelle votazioni d'Assemblea della sua legislatura: conteggi per esito e, dentro il "non ha votato", le tre situazioni che il dato Camera tiene distinte — `in_missione`, `presidente_di_turno` e `assenze` (l'assenza vera) — più le percentuali di presenza, missione e assenza. **`non_ha_votato` non è il numero di assenze**: per un ministro o un vicepresidente d'Assemblea è quasi tutto missioni e turni di presidenza (Mulè: 18.844 voti non espressi, di cui 546 assenze reali). Il denominatore è già delimitato al mandato, quindi chi subentra a legislatura iniziata non risulta assente per il periodo in cui non sedeva |
| `bill-rapporteurs list` | Relatori di un DDL (Camera o Senato, riconosciuti dall'URL): nome, tipo (Relatore / f.f.), commissione/organo e data. Su Camera commissione, data e tipo vengono dai lavori d'Aula, pubblicati in ritardo: sugli atti in corso possono essere vuoti mentre il nome del relatore è corretto |
| `bill-committees list` | Commissioni a cui un DDL/atto è assegnato (Camera o Senato, dall'URL): nome, sede/ruolo (Referente, Consultiva, …), tipo, data di assegnazione, URI organo |
| `camera-amendments list` | Emendamenti (proposte emendative) a un atto Camera, per sede (referente/Assemblea): numero, articolo, primo firmatario, emendamenti identici, link al testo; `--count-only` per il conteggio per sede. Gli emendamenti Camera non sono nel LOD: la fonte è l'app HTML `documenti.camera.it` (per il Senato usare `amendments`) |
| `speeches list` | Interventi in aula, filtrabile per legislatura e deputato |

### Attivita legislativa — Senato

| Comando | Cosa fa |
|---------|---------|
| `bill-progress list` | Iter dei DDL: al Senato stato/date/iniziativa/natura (lista, per `--ddl-uri`, o per numero con `--number <n>` + `--branch S\|C` — senza `--legislature` usa la legislatura corrente risolta dinamicamente); con `--uri <atto Camera>` restituisce la timeline completa dell'iter alla Camera (tutti gli stati attraversati, con data). Colonne `law_number`/`law_date`/`law_url`: la legge nata dal DDL con link a Normattiva. `--count-only` per il numero di DDL del Senato che soddisfano i filtri (non sul ramo Camera: lì l'output è la timeline di un singolo atto) |
| `bill-signatories show` | Firmatari di un DDL (Camera o Senato): primo firmatario e cofirmatari, con data della firma (`signed_date`), data di ritiro (`withdrawn_date`, Senato) e gruppo parlamentare alla data della firma (`group_uri`, `group_label`). Per gli atti di iniziativa governativa (decreti-legge, DDL del Governo) i proponenti sono i ministri, con ruolo "Governo — &lt;dicastero&gt;" (Camera) o "Governo (proponente)" (Senato), senza gruppo |
| `amendments list` | Emendamenti al Senato con numero, tipo, sede, DDL collegato e link al testo. Filtrabile per legislatura e per DDL (`--ddl-uri`); se il LOD è indietro, passa da solo al bulk AKN GitHub del Senato (`source=akn`). `--with-proponents` aggiunge primo firmatario e cofirmatari (nome + URI persona) dal testo AKN, richiede `--limit<=100`; `--count-only` per il solo totale (da LOD, o dal bulk AKN se il LOD è vuoto) |
| `documents list` | Documenti parlamentari: atti del governo, atti UE, relazioni Corte dei Conti |
| `sindacato-ispettivo list` | Atti di sindacato ispettivo Senato (interrogazioni, interpellanze, mozioni), filtrabile per data |
| `senato-votes list` | Votazioni d'Assemblea del Senato con esito, contatori (favorevoli/contrari/astenuti), tipo, data, DDL collegato e relativo titolo (`ddl_title`). Filtrabile per data, DDL, parola chiave nel label o nel titolo del DDL/documento collegato (`--keyword`), voti di fiducia (`--confidence-vote`) e voti finali (`--final-vote`). `--legislature` è facoltativa: viene dedotta dalle sedute che cadono nell'intervallo di date, o dal DDL |
| `senato-vote-detail show` | Come ha votato ogni singolo senatore in una votazione (favorevole/contrario/astenuto/presente non votante/in congedo), con il gruppo di appartenenza alla data del voto — consente il voto per gruppo |
| `senato-attendance show` | Presenze e assenze di un senatore nelle votazioni d'Assemblea di una legislatura: conteggi per categoria (favorevole/contrario/astenuto/presente non votante/in congedo o missione) e, con la formula di Openpolis, le percentuali di presenza, missione e assenza. Il denominatore è il numero di votazioni cadute dentro il mandato di quel senatore, così chi subentra o cessa a metà legislatura non risulta assente per il periodo in cui non era in carica. Le percentuali sono confrontabili con quelle pubblicate da Openpolis e dai giornali entro circa un punto. `--legislature` è facoltativa: se omessa viene dedotta dalle legislature in cui quel senatore ha votato, quindi funziona anche per chi non è più in carica |
| `committee-sessions list` | Attività delle commissioni. Iter di un DDL (`--ddl-uri`, Senato) o tutte le sedute di una commissione per data (`--committee-uri`/`--committee-name` + `--chamber`, Camera+Senato); Camera mostra data + URL del bollettino, Senato data/tipo/interventi. `--count-only` per il solo conteggio delle sedute |
| `audizioni list` | **[CAMERA]** Audizioni delle commissioni: data, commissione, titolo (con nome/ruolo dell'audito), atti collegati e link al bollettino. Filtrabile per `--committee-name`, `--keyword`, data; `--legislature` è facoltativa e viene dedotta dall'intervallo di date. `--count-only` per il solo totale (in leg. 14 non si combina con le date). Leg. 19 (dato vivo) via titolo della discussione; leg. 14 (storica) via `dc:type`; le altre via titolo (best-effort, ma il dato c'è: 6.400 audizioni in leg. 18). Senato non coperto (via SPARQL non espone data né commissione delle audizioni) |

### Testo dei disegni di legge

Il testo integrale di un DDL non è nei dati aperti SPARQL (solo metadati). Questi comandi danno accesso al testo.

| Comando | Cosa fa |
|---|---|
| `bill-text links` | Link diretti al testo di un DDL (Camera o Senato), con tipo risorsa (`format`: html/pdf/urn) e se serve un browser (`auth`: none/browser). Per la Camera include le versioni del testo con data (presentato, testo della commissione), dalla leg. 16 |
| `bill-text fetch` | Scarica un testo del DDL Senato e lo converte in markdown. `www.senato.it` è dietro AWS WAF: apre un browser reale (`agent-browser`) per superarlo, scarica il PDF e lo converte con `lit`. Opzioni `--which`, `--all`, `--fascicolo`, `--out`. Richiede `agent-browser` e `lit` installati |

### Organizzazione parlamentare

| Comando | Cosa fa |
|---------|---------|
| `groups list` | Gruppi parlamentari Camera con acronimo (FDI, PD-IDP, M5S...) |
| `group-members list` | Composizione di un gruppo Camera: chi ne fa parte (con nome del deputato, colonna `deputy_name`) e da quando |
| `senato-groups list` | Gruppi parlamentari Senato con sigla e numero di componenti distinti. `--as-of YYYY-MM-DD` per legislature passate (es. `--as-of 2022-10-12` per la XVIII) |
| `senator-group-members list` | Composizione di un gruppo al Senato a una certa data (con nome del senatore, colonna `senator_name`) |
| `roles list` | Incarichi parlamentari con ruolo (presidente, vicepresidente, segretario...) |
| `sessions list` | Sedute della Camera con numero progressivo |
| `committees list` | Commissioni Camera e Senato (`--chamber`), con categoria e numero di sedute; Camera filtrata per legislatura (default 19) |
| `committee-members list` | Membri di una commissione del Senato |

### Analisi

| Comando | Cosa fa |
|---------|---------|
| `rank list` | Classifiche di attività parlamentare (`--rank-by`: aic-primo-firmatario, aic-cofirmatario, bills-primo-firmatario, bills-cofirmatario, speeches, sindacato-ispettivo, ddl-senato) |
| `group-rank list` | Classifica dei gruppi Camera per AIC o DDL (primo firmatario), con conteggio, numero membri e media per membro |
| `sparql query` | Query SPARQL libera contro l'endpoint Camera, Senato o ELI-DL (laboratorio sperimentale della Camera con l'iter dei due rami, solo XIX legislatura) (per dati non coperti dagli altri comandi) |

I comandi `bills`, `aic`, `votes`, `senato-votes` e `amendments` accettano `--count-only` per ottenere solo il numero totale (utile per confronti fra legislature senza scaricare le righe).

**Scoperta dei comandi**: `italianparliament guide` stampa il flusso tipico (scoperta → URI → dettaglio); `italianparliament which "<capacità>"` trova il comando giusto (es. `which "testo ddl"`); `<comando> --help` mostra opzioni ed esempi.

### Contesto istituzionale

| Comando | Cosa fa |
|---------|---------|
| `legislatures list` | Tutte le legislature dal 1848 a oggi |
| `governments list` | Tutti i governi italiani, dal piu recente (con data) |
| `gov-members list` | Membri del governo: ministri, sottosegretari, con ruolo e date. Cerca per nome |

## Esempi pratici

Quanti deputati hanno fatto parte della XIX legislatura (inclusi i subentrati)?

```
italianparliament deputies list --legislature 19 --limit 1000 --format csv | tail -n +2 | wc -l
```

Chi sono i membri del governo Meloni?

```
italianparliament gov-members list --legislature 19
```

Meloni ha avuto altri incarichi di governo in passato?

```
italianparliament gov-members list --name meloni
```

Quali gruppi parlamentari ci sono alla Camera e con quale acronimo?

```
italianparliament groups list --legislature 19
```

Chi fa parte di Fratelli d'Italia?

```
italianparliament group-members list --legislature 19 --group-uri http://dati.camera.it/ocd/gruppoParlamentare.rdf/gr4133
```

Come hanno votato i singoli deputati su una specifica votazione?

```
italianparliament vote-detail show --vote-uri http://dati.camera.it/ocd/votazione.rdf/vs19_047_005 --format jsonl
```

Quali votazioni ci sono state questa settimana?

```
# sostituisci le date con l'intervallo corrente
italianparliament votes list --legislature 19 --date-from 2026-04-07 --date-to 2026-04-12
```

Quali voti di fiducia ci sono stati nella XIX legislatura?

```
italianparliament votes list --legislature 19 --confidence-vote true
```

Tutte le votazioni collegate al DDL 2807:

```
italianparliament votes list --bill-code 2807 --legislature 19
```

Chi erano i relatori del DDL 2807 nelle commissioni?

```
italianparliament bill-rapporteurs list --bill-uri http://dati.camera.it/ocd/attocamera.rdf/ac19_2807
```

Quali interrogazioni sono state presentate questo mese?

```
# sostituisci la data con l'inizio del mese corrente
italianparliament aic list --legislature 19 --date-from 2026-04-01
```

Quali interrogazioni parlano di un tema (es. xylella)?

```
italianparliament aic list --legislature 19 --keyword xylella
```

Quale gruppo presenta più interrogazioni, anche rapportato ai suoi membri?

```
italianparliament group-rank list --rank-by aic --legislature 19
```

Quanti emendamenti ha avuto un DDL al Senato?

```
italianparliament amendments list --ddl-uri http://dati.senato.it/ddl/56260 --limit 1000 --format jsonl | wc -l
```

In quali sedute di commissione è passato un DDL?

```
italianparliament committee-sessions list --ddl-uri http://dati.senato.it/ddl/56260
```

Cerca una parola nel titolo delle audizioni (es. Confindustria)? (solo Camera)

```
italianparliament audizioni list --legislature 19 --keyword Confindustria
```

> La corrispondenza dice solo che la parola è nel titolo, **non** che quel soggetto sia stato audito: potrebbe essere l'oggetto dell'indagine o un ente citato nel contesto. Va sempre verificato il titolo completo.

Quali audizioni ha svolto una commissione d'inchiesta (es. femminicidio)? (solo Camera)

```
italianparliament audizioni list --legislature 19 --committee-name femminicidio
```

Quali interrogazioni al Senato questa settimana?

```
# sostituisci la data con l'inizio della settimana corrente
italianparliament sindacato-ispettivo list --legislature 19 --date-from 2026-04-07
```

Quali interrogazioni ha presentato un deputato?

```
italianparliament aic list --deputy-uri http://dati.camera.it/ocd/deputato.rdf/d308001_19
```

Quali commissioni sono attive nella XIX legislatura e quante sedute hanno fatto?

```
italianparliament committees list --legislature 19
italianparliament committees list --chamber camera --legislature 19
```

A che punto è un DDL al Senato?

```
italianparliament bill-progress list --ddl-uri http://dati.senato.it/ddl/25597
```

Chi ha firmato un DDL? Camera o Senato, il ramo è riconosciuto dall'URI:

```
italianparliament bill-signatories show --bill-uri http://dati.camera.it/ocd/attocamera.rdf/ac19_2696
italianparliament bill-signatories show --bill-uri http://dati.senato.it/ddl/25597
```

Quali sono le ultime votazioni d'Assemblea al Senato?

```
italianparliament senato-votes list --legislature 19 --limit 20
```

Chi ha votato contro in una votazione del Senato?

```
italianparliament senato-vote-detail show --vote-uri http://dati.senato.it/votazione/19-167-42 --vote-type Contrario
```

Dove trovo il testo di un DDL e di che tipo è (html/pdf)?

```
italianparliament bill-text links --uri http://dati.senato.it/ddl/59294 --format jsonl
```

Scarica il testo di un DDL del Senato in markdown (apre un browser per superare l'AWS WAF; richiede `agent-browser` e `lit`):

```
italianparliament bill-text fetch --did 59294 --out testo.md
```

Quali atti del governo sono al vaglio del Senato?

```
italianparliament documents list --legislature 19 --type "Atto del Governo"
```

Quali interventi in aula ci sono stati nella XIX legislatura?

```
italianparliament speeches list --legislature 19 --limit 20
```

Qual è la carriera completa di un parlamentare (legislature + governo)?

```
italianparliament person-career show --uri http://dati.camera.it/ocd/deputato.rdf/d301551_15
```

Cerca "schlein" in entrambe le camere:

```
italianparliament search find --name schlein
```

Risolvi una lista di URI persona (anche misti Camera + Senato) nei nomi:

```
italianparliament people resolve --uris http://dati.senato.it/senatore/32,http://dati.camera.it/ocd/deputato.rdf/d308917_19
```

Quali DDL ha presentato come primo firmatario un parlamentare?

```
italianparliament member-bills list --member-uri http://dati.senato.it/senatore/32
italianparliament member-bills list --member-uri http://dati.camera.it/ocd/deputato.rdf/d308920_19
```

### Un'inchiesta passo per passo: la riforma della Corte dei Conti

> Un secondo caso, più esteso e con glossario + lettura del testo, è in [`docs/case-study-salario-giusto.md`](docs/case-study-salario-giusto.md): la fiducia del 2026-06-24 sulla conversione del decreto "salario giusto".

A dicembre 2025 il Senato approva in via definitiva la riforma che limita i poteri di controllo dei giudici contabili (il cosiddetto "scudo erariale"). Ricostruiamo i fatti partendo solo dai dati ufficiali.

Trova il provvedimento e il suo stato (cerca per parola chiave nell'iter del Senato):

```
italianparliament bill-progress list --legislature 19 --keyword "Corte dei conti"
```

Risultato: il DDL **S.1457** (`http://dati.senato.it/ddl/59070`), "appr. definit. Legge" il **2025-12-27**, iniziativa **Dep. Foti Tommaso**.

Chi l'ha firmato? Il primo firmatario e i cofirmatari:

```
italianparliament bill-signatories show --bill-uri http://dati.senato.it/ddl/59070
```

Risultato: primo firmatario **On. Tommaso Foti** (FdI), cofirmatari De Corato e Barelli.

Chi ha relazionato il testo in Senato (relatori di commissione e d'aula)?

```
italianparliament bill-rapporteurs list --bill-uri http://dati.senato.it/ddl/59070
```

Risultato: relatori in commissione **Paolo Tosato** (Lega) e **Salvatore Sallemi** (FdI).

Com'è andata la votazione finale?

```
italianparliament senato-votes list --ddl-uri http://dati.senato.it/ddl/59070
```

Risultato: votazione `19-376-2` del **2025-12-27**, **approvato** con **93 favorevoli, 51 contrari, 5 astenuti**.

Come ha votato ogni senatore, e soprattutto come si sono divisi i gruppi? Il dettaglio include il gruppo di appartenenza alla data del voto:

```
italianparliament senato-vote-detail show --vote-uri http://dati.senato.it/votazione/19-376-2 --format jsonl
```

Da qui si verifica che **Matteo Salvini** (Lega) ha votato **Favorevole** e si ricostruisce il voto per gruppo: a favore FdI (49), Lega (25), Forza Italia (12) e Civici d'Italia (6); contrari PD (27) e M5S (21); Italia Viva astenuta (5) — la classica spaccatura maggioranza/opposizione.

## Note sui dati

I dati provengono dagli endpoint SPARQL ufficiali di Camera e Senato. Alcune limitazioni note:

- **Gli interventi di un deputato comprendono quelli da membro del governo** (da **v0.36.1**): alla Camera chi parla da presidente del Consiglio, ministro o sottosegretario è registrato sull'incarico di governo, non sulla scheda di deputato, e `speeches list --deputy-uri` finora non lo vedeva. Giorgia Meloni nella legislatura 19 risultava con **1 intervento invece di 123**, Gilberto Pichetto Fratin con 1 invece di 135. Chi ha citato un conteggio di interventi di un parlamentare con incarichi di governo deve rifarlo. La colonna `gov_member_uri` indica quali righe sono da governo. Due limiti della fonte: i membri del governo **non parlamentari** (per esempio Matteo Piantedosi o Guido Crosetto) non hanno interventi nei dati della Camera, anche se in Aula hanno parlato, quindi uno zero non significa silenzio; e gli interventi pronunciati come **presidente di turno** non sono inclusi, perché non sono collegati al deputato e sono per lo più atti di conduzione della seduta.
- **Non serve indicare la legislatura quando un altro filtro la determina** (da **v0.31.0**): cercare per date del 2020 rispondeva "nessun risultato" perché sotto sotto veniva interrogata la legislatura in corso, e quel vuoto si leggeva come assenza del dato. Ora `senato-votes` la deduce dalle sedute dell'intervallo, `audizioni` dalle date, `senato-attendance` dalle legislature in cui quel senatore ha votato: le due risoluzioni sul MES del 9 dicembre 2020, le 6.400 audizioni della legislatura 18 e le presenze di chi non siede più in Senato sono raggiungibili senza sapere in anticipo di quale legislatura si tratti. Se l'intervallo di date copre due legislature il comando si ferma e chiede quale, invece di rispondere con una sola: lo stesso numero d'atto esiste in entrambe e i risultati non sarebbero confrontabili. Fa eccezione `group-rank`, dove non c'è alcun filtro da cui dedurre e la legislatura passata va indicata.
- **Un'opzione scritta male è un errore, non un filtro ignorato** (da **v0.31.0**): prima `--committee-uri` al posto di `--committee-name` restituiva un elenco normale, senza il filtro che si credeva di aver applicato. Ora la CLI si ferma, dice quale opzione non conosce e suggerisce quella giusta.
- **Un flag booleano senza valore è un errore, non un filtro assente** (da **v0.33.0**): `votes list --legislature 19 --confidence-vote` — la cosa più naturale da scrivere — restituiva **19.428 votazioni invece di 71**, perché il flag nudo veniva letto come "opzione non passata" e il filtro non veniva mai applicato. Ora la CLI si ferma e dice cosa scrivere (`--confidence-vote true`). Vale per tutti i flag booleani.
- **I filtri per sottostringa battono sul valore, non sull'indirizzo del dato** (da **v0.33.0**): `bills --natura` e `deputies --birth-place` filtrano proprietà che nel grafo sono URI (`.../natura.rdf/disegno_legge_ordinario`, `.../luogo.rdf/genova_genova_liguria`), e il confronto cadeva sull'URI intero. Così `--natura camera` restituiva tutti i 3.107 atti della legislatura 19 e `--birth-place camera` tutti i 414 deputati con un luogo di nascita: non zero righe — che l'avviso di risultato vuoto avrebbe saputo spiegare — ma l'intero elenco, indistinguibile da "nessun filtro". Ora il confronto è ancorato al codice leggibile, quello che vedi in colonna.
- **`bills` restituisce una riga per atto** (da **v0.33.0**): gli atti con più di un primo firmatario — 15.514, tutti in legislature storiche — producevano una riga per firmatario. Su 1.000 righe c'erano 557 atti distinti: il budget di `--limit` si consumava sui duplicati, `--offset` saltava atti e `--count-only` senza filtro di legislatura gonfiava del 32% (160.454 contro 121.021). I conteggi filtrati per legislatura erano invece sempre corretti, ed è per questo che il difetto è rimasto a lungo invisibile.
- **Le interrogazioni dei senatori si cercano per argomento con `aic`, non con `sindacato-ispettivo`** (da **v0.30.0**): il dataset degli atti di indirizzo e controllo della Camera pubblica **anche** il sindacato ispettivo del Senato — 160.746 atti, con il **testo integrale** — mentre il repertorio del Senato ne espone solo tipo, numero, data e firmatari. Quindi «cosa hanno chiesto i senatori sul nucleare?» ha risposta: `aic list --chamber senato --keyword nucleare`. La colonna `chamber` dice il ramo di ogni riga. Due avvertenze: in legislatura 17 il 4,5% degli atti non dichiara il ramo e il filtro `--chamber` li esclude; per gli atti del Senato `html_url` è vuoto (nessun pattern di scheda verificabile) e il riferimento navigabile è la colonna `url`, che porta al PDF ufficiale.
- **Il numero di un atto cambia passando da una camera all'altra** (da **v0.30.0**): la delega sul nucleare è `C.2669` alla Camera e `S.1924` al Senato. Cercare il numero della Camera sul Senato non trova nulla — e prima quel vuoto sembrava dire "il Senato non ha ancora l'atto". Ora `bill-progress list --number 2669 --branch S` risale da sé al provvedimento e restituisce **tutte le sue fasi nelle due camere**, in ordine di iter, spiegando perché il numero mostrato è un altro. Vale anche per le navette a più letture (il DDL sul voto ai diciottenni torna come `C.1511 → S.1440 → C.1511-…-B → S.1440-B`). Attenzione al caso opposto: quando un DDL con quel numero al Senato esiste davvero, è spesso un atto **completamente diverso** — controlla che il titolo coincida.
- **Un elenco vuoto su un intervallo di date dice se il dato è in ritardo o assente** (da **v0.30.0**): i dati della Camera vengono pubblicati a lotti, e ogni record porta la data del proprio caricamento. Quando `aic` o `votes` non restituiscono nulla su un filtro per date, l'avviso dice fino a quando quell'area risulta caricata e distingue i due casi: la finestra chiesta **non è ancora coperta** (può essere dato non ancora pubblicato: verifica alla fonte, non concludere che non sia avvenuto nulla) oppure **è coperta** (il ritardo è escluso, la causa sta nei filtri o è un'assenza strutturale). Le aree hanno freschezze molto diverse: a fine luglio 2026 atti e interrogazioni erano aggiornati al 28 luglio, le votazioni al 24, mentre sedute e interventi d'Aula erano fermi al 18 giugno. Il Senato non espone questo segnale.
- **Elenchi troncati da `--limit`** (da **v0.29.0**): quando un elenco riempie il limite, altre righe che soddisfano i filtri possono essere rimaste fuori — e l'ordinamento è per data decrescente, quindi su un filtro per intervallo a mancare sono i **giorni più vecchi**. Prima l'elenco tagliato era indistinguibile da uno completo: `votes list --date-from 2020-02-24 --date-to 2020-02-28` restituiva 100 righe tutte del 27/2, facendo sembrare che il 25/2 (fiducia sul decreto intercettazioni) non si fosse votato. Ora compare un avviso — su `stderr` per la CLI, così `| jq` e `> file.csv` restano intatti; in coda alla risposta per l'MCP. Usa `--count-only` (dove disponibile) per il totale reale prima di concludere: su intervalli lunghi il massimo di `--limit` può coprire un solo mese (le AIC del 2025 sono 11.649).
- **Voti per alzata di mano al Senato** (`senato-votes`): l'Assemblea del Senato vota *normalmente* per alzata di mano (art. 113 c.2 del Regolamento), e quel voto non produce conteggi: non esiste come votazione nei dati, che espongono le sole votazioni con rilevazione dei voti (elettroniche, nominali con appello, segrete), come dichiarano le pagine "Votazione" di senato.it. Un provvedimento può quindi risultare approvato senza che `senato-votes` mostri nulla: non è un dato mancante, è un voto senza numeri. L'esito resta leggibile da `bill-progress` (`status` e `status_date`). Fanno eccezione i voti finali su leggi costituzionali, elettorali, di delega, di bilancio e di conversione in materia di ordine pubblico, sempre elettronici per regolamento (art. 120 c.3).
- **Scheda istituzionale** (`html_url`): i tool che restituiscono persone (`deputies`, `senators`, `search`, `group-members`, `senator-group-members`, `rank`, `vote-detail`, `senato-vote-detail`, `people`...) e atti/DDL (`bills`, `bill`, `member-bills`, `bill-signatories`, `bill-rapporteurs`, `bill-progress`...) espongono una colonna `html_url` con il link alla scheda su `camera.it`/`senato.it`, accanto all'URI SPARQL. I tool sui DDL del Senato `amendments` e `senato-votes` espongono invece `ddl_html_url`. I pattern sono verificati sulla legislatura 19; per legislature passate l'URL è best-effort.
- **Feed RSS iter** (`rss_url`): i tool sui DDL del Senato (`amendments`, `senato-votes`, `bill-progress`) espongono `rss_url`, il feed RSS con l'iter dettagliato del DDL (fasi, sedute, voto finale, esiti). Anche `bill-progress` sugli atti della Camera lo restituisce: il Senato tiene una scheda con feed per ogni atto Camera dalla presentazione, ed è il modo per ricevere ogni passaggio, dalla commissione all'Aula fino al voto finale. Ogni lettura ha il suo feed: dopo il passaggio all'altra Camera la nuova fase ha una scheda e un feed nuovi (`bill-progress --number <n> --branch S` elenca tutte le fasi con il loro `rss_url`, ma solo se al Senato non esiste un S.<n> omonimo, che sarebbe un atto diverso: controllare il titolo, altrimenti cercare con `--keyword`). `documents` espone il feed degli atti non legislativi (es. Atti del Governo: presentazione, assegnazioni, pareri). Il sito del Senato è dietro un filtro anti-bot: il feed si apre dal browser, non è detto che ogni lettore RSS riesca a scaricarlo.
- **Gruppi** (`groups`): l'acronimo viene dal campo `dcterms:alternative` dell'endpoint (es. `AVS`, `PD-IDP`); per i rari casi senza quel campo si ricava dalla label.
- **Documenti Camera**: l'endpoint Camera non espone documenti parlamentari via SPARQL. Il tool `documents` usa i dati del Senato.
- **Emendamenti Camera** (`camera-amendments`): a differenza del Senato (`amendments`, da SPARQL), gli emendamenti della Camera non sono nel LOD. Questo tool li ricava dall'app HTML `documenti.camera.it/apps/emendamenti` tramite scraping: la fonte è HTML, quindi il tool dipende dalla struttura delle pagine (test-sentinella fissano i conteggi noti per intercettare cambi di markup). L'esito del voto sul singolo emendamento non è incluso (vive nella vista per-seduta della fonte).
- **Voti di fiducia al Senato** (`senato-votes`): nei dati il legame col DDL (`osr:oggetto`) **manca** per le fiducie — il numero è scritto solo nel testo della `label` (es. "Disegno di legge n.1933. Votazione questione di fiducia."). Da **v0.8.0** i tool colmano il vuoto: la colonna `bill_number` riporta il numero e `ddl_uri` viene **risolto in fallback** dal numero (via `osr:fase`). Da **v0.17.0** un secondo fallback **intra-seduta** copre anche i refusi della fonte (es. "DDL n. 1994" per S.1944): se un voto senza DDL condivide la data con altri voti che hanno `ddl_uri` noto, lo eredita. Da **v0.26.0** `senato-votes list --ddl-uri <uri>` include anche le fiducie collegate per numero, pure quando cadono su una seduta diversa dal voto fortemente collegato (es. pregiudiziale e fiducia in due giorni distinti). Attenzione alle votazioni "finali" trovate per data: possono appartenere a un atto diverso (testo unificato) — verificare `bill_number`/`ddl_uri`. Analogo alla Camera per i voti senza `rif_attoCamera` (colonne `bill_number`/`bill_uri`).
- **Titolo del provvedimento collegato** (`ddl_title`, da v0.26.0): `senato-votes` risolve anche il titolo (`osr:titoloBreve`, fallback `osr:titolo`) del DDL o documento collegato — utile quando il `label` del voto è generico o non nomina il tema (es. un ordine del giorno su una risoluzione di commissione che non cita la regione, ma il documento collegato sì). Vuoto se `ddl_uri` è multiplo (testo unificato, ambiguo). `--keyword` cerca anche in `osr:titoloBreve`, non solo `osr:titolo`.

## Riferimento

Questo progetto e un porting in TypeScript ispirato a [italyParlR](https://github.com/paride92/italyParlR), un pacchetto R per interrogare i dati aperti del Parlamento italiano via SPARQL. Le query SPARQL di quel pacchetto hanno fornito un punto di partenza; molte altre sono state sviluppate autonomamente per coprire nuove risorse e casi d'uso.

[openparlamento](https://parlamento19.openpolis.it/) di Openpolis è stato e resterà sempre un riferimento e una fonte di ispirazione per le esigenze giornalistiche e le funzionalità da coprire.

## Licenza

MIT
