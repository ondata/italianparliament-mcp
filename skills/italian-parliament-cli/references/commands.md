# Command Reference — italianparliament CLI

## Syntax

```
italianparliament <resource> <action> [options]
```

Common options available on most commands:
- `--legislature <n>`: numero legislatura (default: 19)
- `--limit <n>`: max risultati
- `--format csv|jsonl`: formato output (default: csv)

---

## Note utili

Comandi di scoperta (`guide`, `which`, `--help`) documentati nel SKILL.

- `bills`/`aic`/`votes`/`senato-votes`/`amendments`/`camera-amendments`/`committee-sessions`/`speeches`/`sindacato-ispettivo`/`audizioni`/`bill-progress` accettano `--count-only` (solo il totale).
- Su un valore enum errato (`--vote-type`, `--rank-by`, ...) l'errore elenca i valori validi.
- **`html_url`**: i tool su persone e atti/DDL espongono una colonna `html_url` con il link alla scheda istituzionale su `camera.it`/`senato.it`, accanto all'URI SPARQL.
- **`rss_url`**: i tool sui DDL del Senato (`amendments`, `senato-votes`, `bill-progress`) espongono `rss_url`, il feed RSS con l'iter dettagliato (fasi, sedute, voto finale). Anche `bill-progress` sugli atti della Camera (feed della scheda che il Senato tiene per ogni atto Camera: ogni passaggio fino al voto finale, commissione→Aula compreso; ogni lettura ha il suo feed, la fase successiva ne ha uno nuovo) e `documents` (feed degli atti non legislativi, es. Atti del Governo). Per notifiche push su un provvedimento: iscriversi a `rss_url`.

---

## Parlamentari

### `deputies list`
Lista deputati Camera. Filtri: `--region`, `--gender male|female`, `--born-from`/`--born-to` (YYYY-MM-DD), `--birth-place` (comune/provincia/regione/stato — la gerarchia è nell'URI del luogo). `birth_place` in output è lo slug `comune_provincia_regione` (es. `messina_messina_sicilia`).
```bash
italianparliament deputies list --legislature 19 --limit 100 --format csv
italianparliament deputies list --legislature 19 --gender female --birth-place sicilia
italianparliament deputies list --legislature 19 --born-from 1990-01-01
```

### `senators list`
Lista senatori. Filtri: `--active-only`, `--gender male|female`, `--born-from`/`--born-to` (YYYY-MM-DD), `--birth-place` (**solo città** — il Senato non espone provincia/regione di nascita).
```bash
italianparliament senators list --legislature 19
italianparliament senators list --legislature 19 --gender female --born-from 1980-01-01
```

### `search find`
Cerca un parlamentare per nome.
```bash
italianparliament search find --name "mario rossi" --chamber both
```
Options: `--chamber camera|senato|both`

### `deputy show`
Scheda di un deputato.
```bash
italianparliament deputy show --uri <uri>
```

### `senator show`
Scheda di un senatore.
```bash
italianparliament senator show --uri <uri>
```

### `person-career show`
Carriera unificata: mandati per legislatura + appartenenza ai gruppi (cronologica, con date) + incarichi di governo + link Wikidata.
```bash
italianparliament person-career show --uri http://dati.camera.it/ocd/deputato.rdf/d301551_15
```

### `people resolve`
Risolve in batch una lista di URI persona (anche misti Camera + Senato) nei nomi, con una query per endpoint. Utile per dare i nominativi agli URI "nudi" dei tool relazionali senza una chiamata `deputy`/`senator` per ciascuno. Output: `uri`, `first_name`, `last_name`, `label`, `chamber`, `html_url`.

Sul ramo Camera `label` e `last_name` possono divergere, ed è voluto: `label` porta il nome d'uso ("Maria Elisabetta Alberti Casellati"), `first_name`/`last_name` restano i campi anagrafici della fonte ("Alberti"). Per citare una persona si usa `label`; lo stesso vale per `search find`.
```bash
italianparliament people resolve --uris http://dati.senato.it/senatore/32,http://dati.camera.it/ocd/deputato.rdf/d308917_19
italianparliament people resolve --uris http://dati.senato.it/senatore/32 --format jsonl
```

---

## Attività legislativa — Camera

### `bills list`
`--natura` filtra sulla natura dell'atto, l'unico asse che distingue davvero i progetti di legge: vocabolario chiuso di 4 codici — `proposta_legge_ordinaria`, `disegno_legge_ordinario`, `proposta_legge_costituzionale`, `disegno_legge_costituzionale` — esposti anche nella colonna `natura`. Il match è per sottostringa case-insensitive sul codice.

**Trappola di genere**: `ordinario` (m.) prende solo i *disegni* (329 in leg. 19), `ordinaria` (f.) solo le *proposte* (2.676). Per entrambi serve la radice `ordinari` (3.005). Stesso schema per `costituzionale`, che invece è invariante e li prende entrambi (102).

`--type` **non** serve a questo: `dc:type` vale "Progetto di Legge" su tutti e 3.107 gli atti della leg. 19, quindi `--type costituzionale` dà zero righe — non perché non esistano leggi costituzionali. (L'unico altro valore nel grafo è "Relazione", 5.996 atti, nessuno in leg. 19.)

**I decreti-legge non hanno una natura propria**: la conversione del DL 100/2026 (C.3053) è classificata `disegno_legge_ordinario` come un DDL qualunque. Si contano solo dal titolo, e il modo giusto è `--keyword "Conversione in legge" --initiative Governo` → **134 in leg. 19**. Attenzione a `--keyword decreto-legge` da solo: dà 218, ma **78 sono proposte parlamentari che si limitano a citare un DL nel titolo** ("Modifiche all'articolo 24 del decreto-legge…"), non conversioni. L'unico appiglio strutturale è lo stato d'iter `Decreto-legge decaduto`, che però marca solo i decreti **non** convertiti (32 in tutto il grafo).

```bash
italianparliament bills list --legislature 19 --format csv
italianparliament bills list --legislature 19 --natura costituzionale
italianparliament bills list --legislature 19 --natura ordinari --count-only
# le conversioni di decreto-legge (NON --keyword decreto-legge da solo: gonfia di falsi positivi)
italianparliament bills list --legislature 19 --keyword "Conversione in legge" --initiative Governo
```

`--count-only` conta gli **atti**, non le righe, e l'elenco restituisce una riga per atto: sul grafo intero sono 121.021. (Fino alla 0.32.5 il totale non filtrato per legislatura era gonfio del 32% e l'elenco duplicava gli atti con più di un primo firmatario — 1.000 righe contenevano 557 atti; i conteggi filtrati per legislatura erano invece corretti. Corretto in issue #99.)

### `bill show`
Solo atti **Camera** (`dati.camera.it`): un URI Senato produce un errore instradante verso `bill-progress --ddl-uri` / `bill-signatories --bill-uri` / `bill-text --uri`.
```bash
italianparliament bill show --uri <uri>
```

### `aic list`
Atti di indirizzo e controllo, **di entrambe le camere**. `--keyword` cerca nel testo (label/titolo/description, a confini di parola: "CETA" non matcha "Acetamiprid"). `--type` filtra per tipo (match parziale su `dc:type`, con fallback sul label — per la leg. 19 "a risposta immediata"/question time non è distinto da "a risposta orale" nel `dc:type`, la differenza è solo testuale). `--date-from/--date-to` combacia sia sulla presentazione sia sulla modifica: per i question time la modifica è la **data di trattazione in Aula**, quindi filtra per quel giorno per ricostruirli.
```bash
italianparliament aic list --legislature 19 --limit 200 --format csv
italianparliament aic list --legislature 19 --keyword xylella
italianparliament aic list --legislature 19 --type immediata --limit 20
# question time di un giorno d'Aula preciso (es. 9 luglio 2025):
italianparliament aic list --legislature 19 --type immediata --date-from 2025-07-09 --date-to 2025-07-09
italianparliament aic list --deputy-uri <uri>
# interrogazioni dei SENATORI su un tema (il dataset Camera le contiene, col testo):
italianparliament aic list --legislature 19 --chamber senato --keyword nucleare
```

> **Il dataset AIC della Camera contiene anche il sindacato ispettivo del Senato**: 160.746 atti con URI a suffisso `_S` e `ocd:ramo` = "Senato della Repubblica", col **testo integrale** in `description`. È quindi qui, e non in `sindacato-ispettivo`, che si cerca **per argomento** un'interrogazione di un senatore — cosa che il LOD del Senato non permette. La colonna `chamber` dice il ramo di ogni riga, `--chamber camera|senato` filtra. Due avvertenze: in leg. 17 il 4,5% degli atti non dichiara il ramo e il filtro li esclude (non è deducibile); per gli atti `_S` `html_url` è vuoto perché nessun pattern di scheda è verificabile — il riferimento navigabile è la colonna `url`, che porta al PDF ufficiale dell'atto.

### `votes list`
```bash
italianparliament votes list --legislature 19 --format csv
```
Colonne `bill_number` (numero atto dalla descrizione, es. `2920-A`) e `bill_uri` (URI atto, popolato anche senza `rif_attoCamera` risolvendo il numero via `dc:identifier`).

`--bill-code <n>` seleziona i voti di un atto: il **numero dell'atto Camera**, non quello del decreto-legge (il DL 100/2026 è il C.3053) né della legge. Prende sia i voti col riferimento strutturale all'atto — compresi gli emendamenti, che nel testo non citano il numero — sia le citazioni in descrizione (`(DDL 2420)`, `PDL 1018`, `Votazione Fiducia A.C. 3053`, ordini del giorno `9/2420/42`); il numero base copre anche le varianti (`2790` → 2790-bis). Zero righe qui vuol dire quasi sempre numero sbagliato (spesso il numero del decreto): risali all'atto con `bills list --keyword …`.

### `vote-detail show`
Come ha votato ogni deputato.
```bash
italianparliament vote-detail show --vote-uri <vote-uri> --format csv
```

### `speeches list`
Interventi in aula, Camera e Senato (`--chamber`; dati Camera da leg. 17). Colonna `date` (YYYY-MM-DD) in output.
```bash
italianparliament speeches list --legislature 19
italianparliament speeches list --legislature 19 --date-from 2026-06-17 --date-to 2026-06-17
italianparliament speeches list --chamber senato --legislature 19 --date-from 2025-03-01 --date-to 2025-03-31
```
`--date-from`/`--date-to` filtrano per la **data della seduta**. Camera: la data non è sull'intervento (`ods:modified` è il timestamp del record) ma sulla `ocd:discussione` che lo raggruppa — il tool la ricava. Per la Camera il filtro data richiede `--legislature` (àncora l'indice; senza è molto più lento).

Camera, **membri del governo**: con `--deputy-uri` il comando include anche gli interventi pronunciati come presidente del Consiglio, ministro o sottosegretario nella legislatura di quell'URI (colonna `gov_member_uri` valorizzata). Meloni XIX: 123, di cui 122 da presidente del Consiglio. I membri del governo **non parlamentari** (es. Piantedosi, Crosetto) non hanno interventi nel LOD Camera: uno zero non significa che non abbiano parlato, il dato manca alla fonte.

### `attendance show`
Presenze e assenze di un deputato nelle votazioni d'Assemblea della sua legislatura, con le percentuali di presenza, missione e assenza. Il denominatore è già delimitato al mandato: chi subentra a legislatura iniziata non risulta assente per il periodo in cui non sedeva.
```bash
italianparliament attendance show --id 302103 --legislature 19
italianparliament attendance show --uri http://dati.camera.it/ocd/deputato.rdf/d306921_17
```
**`non_ha_votato` non è il numero di assenze.** È la somma di tre situazioni che il dato Camera tiene distinte e che il tool espone come colonne a sé: `in_missione` (assente per incarico, non conta come assenza), `presidente_di_turno` (in Aula, presiede e quindi non vota) e `assenze` (l'assenza vera, la colonna da citare per l'assenteismo). Mulè, vicepresidente della Camera in leg. 19, ha `non_ha_votato` 18.844 — che letto da solo sembra un assenteismo del 97% — ma sono 12.869 missioni, 5.429 turni di presidenza e **546 assenze reali, il 2,81%**. Le percentuali sono confrontabili con Openpolis e con i tabulati dei giornali entro circa un punto, non identiche.

---

## Attività legislativa — Senato

### `bill-progress list`
Iter di un disegno di legge. **Senato** (`--branch S`, default): lista DDL con **stato corrente**, filtrabile per legislatura, `--keyword`, `--number <n>` (es. `--number 1809` → S.1809), `--date-from`/`--date-to`, o per singolo DDL con `--ddl-uri`. **Camera**: **timeline completa** di tutti gli stati attraversati, in ordine cronologico, in due modi — con `--uri <atto Camera>`, oppure con `--number <n> --branch C` (risolve l'atto Camera `ac<leg>_<n>`). Stesse colonne in entrambi i casi. Colonne `law_number`, `law_date`, `law_url`: la legge nata dal DDL, con link al testo vigente su Normattiva (al Senato su ogni riga, alla Camera sulla riga dell'ultimo stato se `Approvato definitivamente…`). Vuote = non (ancora) legge, salvo `NOTA` su stderr che dica che la verifica non è riuscita. Sulle leggi costituzionali possono comparire due valori separati da `;` e nessun link: il LOD porta una seconda coppia segnaposto (`2100-01-01`) che non si può accoppiare.
```bash
italianparliament bill-progress list --legislature 19
italianparliament bill-progress list --number 1809 --branch S --legislature 19
italianparliament bill-progress list --number 2617 --branch C --legislature 18   # timeline Camera dl Covid 2020
italianparliament bill-progress list --ddl-uri http://dati.senato.it/ddl/25597
italianparliament bill-progress list --uri http://dati.camera.it/ocd/attocamera.rdf/ac19_2822
# fase Senato di un atto Camera: il numero cambia, il tool ci arriva da sé
italianparliament bill-progress list --number 2669 --branch S --legislature 19   # → C.2669 + S.1924
# quanti DDL ha il repertorio Senato per una legislatura (5.164 in leg. 19)
italianparliament bill-progress list --legislature 19 --count-only
```

> `--count-only` vale **solo** sull'elenco Senato (con `--keyword` e le date), perché è l'unico ramo che restituisce un elenco: sul ramo Camera l'output è la timeline di un singolo atto, e con `--number` sarebbero le poche fasi di un DDL — in entrambi i casi il flag viene rifiutato con un errore, invece di restituire un totale che non conta atti. Per contare atti della Camera si usa `bills --count-only`.

> Un `--uri`/`--ddl-uri` che non sia di `dati.camera.it` o `dati.senato.it` è un **errore**: il tool instrada per host, e un URI di altro dominio prima veniva scartato in silenzio restituendo l'elenco intero del repertorio (con `--count-only`, l'intero corpus) come se fosse la risposta.

> Nota: lo stesso numero può esistere in entrambi i rami (`C.1809` e `S.1809`), perciò `--branch` disambigua (default `S`). Attenzione all'asimmetria: `--branch S` restituisce **una riga** (stato corrente del DDL al Senato), `--branch C` restituisce **la timeline** (una riga per stato, con date) — riflette ciò che le due fonti pubblicano (la Camera lo storico degli stati, il Senato solo lo stato corrente; la timeline Senato vive nel feed RSS).

> **Il numero non si conserva nel passaggio tra i rami.** Un atto approvato alla Camera e trasmesso al Senato riceve un numero nuovo: la delega sul nucleare è `C.2669` alla Camera e `S.1924` al Senato. Quindi `--number <numero Camera> --branch S` non trova un omonimo, e non va letto come "il Senato non ha ancora l'atto" (errore commesso da un report automatico il 29/07/2026, quando il DDL era già al Senato da due mesi). In quel caso il tool risale da sé alla fase `C.<numero>` nel repertorio Senato e restituisce **tutte le fasi dello stesso DDL** nei due rami, in ordine di iter, con un `NOTA:` su stderr che spiega perché il numero mostrato è un altro. Utile anche per le **navette a più letture**: il DDL sul voto ai diciottenni torna come `C.1511 → S.1440 → C.1511-…-B → S.1440-B`. Rovescio della medaglia: quando un `S.<numero>` esiste davvero, il fallback non scatta e potresti avere in mano un atto **diverso** (`S.1511` in leg. 18 è un DDL sulla protezione internazionale, nulla a che vedere con `C.1511`) — controlla che il titolo coincida.

> **Navetta lato Camera: la lettura finale vive su un atto variante, non sull'originale.** Quando un testo torna dal Senato modificato, la nuova lettura riceve un atto **separato** con suffisso (`C.703` → `C.703-B`, poi `-C`, `-D`…). La timeline di `C.703` si ferma a `Approvato, segue Navette` il **28/02/2024** anche se la legge quadro sugli interporti è stata approvata definitivamente il **13/11/2025** (Legge 177/2025) su `C.703-B`: leggere quell'ultimo stato come stato attuale è l'errore tipico. Non serve più indovinarlo — sul ramo Camera il comando sonda da sé le letture successive e, se esistono, stampa un `NOTA:` su stderr con l'URI da rilanciare. Regola: **finché quella nota compare, l'iter che hai in mano non è finito.** L'atto variante si interroga come qualsiasi altro (`--uri http://dati.camera.it/ocd/attocamera.rdf/ac19_703-B`), e vale anche per gli altri comandi: `bill-rapporteurs`, `bill-signatories`, `bill-text links` e `camera-amendments` accettano l'URI con suffisso. Attenzione a non confondere i suffissi: `-B`/`-C`/`-D` sono le **letture successive**, `-A` è il **testo della commissione** (alla fonte sono 4.558 atti contro 1.807 `-B`) e non è affatto un'approvazione definitiva.

### `bill-signatories show`
Firmatari di un DDL, **Camera o Senato** (riconosciuto dall'URI): primo firmatario e cofirmatari con nome, link al profilo, data della firma (`signed_date`), data di ritiro (`withdrawn_date`, solo Senato) e gruppo parlamentare alla data della firma (`group_uri`, `group_label`). Al Senato `signed_date` è la data di aggiunta della firma se successiva al deposito, altrimenti la presentazione; alla Camera è sempre la presentazione (il LOD non data le firme). Alla Camera la label è il nome del gruppo al tempo (es. «PER L'ITALIA» per l'attuale DES-CD). Gruppo vuoto per i proponenti di governo; `NOTA` su stderr se la query sulle adesioni non è riuscita.
```bash
italianparliament bill-signatories show --bill-uri http://dati.camera.it/ocd/attocamera.rdf/ac19_2696
italianparliament bill-signatories show --bill-uri http://dati.senato.it/ddl/25597
```

### `bill-rapporteurs list`
Relatori di un DDL, **Camera o Senato** (riconosciuto dall'URI): nome, tipo (Relatore / f.f.), commissione/organo, data. Su Camera i relatori arrivano da due sorgenti unite: il triple diretto sull'atto e i lavori d'Aula. Solo i secondi portano `committee`, `date` e `rapporteur_type`, e sono pubblicati con settimane di ritardo: sugli atti in corso quelle colonne possono essere vuote mentre il nome del relatore è corretto e aggiornato. **Colonne vuote non significano relatore incerto.**
```bash
italianparliament bill-rapporteurs list --bill-uri http://dati.camera.it/ocd/attocamera.rdf/ac19_2807
italianparliament bill-rapporteurs list --bill-uri http://dati.senato.it/ddl/59313
# atto in corso: esce il nome, non ancora commissione e data
italianparliament bill-rapporteurs list --bill-uri http://dati.camera.it/ocd/attocamera.rdf/ac19_2987
```

### `bill-committees list`
Commissioni a cui un DDL/atto è assegnato, **Camera o Senato** (riconosciuto dall'URI): nome commissione, `role` (sede/ruolo: Referente, Consultiva, Redigente, Deliberante), tipo, data di assegnazione e URI dell'organo.
```bash
italianparliament bill-committees list --bill-uri http://dati.senato.it/ddl/59924
italianparliament bill-committees list --bill-uri http://dati.camera.it/ocd/attocamera.rdf/ac19_2822
```

### `amendments list`
Emendamenti Senato; `--ddl-uri` per gli emendamenti a un DDL specifico. Ogni riga espone `akn_xml_url` (testo AKN raw dal bulk GitHub del Senato, senza WAF). Se il LOD è indietro, con `--ddl-uri` il tool passa da solo al bulk AKN (`source=akn`). `--with-proponents` aggiunge primo firmatario e cofirmatari (nome + URI persona, colonne `first_proponent`/`first_proponent_uri`/`proponents`/`proponents_uri`) dal testo AKN (il proponente NON è nel LOD; un fetch per emendamento, più lento: richiede `--limit<=100`, errore esplicito oltre). Popola anche la colonna `date` (data di presentazione) quando il LOD non ce l'ha. `type` (E/G/Q, dal LOD) e `sede` (commissione/assemblea) sono colonne distinte: `type` resta vuota sulle righe `source=akn`. `--count-only` restituisce solo il totale (colonne `source,count`): LOD se ha risultati, altrimenti con `--ddl-uri` il conteggio arriva dal bulk AKN (fonti alternative, mai sommate).
```bash
italianparliament amendments list --legislature 19
italianparliament amendments list --ddl-uri http://dati.senato.it/ddl/56260 --format jsonl
italianparliament amendments list --ddl-uri http://dati.senato.it/ddl/60233 --with-proponents --limit 20
italianparliament amendments list --ddl-uri http://dati.senato.it/ddl/60233 --count-only
```

### `camera-amendments list`
Emendamenti (proposte emendative) a un atto **Camera**, per sede (referente/Assemblea): numero, articolo, primo firmatario, emendamenti identici, link al testo. `--count-only` per il conteggio per sede. Fonte: app HTML `documenti.camera.it` (gli emendamenti Camera non sono nel LOD); per il Senato usare `amendments`.
```bash
italianparliament camera-amendments list --bill-uri http://dati.camera.it/ocd/attocamera.rdf/ac19_2696 --count-only
italianparliament camera-amendments list --bill-uri http://dati.camera.it/ocd/attocamera.rdf/ac19_2696 --format jsonl
```

### `sindacato-ispettivo list`
Atti di sindacato ispettivo Senato.
```bash
italianparliament sindacato-ispettivo list --legislature 19
italianparliament sindacato-ispettivo list --legislature 19 --senator-uri <uri>
```
`sponsor_uri` e `presentatore` sono sempre il **primo firmatario** dell'atto. Con `--senator-uri` le righe sono gli atti che quel senatore ha firmato anche solo come cofirmatario, quindi il primo firmatario indicato può essere un'altra persona. Gli altri cofirmatari non sono esposti in questa tabella.

### `documents list`
```bash
italianparliament documents list --legislature 19
```

### `senato-votes list`
Votazioni d'Assemblea del Senato con esito e contatori. `--legislature` è facoltativo: viene dedotto dalle sedute che cadono nell'intervallo di date, o dal DDL.
```bash
italianparliament senato-votes list --legislature 19 --limit 20
italianparliament senato-votes list --ddl-uri http://dati.senato.it/ddl/58039 --format jsonl
italianparliament senato-votes list --date-from 2026-01-01 --date-to 2026-03-31
italianparliament senato-votes list --date-from 2020-12-09 --date-to 2020-12-09   # leg. 18, dedotta
italianparliament senato-votes list --legislature 19 --confidence-vote true
italianparliament senato-votes list --legislature 19 --final-vote true --date-from 2026-06-01
italianparliament senato-votes list --legislature 19 --keyword bilancio
```
Colonne `bill_number` (numero DDL dal label, es. `562-B`; se il label è generico o col refuso, da v0.23.0 è backfillato dalla `osr:fase` del DDL risolto), `ddl_uri` (URI DDL/documento, popolato anche per le fiducie prive di `osr:oggetto` risolvendo il numero via `osr:fase`; da v0.26.0 `--ddl-uri` include le fiducie anche quando cadono su una seduta diversa dal voto fortemente collegato) e `ddl_title` (da v0.26.0: titolo del DDL/documento collegato, `osr:titoloBreve` con fallback `osr:titolo` — utile per voti con label generico, es. un ODG su una risoluzione di commissione; vuoto se `ddl_uri` è multiplo). Il tipo semantico vive nel `rdfs:label` (non in `osr:tipoVotazione`): `--confidence-vote true|false` (fiducia, esclude le mozioni di sfiducia) e `--final-vote true|false` (`Votazione finale`) sono label-based. `--keyword` cerca nel label del voto **e** (da v0.20.0) nel titolo del DDL/documento collegato (`osr:oggetto`/`osr:relativoA`/`osr:titolo` e, da v0.26.0, `osr:titoloBreve`), in OR; da v0.23.0 copre anche le **fiducie** (prive di `osr:oggetto`): il DDL citato per numero nel label viene risolto e il suo titolo concorre al match (es. `--keyword sicurezza` trova la fiducia sul decreto sicurezza). Limite residuo: fiducie con refuso nel numero del label e voti senza alcun DDL — usare `--ddl-uri` + `bill-progress`.

### `senato-vote-detail show`
Voto del singolo senatore in una votazione (URI da `senato-votes`); include il gruppo alla data del voto (`group_label`) → voto per gruppo.
```bash
italianparliament senato-vote-detail show --vote-uri http://dati.senato.it/votazione/19-167-42
italianparliament senato-vote-detail show --vote-uri http://dati.senato.it/votazione/19-167-42 --vote-type Contrario
```

### `senato-attendance show`
Presenze e assenze di un senatore nelle votazioni d'Assemblea di una legislatura: conteggi per categoria (favorevole/contrario/astenuto/presente non votante/in congedo o missione) e, con la formula di Openpolis, `presenze`, `assenze` e le percentuali `presenze_pct`/`missioni_pct`/`assenze_pct`. Il denominatore (`votazioni_periodo`) è il numero di votazioni cadute dentro il mandato di quel senatore, quindi chi subentra o cessa a metà legislatura non risulta assente per il periodo in cui non era in carica. L'assenza semplice non è nel dato Senato: è ricavata come differenza, e le percentuali coincidono con quelle di Openpolis entro circa un punto. L'URI senatore non contiene la legislatura, ma `--legislature` è **facoltativo**: se omesso viene dedotto dalle legislature in cui quel senatore ha voti registrati, quindi funziona anche per chi non è più in carica.
```bash
italianparliament senato-attendance show --senator-uri http://dati.senato.it/senatore/32 --legislature 19
italianparliament senato-attendance show --senator-uri http://dati.senato.it/senatore/32609   # leg. 18, dedotta
```

### `committee-sessions list`
Attività delle commissioni. Due modalità:
- **iter di un DDL** (`--ddl-uri`, Senato): sedute in cui il provvedimento è stato trattato.
- **segui una commissione** (`--committee-uri` o `--committee-name` + `--chamber`): tutte le sedute di una commissione, filtrabili per data. Camera: data + URL del bollettino; Senato: data, tipo seduta, numero interventi.

```bash
# iter di un DDL
italianparliament committee-sessions list --ddl-uri http://dati.senato.it/ddl/56260
# segui una commissione per nome
italianparliament committee-sessions list --committee-name femminicidio --chamber camera
italianparliament committee-sessions list --committee-name giustizia --chamber senato --date-from 2026-05-01 --date-to 2026-05-31
# o per URI diretto
italianparliament committee-sessions list --committee-uri http://dati.camera.it/ocd/organo.rdf/o19_3941 --chamber camera
# solo il conteggio (es. "quante audizioni ha svolto la commissione"): output chamber,count
italianparliament committee-sessions list --committee-name femminicidio --chamber camera --count-only
```

Con `--count-only` restituisce solo il numero di sedute (una riga per ramo), senza scaricare l'elenco completo — ideale per i conteggi.

> Le commissioni bicamerali (es. inchiesta femminicidio) hanno attività esposta solo dalla Camera.

### `audizioni list` (solo Camera)
Audizioni delle commissioni: data, commissione, titolo (nome/ruolo dell'audito nel testo), atti collegati (`bill_codes`/`bill_uris`) e link al bollettino. Leg. 19 (dato vivo) via titolo della discussione; leg. 14 (storica) via `dc:type` "Audizioni informali"; le altre via titolo (best-effort — ma il dato c'è: 6.400 audizioni in leg. 18, 5.154 in leg. 17). `--legislature` è facoltativo: se cerchi per date viene dedotto da quelle.

```bash
# tutte le audizioni recenti
italianparliament audizioni list --legislature 19 --limit 50
# per commissione (anche d'inchiesta)
italianparliament audizioni list --legislature 19 --committee-name femminicidio
# per tema/soggetto audito (cerca nel titolo)
italianparliament audizioni list --legislature 19 --keyword Confindustria
italianparliament audizioni list --legislature 19 --keyword prefetto --date-from 2026-01-01
# storico (legislatura 14)
italianparliament audizioni list --legislature 14 --committee-name difesa
# per date, senza sapere la legislatura: la deduce (qui leg. 18)
italianparliament audizioni list --date-from 2020-03-01 --date-to 2020-03-31
# solo il totale, senza scaricare le righe (3.420 in leg. 19)
italianparliament audizioni list --legislature 19 --count-only
italianparliament audizioni list --legislature 19 --committee-name femminicidio --count-only
```

> `--count-only` conta le righe che l'elenco restituirebbe con gli stessi filtri (un dibattito con due titoli — commissioni congiunte — vale due righe, come nell'elenco). Unica eccezione: in **leg. 14** insieme a un filtro di date viene rifiutato, perché lì la data non è nel grafo ma nel suffisso dell'URI della discussione e il filtro si applica dopo la query — un conteggio lato SPARQL sarebbe sovrastimato.

> **Senato non coperto**: via SPARQL le audizioni Senato (`osr:Procedura` `tipo="Audizioni"`) esistono ma senza data né commissione (link agli interventi rotto). Solo Camera.
> **Limiti**: l'audito è testo nel titolo, non entità strutturata; il filtro è testuale (per una legge specifica cerca il tema con `--keyword`, non tutti i titoli citano il DDL); nessun link video/YouTube nel LOD.
> **`--keyword` non è "chi è stato audito"**: una corrispondenza dice solo che la parola compare nel titolo, non che quel soggetto sia stato audito (può essere l'oggetto dell'indagine o un ente citato nel contesto). Verificare sempre il titolo completo.

### `bill-text links` (Camera + Senato)
Link diretti al testo di un DDL, con tipo risorsa (`format`) e se serve un browser (`auth`). Per la Camera le righe `kind=versione` sono le versioni del testo (presentato, testo della commissione `_A`, ...) con `date` ISO, in ordine cronologico: pagine HTML senza WAF, relazione sotto `#RL` e articolato sotto `#PD` (dalla leg. 18 anche `#art.N`). Presenti dalla leg. 16. La lettura successiva della navetta sta sull'atto variante (`ac19_703-B`).
```bash
italianparliament bill-text links --uri http://dati.senato.it/ddl/56784 --format jsonl
italianparliament bill-text links --uri http://dati.camera.it/ocd/attocamera.rdf/ac19_1234
```

### `bill-text fetch` (Senato, locale)
Scarica il testo di un DDL Senato e lo converte in markdown. Apre un browser reale (`agent-browser`) per superare l'AWS WAF di `www.senato.it`, scarica il PDF e lo converte con `lit`. Richiede `agent-browser` e `lit` installati.
```bash
italianparliament bill-text fetch --did 56784                       # primo testo
italianparliament bill-text fetch --did 56784 --which Relazione     # testo specifico
italianparliament bill-text fetch --did 56784 --all                 # tutti i testi
italianparliament bill-text fetch --did 56784 --fascicolo --out fascicolo.md
```
`did` = il numero `<N>` nell'URI Senato `dati.senato.it/ddl/<N>`.

---

## Organizzazione parlamentare

### `groups list`
Gruppi parlamentari Camera con sigla e URI.
```bash
italianparliament groups list --legislature 19
```

### `group-members list`
Composizione di un gruppo Camera.
```bash
italianparliament group-members list --group-uri <uri> --legislature 19 --format csv
```

### `senato-groups list`
Gruppi parlamentari Senato con sigla e numero di componenti distinti. Parallelo di `groups list` per il Senato.
```bash
italianparliament senato-groups list --legislature 19
italianparliament senato-groups list --legislature 18 --as-of 2022-10-12
italianparliament senato-groups list --legislature 18 --as-of 2022-10-12 --format jsonl
```
`--as-of` YYYY-MM-DD: data di riferimento per le adesioni attive (default: oggi). Per legislature passate usare l'ultima data della legislatura.
Output: `uri`, `title`, `acronym`, `members`, `html_url`

### `senator-group-members list`
Composizione nominativa di un gruppo Senato (URI da `senato-groups list`).
```bash
italianparliament senator-group-members list --group-uri <uri> --legislature 19
```

### `roles list`
```bash
italianparliament roles list --legislature 19
```

### `sessions list`
```bash
italianparliament sessions list --legislature 19
```

### `committees list` (Camera + Senato)
Commissioni e giunte parlamentari con categoria (permanente/speciale/inchiesta/comitato/giunta) e numero di sedute.
```bash
italianparliament committees list --legislature 19
italianparliament committees list --chamber camera --legislature 19
italianparliament committees list --chamber senato
italianparliament committees list --chamber senato --legislature 19 --format jsonl | jq 'select(.category=="Giunte")'
```
Al Senato le **giunte** (Regolamento, Elezioni e immunità parlamentari, …) hanno `session_count` **0**: nel LOD non risultano loro sedute, pur essendo organi attivi. Alcuni organi con molte sedute hanno invece i campi di testo **vuoti**: sono URI che la fonte referenzia senza descriverli, e il nome non è ricavabile dal dato — non dedurlo dall'URI.

---

## Contesto istituzionale

### `legislatures list`
```bash
italianparliament legislatures list
```

### `governments list`
```bash
italianparliament governments list
```

### `gov-members list`
```bash
italianparliament gov-members list --legislature 19
italianparliament gov-members list --name meloni
```

---

## Analisi

### `group-rank list`
Classifica i gruppi Camera per AIC/DDL con media per membro.
```bash
italianparliament group-rank list --rank-by aic --legislature 19
italianparliament group-rank list --rank-by bills --legislature 19 --limit 10
```

### `rank list`
Ranking parlamentari per attività.
```bash
italianparliament rank list --rank-by aic-primo-firmatario --legislature 19 --limit 20 --format csv
```
`--rank-by` values: `aic-primo-firmatario` | `aic-cofirmatario` | `bills-primo-firmatario` | `bills-cofirmatario` | `speeches` | `sindacato-ispettivo` | `ddl-senato`

### `sparql query`
Query SPARQL libera. Funziona anche senza il sotto-comando `query` (es. `sparql --endpoint ...`). **Solo SELECT**: la query deve iniziare con `SELECT` dopo l'eventuale prologo `BASE`/`PREFIX` e non può contenere keyword di scrittura (`INSERT`, `DELETE`, `LOAD`, `CLEAR`, `DROP`, `CREATE`, `COPY`, `MOVE`).
```bash
italianparliament sparql query --endpoint camera --query "SELECT ?s WHERE { ?s a <...> } LIMIT 10"
italianparliament sparql --endpoint senato --query "SELECT ?s WHERE { ?s ?p ?o } LIMIT 10"
```
`--endpoint eli-dl`: laboratorio sperimentale della Camera, iter di Camera e Senato in un grafo unico, solo XIX legislatura. Può essere in ritardo sugli ultimi passaggi (per lo stato attuale usare `bill-progress`) e rifiuta con 403 alcune query di aggregazione (`COUNT`, `GROUP BY`).
