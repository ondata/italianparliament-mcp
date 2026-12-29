---
name: italian-parliament-cli
description: Query Italian Parliament open data (Camera dei Deputati, Senato della Repubblica) from the command line with the italianparliament CLI. Use for shell pipelines, CSV/JSONL exports and scripted analysis on Italian MPs and senators, bills (ddl, proposte di legge, decreti legge), their iter, votes, speeches, parliamentary groups, committees, government members, Atti del Governo and oversight acts (interrogazioni). Also use to follow a bill or an Atto del Governo step by step; the commands return the Senato iter RSS feed (rss_url). Prefer the CLI over web search for Italian parliamentary data.
compatibility: Requires the @aborruso/italianparliament-mcp npm package installed globally (provides the `italianparliament` command)
metadata:
  author: aborruso
  version: "1.5"
---

# Italian Parliament CLI Skill

Use the `italianparliament` CLI to query Camera dei Deputati and Senato della Repubblica open data from the shell.

## Installation

```bash
npm install -g @aborruso/italianparliament-mcp
# provides the `italianparliament` command
```

## Discovery (orchestration)

```bash
italianparliament guide                  # typical workflow (discover → URI → detail)
italianparliament which "testo ddl"      # capability → command (exit 0 match, 2 no-match); add --json for ranked output
italianparliament <command> --help       # options + examples
```

## General syntax

```
italianparliament <resource> <action> [--option value ...]
```

Default output: **CSV** (for spreadsheets, `duckdb`, `mlr`). Add `--format jsonl` for `jq`/streaming.

## Default legislature

Current legislature is **19**. Most commands default to 19 when `--legislature` is omitted.

## Command reference

See [full command reference](references/commands.md).

## Common patterns

**Count deputies in a legislature**
```bash
italianparliament deputies list --legislature 19 --format csv | wc -l
```

**Export all bills as CSV**
```bash
italianparliament bills list --legislature 19 --format csv > bills-19.csv
```

**Find an MP by name**
```bash
italianparliament search find --name meloni
```

**Top 20 MPs by interrogations (AIC)**
```bash
italianparliament rank list --rank-by aic-primo-firmatario --legislature 19 --limit 20
```

**Who voted against in a vote**
```bash
italianparliament vote-detail show --vote-uri <vote-uri> --format jsonl | \
  jq 'select(.vote=="Contrario")'
```

**Dissidenti, e altri obiettivi giornalistici derivabili senza tool dedicato**
Vedi [obiettivi giornalistici](references/obiettivi-giornalistici.md): ricette pronte (es. i "ribelli" che votano contro la linea di gruppo) combinando i tool esistenti.

**A person's full career (legislatures + government)**
```bash
italianparliament person-career show --uri http://dati.camera.it/ocd/deputato.rdf/d302103_19
```

**Government members filtered by name**
```bash
italianparliament gov-members list --name draghi
```

**Group ranking by AIC, also per member**
```bash
italianparliament group-rank list --rank-by aic --legislature 19   # colonna count_per_member già calcolata
```
Nota: `members` in `group-rank` è il numero di iscritti **attuali** al gruppo (iscrizioni senza data di fine), stesso valore qualunque sia `--rank-by`. Non è il totale storico di chi è mai passato dal gruppo in quella legislatura (che include anche chi l'ha lasciato) — per quello serve `group-members` senza filtrare su `end_date`. Su un gruppo sciolto prima della fine della legislatura può risultare vuoto: nessuna sua iscrizione è rimasta "aperta", quindi il dato non è calcolabile e non viene forzato a zero.

**Iter completo di una legge (Camera → Senato → pubblicazione)**
Non generare la timeline a memoria: costruiscila dai tool, passo per passo. `bill-progress` è la spina dorsale.
```bash
# 1. individua l'atto Camera
italianparliament bills list --keyword "salario giusto" --legislature 19        # → URI atto, es. ac19_2911
# 2. iter Camera con le date reali di ogni fase (assegnazione, esame, approvazione/trasmissione, legge)
italianparliament bill-progress list --uri http://dati.camera.it/ocd/attocamera.rdf/ac19_2911
# 3. aggancia il DDL Senato per NUMERO, mai per keyword (evita di pescare un DDL omonimo diverso)
italianparliament bill-progress list --number 1933 --branch S --legislature 19  # → ddl_uri, es. dati.senato.it/ddl/60201
# 4. voti Senato sul DDL corretto (+ caveat fiducia più sotto)
italianparliament senato-votes list --ddl-uri http://dati.senato.it/ddl/60201
# 5. contenuto: il testo NON è nei metadati; se non lo scarichi, non descrivere il contenuto
italianparliament bill-text links --uri http://dati.camera.it/ocd/attocamera.rdf/ac19_2911
italianparliament bill-text fetch --did 60201 --out testo.md
```
Voti Camera di un provvedimento: **parti da `votes list --bill-code <numero atto>`**, non da `--keyword` né dalle date. Prende il voto finale, la **fiducia**, gli ordini del giorno e i voti sugli emendamenti che il grafo collega all'atto — cose che la ricerca per parola chiave manca sistematicamente, perché la descrizione di una votazione spesso è solo un codice (`EM 1.1077`).

Tre cose da sapere:

- **È il numero dell'atto Camera**, non quello del decreto-legge né della legge: il DL 100/2026 è il C.3053, e `--bill-code 100` dà (correttamente) zero righe. Risali prima all'atto con `bills list --keyword …`. Il numero base include le varianti: `2790` copre anche il 2790-bis.
- **Un vuoto non significa "non si è votato"**: la CLI lo spiega su stderr. Quasi sempre è il numero sbagliato.
- **Un risultato pieno non è per forza completo.** Restano fuori i voti a codice secco (`EM 1.1077`, `SUBEM 0.1.1077.4`) delle sedute in cui la fonte non ha popolato il riferimento all'atto: capita a **sedute intere**, e capita sui provvedimenti più contesi. Caso reale: la prima lettura della legge elettorale (C.2822), dove `--bill-code 2822` dà 28 votazioni ma le 12 della seduta del 14/7/2026 — compreso l'emendamento preferenze passato 188-187 — non ci sono. Quando l'atto ha avuto un esame in Aula lungo, incrocia sempre con `votes list --date-from … --date-to …` sulle date che leggi in `bill-progress`: lì la colonna `bill_number` è comunque valorizzata, perché l'atto viene ereditato dalla seduta monotematica. Poi il dettaglio con `vote-detail`, mai il conteggio dedotto.

**Seguire un provvedimento (notifiche a ogni passaggio)**
Domande tipo: «come seguo questo ddl?», «avvisami quando passa in Aula o al Senato», «c'è un feed per l'Atto del Governo n. 476?». La risposta è il feed RSS dell'iter sul sito del Senato, nella colonna `rss_url`.
```bash
# atto Camera: feed della scheda che il Senato tiene per ogni atto Camera dalla presentazione
italianparliament bill-progress list --number 2715 --branch C --legislature 19 --format jsonl | jq -r '.rss_url' | sort -u
# tutte le letture dello stesso testo, ognuna col suo feed (C.2715 → 59741, S.2116 → 60650).
# Controlla il titolo: se esiste un S.<numero> omonimo torna quello, che è un atto diverso (C.1511 ≠ S.1511, leg. 18):
# allora cerca la fase per titolo con --keyword
italianparliament bill-progress list --number 2715 --branch S --legislature 19 --format jsonl | jq -r '[.phase, .status, .rss_url] | @tsv'
# DDL Senato
italianparliament bill-progress list --legislature 19 --keyword "orfani" --format jsonl | jq -r '[.phase, .title, .rss_url] | @tsv'
# Atto del Governo (e altri atti non legislativi)
italianparliament documents list --legislature 19 --type 'Atto del Governo' --limit 1000 --format jsonl | jq -r 'select(.number=="476") | .rss_url'
```
Il feed di un atto Camera copre i passaggi alla Camera (commissione → Aula, voto finale), spesso prima del dato aperto. **Ogni lettura ha il suo feed**: quando l'atto passa all'altra Camera il feed della fase si ferma e la lettura successiva ha una scheda e un feed nuovi, da aggiungere (il secondo comando li elenca, se il numero non ha un omonimo al Senato: controlla sempre che il titolo sia lo stesso). L'utente si iscrive con un lettore RSS o un bot Telegram di feed (`/add <rss_url>`).

Limiti: `rss_url` vuoto non significa «nessun feed» (lookup non riuscito o atto appena presentato: rimanda alla scheda Senato, pulsante «Segui l'iter»); gli atti presentati da uno o due giorni non hanno ancora il feed; `www.senato.it` è dietro un filtro anti-bot, quindi `curl` sul feed torna vuoto e non è verificato che ogni lettore o bot riesca a scaricarlo; le voci hanno la data dell'evento, non l'ora di pubblicazione. La Camera non ha un feed per singolo atto.

**Il feed come fonte più fresca e più dettagliata.** Oltre a servire per le notifiche, il feed si può leggere per rispondere, con un browser (`curl` torna vuoto per il filtro anti-bot; per esempio `agent-browser`), quando:
- la timeline del tool sembra ferma: su C.2715 il feed aveva il voto finale del 1/12 mentre `bill-progress` lato Camera era fermo al 19/10. Se l'ultimo stato è vecchio rispetto a una notizia, controlla il feed prima di dire che il passaggio non è avvenuto;
- servono le **assegnazioni di un Atto del Governo**: il feed distingue la commissione che vota il parere («sede consultiva») da quelle che danno solo osservazioni, mentre `documents` può dire ancora «da assegnare» (AG 476);
- servono dettagli di seduta che i tool non espongono: esito dei pareri delle commissioni consultive (es. parere sulla copertura finanziaria, art. 81 Cost.), esito della sede referente («concluso l'esame, proposto testo modificato»), fasi della discussione in Aula (discussione generale, articoli, voto finale con «effettuato coordinamento»), audizioni informali sul provvedimento.

Cita il feed come fonte e la data della voce (è la data dell'evento, non di pubblicazione). Non dedurre da un'assenza nel feed: gli atti presentati da uno o due giorni non hanno ancora il feed, e alcune voci hanno campi sporchi (es. un cofirmatario «On. Maurizio null»).

## Ricerca testuale (`--keyword`)

`--keyword` (su `bills`, `aic`, `committee-sessions`, ecc.) è un **match letterale** sul **titolo formale** dell'atto, non una ricerca semantica: cerca la stringa così com'è nel testo ufficiale. Il lessico giornalistico spesso **non coincide** con quello normativo, quindi un risultato vuoto è quasi sempre un mismatch di parole, **non** un dato assente.

Regole d'oro:

- **Usa il termine normativo, non quello giornalistico.** Es. `elezione` (non `elettorale`), `disabilità`/`portatori di handicap`, `sostegno` (non `fuorisede`/`fuori sede`). In dubbio, prova entrambi.
- **Conversioni di decreto-legge: cerca col numero del decreto.** Il titolo formale inizia sempre con «Conversione in legge del decreto-legge <data>, n. <numero>…», quindi il numero (es. `--keyword "127"`, meglio con un intervallo di date attorno alla presentazione) è un aggancio più affidabile di qualunque sinonimo tematico: il nome giornalistico del provvedimento ("riforma della Maturità", "DL Semplificazioni") nel titolo spesso non compare.
- **Prova più sinonimi e radici di parola** prima di concludere. Preferisci la **radice** breve che copre più forme: `elett` → elettorale/elettori, `elez` → elezione/elezioni (occhio: `elezioni` al plurale non matcha un titolo con `elezione` al singolare — la radice sì); `ambient` → ambiente/ambientale. Se il tool matcha a confini di parola (es. `aic --keyword`), usa più keyword separate.
- **Vuoto ≠ assente.** Se non trovi nulla, riformula con un sinonimo o una radice prima di dire all'utente che il dato non c'è. Solo dopo 2-3 varianti fallite l'assenza è credibile.
- **Per dati di una commissione, prima risolvi il nome ufficiale.** `--committee-name` (su `audizioni`, `committee-sessions`) è un match letterale sul label ufficiale dell'organo, e il nome giornalistico spesso non coincide: la "commissione Covid" nel LOD è «…SARS-CoV-2», la stringa "covid" non compare mai. L'elenco è piccolo (~85 organi per la Camera in leg. 19), quindi la ricetta è: `committees list --chamber camera --legislature 19 --format csv | grep -i <radice>` (es. `sars`, `cov`, `inchiesta`), poi passa il nome esatto o l'URI a `audizioni`/`committee-sessions`/`committee-members`.
- **Sindacato ispettivo (Senato): non ricercabile per argomento con `sindacato-ispettivo`, ma ricercabile con `aic`.** `sindacato-ispettivo --keyword` non filtra sull'oggetto perché il LOD Senato non espone l'oggetto/testo dell'atto (solo tipo, numero, data, firmatari): su quel tool non promettere ricerche tematiche. La via c'è però ed è `aic`, perché il dataset della Camera pubblica **anche** ~160.000 atti di sindacato ispettivo del Senato *con il testo integrale*: `aic list --chamber senato --keyword <tema>` risponde a «cosa hanno chiesto i senatori su X». Non dire più "non si può cercare per argomento al Senato". Limite: un'assenza in `aic` non prova che l'atto Senato non esista (i due insiemi non coincidono perfettamente).
- **Sul Senato la keyword corta conviene due volte.** Oltre a matchare più forme, evita di sbattere contro il limite di dimensione delle richieste (vedi Tips): sui tool Senato la keyword entra tre volte nella query, quindi una frase lunga la fa crescere in fretta.

## Grounding (non inventare)

Quando ricostruisci iter, voti o schede, il rischio è la **confabulazione su scheletro reale**: partire da un dato giusto e riempire i buchi con valori plausibili ma falsi (voti, date, firmatari, contenuti). Regole:

- **Riporta solo ciò che un comando ha restituito.** Se un voto, un firmatario, una data o un contenuto non è nell'output, scrivi "non disponibile" — non completare con numeri o nomi verosimili.
- **Aggancia gli atti per identificatore, ma non trasportare il numero da un ramo all'altro.** Il numero **non si conserva** nel passaggio Camera→Senato (`C.2669` → `S.1924`). Usa `bill-progress --number <n> --branch S`: se al Senato non esiste quel numero, il comando risale da sé alla fase `C.<n>` e restituisce **tutte le fasi del DDL nei due rami** (nota su stderr). Non concludere mai "il Senato non ha ancora l'atto" da quel vuoto. E se un `S.<n>` esiste, verifica il titolo: può essere un atto completamente diverso (`S.1511` ≠ fase Senato di `C.1511`).
- **Se `bill-progress` lato Camera avvisa che la timeline viene da ELI-DL**, l'endpoint SPARQL della Camera non risponde: le date sono buone, ma mancano forse gli ultimi giorni. Prima di dire a che punto è la legge, controlla come indica l'avviso: scheda ufficiale (`html_url`) e, se c'è, la lettura al Senato con il **suo** numero. Il numero Camera cercato al Senato può dare un'altra legge.
- **Una navetta finisce su un altro atto: non chiamare "stato attuale" l'ultimo stato di quello di partenza.** Se un testo torna modificato dall'altro ramo, alla Camera la lettura successiva è un atto **variante** con suffisso (`C.703` → `C.703-B`). La timeline di `C.703` si chiude con `Approvato, segue Navette` nel febbraio 2024, mentre la legge è stata approvata definitivamente nel novembre 2025 su `C.703-B`. `bill-progress` sul ramo Camera sonda le varianti e le annuncia con un `NOTA:` su stderr: **finché quella nota compare, l'iter non è concluso** — rilancia con l'URI indicato prima di scrivere che un provvedimento è fermo. Non confondere `-B`/`-C`/`-D` (letture successive) con `-A` (testo della commissione).
- **Un vuoto con filtro di date ti dice se è latenza o no: leggilo su stderr.** Sui comandi Camera (`aic`, `votes`), quando il risultato è vuoto e c'era un intervallo di date, la CLI dice fino a quando quell'area di dati è stata caricata. Due esiti opposti: "la finestra non è ancora coperta da un caricamento" → può essere dato non ancora pubblicato, verifica alla fonte e **non** dire che non è avvenuto nulla; "la finestra è coperta" → il ritardo è escluso, la causa sta nei filtri o è un'assenza strutturale. Le aree hanno freschezze diverse (fine luglio 2026: atti e interrogazioni al 28/07, votazioni al 24/07, sedute e interventi d'Aula fermi al 18/06), quindi lo stesso giorno può essere coperto per un comando e non per un altro. Il Senato non espone questo segnale.
- **Distingui "Dato" (da tool) da "Sintesi/interpretazione" (tua).** Le deduzioni (es. data di entrata in vigore calcolata, sigle di gruppo espanse) vanno dichiarate come tali.
- **Cita per riga**: l'URL della votazione/atto/scheda accanto al dato, non un'unica fonte cumulativa in fondo.
- **Sedute di un atto: un vuoto e una riga falsa non si somigliano.** Nel LOD Senato esiste la risorsa `intervento/null`, in cui la fonte fa collassare tutti gli interventi privi di id: è collegata a 36.853 sedute, quindi il percorso atto→intervento→seduta la attraversa e generava **righe false** (18.945 sedute per uno schema di decreto del 2026, incluse sedute del 1996). Ora `committee-sessions --ddl-uri` la esclude, e quando resta a mani vuote distingue due casi opposti nel messaggio: "non ancora esaminato" oppure "esaminato, ma la seduta non è deducibile dal grafo perché l'unico intervento collegato è privo di identità" — nel secondo caso **non** dire che l'esame non c'è stato, e passa al bollettino delle Giunte e Commissioni o segui la commissione per date con `--committee-uri`.
- **Atti del Governo: la commissione assegnataria non è nel LOD.** Sui documenti `Atto del Governo sottoposto a parere parlamentare` ci sono numero, tipo, stato, data e PDF (`url`), ma nessuna assegnazione all'organo: «quale commissione lo sta esaminando» va letto dal bollettino o dalla scheda su senato.it, non dedotto.
- **Senato: "non trovo il voto" spesso significa "quel voto non ha numeri".** L'Aula del Senato vota *normalmente* per alzata di mano (art. 113 c.2 del Regolamento) e quel voto non produce conteggi, quindi non esiste come votazione nel dato: `senato-votes` elenca le sole votazioni **elettroniche**, come dichiara senato.it. Se un provvedimento risulta approvato ma `senato-votes` è vuoto, **cambia domanda**: «con quali numeri è passato?» non ha risposta, «quando e con quale esito?» ce l'ha piena via `bill-progress list --ddl-uri <U>` (campi `status` e `status_date`). Non dedurre un conteggio, e non presentarlo come dato mancante o censurato. Eccezione: i voti finali su leggi costituzionali, elettorali, di delega, di bilancio e di conversione in materia di ordine pubblico sono **sempre** elettronici (art. 120 c.3) — lì un'assenza è davvero anomala. Seconda spiegazione non-buco, da escludere prima di parlare di dato mancante: la **votazione finale può essere preclusa**. Se l'Aula approva un emendamento interamente sostitutivo, il voto finale non si tiene, quindi nel LOD non c'è alcuna "Votazione finale" (DDL costituzionale S.1440, seduta del 9/9/2020: ci sono pregiudiziale, sospensiva ed emendamento del relatore approvato 125-0-84 — e quel voto **è** l'approvazione, come la stampa riportò). La preclusione non è modellata nel LOD: sta scritta nel feed RSS dell'iter (colonna `rss_url`).

## Tips

- Pipe CSV into `duckdb -c "SELECT ... FROM read_csv_auto('/dev/stdin')"` for SQL analysis
- Use `--limit` to cap results during exploration
- **Un'opzione con nome sbagliato è un errore, non un filtro ignorato.** La CLI rifiuta i flag non dichiarati e suggerisce il nome vicino (`--committee-uri` → "forse intendevi --committee-name?"), quindi un output che arriva è un output con i filtri davvero applicati. Le grafie `--date-from` e `--dateFrom` sono equivalenti.
- **Un elenco che riempie `--limit` è tagliato, e il taglio ha una direzione.** Gli elenchi sono ordinati per data decrescente: se filtri per intervallo e il risultato satura il limite, a mancare sono i **giorni più vecchi** dell'intervallo, non righe sparse. La CLI lo dice su **stderr** (`AVVISO: risultato troncato…`) — leggilo, non redirigerlo via. Regola: quando l'avviso compare, **non concludere mai** che in quei giorni non sia successo nulla; chiedi il totale reale con `--count-only` e poi decidi se alzare `--limit` (max 1000), paginare con `--offset` o restringere le date. Su intervalli lunghi 1000 righe possono coprire un solo mese: es. `aic list --legislature 19 --date-from 2025-01-01 --date-to 2025-12-31` sono 11.649 righe reali.
- URIs from `list` commands can be passed to `show` commands
- **Senato confidence votes have empty `ddl_uri` at the source**, but `senato-votes list --ddl-uri <uri>` **now returns the *fiducia* anyway** (it resolves the DDL's seduta dates and re-links the confidence vote of that day). Still check `ddl_uri` on any "final" vote found by date: it may belong to a different act (unified text). `--ddl-uri` **derives the legislature from the DDL**, so a historical DDL (e.g. leg.18 `http://dati.senato.it/ddl/52988`) works without passing `--legislature`.
- **Non passare `--legislature` quando un altro input la determina.** Tre tool la deducono da soli e sbagliarla è il modo tipico di ottenere un vuoto che sembra assenza di dato: `audizioni` dalla data (marzo 2020 → leg. 18), `senato-attendance` dalle legislature in cui quel senatore ha voti (un senatore non più in carica dà il suo ultimo mandato invece di "nessun voto"), `senato-votes` dalle sedute dell'intervallo. `group-rank` no: lì non c'è nulla da cui dedurre, quindi per una legislatura passata va indicata.
- **`senato-votes`: non passare `--legislature` quando cerchi per data.** La legislatura viene dedotta dalle sedute che cadono nell'intervallo, quindi `senato-votes list --date-from 2020-12-09 --date-to 2020-12-09` trova da solo i voti della leg. 18. Passarne una sbagliata è invece il modo tipico di ottenere un vuoto che sembra assenza di dato. Se l'intervallo copre due legislature (es. autunno 2022) il comando si ferma e chiede quale: le due non sono confrontabili per numero d'atto.
- **Senato — quando c'è il voto individuale**: `senato-vote-detail` dà il sì/no del singolo senatore solo per i voti di **merito** (`type` = `elettronica`, `nominale con appello`, `controprova`). Per `segreta` (voto segreto) e `verifica numero legale` (conteggio del quorum) restituisce solo le presenze (`Presente non votante`, `In congedo/missione`), **mai** una scelta espressa (né `Favorevole`, né `Contrario`, né `Astenuto`): la scelta non è nel dato. Non dedurre il voto individuale su queste due modalità.
- **Question time Camera per sede**: le interrogazioni a risposta immediata hanno la sede nel label in modo regolare, e `aic --type` matcha anche sul label. Quindi la sede è già filtrabile senza campo dedicato: `aic list --type "immediata in assemblea"` = question time in Aula, `aic list --type "immediata in commissione"` = in commissione (combinabile con `--keyword <tema>`).
- **Senato: due errori diversi si presentano allo stesso modo.** L'endpoint del Senato accetta richieste fino a **2047 byte** di URL e rifiuta le più lunghe, ma risponde `403` sia in quel caso sia quando le richieste sono troppo ravvicinate — e la pagina di errore è identica. Regola pratica:
  - **"Query troppo lunga per l'endpoint del Senato"** (errore della CLI, prima di uscire in rete): accorcia la keyword — una radice breve basta, il match è per sottostringa — oppure restringi l'intervallo di date. Ritentare identico non serve a nulla.
  - **`403` restituito dall'endpoint**: sono troppe richieste ravvicinate. Aspetta qualche minuto, non ritentare a raffica. La CLI già distanzia di 2 secondi le proprie chiamate al Senato: il blocco arriva quando si sommano più comandi o test in sequenza.
  - Nota: il limite riguarda **solo il Senato**. La Camera accetta richieste molto più grandi.
