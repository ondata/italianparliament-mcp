# Tool Reference — italianparliament-mcp

39 tool. Colonne trasversali nell'output:
- **`html_url`**: link alla scheda istituzionale su `camera.it`/`senato.it`, accanto all'URI SPARQL. Presente sui tool che restituiscono persone (`deputies`, `senators`, `search`, `group-members`, `senator-group-members`, `rank`, `vote-detail`, `senato-vote-detail`, `people`...) e atti/DDL (`bills`, `bill`, `member-bills`, `bill-signatories`, `bill-rapporteurs`, `amendments`, `senato-votes`, `bill-progress`...).
- **`rss_url`**: feed RSS con l'iter dettagliato del DDL (fasi, sedute, voto finale). Presente sui tool DDL del Senato (`amendments`, `senato-votes`, `bill-progress`). Anche `bill-progress` sugli atti della Camera (feed della scheda che il Senato tiene per ogni atto Camera: ogni passaggio fino al voto finale, commissione→Aula compreso; ogni lettura ha il suo feed, la fase successiva ne ha uno nuovo) e `documents` (feed degli atti non legislativi, es. Atti del Governo). Per notifiche push su un provvedimento: iscriversi a `rss_url`.

## Parlamentari

### `search`
Cerca un parlamentare per nome in Camera, Senato o entrambi.
- `query` (required): nome o cognome
- `chamber`: `camera` | `senato` | `both` (default: `both`)
- `legislature`: numero legislatura (default: 19)

### `deputies`
Lista deputati Camera.
- `legislature`: numero legislatura (default: 19)
- `region`: circoscrizione/regione di elezione (case-insensitive)
- `gender`: `male` | `female`
- `bornFrom` / `bornTo`: intervallo data di nascita (YYYY-MM-DD)
- `birthPlace`: luogo di nascita — comune/provincia/regione/stato (la gerarchia è nell'URI del luogo Camera). In output `birth_place` è lo slug `comune_provincia_regione`.
- `limit`: max risultati (default: 100)
- `format`: `csv` | `jsonl`

### `senators`
Lista senatori.
- `legislature`: numero legislatura (default: 19)
- `activeOnly`: solo in carica
- `gender`: `male` | `female`
- `bornFrom` / `bornTo`: intervallo data di nascita (YYYY-MM-DD)
- `birthPlace`: **solo città** di nascita (il Senato non espone provincia/regione)

### `deputy`
Scheda di un deputato.
- `uri` (required): URI del deputato (da `search` o `deputies`)

### `senator`
Scheda di un senatore.
- `uri` (required): URI del senatore

### `person-career`
Carriera unificata di una persona: mandati da deputato (per legislatura) + appartenenza ai gruppi (con date) + incarichi di governo + link Wikidata. Risolve doppio incarico parlamento+governo e carriera multi-legislatura.
- `uri` (required): URI deputato o persona (Camera)
- Output ordinato: persona, mandati, gruppi (cronologici), governo.
- Camera+governo affidabile; Camera↔Senato non nei dati (solo via nome + data nascita).

### `people`
Risolve in batch una lista di URI persona (anche misti Camera + Senato) nei rispettivi nomi, con una query per endpoint. Dà i nominativi agli URI "nudi" restituiti dai tool relazionali, evitando una chiamata `deputy`/`senator` per ciascuno.
- `uris` (required): array di URI persona (Camera `deputato.rdf/...` o Senato `senatore/...`), max 500. La camera è rilevata dall'URI.
- Output: `uri`, `first_name`, `last_name`, `label`, `chamber`, `html_url`. Gli URI non risolti restano in output con label vuota.
- **`label` e `last_name` possono divergere sul ramo Camera**, ed è voluto: `label` porta il nome d'uso ("Maria Elisabetta Alberti Casellati"), `first_name`/`last_name` restano i campi anagrafici della fonte ("Alberti"). Da citare in un articolo si usa `label`.

## Attività legislativa — Camera

### `bills`
Disegni di legge Camera.
- `legislature`: numero legislatura
- `natura`: natura dell'atto, l'unico asse che distingue davvero i progetti di legge. Vocabolario chiuso di 4 codici (`proposta_legge_ordinaria`, `disegno_legge_ordinario`, `proposta_legge_costituzionale`, `disegno_legge_costituzionale`), esposti anche nella colonna `natura`; match per sottostringa. **Trappola di genere**: `ordinario` (m.) prende solo i disegni (329 in leg. 19), `ordinaria` (f.) solo le proposte (2.676) — per entrambi serve la radice `ordinari` (3.005). `costituzionale` è invariante e li prende entrambi (102).
- `type`: **non discrimina**, `dc:type` vale "Progetto di Legge" su tutti i 3.107 atti della leg. 19 (unico altro valore nel grafo: "Relazione", 5.996, nessuno in leg. 19). `type: "costituzionale"` dà zero righe, non perché non esistano leggi costituzionali: usare `natura`.
- `limit`: max risultati

**I decreti-legge non hanno una natura propria**: la conversione del DL 100/2026 (C.3053) è classificata `disegno_legge_ordinario` come un DDL qualunque. Si contano solo dal titolo, e il modo giusto è `keyword: "Conversione in legge"` + `initiative: "Governo"` → **134 in leg. 19**. `keyword: "decreto-legge"` da solo dà 218, ma **78 sono proposte parlamentari che citano un DL nel titolo**, non conversioni. Unico appiglio strutturale: lo stato d'iter `Decreto-legge decaduto`, che marca però solo i decreti **non** convertiti (32 in tutto il grafo).

`countOnly` conta gli **atti**, non le righe, e l'elenco restituisce una riga per atto: sul grafo intero sono 121.021. (Fino alla 0.32.5 il totale non filtrato per legislatura era gonfio del 32% e l'elenco duplicava gli atti con più di un primo firmatario; i conteggi filtrati per legislatura erano corretti. Corretto in issue #99.)

### `bill`
Scheda di un atto Camera.
- `uri` (required): URI dell'atto

### `aic`
Atti di indirizzo e controllo (interrogazioni, interpellanze, mozioni). Il testo è in `description`. **Copre entrambe le camere**: il dataset della Camera pubblica anche il sindacato ispettivo del Senato (~160.000 atti, URI a suffisso `_S`), quindi è qui — e non in `sindacato-ispettivo` — che si cercano per ARGOMENTO le interrogazioni dei senatori.
- `legislature`: numero legislatura
- `deputyUri`: filtra per deputato
- `keyword`: cerca nel testo (label/titolo/description) a confini di parola, es. un tema ("CETA" non matcha "Acetamiprid"). Il match sul testo raggiunge anche gli atti del Senato, il cui label contiene solo tipo, cognome, gruppo e data.
- `type`: filtra per tipo (match parziale su `dc:type`, fallback sul label — "immediata" trova le interrogazioni a risposta immediata/question time anche quando `dc:type` le etichetta genericamente "orale")
- `chamber`: `camera` | `senato`. Senza il filtro si vedono entrambi i rami. La colonna `chamber` dice il ramo di ogni riga. In leg. 17 il 4,5% degli atti non dichiara il ramo e il filtro li esclude (non è deducibile).
- `dateFrom`/`dateTo`: intervallo data. Combacia sia sulla presentazione sia sulla modifica: per i question time (a risposta immediata) la modifica è la data di **trattazione in Aula**, quindi filtra per quel giorno per ricostruirli (es. `type: "immediata"`, `dateFrom`/`dateTo` = giorno d'Aula).
- `limit`: max risultati
- Per gli atti del Senato `html_url` è vuoto (nessun pattern di scheda verificato): il riferimento navigabile è `url`, che porta al PDF ufficiale dell'atto.

### `votes`
Votazioni Camera.
- `legislature`: numero legislatura
- `limit`: max risultati
- Colonna `bill_number`: numero atto citato nella descrizione (es. `2920-A`). `bill_uri`: URI dell'atto Camera, popolato anche quando manca `rif_attoCamera` risolvendo il numero via `dc:identifier`.
- Per mozioni e risoluzioni ("MOZ 1-586", "RIS 6-263"), colonne `aic_code` (es. `1/00586`) e `aic_link` (URL alla scheda AIC).
- `billCode`: i voti di un atto, dal **numero dell'atto Camera** — non quello del decreto-legge (il DL 100/2026 è il C.3053) né della legge. Prende sia il riferimento strutturale (quindi anche gli emendamenti, che nel testo non citano il numero) sia le citazioni in descrizione (`(DDL 2420)`, `PDL 1018`, `Votazione Fiducia A.C. 3053`, ODG `9/2420/42`); il numero base copre le varianti (`2790` → 2790-bis). Zero righe = quasi sempre numero sbagliato: parti dall'atto trovato con `bills`.

### `vote-detail`
Come ha votato ogni deputato in una votazione.
- `voteUri` (required): URI della votazione
- `groupAcronym`: filtra per sigla gruppo (es. FDI)
- `voteType`: Favorevole | Contrario | Astenuto | Non ha votato

### `speeches`
Interventi in aula, Camera **e** Senato (`chamber`).
- `chamber`: `camera` (default) o `senato`
- `legislature`: numero legislatura (nota: dati Camera disponibili da leg. 17)
- `deputyUri`: filtra per parlamentare
- `dateFrom` / `dateTo` (YYYY-MM-DD): filtra per **data della seduta** dell'intervento. Camera: la data non è sull'intervento (`ods:modified` è il timestamp del record) ma sulla `ocd:discussione` che lo raggruppa — il tool la ricava per te. Per la Camera il filtro data richiede `legislature` (àncora l'indice; senza è molto più lento).
- Colonna `date` (YYYY-MM-DD) in output per entrambe le camere.
- Camera, **membri del governo**: con un `deputyUri` il tool include anche gli interventi pronunciati come presidente del Consiglio, ministro o sottosegretario nella legislatura di quell'URI; la colonna `gov_member_uri` è valorizzata su quelle righe. Meloni XIX: 123 interventi, di cui 122 da presidente del Consiglio.
- Camera, **membri del governo non parlamentari** (es. Piantedosi, Crosetto): i loro interventi **non sono nel LOD Camera**, anche se hanno parlato in Aula. Non esiste un `deputyUri` da passare e il tool non può restituirli: **non** dire che non sono intervenuti, dì che il dato manca alla fonte e rimanda al resoconto stenografico su camera.it.

### `attendance`
Presenze e assenze di un deputato nelle votazioni d'Assemblea della sua legislatura. L'URI del deputato è già specifico di una legislatura (`.../deputato.rdf/d<ID>_<LEG>`), quindi il conteggio è già delimitato al suo mandato senza filtro separato: chi subentra a legislatura iniziata non risulta assente per il periodo in cui non sedeva.
- `uri` oppure `id`+`legislature`
- Colonne, nell'ordine dell'output: `deputy_uri`, `deputy_name`, `html_url`, `favorevole`, `contrario`, `astensione`, `non_ha_votato`, `in_missione`, `presidente_di_turno`, `assenze`, `ha_votato` (scrutinio segreto), `altro`, `totale`, `presenze`, `presenze_pct`, `missioni_pct`, `assenze_pct`
- **`non_ha_votato` NON è il numero di assenze**: è la somma di tre situazioni diverse, esposte come colonne a sé — `in_missione` (assente per incarico, non è un'assenza), `presidente_di_turno` (in Aula, presiede e quindi non vota) e `assenze` (l'assenza vera). La colonna da citare per l'assenteismo è `assenze`. Mulè, vicepresidente della Camera in leg. 19: `non_ha_votato` 18.844, di cui 12.869 missioni, 5.429 turni di presidenza e **546 assenze reali (2,81%)**. Le tre sottocolonne ricompongono `non_ha_votato`; una descrizione non prevista dalla fonte finisce in `altro` e non fra le assenze, quindi uno scarto nella ricomposizione segnala un cambio di schema a monte, non un assente in più.
- `presenze` somma voti espressi, scrutini segreti e turni di presidenza; le missioni restano categoria a sé, come fa Openpolis. Percentuali confrontabili con Openpolis e con i tabulati dei giornali **entro circa un punto**, non identiche. Contare `presidente_di_turno` fra le presenze è una scelta nostra (chi presiede è in Aula): la colonna resta separata per chi volesse calcolare diversamente.

## Attività legislativa — Senato

### `bill-progress`
Iter di un disegno di legge, Camera o Senato (stesse colonne in entrambi i casi).
- **Senato** (senza `uri`): lista DDL con stato corrente dell'iter, filtrabile.
  - `legislature`: numero legislatura
  - `ddlUri`: singolo DDL Senato
  - `keyword`: cerca nel titolo del DDL
  - `number`: numero dell'atto (es. `1809` → S.1809), da abbinare a `branch`. Se ometti `legislature`, usa la legislatura corrente (risolta dinamicamente). **Il numero non si conserva tra i rami**: lo stesso numero esiste spesso in entrambi come atti DIVERSI (C.1809 e S.1809), e l'atto Camera trasmesso al Senato riceve un numero nuovo (C.2669 → S.1924). Se `branch: S` non trova un `S.<numero>`, il tool risale da sé alla fase `C.<numero>` e restituisce **tutte le fasi dello stesso DDL** nei due rami (legate da `osr:idDdl`), in ordine di iter, spiegando nell'avviso perché il numero mostrato è un altro: è così che si passa da un atto Camera alla sua lettura al Senato e si ricostruisce una navetta a più letture.
  - `branch`: ramo per `number`. `S` (default): repertorio Senato, **stato corrente** del DDL (una riga). `C`: risolve l'atto Camera `ac<leg>_<n>` e ne restituisce la **timeline completa** degli stati (una riga per stato, con date). L'asimmetria riflette la fonte: la Camera pubblica lo storico degli stati, il Senato solo lo stato corrente (la sua timeline vive nel feed RSS).
  - `dateFrom`/`dateTo`: intervallo data presentazione
  - `countOnly`: solo il numero di DDL che soddisfano i filtri (colonna `count`) — 5.164 in leg. 19, dove l'elenco richiederebbe sei pagine da 1000. Vale solo qui: con `uri`/`branch: C` (timeline di un atto) e con `number` (poche fasi di un DDL, dove uno `0` non significherebbe "atto inesistente") il tool lo rifiuta con un errore.
  - `uri`/`ddlUri` di un dominio diverso da `dati.camera.it`/`dati.senato.it`: errore. Il routing è per host, e un URI estraneo veniva scartato in silenzio restituendo l'elenco intero del repertorio come se fosse la risposta.
- **Camera** — timeline completa di tutti gli stati attraversati, in ordine cronologico: con `uri` = atto Camera `attocamera.rdf/...`, oppure con `number` + `branch: C`.
- **Legge nata dal DDL**: colonne `law_number`, `law_date`, `law_url` (link al testo vigente su Normattiva), su entrambi i rami. Al Senato su ogni riga; alla Camera solo sulla riga dell'ultimo stato quando è `Approvato definitivamente…`. Vuote = non (ancora) legge, salvo una `NOTA` che dica che la verifica sul repertorio Senato non è riuscita. Sulle leggi costituzionali il LOD può portare una seconda coppia con data `2100-01-01`: allora `law_number`/`law_date` elencano i valori con `;` e `law_url` resta vuoto, perché la coppia giusta non si deduce dal dato. Il link usa il tipo giusto (`legge` / `legge.costituzionale`) da `nature`: un URN col tipo sbagliato apre un altro atto.
- **Navetta lato Camera: la lettura finale sta su un atto variante.** Un testo che torna modificato dall'altro ramo riceve un atto **separato** con suffisso (`C.703` → `C.703-B`, poi `-C`, `-D`…). La timeline di `C.703` si ferma a `Approvato, segue Navette` il 28/02/2024, mentre l'approvazione definitiva (Legge 177/2025) è del 13/11/2025 su `C.703-B`. Il tool sonda da sé le letture successive e, quando esistono, lo dichiara nell'avviso con l'URI da rilanciare: **finché quell'avviso c'è, l'ultimo stato mostrato non è lo stato finale.** L'URI con suffisso è accettato anche da `bill-rapporteurs`, `bill-signatories`, `bill-text` e `camera-amendments`. Non confondere i suffissi: `-B`/`-C`/`-D` sono letture successive, `-A` è il **testo della commissione**.

### `bill-signatories`
Firmatari di un DDL, **Camera o Senato** (il ramo è riconosciuto dall'URI): primo firmatario e cofirmatari con nome, link al profilo, **data della firma** (`signed_date`), **data di ritiro** (`withdrawn_date`) e **gruppo parlamentare alla data della firma** (`group_uri`, `group_label`). Per gli atti di iniziativa governativa, il ruolo è "Governo (proponente)" e il gruppo è vuoto.
- Senato: `signed_date` è `osr:dataAggiuntaFirma` per le firme aggiunte dopo il deposito (un terzo delle firme in leg. 19), altrimenti la data di presentazione del DDL; `withdrawn_date` da `osr:dataRitiroFirma` (rara: 13 casi in leg. 19). Il nome del gruppo è la denominazione in vigore a quella data.
- Camera: il LOD non data le singole firme: `signed_date` è la data di presentazione dell'atto per tutti, `withdrawn_date` sempre vuota. La label è il nome del gruppo **al tempo** della firma (es. «PER L'ITALIA» per un gruppo oggi chiamato DES-CD), diversa da quella di `group-members`, che dà il nome attuale.
- Gruppo vuoto anche per le firme apposte **prima della costituzione dei gruppi**: in leg. 19 le adesioni partono dal 2022-10-18, ma i DDL si depositano dal 2022-10-13 (es. `ddl/55267`: firmatari del deposito senza gruppo, firma aggiunta il 30/11 con gruppo). Non è un errore, il tool non indovina.
- `group_uri`/`group_label` con due valori separati da `;` = cambio di gruppo il giorno stesso della firma. Una `NOTA` segnala quando la query sulle adesioni non è riuscita: lì il vuoto non significa «senza gruppo».
- `billUri` (required): URI del DDL (Camera `attocamera.rdf/...` o Senato `ddl/...`)

### `bill-rapporteurs`
Relatori di un DDL, **Camera o Senato** (il ramo è riconosciuto dall'URI). Nome, tipo (Relatore / f.f.), commissione/organo e data. Su Camera i relatori arrivano da due sorgenti unite: il triple diretto sull'atto e i lavori d'Aula. Solo i secondi portano `committee`, `date` e `rapporteur_type`, e sono pubblicati con settimane di ritardo: sugli atti in corso quelle colonne possono essere vuote mentre il nome del relatore è corretto e aggiornato. **Colonne vuote non significano relatore incerto.**
- `billUri` (required): URI del DDL (Camera `attocamera.rdf/...` o Senato `ddl/...`)

### `bill-committees`
Commissioni a cui un DDL/atto è assegnato, **Camera o Senato** (il ramo è riconosciuto dall'URI). Nome commissione, `role` (sede/ruolo: Referente, Consultiva, Redigente, Deliberante), tipo, data di assegnazione e URI dell'organo.
- `billUri` (required): URI del DDL/atto (Camera `attocamera.rdf/...` o Senato `ddl/...`)

### `amendments`
Emendamenti Senato con DDL collegato. Ogni riga espone `akn_xml_url` (testo AKN raw dal bulk GitHub del Senato, senza WAF). Se il LOD è indietro, con `ddlUri` il tool passa da solo al bulk AKN (`source=akn`).
- `legislature`: numero legislatura
- `ddlUri`: filtra gli emendamenti a un DDL specifico
- `withProponents`: aggiunge primo firmatario e cofirmatari (nome + URI persona, colonne `first_proponent`/`first_proponent_uri`/`proponents`/`proponents_uri`) dal testo AKN (il proponente NON è nel LOD; un fetch per emendamento, più lento: richiede `limit<=100`, errore esplicito oltre). Popola anche la colonna `date` (data di presentazione) quando il LOD non ce l'ha.
- `countOnly`: solo il conteggio totale (colonne `source,count`), senza scaricare le righe — per "quanti emendamenti ha ricevuto il DDL X". Fonti alternative, mai sommate: LOD se ha risultati, altrimenti con `ddlUri` il totale arriva dal bulk AKN (`source=akn`).

`type` (E/G/Q, dal LOD) e `sede` (commissione/assemblea, da entrambe le fonti) sono colonne distinte: `type` non è deducibile in modo affidabile dal solo bulk AKN e resta vuota nelle righe `source=akn`.

### `camera-amendments`
Emendamenti (proposte emendative) a un atto **Camera**, per sede (referente/Assemblea). Fonte: app HTML `documenti.camera.it` (gli emendamenti Camera non sono nel LOD), via scraping. Output per emendamento: `sede`, `article`, `number`, `first_signatory`, `person_id`, `identical`, `text_url`.
- `billUri` (required): URI atto Camera (es. `http://dati.camera.it/ocd/attocamera.rdf/ac19_2696`)
- `countOnly`: solo il conteggio per sede

### `sindacato-ispettivo`
Atti di sindacato ispettivo Senato (interrogazioni, interpellanze).
- `legislature`: numero legislatura (integer, es. 19)
- `senatorUri`: filtra per senatore

### `documents`
Documenti parlamentari Senato.
- `legislature`: numero legislatura

### `senato-votes`
Votazioni d'Assemblea del Senato: esito, contatori, tipo, data seduta, DDL collegato e relativo titolo.
- `legislature`: facoltativo (da **v0.31.0**). Se omesso viene dedotto dalle sedute che cadono nell'intervallo di date, o dal DDL; senza alcun vincolo si usa la legislatura in corso. Se l'intervallo copre due legislature il tool si ferma e chiede quale: lo stesso numero di DDL esiste in entrambe.
- `ddlUri`: filtra le votazioni collegate a un DDL; da v0.26.0 include anche le fiducie collegate per numero, pure quando cadono su una seduta diversa dal voto fortemente collegato.
- `dateFrom`/`dateTo`: intervallo data seduta (YYYY-MM-DD)
- `keyword`: cerca nel label del voto **e** (da v0.20.0) nel titolo del DDL/documento collegato (`osr:oggetto`/`osr:relativoA`/`osr:titolo` **e**, da v0.26.0, `osr:titoloBreve`), in OR — un tema che sta solo nel titolo del provvedimento (es. `bilancio`) viene trovato anche quando il label del voto è generico (`Votazione finale`). Limite: se il voto non ha DDL collegato (alcune fiducie/mozioni) il tema resta irraggiungibile per keyword.
- `confidenceVote` (true/false): voti di fiducia (label-based, esclude le mozioni di sfiducia); `finalVote` (true/false): `Votazione finale`. Il tipo semantico vive nel `rdfs:label`, non in `osr:tipoVotazione`.
- Colonna `bill_number`: numero DDL citato nel label (es. `562-B`). `ddl_uri`: URI del DDL/documento, popolato anche per le fiducie (prive di `osr:oggetto`) risolvendo il numero via `osr:fase`. `ddl_title` (da v0.26.0): titolo del DDL/documento collegato (`osr:titoloBreve`, fallback `osr:titolo`) — utile quando il label del voto è generico (es. un ODG su una risoluzione di commissione che non nomina il tema). Vuoto se `ddl_uri` è multiplo (testo unificato, ambiguo).

### `senato-vote-detail`
Voto del singolo senatore in una votazione, con il gruppo di appartenenza alla data del voto (colonna `group_label`) — consente il voto per gruppo.
- `voteUri` (required): URI della votazione (da `senato-votes`)
- `voteType`: filtro (Favorevole/Contrario/Astenuto/Presente non votante/In congedo/missione)

### `senato-attendance`
Presenze e assenze di un senatore nelle votazioni d'Assemblea di una legislatura.
- `senatorUri` (required): URI del senatore
- `legislature`: facoltativo (da **v0.31.0**). L'URI del senatore non contiene la legislatura, ma se il parametro è omesso viene dedotta dalle legislature in cui quel senatore ha voti registrati: per chi non siede più in Senato si ottiene il suo mandato invece di un vuoto che si legge come "non ha votato".
- Colonne: `favorevole`, `contrario`, `astenuto`, `presente_non_votante`, `in_congedo_missione`, `totale`, `presenze`, `assenze`, `votazioni_periodo`, `presenze_pct`, `missioni_pct`, `assenze_pct`
- Formula di Openpolis: `presenze` = voti espressi + presente non votante; le missioni sono categoria a sé e non contano come assenza; l'assenza semplice **non è nel dato Senato** ed è ricavata come `votazioni_periodo − totale`.
- `votazioni_periodo` è il denominatore: le votazioni della legislatura cadute dentro il mandato di quel senatore. Per questo chi subentra o cessa a metà legislatura non risulta assente per il periodo in cui non era in carica (Gaudiano, in carica dall'8/1/2025: denominatore 1.731 invece di 8.102, presenze 96% invece del 20% che darebbe il totale di legislatura).
- Le percentuali sono confrontabili con Openpolis e con i tabulati dei giornali **entro circa un punto** (scarti misurati 0,1-1,2 pp: Openpolis scarta alcune votazioni dal denominatore e fotografa i dati in un altro momento). Non presentarle come identiche.
- Percentuali vuote = il periodo di mandato non spiega tutti i voti registrati, o il mandato non è nel grafo: usare i soli conteggi.

### `committee-sessions`
Attività delle commissioni. Due modalità: (1) iter di un DDL (`ddlUri`, Senato): sedute in cui il provvedimento è stato trattato; (2) segui una commissione (`committeeUri` o `committeeName` + `chamber`): tutte le sedute, filtrabili per data.
- Output: data, commissione, tipo seduta, n. interventi (Camera: URL bollettino).
- `countOnly`: restituisce solo il numero di sedute (una riga per ramo, `chamber,count`) invece dell'elenco. Usarlo per "quante audizioni/sedute ha svolto la commissione X" — evita di scaricare tutte le righe.

### `audizioni` (solo Camera)
Audizioni delle commissioni della Camera: data, commissione, titolo (con nome/ruolo dell'audito nel testo), atti collegati, link al bollettino.
- `legislature`: facoltativo (da **v0.31.0**), dedotto dall'intervallo di date; senza date si usa quella in corso. 19 = dato vivo, via titolo della discussione; 14 = storica, via `dc:type`; le altre via titolo (best-effort — il dato c'è: 6.400 audizioni in leg. 18, 5.154 in leg. 17). Se l'intervallo copre più legislature il tool si ferma e chiede quale.
- `committeeName`: nome/parte commissione (es. "femminicidio").
- `keyword`: parola nel titolo dell'audizione (es. "Confindustria", "prefetto") — **ricerca testuale**. NB: una corrispondenza NON significa che quel soggetto sia stato audito (può essere l'oggetto dell'indagine o un ente citato); verificare il titolo completo.
- `dateFrom`/`dateTo`, `limit`, `offset`.
- `countOnly`: solo il totale (colonna `count`) con gli stessi filtri — 3.420 in leg. 19, quattro pagine da 1000 se lo si conta a mano. Conta le righe dell'elenco, non i dibattiti (un dibattito con due titoli vale due righe in entrambi). In leg. 14 con un filtro di date è rifiutato: lì la data sta nel suffisso dell'URI e il filtro gira dopo la query, quindi il conteggio SPARQL sarebbe sovrastimato.
- Output: `date, committee, title, bill_codes, bill_uris, bulletin_url, discussion_uri, dibattito_uri`.
- **Senato non coperto**: `osr:Procedura` `tipo="Audizioni"` esiste ma senza data né commissione (link interventi rotto).
- **Limiti**: audito = stringa nel titolo (non entità); filtro testuale (non tutti i titoli citano il DDL su cui verte l'audizione); nessun link video/YouTube nel LOD.

### `bill-text` (Camera + Senato)
Link diretti al testo di un DDL, con tipo risorsa (`format`: html/pdf/urn) e se serve un browser (`auth`: none/browser). Il testo integrale NON è nei dati SPARQL.
- `uri` (required): URI dell'atto (`http://dati.senato.it/ddl/<N>` o atto Camera)
- Senato (`auth=browser`): `www.senato.it` è dietro AWS WAF → un fetch diretto torna HTTP 202. Per scaricare e convertire in markdown usare la CLI locale `italianparliament bill-text fetch --did <N>` (apre un browser reale, supera il WAF, converte il PDF con `lit`). Opzioni: `--which "<etichetta>"`, `--all`, `--fascicolo`.
- Camera (`auth=none`): pagina fetchabile direttamente.
- Senato, riga `kind=urn-approvato`: URN NIR del testo approvato dal ramo (identificatore, non un documento). Per numero, data e link Normattiva della legge usare `bill-progress`.
- Camera, righe `kind=versione`: una per ogni versione del testo (presentato, testo della commissione `_A`, ...) con `date` (ISO), in ordine cronologico. Pagina HTML senza WAF: relazione sotto l'ancora `#RL`, articolato sotto `#PD`, dalla leg. 18 anche `#art.N` per articolo. Presenti dalla leg. 16; le leg. 14-15 non le hanno nel LOD. La lettura successiva della navetta (`-B`) sta sull'URI dell'atto variante, non sull'originale.
- `bill-text fetch` è solo CLI/locale (richiede `agent-browser` e `lit`), non è un tool MCP.

## Organizzazione parlamentare

### `groups`
Gruppi parlamentari Camera con sigla e URI.
- `legislature`: numero legislatura

### `group-members`
Composizione di un gruppo Camera, con il nome del deputato (colonna `deputy_name`) accanto all'URI.
- `groupUri`: URI del gruppo (opzionale; senza → tutti i gruppi)
- `legislature`: numero legislatura

### `senato-groups`
Gruppi parlamentari Senato con sigla e numero di componenti distinti (`members`). Parallelo di `groups` per il Senato.
- `legislature`: numero legislatura (es. 19)
- `asOf`: data di riferimento YYYY-MM-DD (default: oggi). Per legislature passate usare l'ultima data della legislatura (es. `2022-10-12` per la XVIII).
- Output: `uri`, `title`, `acronym`, `members`, `html_url`

### `senator-group-members`
Composizione di un gruppo Senato (lista nominativa, con il nome del senatore nella colonna `senator_name`).
- `groupUri`: URI del gruppo (da `senato-groups`)
- `legislature`: numero legislatura
- `asOf`: data di riferimento (default: oggi)

### `roles`
Incarichi parlamentari Camera.
- `legislature`: numero legislatura

### `sessions`
Sedute Camera.
- `legislature`: numero legislatura

### `committees`
Commissioni Senato.
- `legislature`: numero legislatura

## Contesto istituzionale

### `legislatures`
Tutte le legislature dal 1848 a oggi.

### `governments`
Tutti i governi italiani.

### `gov-members`
Membri del governo.
- `legislature`: numero legislatura
- `name`: filtra per nome

## Analisi

### `group-rank`
Classifica i gruppi Camera per AIC o DDL (via gruppo del primo firmatario), con conteggio, membri e media per membro.
- `rankBy` (required): `aic` | `bills`
- `legislature`: default 19
- `order`: desc | asc
- Colonna `count_per_member`: utile per confrontare gruppi di dimensioni diverse.
- `members` è il numero di iscritti **attuali** al gruppo (iscrizioni senza data di fine), indipendente da `rankBy`. Su un gruppo sciolto prima della fine della legislatura può risultare vuoto (nessuna iscrizione resta "aperta"): non è un errore, il dato non è calcolabile.

Nota: i tool lista `bills`/`aic`/`votes`/`senato-votes`/`amendments`/`camera-amendments`/`committee-sessions`/`speeches`/`sindacato-ispettivo`/`audizioni`/`bill-progress` accettano `countOnly` (solo il totale, colonna count).

### `rank`
Ranking parlamentari per attività.
- `rankBy` (required): `aic-primo-firmatario` | `aic-cofirmatario` | `bills-primo-firmatario` | `bills-cofirmatario` | `speeches` | `sindacato-ispettivo` | `ddl-senato`
- `legislature`: numero legislatura
- `limit`: max risultati

### `sparql`
Query SPARQL libera sugli endpoint Camera o Senato.
- `query` (required): query SPARQL. **Solo SELECT**: deve iniziare con `SELECT` dopo l'eventuale prologo `BASE`/`PREFIX` e non può contenere keyword di scrittura (`INSERT`, `DELETE`, `LOAD`, `CLEAR`, `DROP`, `CREATE`, `COPY`, `MOVE`). `CONSTRUCT`, `ASK` e `DESCRIBE` sono rifiutate.
- `endpoint` (required): `camera` | `senato`
