import { describe, it, expect } from "vitest";
import { peopleTool } from "./people.js";
import { deputiesTool } from "./deputies.js";
import { senatorsTool } from "./senators.js";
import { searchTool } from "./search.js";
import { legislaturesTool } from "./legislatures.js";
import { groupsTool } from "./groups.js";
import { sessionsTool } from "./sessions.js";
import { governmentsTool } from "./governments.js";
import { billsTool } from "./bills.js";
import { votesTool } from "./votes.js";
import { speechesTool } from "./speeches.js";
import { aicTool } from "./aic.js";
import { committeeSessionsTool } from "./committee-sessions.js";
import { voteDetailTool } from "./vote-detail.js";
import { rankTool } from "./rank.js";
import { groupMembersTool } from "./group-members.js";
import { deputyTool } from "./deputy.js";
import { senatorTool } from "./senator.js";
import { billTool } from "./bill.js";
import { rolesTool } from "./roles.js";
import { govMembersTool } from "./gov-members.js";
import { committeesTool } from "./committees.js";
import { billProgressTool } from "./bill-progress.js";
import { audizioniTool } from "./audizioni.js";
import { billSignatoriesTool } from "./bill-signatories.js";
import { amendmentsTool, enrichProponents, checkAknTruncation, aknEmptyHint } from "./amendments.js";
import { senatoVotesTool } from "./senato-votes.js";
import { cameraAmendmentsTool } from "./camera-amendments.js";
import { billTextTool } from "./bill-text.js";
import { documentsTool } from "./documents.js";
import { attendanceTool } from "./attendance.js";
import { senatoAttendanceTool } from "./senato-attendance.js";
import { sindacatoIspettivoTool } from "./sindacato-ispettivo.js";
// Test con richieste fuori dalle fixture SPARQL (AKN su GitHub, HTML Camera):
// in replay (SPARQL_FIXTURES=replay, #117) si saltano.
import { NET_BLOCKED } from "../test-fixtures.js";

// Integration tests — hit real SPARQL endpoints.
// Run with: npx vitest run src/tools/tools.test.ts
// These are slow (network), so timeout is generous.

describe("Camera tools", () => {
  it("deputies: returns rows for legislature 19", async () => {
    const result = await deputiesTool.execute({ legislature: 19, limit: 3, offset: 0 });
    expect(result.rows.length).toBe(3);
    expect(result.rows[0]).toHaveProperty("first_name");
    expect(result.rows[0]).toHaveProperty("last_name");
  }, 30000);

  it("deputies: demographic filters (gender + birthplace) constrain output", async () => {
    // Deputate leg.19 nate in Sicilia. Alla Camera birth_place NON è la città ma
    // lo slug dell'URI del luogo `comune_provincia_regione` (es.
    // "messina_messina_sicilia"): la regione è codificata lì, ed è ciò che rende
    // filtrabile la regione di nascita (a differenza del Senato, solo città).
    const result = await deputiesTool.execute({
      legislature: 19,
      gender: "female",
      birthPlace: "sicilia",
      limit: 100,
      offset: 0,
    });
    expect(result.rows.length).toBeGreaterThan(0);
    for (const r of result.rows) {
      expect(r.gender).toBe("female");
      // slug comune_provincia_regione che termina con la regione filtrata
      expect(r.birth_place).toMatch(/_sicilia$/);
      expect(r.birth_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  }, 30000);

  it("deputies: born-from/born-to bound the birth date", async () => {
    const result = await deputiesTool.execute({
      legislature: 19,
      bornFrom: "1990-01-01",
      bornTo: "1999-12-31",
      limit: 100,
      offset: 0,
    });
    expect(result.rows.length).toBeGreaterThan(0);
    for (const r of result.rows) {
      expect(r.birth_date >= "1990-01-01" && r.birth_date <= "1999-12-31").toBe(true);
    }
  }, 30000);

  it("legislatures: returns all legislatures", async () => {
    const result = await legislaturesTool.execute({});
    expect(result.rows.length).toBeGreaterThan(30);
    expect(result.rows[0]).toHaveProperty("uri");
    expect(result.rows[0]).toHaveProperty("date");
  }, 30000);

  it("groups: returns groups with acronyms for leg 19", async () => {
    const result = await groupsTool.execute({ legislature: 19, limit: 100 });
    expect(result.rows.length).toBeGreaterThan(5);
    const fdi = result.rows.find((r) => r.acronym === "FDI");
    expect(fdi).toBeDefined();
    const m5s = result.rows.find((r) => r.acronym === "M5S");
    expect(m5s).toBeDefined();
  }, 30000);

  it("sessions: returns sessions without BF_ duplicates", async () => {
    const result = await sessionsTool.execute({ legislature: 19, limit: 5, offset: 0 });
    expect(result.rows.length).toBe(5);
    for (const row of result.rows) {
      expect(row.uri).toMatch(/seduta\.rdf\/s\d/);
      expect(row.number).not.toBe("");
    }
  }, 30000);

  it("governments: ordered chronologically descending", async () => {
    const result = await governmentsTool.execute({ limit: 3, offset: 0 });
    expect(result.rows.length).toBe(3);
    expect(result.rows[0].label).toContain("Meloni");
    expect(result.rows[0]).toHaveProperty("start_date");
  }, 30000);

  it("bills: returns bills for legislature 19", async () => {
    const result = await billsTool.execute({ legislature: 19, limit: 3, offset: 0 });
    expect(result.rows.length).toBe(3);
    expect(result.rows[0]).toHaveProperty("type");
  }, 30000);

  it("bills: --natura filters on ocd:rif_natura and exposes the natura column", async () => {
    const result = await billsTool.execute({
      legislature: 19,
      natura: "costituzionale",
      limit: 5,
      offset: 0,
    });
    expect(result.columns).toContain("natura");
    expect(result.rows.length).toBeGreaterThan(0);
    for (const row of result.rows) {
      expect(row.natura).toMatch(/costituzionale/i);
    }
  }, 30000);

  it("bills: una riga per atto, anche dove il primo firmatario è multi-valore", async () => {
    // Senza GROUP BY un atto con 11 primi firmatari produceva 11 righe: sul
    // grafo intero 1000 righe contenevano 557 atti distinti, il --limit si
    // consumava sui duplicati e --offset saltava atti. 15.514 atti ne hanno
    // più d'uno, tutti in legislature storiche — nella 19 sono zero, ed è per
    // questo che il difetto non si vedeva. Niente filtro di legislatura: è
    // l'unico modo di toccare quei casi.
    const result = await billsTool.execute({ limit: 300, offset: 0 });
    const uris = result.rows.map((r) => r.uri);
    expect(uris.length).toBe(300);
    expect(new Set(uris).size).toBe(300);
  }, 60000);

  it("bills: --natura non matcha il percorso dell'IRI (niente stock intero spacciato per filtrato)", async () => {
    // "camera" compare nell'IRI natura (http://dati.camera.it/ocd/natura.rdf/...)
    // ma non nel codice: senza STRAFTER questo filtro restituiva tutti gli atti.
    const result = await billsTool.execute({
      legislature: 19,
      natura: "camera",
      limit: 5,
      offset: 0,
      countOnly: true,
    });
    expect(result.rows[0]?.count).toBe("0");
  }, 30000);

  it("bills: keyword matches decoded HTML entities in Camera titles", async () => {
    const result = await billsTool.execute({
      legislature: 19,
      keyword: "criminalità",
      limit: 100,
      offset: 0,
    });
    expect(
      result.rows.some(
        (r) => r.uri === "http://dati.camera.it/ocd/attocamera.rdf/ac19_2696",
      ),
    ).toBe(true);
  }, 30000);

  it("bills: HTML-entity keyword match is case-insensitive on accented input", async () => {
    const result = await billsTool.execute({
      legislature: 19,
      keyword: "CRIMINALITÀ",
      limit: 100,
      offset: 0,
    });
    expect(
      result.rows.some(
        (r) => r.uri === "http://dati.camera.it/ocd/attocamera.rdf/ac19_2696",
      ),
    ).toBe(true);
  }, 30000);

  it("votes: returns votes for legislature 19", async () => {
    const result = await votesTool.execute({ legislature: 19, limit: 3, offset: 0 });
    expect(result.rows.length).toBe(3);
    expect(result.rows[0]).toHaveProperty("in_favour");
    expect(result.rows[0]).toHaveProperty("approved");
  }, 30000);

  it("votes: seduta monotematica aggancia all'atto anche i voti a codice secco (EM 1.1077, 188-187)", async () => {
    // Legge elettorale, 14/7/2026: l'intera seduta s19_689 è priva di
    // rif_attoCamera alla fonte e solo due voti citano "PDL 2822-A" nel testo.
    // Il voto decisivo sull'emendamento preferenze ("EM 1.1077") deve comunque
    // risultare agganciato all'atto, altrimenti è invisibile a chi filtra per
    // numero di provvedimento.
    const result = await votesTool.execute({
      dateFrom: "2026-07-14",
      dateTo: "2026-07-14",
      limit: 100,
      offset: 0,
    });
    const em = result.rows.find((r) => r.uri.endsWith("vs19_689_012"));
    expect(em?.bill_uri).toBe("http://dati.camera.it/ocd/attocamera.rdf/ac19_2822");
    expect(em?.bill_number).toBe("2822");
  }, 30000);

  it("votes: seduta multi-atto non eredita l'atto (nessuna attribuzione ambigua)", async () => {
    // 25/6/2025, seduta s19_499: quattro atti distinti nella stessa giornata.
    // Gli agganci devono venire solo da rif_attoCamera o dal testo, mai
    // dall'ereditarietà di seduta — un filtro per data potrebbe mostrarne uno
    // solo e produrre attribuzioni sbagliate.
    const result = await votesTool.execute({
      dateFrom: "2025-06-25",
      dateTo: "2025-06-25",
      limit: 100,
      offset: 0,
    });
    const byBill = new Set(result.rows.map((r) => r.bill_uri).filter(Boolean));
    expect(byBill.size).toBeGreaterThan(1);
    const art1 = result.rows.find((r) => r.uri.endsWith("vs19_499_014"));
    expect(art1?.bill_uri).toBe("http://dati.camera.it/ocd/attocamera.rdf/ac19_1049");
  }, 30000);

  it("votes: su finestra a cavallo di due legislature l'atto resta nella legislatura giusta", async () => {
    // Lug-dic 2022: la finestra contiene sia gli ultimi voti della 18 sia i
    // primi della 19. I numeri d'atto si ripetono tra legislature ("100" esiste
    // in entrambe): se la risoluzione numero → URI non è chiavata anche sulla
    // legislatura, un voto della 18 si ritrova agganciato a un atto ac19_*.
    const result = await votesTool.execute({
      dateFrom: "2022-07-01",
      dateTo: "2022-12-31",
      limit: 600,
      offset: 0,
    });
    const linked = result.rows.filter((r) => r.bill_uri);
    expect(new Set(linked.map((r) => r.legislature_uri)).size).toBe(2);
    for (const r of linked) {
      const leg = r.legislature_uri.split("_").pop();
      expect(r.bill_uri).toContain(`/ac${leg}_`);
    }
  }, 60000);

  it("votes: mozioni e risoluzioni restano senza atto anche in seduta monotematica", async () => {
    // 30/6/2026: solo RIS/MOZ. Sono AIC a sé stanti, ereditare l'atto della
    // seduta le legherebbe a un provvedimento che non le riguarda.
    const result = await votesTool.execute({
      dateFrom: "2026-06-30",
      dateTo: "2026-06-30",
      limit: 100,
      offset: 0,
    });
    expect(result.rows.length).toBeGreaterThan(0);
    for (const r of result.rows) expect(r.bill_uri).toBeFalsy();
  }, 30000);

  it("votes: date range uses STR() so it is not a silent empty (feb 2025 ≈ 436)", async () => {
    // Sentinella anti-regressione: il confronto data Camera va avvolto in STR().
    // Senza STR() Virtuoso fa un confronto numerico spurio → 0 righe mute pur
    // essendoci ~436 votazioni a febbraio 2025 (ground truth via STRSTARTS).
    // Se qualcuno rimuove STR() dal filtro data, questo test torna a 0 e rompe.
    const result = await votesTool.execute({
      legislature: 19,
      dateFrom: "2025-02-01",
      dateTo: "2025-02-28",
      countOnly: true,
      limit: 1,
      offset: 0,
    });
    expect(Number(result.rows[0].count)).toBeGreaterThan(400);
  }, 30000);

  it("votes: empty result qualifies the window against the last load (recent vs historical)", async () => {
    // Data futura prossima: nessun voto esiste ancora (vuoto garantito) e la
    // finestra è oltre l'ultimo lotto caricato → il vuoto va attribuito al
    // ritardo di pubblicazione. Su una finestra storica il verdetto è l'opposto:
    // l'area è già stata caricata, quindi la causa NON è la latenza (prima di
    // core/freshness.ts qui non compariva alcun hint).
    const soon = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
    const recent = await votesTool.execute({
      legislature: 19,
      dateFrom: soon,
      dateTo: soon,
      limit: 5,
      offset: 0,
    });
    expect(recent.rows.length).toBe(0);
    expect(recent.hint).toMatch(/LOD Camera/);
    expect(recent.hint).toMatch(/non ancora pubblicato/);

    const historical = await votesTool.execute({
      legislature: 18,
      dateFrom: "2019-01-01",
      dateTo: "2019-01-01",
      limit: 5,
      offset: 0,
    });
    expect(historical.rows.length).toBe(0);
    expect(historical.hint).toMatch(/NON si spiega con il ritardo/);
  }, 30000);

  it("votes: --confidence-vote empty on the press-reported date surfaces the day-before hint (DL Rilancio 2020)", async () => {
    // La stampa riporta l'approvazione finale della Camera del DL Rilancio al
    // 9/7/2020, ma la fiducia fu votata l'8/7/2020: cercare la fiducia sulla
    // data di stampa dà 0 righe. Deve comparire l'hint "gg-1", non un vuoto muto.
    const onPressDate = await votesTool.execute({
      legislature: 18,
      dateFrom: "2020-07-09",
      dateTo: "2020-07-09",
      confidenceVote: true,
      limit: 5,
      offset: 0,
    });
    expect(onPressDate.rows.length).toBe(0);
    expect(onPressDate.hint).toMatch(/giorno PRIMA/);

    const dayBefore = await votesTool.execute({
      legislature: 18,
      dateFrom: "2020-07-08",
      dateTo: "2020-07-08",
      confidenceVote: true,
      limit: 5,
      offset: 0,
    });
    expect(dayBefore.rows.length).toBeGreaterThan(0);
    expect(dayBefore.hint).toBeUndefined();
  }, 30000);

  it("votes: --confidence-vote on a recent empty window surfaces the staleness hint, not gg-1 (review fix)", async () => {
    // Su una finestra recente il vuoto è più probabilmente ritardo di
    // pubblicazione del LOD Camera che "giorno sbagliato": lo staleness hint
    // deve avere precedenza sul gg-1, altrimenti fuorvia sulla causa.
    const soon = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
    const result = await votesTool.execute({
      legislature: 19,
      dateFrom: soon,
      dateTo: soon,
      confidenceVote: true,
      limit: 5,
      offset: 0,
    });
    expect(result.rows.length).toBe(0);
    expect(result.hint).toMatch(/LOD Camera/);
    expect(result.hint).not.toMatch(/giorno PRIMA/);
  }, 30000);

  it("votes: --confidence-vote on a wide historical date range does not surface the gg-1 hint (review fix)", async () => {
    // Il gg-1 è specifico del pattern "singolo giorno sbagliato": su un
    // intervallo ampio "in questa data" e "riprova gg-1" sarebbero fuorvianti,
    // quindi non deve comparire. Su un intervallo storico la nota di freschezza
    // ora dice l'opposto dello staleness: la finestra è già stata caricata,
    // quindi il vuoto NON si spiega con il ritardo di pubblicazione (prima di
    // core/freshness.ts qui non compariva alcun hint).
    const result = await votesTool.execute({
      legislature: 18,
      dateFrom: "2019-06-01",
      dateTo: "2019-06-10",
      confidenceVote: true,
      limit: 5,
      offset: 0,
    });
    expect(result.rows.length).toBe(0);
    expect(result.hint).not.toMatch(/giorno PRIMA/);
    expect(result.hint).toMatch(/interamente coperta/);
  }, 30000);

  it("votes: --bill-code non attribuisce all'atto 100 i voti che citano '100' negli emendamenti", async () => {
    // Sentinella del difetto originale: con un CONTAINS nudo su dc:description
    // questa chiamata restituiva 1.127 votazioni, nessuna delle quali sull'atto
    // 100 (erano "EM 1.100", "EM 5.1000", "ART AGG 15.01001" di altri atti).
    // Nella leg. 19 l'atto C.100 non ha alcuna votazione: il risultato giusto è
    // zero righe, con un hint che spiega il vuoto invece di un elenco muto.
    const result = await votesTool.execute({
      legislature: 19,
      billCode: "100",
      limit: 100,
      offset: 0,
    });
    expect(result.rows.length).toBe(0);
    expect(result.hint).toMatch(/numero dell'ATTO Camera/);
  }, 30000);

  it("votes: --bill-code prende voto finale e ordini del giorno (DL Pnrr, C.2420)", async () => {
    const result = await votesTool.execute({
      legislature: 19,
      billCode: "2420",
      limit: 100,
      offset: 0,
    });
    expect(result.rows.length).toBeGreaterThanOrEqual(26);
    expect(
      result.rows.some((r) => r.description?.includes("decreto-legge 7 aprile 2025, n. 45")),
    ).toBe(true);
    expect(result.rows.some((r) => r.description?.includes("9/2420/"))).toBe(true);
    // Il numero d'atto va esposto anche sulle righe agganciate dal grafo, che
    // nel testo non lo citano ("Articolo unico del disegno di legge…").
    for (const r of result.rows) expect(r.bill_number).toBeTruthy();
  }, 30000);

  it("votes: --bill-code non perde la fiducia, che vive solo nel testo ('Votazione Fiducia A.C. 3053')", async () => {
    // Il voto di fiducia non ha rif_attoCamera e non usa la sigla DDL: senza il
    // prefisso "A.C." nel pattern sparirebbe il voto politicamente decisivo.
    const result = await votesTool.execute({
      legislature: 19,
      billCode: "3053",
      limit: 100,
      offset: 0,
    });
    expect(result.rows.some((r) => r.description?.includes("Fiducia A.C. 3053"))).toBe(true);
  }, 30000);

  it("votes: --bill-code col numero base trova anche la variante (C.2790 → 2790-bis)", async () => {
    const base = await votesTool.execute({
      legislature: 18,
      billCode: "2790",
      countOnly: true,
      limit: 1,
      offset: 0,
    });
    const variant = await votesTool.execute({
      legislature: 18,
      billCode: "2790-bis",
      countOnly: true,
      limit: 1,
      offset: 0,
    });
    expect(Number(base.rows[0].count)).toBeGreaterThan(40);
    expect(base.rows[0].count).toBe(variant.rows[0].count);
  }, 30000);

  it("votes: --bill-code regge le legislature storiche (leg. 17, C.4144)", async () => {
    // Il ramo strutturale è quello che porta il grosso sugli atti storici: col
    // vecchio CONTAINS erano 24 votazioni, quasi tutte le altre sono voti su
    // emendamenti che nel testo l'atto non lo citano.
    const result = await votesTool.execute({
      legislature: 17,
      billCode: "4144",
      countOnly: true,
      limit: 1,
      offset: 0,
    });
    expect(Number(result.rows[0].count)).toBeGreaterThan(100);
  }, 30000);

  it("speeches: returns speeches for legislature 19", async () => {
    const result = await speechesTool.execute({ legislature: 19, limit: 3, offset: 0, chamber: "camera", countOnly: false });
    expect(result.rows.length).toBe(3);
    expect(result.rows[0]).toHaveProperty("deputy_uri");
    expect(result.rows[0]).toHaveProperty("document_url");
    expect(result.rows[0]).toHaveProperty("date");
  }, 30000);

  it("speeches: --date-from/--date-to filters Camera to the session date (in19)", async () => {
    // Interventi d'Aula del 2026-06-17 (question time). La colonna date è
    // ricavata dalla ocd:discussione (non da ods:modified) e deve restare
    // dentro l'intervallo richiesto: nessuna riga fuori dal 17/6.
    const result = await speechesTool.execute({
      legislature: 19,
      dateFrom: "2026-06-17",
      dateTo: "2026-06-17",
      limit: 200,
      offset: 0,
      chamber: "camera",
      countOnly: false,
    });
    expect(result.rows.length).toBeGreaterThan(0);
    for (const r of result.rows) {
      expect(r.date).toBe("2026-06-17");
    }
  }, 30000);

  it("speeches: Camera date filter without legislature fails fast (no unindexed scan)", async () => {
    await expect(
      speechesTool.execute({
        chamber: "camera",
        dateFrom: "2026-06-17",
        dateTo: "2026-06-17",
        limit: 10,
        offset: 0,
        countOnly: false,
      }),
    ).rejects.toThrow(/legislature/i);
  }, 10000);

  // Interventi da membro del governo (issue #108). Legislature chiuse, quindi
  // valori fermi: Meloni in leg. 16 ha 9 interventi da deputata e 38 da
  // ministra (rif_membroGoverno), 47 in tutto.
  const meloni16 = "http://dati.camera.it/ocd/deputato.rdf/d302103_16";

  it("speeches: Camera deputyUri includes government-member speeches (count = list)", async () => {
    const count = await speechesTool.execute({ chamber: "camera", deputyUri: meloni16, countOnly: true, limit: 100, offset: 0 });
    expect(Number(count.rows[0].count)).toBe(47);
    const list = await speechesTool.execute({ chamber: "camera", deputyUri: meloni16, countOnly: false, limit: 200, offset: 0 });
    expect(list.rows.length).toBe(47);
    const gov = list.rows.filter((r) => r.gov_member_uri);
    expect(gov.length).toBe(38);
    for (const r of gov) {
      expect(r.gov_member_uri).toMatch(/\/membroGoverno\.rdf\/mg302103_/);
      expect(r.deputy_uri).toBe("");
    }
  }, 60000);

  it("speeches: Camera deputyUri without government roles is unchanged", async () => {
    const count = await speechesTool.execute({
      chamber: "camera",
      deputyUri: "http://dati.camera.it/ocd/deputato.rdf/d306921_17",
      countOnly: true,
      limit: 100,
      offset: 0,
    });
    expect(Number(count.rows[0].count)).toBe(51);
  }, 60000);

  it("speeches: legislature conflicting with deputyUri returns nothing", async () => {
    const count = await speechesTool.execute({ chamber: "camera", deputyUri: meloni16, legislature: 19, countOnly: true, limit: 100, offset: 0 });
    expect(Number(count.rows[0].count)).toBe(0);
  }, 60000);

  it("speeches: non-deputy Camera URI gives an explicit hint on empty result", async () => {
    const result = await speechesTool.execute({
      chamber: "camera",
      deputyUri: "http://dati.camera.it/ocd/persona.rdf/p309042",
      countOnly: false,
      limit: 5,
      offset: 0,
    });
    expect(result.rows.length).toBe(0);
    expect(result.columns).toContain("gov_member_uri");
    expect(result.hint).toMatch(/non parlamentari/);
  }, 60000);

  it("speeches: --date-from/--date-to filters Senato to the session date", async () => {
    // Sedute del Senato di marzo 2025: tutte le date restituite devono cadere
    // nell'intervallo (filtro STR su osr:dataSeduta xsd:date).
    const result = await speechesTool.execute({
      chamber: "senato",
      legislature: 19,
      dateFrom: "2025-03-01",
      dateTo: "2025-03-31",
      limit: 200,
      offset: 0,
      countOnly: false,
    });
    expect(result.rows.length).toBeGreaterThan(0);
    for (const r of result.rows) {
      expect(r.date >= "2025-03-01" && r.date <= "2025-03-31").toBe(true);
    }
  }, 30000);

  it("speeches: inputSchema rejects a malformed date (MCP path validation)", () => {
    // Il path MCP valida l'input con questo schema (server.ts makeHandler),
    // come la CLI: una data non YYYY-MM-DD non deve raggiungere executeCamera
    // e finire interpolata nella query SPARQL.
    expect(() =>
      speechesTool.inputSchema.parse({
        chamber: "camera",
        legislature: 19,
        dateFrom: '2026-06-17" injection',
      }),
    ).toThrow();
  });

  it("speeches: countOnly honours the date filter (Camera)", async () => {
    // Sentinella sul ramo count: il filtro data deve applicarsi anche con
    // countOnly:true (dateJoin è dentro la count query). Un giorno con sedute
    // dà un conteggio > 0; un intervallo senza sedute dà 0 — se il filtro
    // fosse ignorato il secondo conterebbe tutti gli interventi della legislatura.
    const withSession = await speechesTool.execute({
      legislature: 19,
      dateFrom: "2026-06-17",
      dateTo: "2026-06-17",
      chamber: "camera",
      countOnly: true,
      limit: 100,
      offset: 0,
    });
    expect(Number(withSession.rows[0].count)).toBeGreaterThan(0);
    const emptyRange = await speechesTool.execute({
      legislature: 19,
      dateFrom: "1990-01-01",
      dateTo: "1990-01-02",
      chamber: "camera",
      countOnly: true,
      limit: 100,
      offset: 0,
    });
    expect(Number(emptyRange.rows[0].count)).toBe(0);
  }, 30000);

  it("aic: returns atti for legislature 19", async () => {
    const result = await aicTool.execute({ legislature: 19, primaryOnly: false, limit: 3, offset: 0 });
    expect(result.rows.length).toBe(3);
    expect(result.rows[0]).toHaveProperty("type");
    expect(result.rows[0]).toHaveProperty("identifier");
  }, 30000);

  it("aic: --date-from/--date-to matches the aula (modification) date, not just presentation (question time)", async () => {
    // Question time del 2025-07-09: interrogazioni a risposta immediata
    // presentate l'8/7 e trattate in Aula il 9/7 (dc:date="20250708-20250709").
    // Filtrando per il 9/7 devono comparire, matchando la data di modifica.
    const result = await aicTool.execute({
      legislature: 19,
      type: "immediata",
      dateFrom: "2025-07-09",
      dateTo: "2025-07-09",
      primaryOnly: false,
      limit: 100,
      offset: 0,
    });
    expect(result.rows.length).toBeGreaterThan(0);
    const qt = result.rows.find((r) => r.identifier === "3/02077");
    expect(qt).toBeDefined();
    expect(qt?.date).toBe("2025-07-08 (modificato 2025-07-09)");
  }, 30000);

  it("aic: exposes the chamber and filters on it (the Camera dataset also holds Senato acts)", async () => {
    // Il dataset AIC della Camera pubblica anche il sindacato ispettivo del
    // Senato (URI a suffisso _S): senza il campo chamber i due rami sono
    // indistinguibili nell'output.
    const senato = await aicTool.execute({
      legislature: 19,
      chamber: "senato",
      primaryOnly: false,
      limit: 5,
      offset: 0,
    });
    expect(senato.rows.length).toBe(5);
    expect(senato.rows.every((r) => r.chamber === "senato")).toBe(true);
    expect(senato.rows.every((r) => r.uri.endsWith("_S"))).toBe(true);

    const camera = await aicTool.execute({
      legislature: 19,
      chamber: "camera",
      primaryOnly: false,
      limit: 5,
      offset: 0,
    });
    expect(camera.rows.every((r) => r.chamber === "camera")).toBe(true);
    expect(camera.rows.some((r) => r.uri.endsWith("_S"))).toBe(false);
  }, 30000);

  it("aic: keyword matches the act text, so it reaches Senato acts too", async () => {
    // Il termine sta nel testo (dc:description), non nel label (che porta solo
    // tipo, cognome, gruppo e data): se il match fosse sul label questi atti
    // non tornerebbero.
    const result = await aicTool.execute({
      legislature: 19,
      keyword: "Navene",
      primaryOnly: false,
      limit: 20,
      offset: 0,
    });
    expect(result.rows.length).toBeGreaterThan(0);
    const senatoActs = result.rows.filter((r) => r.chamber === "senato");
    expect(senatoActs.length).toBeGreaterThan(0);
    expect(senatoActs.every((r) => !r.label.toLowerCase().includes("navene"))).toBe(true);
  }, 30000);

  it("vote-detail: returns individual votes", async () => {
    const result = await voteDetailTool.execute({
      voteUri: "http://dati.camera.it/ocd/votazione.rdf/vs19_047_005",
      limit: 5,
    });
    expect(result.rows.length).toBe(5);
    expect(result.rows[0]).toHaveProperty("vote");
    expect(result.rows[0]).toHaveProperty("group_acronym");
  }, 30000);

  it("vote-detail: --group-acronym resolves against the sigle present in the vote (#77)", async () => {
    // Sigla scritta in minuscolo: deve risolvere e filtrare, non restare vuota.
    const result = await voteDetailTool.execute({
      voteUri: "http://dati.camera.it/ocd/votazione.rdf/vs19_456_018",
      groupAcronym: "fdi",
      limit: 700,
    });
    expect(result.rows.length).toBeGreaterThan(0);
    expect(new Set(result.rows.map((r) => r.group_acronym))).toEqual(new Set(["FDI"]));
    expect(result.hint).toBeUndefined();
  }, 30000);

  it("vote-detail: sigla di groups list non presente nel voto → vuoto con hint, non silenzio (#77)", async () => {
    const result = await voteDetailTool.execute({
      voteUri: "http://dati.camera.it/ocd/votazione.rdf/vs19_456_018",
      groupAcronym: "AZ-PER-RE",
      limit: 700,
    });
    expect(result.rows.length).toBe(0);
    expect(result.hint).toContain("AZ-PER-RE");
    // L'elenco viene dalla query, non da una lista scritta nel codice.
    expect(result.hint).toContain("APERRE");
  }, 30000);

  it("group-members: returns members for legislature 19", async () => {
    const result = await groupMembersTool.execute({ legislature: 19, limit: 3, offset: 0 });
    expect(result.rows.length).toBe(3);
    expect(result.rows[0]).toHaveProperty("group_label");
    expect(result.rows[0]).toHaveProperty("deputy_uri");
  }, 30000);

  it("roles: returns roles with role field populated", async () => {
    const result = await rolesTool.execute({ legislature: 19, limit: 5, offset: 0 });
    expect(result.rows.length).toBe(5);
    const withRole = result.rows.filter((r) => r.role !== "");
    expect(withRole.length).toBeGreaterThan(0);
  }, 30000);

  it("deputy: returns structured detail for Meloni", async () => {
    const result = await deputyTool.execute({ id: 302103, legislature: 19 });
    expect(result.rows.length).toBe(1);
    expect(result.rows[0].first_name).toBe("GIORGIA");
    expect(result.rows[0].last_name).toBe("MELONI");
    expect(result.rows[0].gender).toBe("female");
  }, 30000);

  it("bill: returns structured detail", async () => {
    const result = await billTool.execute({
      uri: "http://dati.camera.it/ocd/attocamera.rdf/ac19_153",
    });
    expect(result.rows.length).toBe(1);
    expect(result.rows[0].type).toBe("Progetto di Legge");
    expect(result.rows[0]).toHaveProperty("initiative");
  }, 30000);

  it("bill: ripulisce label e title da entità HTML, tag e suffisso ^^xsd (legge IA)", async () => {
    // ac19_2316: il literal arriva dal grafo con &quot;/&lt;em&gt;/&nbsp; e con
    // "^^http://www.w3.org/2001/XMLSchema#string" incollato dentro al valore.
    // `bills list` lo ripuliva già, `bill show` no.
    const result = await billTool.execute({
      uri: "http://dati.camera.it/ocd/attocamera.rdf/ac19_2316",
    });
    const r = result.rows[0];
    for (const field of ["label", "title", "description"] as const) {
      expect(r[field]).not.toContain("^^");
      expect(r[field]).not.toMatch(/&(?:quot|lt|gt|amp|nbsp|#\d+);/);
      expect(r[field]).not.toMatch(/<[^>]+>/);
    }
    expect(r.label).toContain('"Disposizioni e deleghe al Governo in materia di intelligenza artificiale"');
    expect(r.label).toContain("(approvato dal Senato)");
  }, 30000);

  it("search: finds Meloni in camera", async () => {
    const result = await searchTool.execute({
      name: "meloni",
      chamber: "camera",
      limit: 10,
    });
    expect(result.rows.length).toBeGreaterThan(0);
    const giorgia = result.rows.find((r) => r.first_name === "Giorgia");
    expect(giorgia).toBeDefined();
    expect(giorgia?.gender).toBe("female");
  }, 30000);

  // Regressione: "nome cognome" deve funzionare anche con un secondo nome in
  // mezzo (label anagrafica "Elena Ethel Schlein"). Prima falliva perché il
  // match era su sottostringa contigua invece che per token.
  it("search: finds middle-name person by 'first last'", async () => {
    const result = await searchTool.execute({
      name: "Elena Schlein",
      chamber: "camera",
      limit: 10,
    });
    const schlein = result.rows.find((r) => r.last_name === "Schlein");
    expect(schlein).toBeDefined();
  }, 30000);

  it("gov-members: returns Meloni government members", async () => {
    const result = await govMembersTool.execute({ legislature: 19, limit: 5, offset: 0 });
    expect(result.rows.length).toBe(5);
    expect(result.rows[0]).toHaveProperty("person_name");
    expect(result.rows[0]).toHaveProperty("role");
  }, 30000);

  it("gov-members: search by name", async () => {
    const result = await govMembersTool.execute({ name: "meloni", limit: 10, offset: 0 });
    expect(result.rows.length).toBeGreaterThan(0);
    expect(result.rows[0].person_name).toContain("MELONI");
  }, 30000);

  it("attendance: aggregates vote counts for Meloni (mostly non-voting as PM)", async () => {
    const result = await attendanceTool.execute({ id: 302103, legislature: 19 });
    expect(result.rows.length).toBe(1);
    const r = result.rows[0];
    expect(r.deputy_name).toBe("GIORGIA MELONI");
    const total =
      Number(r.favorevole) +
      Number(r.contrario) +
      Number(r.astensione) +
      Number(r.non_ha_votato) +
      Number(r.ha_votato) +
      Number(r.altro);
    expect(String(total)).toBe(r.totale);
    expect(Number(r.non_ha_votato)).toBeGreaterThan(Number(r.favorevole));
  }, 30000);

  // Non-regressione: `?v a ocd:voto` è asserita sia in `ocd/` sia in
  // `ocd/votazioni/`, e la vista di default somma le due soluzioni. Senza
  // COUNT(DISTINCT ?v) ogni conteggio raddoppia (qui: 19.744 invece di 9.872).
  // Legislatura chiusa, quindi il valore è fermo; un voto = una votazione.
  it("attendance: conta i voti distinti, non le soluzioni duplicate dai named graph", async () => {
    const result = await attendanceTool.execute({ id: 306921, legislature: 17 });
    expect(result.rows[0].totale).toBe("9872");
  }, 30000);

  // Non-regressione: `non_ha_votato` somma tre situazioni che il dato Camera
  // tiene distinte via dc:description, e confonderle produce il numero
  // fuorviante che il tool pubblicava prima (Meloni "assente" 19.409 volte, di
  // cui 18.998 missioni). Le tre sottocolonne devono sempre ricomporre il
  // totale della categoria, altrimenti una descrizione nuova sta sparendo.
  it("attendance: in_missione + presidente_di_turno + assenze ricompone non_ha_votato", async () => {
    const result = await attendanceTool.execute({ id: 302103, legislature: 19 });
    const r = result.rows[0];
    const somma =
      Number(r.in_missione) + Number(r.presidente_di_turno) + Number(r.assenze);
    // Se questa asserzione salta, la Camera ha introdotto una dc:description
    // nuova: finisce in `altro` invece che fra le assenze, ed è da mappare —
    // non è un deputato diventato assente.
    expect(String(somma)).toBe(r.non_ha_votato);
    // La carica di governo si vede: le missioni superano di molto le assenze.
    expect(Number(r.in_missione)).toBeGreaterThan(Number(r.assenze));
  }, 30000);

  // Legislatura chiusa, quindi i valori sono fermi: Baradello non ha né
  // missioni né turni di presidenza, quindi tutto il non_ha_votato è assenza
  // vera. Verifica anche che le percentuali usino `totale` come denominatore.
  it("attendance: percentuali su legislatura chiusa (valori fermi)", async () => {
    const result = await attendanceTool.execute({ id: 306921, legislature: 17 });
    const r = result.rows[0];
    expect(r.totale).toBe("9872");
    expect(r.assenze).toBe(r.non_ha_votato);
    expect(r.in_missione).toBe("0");
    expect(Number(r.presenze) + Number(r.non_ha_votato)).toBe(Number(r.totale));
    expect(r.assenze_pct).toBe("32.25");
  }, 30000);

  // Stessa insidia di `attendance`, ma qui i pattern duplicati sono due
  // (`?item a ocd:atto` e `?person a ocd:deputato`) e senza DISTINCT il conteggio
  // usciva quadruplicato: 384 invece di 96. Legislatura chiusa, valore fermo.
  it("rank: conta gli atti distinti, non le soluzioni duplicate dai named graph", async () => {
    const result = await rankTool.execute({
      rankBy: "bills-primo-firmatario",
      legislature: 17,
      order: "desc",
      limit: 1,
      offset: 0,
    });
    expect(result.rows[0].count).toBe("96");
  }, 30000);
});

describe("Senato tools", () => {
  // Non-regressione: il primo firmatario è il nodo iniziativa con suffisso
  // "-1", non il minimo alfabetico. Prima del fix due MIN indipendenti
  // accoppiavano il NOME di un firmatario all'URI di un altro: su questo atto,
  // firmato da De Falco, Buccarella, Di Marzio e Nugnes, usciva "Paola Nugnes"
  // con l'URI di Buccarella, e De Falco non compariva. Legislatura chiusa.
  it("sindacato-ispettivo: primo firmatario coerente fra nome e URI", async () => {
    const result = await sindacatoIspettivoTool.execute({
      legislature: 18,
      dateFrom: "2020-04-22",
      dateTo: "2020-04-22",
      limit: 100,
      offset: 0,
    });
    const atto = result.rows.find((r) => r.identifier === "3-01513");
    expect(atto).toBeDefined();
    expect(atto?.presentatore).toBe("Gregorio De Falco");
    expect(atto?.sponsor_uri).toBe("http://dati.senato.it/senatore/32615");
  }, 30000);

  // Filtrando per una COFIRMATARIA, le colonne restano il primo firmatario
  // dell'atto: è la stessa semantica dell'altro ramo della query, non il
  // senatore passato in input.
  it("sindacato-ispettivo: con --senator-uri le colonne restano il primo firmatario", async () => {
    const result = await sindacatoIspettivoTool.execute({
      senatorUri: "http://dati.senato.it/senatore/29147",
      legislature: 18,
      dateFrom: "2020-04-22",
      dateTo: "2020-04-22",
      limit: 100,
      offset: 0,
    });
    const atto = result.rows.find((r) => r.identifier === "3-01513");
    expect(atto?.presentatore).toBe("Gregorio De Falco");
    expect(atto?.sponsor_uri).toBe("http://dati.senato.it/senatore/32615");
  }, 30000);

  it("senators: returns rows for legislature 19", async () => {
    const result = await senatorsTool.execute({ legislature: 19, limit: 3, offset: 0 });
    expect(result.rows.length).toBe(3);
    expect(result.rows[0]).toHaveProperty("first_name");
    expect(result.rows[0]).toHaveProperty("last_name");
  }, 30000);

  it("senators: gender filter uses STR() (foaf:gender is typed → F/M)", async () => {
    // Regressione: al Senato foaf:gender è un letterale tipizzato, quindi
    // il confronto diretto ?gen="F" dà 0; serve STR(?gen).
    const result = await senatorsTool.execute({
      legislature: 19,
      gender: "female",
      limit: 500,
      offset: 0,
    });
    expect(result.rows.length).toBeGreaterThan(0);
    for (const r of result.rows) {
      expect(r.gender).toBe("F");
    }
  }, 30000);

  it("senators: born-from bounds the birth date", async () => {
    const result = await senatorsTool.execute({
      legislature: 19,
      bornFrom: "1980-01-01",
      limit: 500,
      offset: 0,
    });
    expect(result.rows.length).toBeGreaterThan(0);
    for (const r of result.rows) {
      expect(r.birth_date >= "1980-01-01").toBe(true);
    }
  }, 30000);

  it("senator: returns structured detail", async () => {
    const result = await senatorTool.execute({
      uri: "http://dati.senato.it/senatore/32",
    });
    expect(result.rows.length).toBe(1);
    expect(result.rows[0].last_name).toBe("Alberti Casellati");
  }, 30000);

  it("committees: returns active Senato committees for leg 19", async () => {
    const result = await committeesTool.execute({ chamber: "senato", legislature: 19, limit: 300 });
    expect(result.rows.length).toBeGreaterThan(10);
    const affari = result.rows.find((r) =>
      r.short_title.includes("Affari Costituzionali"),
    );
    expect(affari).toBeDefined();
    expect(Number(affari!.session_count)).toBeGreaterThan(100);
  }, 30000);

  it("committees (Senato): le Giunte compaiono anche se nel LOD non hanno sedute (#82)", async () => {
    const result = await committeesTool.execute({ chamber: "senato", legislature: 19, limit: 300 });
    const giunte = result.rows.filter((r) => r.category === "Giunte");
    expect(giunte.length).toBeGreaterThanOrEqual(2);
    // La Giunta elezioni e immunità è l'organo delle autorizzazioni a procedere:
    // prima del fix era invisibile con --legislature, perché il filtro passava
    // dalle sedute e per le Giunte il LOD non ne espone nessuna.
    const immunita = giunte.find((r) => r.short_title.includes("Giunta delle elezioni"));
    expect(immunita).toBeDefined();
    expect(immunita!.session_count).toBe("0");
  }, 30000);

  it("committees (Senato): gli organi privi di anagrafica nella fonte restano visibili, senza nome inventato (#82)", async () => {
    const result = await committeesTool.execute({ chamber: "senato", legislature: 19, limit: 300 });
    // URI referenziati dalle sedute ma inesistenti come risorse (commissione/2-*):
    // devono comparire con le sedute e i campi di testo vuoti.
    const orfani = result.rows.filter((r) => r.short_title === "" && Number(r.session_count) > 0);
    expect(orfani.length).toBeGreaterThan(0);
    expect(Math.max(...orfani.map((r) => Number(r.session_count)))).toBeGreaterThan(100);
    for (const r of orfani) {
      expect(r.title).toBe("");
      expect(r.category).toBe("");
      expect(r.uri).not.toBe("");
    }
  }, 30000);

  it("committees (Senato): --limit tronca dopo il merge, non dentro le query (#82)", async () => {
    // Il limite deve tagliare la classifica finale — i più attivi in testa — e
    // non le due query intermedie, dove taglierebbe righe che l'ordinamento
    // avrebbe promosso.
    const result = await committeesTool.execute({ chamber: "senato", legislature: 19, limit: 5 });
    expect(result.rows.length).toBe(5);
    const counts = result.rows.map((r) => Number(r.session_count));
    expect(counts).toEqual([...counts].sort((a, b) => b - a));
    expect(counts[0]).toBeGreaterThan(500);
  }, 30000);

  it("committees: returns Camera committees for leg 19", async () => {
    const result = await committeesTool.execute({ chamber: "camera", legislature: 19, limit: 300 });
    expect(result.rows.length).toBeGreaterThan(10);
    const giustizia = result.rows.find((r) => r.title.includes("GIUSTIZIA"));
    expect(giustizia).toBeDefined();
    expect(giustizia!.category).toBe("COMMISSIONE PERMANENTE");
    expect(Number(giustizia!.session_count)).toBeGreaterThan(10);
  }, 30000);

  it("audizioni: countOnly coincide con le righe elencate (stesso filtro)", async () => {
    // Il conteggio deve contare i gruppi del GROUP BY, non i dibattiti: con un
    // COUNT sui soli ?dib/?d il totale sarebbe più basso dell'elenco.
    const filter = { legislature: 19, committeeName: "femminicidio" };
    const count = await audizioniTool.execute({ ...filter, countOnly: true, limit: 200, offset: 0 });
    expect(count.columns).toEqual(["count"]);
    const rows = await audizioniTool.execute({ ...filter, limit: 1000, offset: 0 });
    expect(Number(count.rows[0].count)).toBe(rows.rows.length);
  }, 60000);

  it("audizioni: countOnly rifiuta le date in leg. 14 (filtro post-query)", async () => {
    await expect(
      audizioniTool.execute({
        legislature: 14,
        dateFrom: "2003-01-01",
        countOnly: true,
        limit: 200,
        offset: 0,
      }),
    ).rejects.toThrow(/legislatura 14/i);
  }, 30000);

  it("bill-progress: legge nata dal DDL su Senato (S.1055 → L. 177/2025) e Camera (C.703-B, riga finale)", async () => {
    const s = await billProgressTool.execute({ ddlUri: "http://dati.senato.it/ddl/58034", limit: 10, offset: 0 });
    expect(s.rows[0]).toMatchObject({
      law_number: "177",
      law_date: "2025-11-13",
      law_url: "https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:legge:2025-11-13;177",
    });
    const c = await billProgressTool.execute({ uri: "http://dati.camera.it/ocd/attocamera.rdf/ac19_703-B", limit: 100, offset: 0 });
    const last = c.rows[c.rows.length - 1];
    expect(last.status).toMatch(/^Approvato definitivamente/);
    expect(last).toMatchObject({ law_number: "177", law_date: "2025-11-13" });
    // Solo l'ultima riga porta la legge: gli stati precedenti restano vuoti.
    expect(c.rows.slice(0, -1).every((r) => r.law_number === "")).toBe(true);
  }, 60000);

  it("bill-progress: legge costituzionale → urn legge.costituzionale; coppia ambigua → valori grezzi senza link", async () => {
    const ok = await billProgressTool.execute({ ddlUri: "http://dati.senato.it/ddl/59612", limit: 10, offset: 0 });
    expect(ok.rows[0].law_url).toBe(
      "https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:legge.costituzionale:2026-05-18;2",
    );
    const amb = await billProgressTool.execute({ ddlUri: "http://dati.senato.it/ddl/49285", limit: 10, offset: 0 });
    expect(amb.rows[0]).toMatchObject({ law_number: "1;687", law_date: "2020-10-19;2100-01-01", law_url: "" });
    const inCorso = await billProgressTool.execute({ ddlUri: "http://dati.senato.it/ddl/55479", limit: 10, offset: 0 });
    expect(inCorso.rows[0]).toMatchObject({ law_number: "", law_url: "" });
    expect(inCorso.notice).toBeUndefined();
  }, 60000);

  it("bill-progress: countOnly coincide con le righe elencate (Senato)", async () => {
    const filter = { legislature: 19, keyword: "autonomia" };
    const count = await billProgressTool.execute({ ...filter, countOnly: true, limit: 100, offset: 0 });
    expect(count.columns).toEqual(["count"]);
    const rows = await billProgressTool.execute({ ...filter, limit: 1000, offset: 0 });
    expect(Number(count.rows[0].count)).toBe(rows.rows.length);
  }, 60000);

  it("bill-progress: countOnly rifiutato sul ramo Camera e con --number", async () => {
    await expect(
      billProgressTool.execute({ number: "3053", branch: "C", countOnly: true, limit: 100, offset: 0 }),
    ).rejects.toThrow(/solo sull'elenco dei DDL del Senato/i);
    await expect(
      billProgressTool.execute({ number: "1353", branch: "S", countOnly: true, limit: 100, offset: 0 }),
    ).rejects.toThrow(/--number/i);
  }, 30000);

  it("bill-progress: un URI di host sconosciuto è un errore, non l'elenco intero", async () => {
    // Prima l'URI veniva scartato in silenzio: l'elenco tornava con DDL a caso
    // e countOnly con l'intero corpus (58.588), come se fosse la risposta.
    await expect(
      billProgressTool.execute({ uri: "https://example.com/ddl/123", limit: 3, offset: 0 }),
    ).rejects.toThrow(/URI non riconosciuto/i);
    await expect(
      billProgressTool.execute({
        uri: "https://example.com/ddl/123",
        countOnly: true,
        limit: 3,
        offset: 0,
      }),
    ).rejects.toThrow(/URI non riconosciuto/i);
    // Host che *contiene* il dominio senza esserlo: prima passava il controllo
    // per sottostringa e finiva sull'endpoint della Camera, dove tornava vuoto
    // — un "non trovato" al posto di "URI non riconosciuto".
    await expect(
      billProgressTool.execute({
        uri: "https://dati.camera.it.example.org/ocd/attocamera.rdf/ac19_302",
        limit: 3,
        offset: 0,
      }),
    ).rejects.toThrow(/URI non riconosciuto/i);
  }, 30000);

  it("bill-progress: returns DDL for legislature 19", async () => {
    const result = await billProgressTool.execute({ legislature: 19, limit: 3, offset: 0 });
    expect(result.rows.length).toBe(3);
    expect(result.rows[0]).toHaveProperty("status");
    expect(result.rows[0]).toHaveProperty("title");
    expect(result.rows[0].legislature).toBe("19");
  }, 30000);

  it("people: resolves a mixed Camera+Senato batch of URIs to names", async () => {
    const result = await peopleTool.execute({
      uris: [
        "http://dati.senato.it/senatore/32",
        "http://dati.camera.it/ocd/deputato.rdf/d308917_19",
      ],
    });
    expect(result.rows.length).toBe(2);
    const sen = result.rows.find((r) => r.chamber === "senato");
    const cam = result.rows.find((r) => r.chamber === "camera");
    expect(sen?.last_name).toMatch(/casellati/i);
    expect(cam?.last_name).toMatch(/colosimo/i);
    expect(sen?.html_url).toContain("scheda-attivita?did=32");
    expect(cam?.html_url).toContain("19-308917");
  }, 30000);

  it("bill-progress: Camera atto returns iter timeline with same schema as Senato", async () => {
    const camera = await billProgressTool.execute({
      uri: "http://dati.camera.it/ocd/attocamera.rdf/ac19_302",
      limit: 100,
      offset: 0,
    });
    const senato = await billProgressTool.execute({
      legislature: 19,
      limit: 1,
      offset: 0,
    });
    // schema colonne identico tra ramo Camera e ramo Senato (issue #11)
    expect(camera.columns).toEqual(senato.columns);
    expect(camera.rows.length).toBeGreaterThanOrEqual(2);
    const first = camera.rows[0];
    expect(first.ddl_uri).toBe(
      "http://dati.camera.it/ocd/attocamera.rdf/ac19_302",
    );
    expect(first).toHaveProperty("status");
    expect(first.status_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(first.phase).toBe("C.302");
  }, 30000);

  it("bill-progress: Camera keyword matches decoded HTML entities in atto titles", async () => {
    const result = await billProgressTool.execute({
      uri: "http://dati.camera.it/ocd/attocamera.rdf/ac19_2696",
      keyword: "criminalità",
      limit: 10,
      offset: 0,
    });
    expect(result.rows.length).toBeGreaterThan(0);
    expect(
      result.rows.every(
        (r) => r.ddl_uri === "http://dati.camera.it/ocd/attocamera.rdf/ac19_2696",
      ),
    ).toBe(true);
  }, 30000);

  it("bill-progress: --number + --branch C returns the Camera iter timeline (#41)", async () => {
    // dl Covid Camera 2020: --number 2617 --branch C --legislature 18 deve dare
    // la timeline dell'atto Camera (più stati datati), non il record di rimando
    // lato Senato (una riga, phase C.2617, senza date).
    const result = await billProgressTool.execute({
      number: "2617",
      branch: "C",
      legislature: 18,
      limit: 100,
      offset: 0,
    });
    expect(result.rows.length).toBeGreaterThanOrEqual(2);
    expect(result.rows[0].ddl_uri).toBe(
      "http://dati.camera.it/ocd/attocamera.rdf/ac18_2617",
    );
    expect(result.rows[0].phase).toBe("C.2617");
    expect(result.rows[0].status_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    // deve contenere lo stato finale "Legge"
    expect(result.rows.some((r) => /Legge/.test(r.status))).toBe(true);
    // feed RSS Senato della fase C.2617 (#121), uguale su tutte le righe
    expect(result.rows[0].rss_url).toMatch(
      /^https:\/\/www\.senato\.it\/feed-rss\/documenti\/ddl\/rss\/\d+\/18$/,
    );
    expect(new Set(result.rows.map((r) => r.rss_url)).size).toBe(1);
  }, 30000);

  it("bill-progress: a Camera number on branch S falls back to all phases of the same DDL", async () => {
    // La numerazione non si conserva tra i rami: il DDL delega sul nucleare è
    // C.2669 alla Camera e S.1924 al Senato. Chiedere S.2669 dava un vuoto letto
    // come "il Senato non ha ancora l'atto" (report del 29/07/2026). Ora si
    // risale all'idDdl dalla fase C.2669 e si mostrano tutte le fasi.
    const result = await billProgressTool.execute({
      number: "2669",
      branch: "S",
      legislature: 19,
      limit: 100,
      offset: 0,
    });
    expect(result.rows.length).toBeGreaterThanOrEqual(2);
    expect(result.rows.some((r) => r.phase === "C.2669")).toBe(true);
    expect(result.rows.some((r) => r.phase === "S.1924")).toBe(true);
    // Le righe non sono vuote, quindi la spiegazione va in `notice` (hint per
    // contratto parla solo sul vuoto).
    expect(result.notice).toMatch(/non esiste un DDL S\.2669/);
    expect(result.hint).toBeUndefined();
  }, 60000);

  it("bill-progress: the cross-branch notice does not claim completeness when the page is full", async () => {
    // Con --limit 1 su un DDL a due fasi si vede una riga sola: il notice non
    // deve chiamarle "TUTTE le fasi", altrimenti un iter incompleto viene letto
    // come completo — l'errore che questo aggancio esiste per evitare (review
    // Greptile P1 su PR #87).
    const result = await billProgressTool.execute({
      number: "2669",
      branch: "S",
      legislature: 19,
      limit: 1,
      offset: 0,
    });
    expect(result.rows.length).toBe(1);
    expect(result.notice).toMatch(/non esiste un DDL S\.2669/);
    expect(result.notice).not.toMatch(/TUTTE le fasi/);
    expect(result.notice).toMatch(/tagliato dal limite/);
    // Su una pagina tagliata l'assenza di fasi S. non è affermabile.
    expect(result.notice).not.toMatch(/Nessuna fase al Senato/);
  }, 60000);

  it("bill-progress: a number that exists on branch S is NOT overridden by the fallback", async () => {
    // S.1511 (leg. 18) esiste come DDL autonomo, diverso da C.1511: il fallback
    // non deve scattare e non deve comparire alcuna nota cross-ramo.
    const result = await billProgressTool.execute({
      number: "1511",
      branch: "S",
      legislature: 18,
      limit: 10,
      offset: 0,
    });
    expect(result.rows.length).toBeGreaterThan(0);
    expect(result.rows.every((r) => r.phase.startsWith("S.1511"))).toBe(true);
    expect(result.notice).toBeUndefined();
  }, 60000);

  it("bill-progress: --number + --branch C honours pagination filters", async () => {
    const result = await billProgressTool.execute({
      number: "2617",
      branch: "C",
      legislature: 18,
      limit: 1,
      offset: 0,
    });
    expect(result.rows.length).toBe(1);
    expect(result.rows[0].ddl_uri).toBe(
      "http://dati.camera.it/ocd/attocamera.rdf/ac18_2617",
    );
  }, 30000);

  it("bill-progress: empty Camera timeline surfaces a branch-C specific hint", async () => {
    const result = await billProgressTool.execute({
      number: "2617",
      branch: "C",
      legislature: 18,
      dateFrom: "2035-01-01",
      limit: 10,
      offset: 0,
    });
    expect(result.rows.length).toBe(0);
    expect(result.hint).toContain("iter Camera");
    expect(result.hint).toContain("filtri");
  }, 30000);

  it("bill-signatories: returns signatories for a Senato DDL", async () => {
    const result = await billSignatoriesTool.execute({
      billUri: "http://dati.senato.it/ddl/25597",
      limit: 10,
    });
    expect(result.rows.length).toBeGreaterThan(0);
    expect(result.rows[0]).toHaveProperty("name");
    const primary = result.rows.find((r) => r.is_primary === "true");
    expect(primary).toBeDefined();
  }, 30000);

  it("bill-signatories: returns signatories for a Camera atto", async () => {
    const result = await billSignatoriesTool.execute({
      billUri: "http://dati.camera.it/ocd/attocamera.rdf/ac19_2696",
      limit: 50,
    });
    expect(result.rows.length).toBeGreaterThan(0);
    const primary = result.rows.find((r) => r.is_primary === "true");
    expect(primary).toBeDefined();
    expect(primary?.name).toBeTruthy();
  }, 30000);

  it("bill-signatories: Camera group at signing date, not the current one (Capelli: MISTO 2013, PER L'ITALIA 2015)", async () => {
    // d306066_17: MISTO 2013-03-19 → 2014-11-19, poi gr1889 (oggi DES-CD, al
    // tempo "PER L'ITALIA"). Il gruppo deve essere quello alla data della firma.
    const a = await billSignatoriesTool.execute({ billUri: "http://dati.camera.it/ocd/attocamera.rdf/ac17_958", limit: 50 });
    const pa = a.rows.find((r) => r.is_primary === "true");
    expect(pa).toMatchObject({ signed_date: "2013-05-15", withdrawn_date: "", group_label: "MISTO" });
    expect(pa?.group_uri).toMatch(/gr1589$/);
    const b = await billSignatoriesTool.execute({ billUri: "http://dati.camera.it/ocd/attocamera.rdf/ac17_3171", limit: 50 });
    const pb = b.rows.find((r) => r.is_primary === "true");
    expect(pb).toMatchObject({ signed_date: "2015-06-15", group_label: "PER L'ITALIA" });
    expect(pb?.group_uri).toMatch(/gr1889$/);
    expect(a.notice).toBeUndefined();
  }, 60000);

  it("bill-signatories: Camera decree → government proposers have no group", async () => {
    const result = await billSignatoriesTool.execute({ billUri: "http://dati.camera.it/ocd/attocamera.rdf/ac19_2920", limit: 50 });
    expect(result.rows.length).toBeGreaterThan(0);
    expect(result.rows.every((r) => r.group_uri === "" && r.group_label === "")).toBe(true);
    expect(result.rows.every((r) => r.signed_date === "2026-05-07")).toBe(true);
  }, 30000);

  it("bill-signatories: Senato signing/withdrawal dates and group at that date (ddl/55267, senator 32703 withdrew 2023-01-13)", async () => {
    // Verificato il 2026-11-04 via SPARQL: iniziativa INIZ-DDL-50952-32703 con
    // osr:dataRitiroFirma "2023-01-13 00:00:00.0". Il gruppo è quello alla
    // data della firma (dataAggiuntaFirma o presentazione del DDL).
    // DDL presentato il 2022-10-13, primo giorno della leg. 19; i gruppi sono
    // costituiti dal 2022-10-18 (prima osr:inizio della legislatura): chi ha
    // firmato al deposito non aveva ancora un gruppo, e il tool lo lascia
    // vuoto invece di indovinare. Crisanti (36387) ha aggiunto la firma il
    // 2022-11-30 (osr:dataAggiuntaFirma), quando era nel gruppo 49 (PD-IDP).
    const result = await billSignatoriesTool.execute({ billUri: "http://dati.senato.it/ddl/55267", limit: 200 });
    expect(result.notice).toBeUndefined();
    const later = result.rows.find((r) => r.person_uri.endsWith("/senatore/36387"));
    expect(later).toMatchObject({ signed_date: "2022-11-30", withdrawn_date: "" });
    expect(later?.group_uri).toMatch(/\/gruppo\/49$/);
    expect(later?.group_label).toMatch(/Partito Democratico/);
    const withdrawn = result.rows.find((r) => r.person_uri.endsWith("/senatore/32703"));
    expect(withdrawn).toMatchObject({ signed_date: "2022-10-13", withdrawn_date: "2023-01-13", group_uri: "", group_label: "" });
    const primary = result.rows.find((r) => r.is_primary === "true");
    expect(primary).toMatchObject({ signed_date: "2022-10-13", group_uri: "" });
  }, 60000);

  it("bill-signatories: deputies signing a Senato DDL get their Camera group (ddl/59070, Foti)", async () => {
    const result = await billSignatoriesTool.execute({ billUri: "http://dati.senato.it/ddl/59070", limit: 50 });
    const primary = result.rows.find((r) => r.is_primary === "true");
    expect(primary?.person_uri).toContain("dati.camera.it");
    expect(primary?.group_uri).toContain("gruppoParlamentare");
    expect(primary?.group_label).not.toBe("");
  }, 60000);

  it("bill-signatories: Camera government decree resolves ministers via ocd:rif_persona (no empty names)", async () => {
    // Piano Casa (ac19_2920) è un decreto-legge: i proponenti sono ministri
    // (blank node membro-governo). Prima del fix tornavano righe con name="".
    const result = await billSignatoriesTool.execute({
      billUri: "http://dati.camera.it/ocd/attocamera.rdf/ac19_2920",
      limit: 50,
    });
    expect(result.rows.length).toBeGreaterThan(0);
    // Nessun nome vuoto: ogni ministro è risolto via ocd:rif_persona.
    expect(result.rows.every((r) => r.name.trim().length > 0)).toBe(true);
    // Ruolo governativo esplicito e is_primary non "true" (proponenti multipli).
    expect(result.rows.every((r) => r.role.startsWith("Governo"))).toBe(true);
    expect(result.rows.some((r) => r.role.includes("Ministro"))).toBe(true);
    expect(result.rows.every((r) => r.is_primary === "false")).toBe(true);
  }, 30000);

  it("bill-signatories: Senato parliamentary DDL with deputy signatories is not classified as government", async () => {
    // Corte dei Conti (ddl/59070, S.1457): iniziativa Parlamentare con primo
    // firmatario deputato (Foti). Prima del fix l'assenza di osr:senatore
    // faceva classificare tutti come "Governo (proponente)" senza person_uri.
    const result = await billSignatoriesTool.execute({
      billUri: "http://dati.senato.it/ddl/59070",
      limit: 10,
    });
    expect(result.rows.length).toBeGreaterThan(0);
    expect(result.rows.every((r) => !r.role.startsWith("Governo"))).toBe(true);
    const primary = result.rows.find((r) => r.is_primary === "true");
    expect(primary?.role).toBe("primo firmatario");
    expect(primary?.name).toContain("Foti");
    // I deputati sono agganciati via ocd:rif_deputato → URI Camera + scheda.
    expect(primary?.person_uri).toContain("dati.camera.it");
    expect(primary?.html_url).toContain("camera.it/deputati");
  }, 30000);

  it("amendments: returns amendments for legislature 19", async () => {
    const result = await amendmentsTool.execute({ legislature: 19, limit: 3, offset: 0 });
    expect(result.rows.length).toBe(3);
    expect(result.rows[0]).toHaveProperty("number");
    expect(result.rows[0]).toHaveProperty("url");
    expect(result.rows[0].legislature).toBe("19");
  }, 30000);

  it.skipIf(NET_BLOCKED)("amendments: ogni riga espone akn_xml_url (testo raw senza WAF), da LOD o da fallback AKN", async () => {
    // ddl/60233 (Piano Casa): la freschezza del LOD è intermittente (osservato
    // riallinearsi tra il 7 e il 10 lug 2026, wiki senato/emendamenti-freschezza.md).
    // Non si assume quale sorgente risponda in un dato momento: si accetta
    // "lod" o "akn" e si verifica solo che akn_xml_url sia comunque coerente.
    const result = await amendmentsTool.execute({
      ddlUri: "http://dati.senato.it/ddl/60233",
      limit: 5,
      offset: 0,
    });
    expect(result.rows.length).toBe(5);
    expect(["lod", "akn"]).toContain(result.rows[0].source);
    expect(result.rows[0].akn_xml_url).toContain(
      "raw.githubusercontent.com/SenatoDellaRepubblica/AkomaNtosoBulkData/master/Leg19/Atto00060233/",
    );
    expect(result.rows[0].ddl_uri).toBe("http://dati.senato.it/ddl/60233");
  }, 30000);

  it.skipIf(NET_BLOCKED)("amendments: fallback AKN attivo su LOD vuoto, con hint quando anche il bulk è vuoto", async () => {
    // DDL inesistente: LOD vuoto → il fallback interroga il bulk AKN (404 →
    // listing vuoto) e il vuoto è qualificato dall'hint doppia-fonte.
    const result = await amendmentsTool.execute({
      ddlUri: "http://dati.senato.it/ddl/99999999",
      legislature: 19,
      limit: 5,
      offset: 0,
    });
    expect(result.rows.length).toBe(0);
    expect(result.hint).toContain("bulk AKN");
  }, 30000);

  it("amendments: countOnly su legislatura restituisce il conteggio LOD", async () => {
    const result = await amendmentsTool.execute({
      legislature: 19,
      countOnly: true,
      limit: 100,
      offset: 0,
    });
    expect(result.columns).toEqual(["source", "count"]);
    expect(result.rows.length).toBe(1);
    expect(result.rows[0].source).toBe("lod");
    expect(Number(result.rows[0].count)).toBeGreaterThan(0);
  }, 30000);

  it.skipIf(NET_BLOCKED)("amendments: countOnly su ddl reale conta da LOD o da fallback AKN", async () => {
    // Stessa intermittenza di freschezza LOD di ddl/60233 (vedi sopra): non si
    // assume la sorgente, solo che il totale sia positivo e la forma corretta.
    const result = await amendmentsTool.execute({
      ddlUri: "http://dati.senato.it/ddl/60233",
      countOnly: true,
      limit: 100,
      offset: 0,
    });
    expect(result.columns).toEqual(["source", "count"]);
    expect(result.rows.length).toBe(1);
    expect(["lod", "akn"]).toContain(result.rows[0].source);
    expect(Number(result.rows[0].count)).toBeGreaterThan(0);
  }, 30000);

  it.skipIf(NET_BLOCKED)("amendments: countOnly con LOD vuoto passa al fallback AKN (deterministico: ddl inesistente)", async () => {
    // DDL inesistente + legislatura esplicita: LOD 0 → listing AKN 404 →
    // conteggio 0 ma con source "akn", prova che il ramo di fallback è attivo.
    const result = await amendmentsTool.execute({
      ddlUri: "http://dati.senato.it/ddl/99999999",
      legislature: 19,
      countOnly: true,
      limit: 100,
      offset: 0,
    });
    expect(result.rows).toEqual([{ source: "akn", count: "0" }]);
    expect(result.columns).toEqual(["source", "count"]);
  }, 30000);

  it("aknEmptyHint: vuoto genuino (entriesLength 0) vs pagina oltre la fine (entriesLength > 0)", () => {
    // Vuoto genuino: nessuna fonte ha nulla per l'atto.
    expect(aknEmptyHint(0, 0)).toContain("né nel LOD né nel bulk");
    // Pagina oltre la fine: il bulk ha risultati, ma l'offset richiesto li supera —
    // NON deve leggersi come "nessun emendamento" (bug segnalato da Copilot).
    const pastEnd = aknEmptyHint(799, 900);
    expect(pastEnd).not.toContain("né nel LOD né nel bulk");
    expect(pastEnd).toContain("799");
    expect(pastEnd).toContain("900");
  });

  it.skipIf(NET_BLOCKED)("amendments: withProponents estrae il primo firmatario dal testo AKN", async () => {
    // Il bulk AKN contiene anche file stub vuoti (200 OK, zero contenuto —
    // wiki senato/emendamenti-firmatario.md, es. odg G1.17 su questo stesso
    // DDL): non si assume che la riga in posizione 0 sia per forza popolata,
    // solo che ALMENO una riga della finestra lo sia.
    const result = await amendmentsTool.execute({
      ddlUri: "http://dati.senato.it/ddl/60233",
      withProponents: true,
      limit: 5,
      offset: 0,
    });
    expect(result.rows.length).toBe(5);
    const withProponent = result.rows.find((r) => r.first_proponent !== "");
    expect(withProponent).toBeDefined();
    expect(withProponent?.first_proponent_uri).toContain("dati.senato.it");
    expect(withProponent?.number).not.toBe("");
  }, 30000);

  it("amendments: withProponents con limit oltre la soglia fallisce esplicito (offline guard)", async () => {
    // withProponents fa un fetch per riga: senza cap, limit alto (fino a 1000
    // da schema) rischierebbe centinaia/migliaia di richieste HTTP e timeout
    // silenzioso, specie sul Worker.
    await expect(
      amendmentsTool.execute({
        ddlUri: "http://dati.senato.it/ddl/60233",
        withProponents: true,
        limit: 101,
        offset: 0,
      }),
    ).rejects.toThrow(/limit<=100/);
  });

  it.skipIf(NET_BLOCKED)("amendments: enrichProponents fallisce esplicito se TUTTI i fetch al bulk AKN falliscono", async () => {
    // URL raw a percorsi inesistenti (404 reali): un outage/irraggiungibilità
    // di GitHub non deve tradursi in righe silenziosamente vuote,
    // indistinguibili dal caso legittimo "nessun proponente" (file stub).
    const rows = [
      {
        akn_xml_url:
          "https://raw.githubusercontent.com/SenatoDellaRepubblica/AkomaNtosoBulkData/master/Leg19/Atto00060233/emend/00000000-em.akn.xml",
      },
      {
        akn_xml_url:
          "https://raw.githubusercontent.com/SenatoDellaRepubblica/AkomaNtosoBulkData/master/Leg19/Atto00060233/emend/00000001-em.akn.xml",
      },
    ];
    await expect(enrichProponents(rows)).rejects.toThrow(/tutti i 2 fetch/);
  }, 30000);

  it("checkAknTruncation: offset oltre il visibile ma dentro Assemblea troncata -> fallisce esplicito", () => {
    // aula: 1500 reali, solo 1000 visibili (troncato); comm: 50, non troncato.
    // offset 1000 punterebbe al primo elemento "comm" nell'array concatenato,
    // ma potrebbe in realtà essere ancora un elemento di Assemblea non visibile.
    const aula = { totalCount: 1500, names: new Array(1000).fill("x") };
    const comm = { totalCount: 50, names: new Array(50).fill("y") };
    expect(() =>
      checkAknTruncation(aula, comm, 1050, 1000, 10, "Leg19/Atto00000001"),
    ).toThrow(/emendamenti d'Assemblea/);
  });

  it("checkAknTruncation: finestra tutta dentro Assemblea visibile -> non fallisce anche se Assemblea è troncata", () => {
    const aula = { totalCount: 1500, names: new Array(1000).fill("x") };
    const comm = { totalCount: 50, names: new Array(50).fill("y") };
    expect(() =>
      checkAknTruncation(aula, comm, 1050, 990, 10, "Leg19/Atto00000001"),
    ).not.toThrow();
  });

  it("checkAknTruncation: solo Commissione troncata, offset oltre il visibile -> fallisce esplicito", () => {
    const aula = { totalCount: 400, names: new Array(400).fill("x") };
    const comm = { totalCount: 1200, names: new Array(1000).fill("y") };
    expect(() =>
      checkAknTruncation(aula, comm, 1400, 1400, 10, "Leg19/Atto00000001"),
    ).toThrow(/emendamenti di Commissione/);
  });

  it("checkAknTruncation: nessuna troncatura -> non fallisce mai", () => {
    const aula = { totalCount: 400, names: new Array(400).fill("x") };
    const comm = { totalCount: 399, names: new Array(399).fill("y") };
    expect(() =>
      checkAknTruncation(aula, comm, 799, 790, 100, "Leg19/Atto00000001"),
    ).not.toThrow();
  });

  it("amendments: rejects a Camera ddlUri instead of returning empty (offline guard)", async () => {
    await expect(
      amendmentsTool.execute({
        ddlUri: "http://dati.camera.it/ocd/attocamera.rdf/ac19_2696",
        limit: 100,
        offset: 0,
      }),
    ).rejects.toThrow(/solo-Senato/);
  });

  it("senato-votes: --ddl-uri includes the fiducia (no osr:oggetto) and excludes same-day extraneous votes", async () => {
    // DDL 60233 "Piano Casa", seduta 2026-07-01: pregiudiziale (relativoA
    // diretto) + fiducia (ddl_uri vuoto alla fonte, ricollegato per data) +
    // una risoluzione estranea votata lo stesso giorno (da escludere).
    const result = await senatoVotesTool.execute({
      legislature: 19,
      ddlUri: "http://dati.senato.it/ddl/60233",
      limit: 100,
      offset: 0,
    });
    const uris = result.rows.map((r) => r.uri);
    expect(uris).toContain("http://dati.senato.it/votazione/19-434-2"); // fiducia
    expect(uris).toContain("http://dati.senato.it/votazione/19-434-1"); // pregiudiziale
    expect(uris).not.toContain("http://dati.senato.it/votazione/19-434-3"); // risoluzione estranea
    const fiducia = result.rows.find((r) => r.uri.endsWith("19-434-2"));
    expect(fiducia).toBeDefined();
    expect(fiducia!.in_favour).toBe("106");
    expect(fiducia!.against).toBe("62");
    expect(fiducia!.ddl_uri).toBe("http://dati.senato.it/ddl/60233");
    // Il label ha un refuso ("DDL  n. 1994" per S.1944): il numero del label
    // NON risolve ad alcun DDL → azzerato per difesa; poi la propagazione
    // intra-seduta risolve ddl_uri e il backfill rilegge il numero VERO dalla
    // osr:fase (1944). Il tool non emette mai il refuso 1994 come bill_number.
    expect(fiducia!.bill_number).toBe("1944");
  }, 30000);

  it("senato-votes: --ddl-uri resolves the legislature from the DDL, not the default 19", async () => {
    // DDL 52988 = S.1811 (decreto lockdown DL 19/2020), legislatura 18. L'URI
    // dati.senato.it/ddl/{N} non codifica la legislatura: senza risolverla dal
    // DDL, il filtro di default (19) darebbe un falso negativo silenzioso.
    // Nessun --legislature passato: deve comunque trovare il voto di leg.18.
    const result = await senatoVotesTool.execute({
      legislature: 19,
      ddlUri: "http://dati.senato.it/ddl/52988",
      limit: 100,
      offset: 0,
    });
    const voto = result.rows.find((r) => r.uri.endsWith("/18-219-1"));
    expect(voto).toBeDefined();
    expect(voto!.ddl_uri).toBe("http://dati.senato.it/ddl/52988");
    // rss_url deve puntare alla legislatura del DDL (18), non al default 19.
    expect(voto!.rss_url).toContain("/52988/18");
  }, 30000);

  it("senato-votes: backfills bill_number from the resolved DDL on generic labels", async () => {
    // 19-376-2 (Corte dei Conti): label "Votazione finale" senza numero, ma
    // ddl_uri risolto via osr:relativoA → bill_number = fase S.1457.
    const result = await senatoVotesTool.execute({
      legislature: 19,
      keyword: "corte dei conti",
      dateFrom: "2025-12-20",
      dateTo: "2025-12-31",
      limit: 100,
      offset: 0,
    });
    const finale = result.rows.find((r) => r.uri.endsWith("/19-376-2"));
    expect(finale?.label).toBe("Votazione finale");
    expect(finale?.bill_number).toBe("1457");
    expect(finale?.ddl_uri).toBe("http://dati.senato.it/ddl/59070");
  }, 45000);

  it("senato-votes: ddl_title resolves the linked osr:Documento title (not just osr:Ddl)", async () => {
    // Seduta 19-438 (16/7/2026): risoluzioni di commissione sull'autonomia
    // differenziata. ddl_uri punta a un osr:Documento (non osr:Ddl) — il
    // titolo va risolto comunque, senza richiedere `a osr:Ddl` nel BGP.
    const result = await senatoVotesTool.execute({
      legislature: 19,
      dateFrom: "2026-07-16",
      dateTo: "2026-07-16",
      limit: 100,
      offset: 0,
    });
    const veneto = result.rows.find((r) => r.uri.endsWith("/19-438-8"));
    expect(veneto?.ddl_uri).toBe("http://dati.senato.it/documento/54207");
    expect(veneto?.ddl_title).toBe(
      "Risoluzione su schemi di intesa preliminare autonomia regione Veneto",
    );
    const cataldi = result.rows.find((r) => r.uri.endsWith("/19-438-3"));
    expect(cataldi?.ddl_uri).toBe("http://dati.senato.it/documento/54204");
    expect(cataldi?.ddl_title).toBe(
      "Risoluzione su schemi di intesa preliminare autonomia regione Liguria",
    );
  }, 30000);

  it("senato-votes: --keyword also matches osr:titoloBreve of the linked documento (not just osr:titolo)", async () => {
    // Stesso caso di sopra (19-438-3, ODG Cataldi su documento/54204): il
    // label ("ODG G170, Cataldi e altri") non nomina la Liguria, solo il
    // documento collegato. Prima del fix il match --keyword guardava solo
    // osr:titolo (già copre "Liguria" qui, ma la query ora include anche
    // osr:titoloBreve senza regressioni).
    const result = await senatoVotesTool.execute({
      legislature: 19,
      keyword: "regione liguria",
      dateFrom: "2026-07-16",
      dateTo: "2026-07-16",
      limit: 100,
      offset: 0,
    });
    const cataldi = result.rows.find((r) => r.uri.endsWith("/19-438-3"));
    expect(cataldi).toBeDefined();
    expect(cataldi?.ddl_title).toBe(
      "Risoluzione su schemi di intesa preliminare autonomia regione Liguria",
    );
  }, 30000);

  it("senato-votes: --ddl-uri includes the fiducia when it falls on a different seduta than the strongly-linked vote", async () => {
    // DDL 59201 = S.1509 (decreto sicurezza 2025): la pregiudiziale
    // (osr:oggetto/osr:relativoA) è del 2025-06-03, la fiducia (senza
    // osr:oggetto) è del giorno DOPO, 2025-06-04 — sedute diverse. Prima del
    // fix, la risoluzione delle date del DDL si basava solo sul link forte
    // (2025-06-03): la fiducia del 4/6 restava fuori dal filtro data e
    // spariva silenziosamente (nessun errore, riga mancante).
    const result = await senatoVotesTool.execute({
      legislature: 19,
      ddlUri: "http://dati.senato.it/ddl/59201",
      limit: 100,
      offset: 0,
    });
    const uris = result.rows.map((r) => r.uri);
    expect(uris).toContain("http://dati.senato.it/votazione/19-311-1"); // pregiudiziale 3/6
    expect(uris).toContain("http://dati.senato.it/votazione/19-312-1"); // fiducia 4/6
    const fiducia = result.rows.find((r) => r.uri.endsWith("19-312-1"));
    expect(fiducia).toBeDefined();
    expect(fiducia!.date).toBe("2025-06-04");
    expect(fiducia!.in_favour).toBe("109");
    expect(fiducia!.against).toBe("69");
    expect(fiducia!.ddl_uri).toBe("http://dati.senato.it/ddl/59201");
  }, 30000);

  it("bill: rejects Senato URIs with a routing message (solo-Camera)", async () => {
    await expect(
      billTool.execute({ uri: "http://dati.senato.it/ddl/59070" }),
    ).rejects.toThrow(/solo-Camera.*bill-progress/s);
  });

  it("senato-votes: --keyword matches the DDL title also for fiducie (no osr:oggetto)", async () => {
    // Fiducia decreto sicurezza (19-312-1): label "Disegno di legge n.1509.
    // Votazione questione di fiducia" senza la parola "sicurezza", che vive
    // solo nel titolo del DDL 59201. Prima del fix il filtro keyword SPARQL
    // la escludeva (niente osr:oggetto → ?ddlTitolo unbound).
    const result = await senatoVotesTool.execute({
      legislature: 19,
      keyword: "sicurezza",
      dateFrom: "2025-06-01",
      dateTo: "2025-06-10",
      limit: 100,
      offset: 0,
    });
    const fiducia = result.rows.find((r) => r.uri.endsWith("/19-312-1"));
    expect(fiducia).toBeDefined();
    expect(fiducia?.bill_number).toBe("1509");
    expect(fiducia?.ddl_uri).toBe("http://dati.senato.it/ddl/59201");
  }, 45000);

  it("senato-votes: --limit restituisce esattamente N voti distinti (no undercount da testi unificati)", async () => {
    // Regressione: SELECT DISTINCT è sulla tupla (?v … ?ddl ?oggetto), e una
    // votazione su testi unificati ha più ?ddl via osr:relativoA → più righe
    // per lo stesso ?v. Prima del fix LIMIT n tagliava le righe grezze e il
    // dedup portava a meno di n voti (--limit 100 restituiva 80, --limit 200
    // restituiva 104, senza alcun avviso). Ora l'over-fetch accumula voti
    // distinti fino a coprire il limit richiesto.
    const result = await senatoVotesTool.execute({
      legislature: 19,
      limit: 200,
      offset: 0,
    });
    expect(result.rows).toHaveLength(200);
    expect(new Set(result.rows.map((r) => r.uri)).size).toBe(200);
  }, 60000);

  it("senato-votes: --offset pagina in unità di voti distinti (pagine disgiunte)", async () => {
    // Regressione: l'offset era contato in righe grezze, ma l'over-fetch di
    // pagina 1 consumava un numero variabile di righe (rapporto righe/voto non
    // costante) → la pagina 2 ricadeva dentro la 1 (overlap osservato 20/100).
    // Ora offset è in voti distinti: pagine consecutive non condividono voti.
    const page0 = await senatoVotesTool.execute({
      legislature: 19,
      limit: 100,
      offset: 0,
    });
    const page1 = await senatoVotesTool.execute({
      legislature: 19,
      limit: 100,
      offset: 100,
    });
    expect(page0.rows).toHaveLength(100);
    expect(page1.rows).toHaveLength(100);
    const uris0 = new Set(page0.rows.map((r) => r.uri));
    expect(page1.rows.filter((r) => uris0.has(r.uri))).toEqual([]);
  }, 90000);

  it("senato-votes: offset profondo restituisce la pagina giusta (no troncamento del guard)", async () => {
    // Regressione (review PR #104, Greptile): con un page-guard fisso basso un
    // offset valido oltre la capacità di scan del loop tornava una pagina
    // vuota/corta in silenzio, senza che la fonte fosse esaurita. Ora il loop
    // termina solo per target raggiunto o esaurimento: offset 4500 (su 8.102
    // voti in leg. 19) deve restituire 50 voti distinti.
    const result = await senatoVotesTool.execute({
      legislature: 19,
      limit: 50,
      offset: 4500,
    });
    expect(result.rows).toHaveLength(50);
    expect(new Set(result.rows.map((r) => r.uri)).size).toBe(50);
  }, 90000);

  it("bill-text: Camera lists the text versions in date order (AC 2696: presentato + testo commissione)", async () => {
    const result = await billTextTool.execute({
      uri: "http://dati.camera.it/ocd/attocamera.rdf/ac19_2696",
    });
    const versions = result.rows.filter((r) => r.kind === "versione");
    expect(versions.map((r) => r.date)).toEqual(["2025-11-12", "2026-05-20"]);
    expect(versions[1].url).toMatch(/getDocumento\.ashx\?.*camera\.2696_A\./);
    for (const r of versions) expect(r.auth).toBe("none");
    // Stesse chiavi su tutte le righe, anche dove date è vuota.
    for (const r of result.rows) expect(Object.keys(r).sort()).toEqual([...result.columns].sort());
  }, 30000);

  it("bill-text: Camera next reading of the shuttle lives on the variant act (AC 703-B)", async () => {
    const result = await billTextTool.execute({
      uri: "http://dati.camera.it/ocd/attocamera.rdf/ac19_703-B",
    });
    const versions = result.rows.filter((r) => r.kind === "versione");
    expect(versions).toHaveLength(1);
    expect(versions[0].description).toMatch(/trasmesso dal Senato/);
  }, 30000);

  it.skipIf(NET_BLOCKED)("camera-amendments: scrapes counts per sede (sentinel: AC 2696 ref=37/ass=25)", async () => {
    const result = await cameraAmendmentsTool.execute({
      billUri: "http://dati.camera.it/ocd/attocamera.rdf/ac19_2696",
      countOnly: true,
      limit: 2000,
    });
    const bySede = Object.fromEntries(result.rows.map((r) => [r.sede, Number(r.count)]));
    expect(bySede["referente"]).toBe(37);
    expect(bySede["assemblea"]).toBe(25);
  }, 30000);

  it.skipIf(NET_BLOCKED)("camera-amendments: lists amendments with number and signatory (AC 2696)", async () => {
    const result = await cameraAmendmentsTool.execute({
      billUri: "http://dati.camera.it/ocd/attocamera.rdf/ac19_2696",
      countOnly: false,
      limit: 2000,
    });
    expect(result.rows.length).toBe(62);
    expect(result.rows[0]).toHaveProperty("number");
    expect(result.rows[0]).toHaveProperty("first_signatory");
    expect(result.rows[0].text_url).toMatch(/getPropostaEmendativa\.aspx/);
  }, 30000);

  it.skipIf(NET_BLOCKED)("camera-amendments: falls back to the ostr index on historical acts where the scheda has no direct link (AC 2402, leg.18)", async () => {
    // La scheda-atto storica (leg.18) non incorpora più getProposteEmendative.aspx
    // (il bottone "Emendamenti" punta al motore di ricerca generico
    // ricerca-emendamenti): prima del fix il tool restituiva 0 righe senza
    // errore pur esistendo gli emendamenti alla fonte. L'indice strutturato
    // apps/emendamenti/ostr/{leg} li contiene comunque.
    const result = await cameraAmendmentsTool.execute({
      billUri: "http://dati.camera.it/ocd/attocamera.rdf/ac18_2402",
      countOnly: false,
      limit: 2000,
    });
    const bySede: Record<string, number> = {};
    for (const r of result.rows) bySede[r.sede] = (bySede[r.sede] ?? 0) + 1;
    expect(bySede["referente"]).toBe(54);
    expect(bySede["assemblea"]).toBe(53);
    // Emendamento Locatelli (Lega) sulla sospensione dei centri diurni,
    // citato dalla stampa sul dl Covid, votato in Assemblea.
    const locatelli = result.rows.find(
      (r) => r.sede === "assemblea" && r.number === "1.52",
    );
    // Nbsp (U+00A0) tra cognome e nome nel dato grezzo, non normalizzato dal tool.
    expect(locatelli?.first_signatory).toBe("Locatelli Alessandra");
  }, 30000);

  it("camera-amendments: rejects a Senato URI (offline guard)", async () => {
    await expect(
      cameraAmendmentsTool.execute({
        billUri: "http://dati.senato.it/ddl/60131",
        countOnly: false,
        limit: 2000,
      }),
    ).rejects.toThrow(/atto Camera/);
  });

  it("documents: returns documents for legislature 19", async () => {
    const result = await documentsTool.execute({ legislature: 19, limit: 3, offset: 0 });
    expect(result.rows.length).toBe(3);
    expect(result.rows[0]).toHaveProperty("type");
    expect(result.rows[0]).toHaveProperty("title");
    expect(result.rows[0]).toHaveProperty("status");
    // feed RSS dell'iter del documento (#121)
    for (const r of result.rows) {
      expect(r.rss_url).toBe(
        `https://www.senato.it/feed-rss/documenti/doc/rss/${r.uri.match(/documento\/(\d+)$/)?.[1]}/19`,
      );
    }
  }, 30000);

  it("senato-attendance: aggregates vote counts for a senator in legislature 19", async () => {
    const result = await senatoAttendanceTool.execute({
      senatorUri: "http://dati.senato.it/senatore/3900",
      legislature: 19,
    });
    expect(result.rows.length).toBe(1);
    const r = result.rows[0];
    const total =
      Number(r.favorevole) +
      Number(r.contrario) +
      Number(r.astenuto) +
      Number(r.presente_non_votante) +
      Number(r.in_congedo_missione);
    expect(String(total)).toBe(r.totale);
    expect(Number(r.totale)).toBeGreaterThan(0);
    // Formula di Openpolis: le tre quote coprono esattamente il denominatore.
    expect(Number(r.presenze) + Number(r.in_congedo_missione)).toBe(Number(r.totale));
    expect(Number(r.totale) + Number(r.assenze)).toBe(Number(r.votazioni_periodo));
    const somma =
      Number(r.presenze_pct) + Number(r.missioni_pct) + Number(r.assenze_pct);
    expect(somma).toBeGreaterThan(99.9);
    expect(somma).toBeLessThan(100.1);
  }, 30000);

  // Il denominatore è limitato al periodo di mandato: senza quel vincolo una
  // subentrata a legislatura iniziata (Gaudiano, in carica dall'8/1/2025)
  // risulterebbe assente per i due anni in cui non sedeva in Senato — assente
  // all'80% invece che presente al 96%.
  it("senato-attendance: il denominatore copre solo il mandato di chi subentra", async () => {
    const r = (
      await senatoAttendanceTool.execute({
        senatorUri: "http://dati.senato.it/senatore/32640",
        legislature: 19,
      })
    ).rows[0];
    expect(Number(r.votazioni_periodo)).toBeGreaterThan(Number(r.totale));
    expect(Number(r.presenze_pct)).toBeGreaterThan(50);
  }, 30000);
});

// ---------------------------------------------------------------------------
// Trasferiti da `committee-sessions.intervento-null.test.ts`: erano test LIVE
// (ogni `execute()` interroga dati.senato.it) in un file che il job CI
// "Deterministic tests (no live SPARQL)" NON escludeva. Risultato: la CI
// diventava rossa a caso, quando il runner GitHub incassava un 403
// dall'endpoint, su PR che non c'entravano nulla — un segnale di fallimento
// che indicava il colpevole sbagliato. I test live stanno qui, che è l'unico
// file (con sparql.test.ts) che la CI esclude.
// ---------------------------------------------------------------------------

/**
 * Il grafo del Senato ha una risorsa `osr:Intervento` senza identità
 * (`intervento/null`) in cui collassano gli interventi privi di id, collegata a
 * 36.853 sedute e 47.571 oggetti di trattazione. Il join
 * oggetto→intervento→seduta la attraversava, quindi restituiva righe FALSE: per
 * l'Atto del Governo n. 418 (schema di d.lgs. su IA e attività di polizia)
 * erano 18.945 sedute, incluse sedute d'Assemblea del 1996. Vedi
 * `src/core/senato-intervento-null.ts` e la trappola nel wiki LOD.
 */
describe("committee-sessions: la risorsa Intervento senza identità non genera righe", () => {
  it("su un atto agganciato solo al nodo senza id non inventa sedute, e spiega il vuoto", async () => {
    await expect(
      committeeSessionsTool.execute({
        ddlUri: "http://dati.senato.it/documento/54072",
        chamber: "both",
        limit: 200,
        offset: 0,
      }),
    ).rejects.toThrow(/senza identità/);
  }, 60000);

  it("non menziona il nodo quando l'atto semplicemente non è mai andato in commissione", async () => {
    // URI valido ma senza alcun oggetto di trattazione collegato: qui il vuoto è
    // genuino e il messaggio deve restare quello generico.
    await expect(
      committeeSessionsTool.execute({
        ddlUri: "http://dati.senato.it/documento/999999999",
        chamber: "both",
        limit: 200,
        offset: 0,
      }),
    ).rejects.toThrow(/potrebbe non essere ancora stato esaminato/);
  }, 60000);

  it("un DDL realmente esaminato resta completo e senza sedute fuori legislatura", async () => {
    // DDL delega nucleare (S.1924): 17 sedute, tutte della legislatura 19. Il
    // filtro non deve tagliare le righe legittime — inclusa la seduta d'Aula del
    // 29/7/2026, che viene da un intervento con id vero.
    const result = await committeeSessionsTool.execute({
      ddlUri: "http://dati.senato.it/ddl/60187",
      chamber: "both",
      limit: 1000,
      offset: 0,
    });
    expect(result.rows.length).toBeGreaterThan(10);
    expect(result.rows.every((r) => r.date >= "2022-01-01")).toBe(true);
  }, 60000);
});

describe("committee-sessions --count-only: uno zero non va letto come 'non esaminato'", () => {
  it("spiega lo zero quando l'atto è agganciato solo al nodo senza id", async () => {
    const result = await committeeSessionsTool.execute({
      ddlUri: "http://dati.senato.it/documento/54072",
      chamber: "both",
      countOnly: true,
      limit: 200,
      offset: 0,
    });
    expect(result.rows[0].count).toBe("0");
    expect(result.notice).toMatch(/NON significa che l'atto non sia stato esaminato/);
  }, 60000);

  it("non aggiunge rumore quando le sedute ci sono", async () => {
    const result = await committeeSessionsTool.execute({
      ddlUri: "http://dati.senato.it/ddl/60187",
      chamber: "both",
      countOnly: true,
      limit: 200,
      offset: 0,
    });
    expect(Number(result.rows[0].count)).toBeGreaterThan(10);
    expect(result.notice).toBeUndefined();
  }, 60000);
});

/**
 * `withTruncationNotice` riconosce i conteggi solo se hanno la SOLA colonna
 * `count`, mentre qui le colonne sono `chamber`+`count`: con `--limit 1` la riga
 * singola faceva scattare `rows.length >= limit` e comparire un avviso di
 * troncamento su un totale esatto (review Copilot su PR #88). La guardia non si
 * può generalizzare a "ha una colonna count", perché `rank`/`group-rank` sono
 * elenchi che quella colonna ce l'hanno: la dichiarazione spetta al tool.
 */
describe("committee-sessions --count-only: un aggregato non è una pagina troncata", () => {
  it("dichiara truncated:false sul conteggio per DDL, anche con limit basso", async () => {
    const result = await committeeSessionsTool.execute({
      ddlUri: "http://dati.senato.it/ddl/60187",
      chamber: "both",
      countOnly: true,
      limit: 1,
      offset: 0,
    });
    expect(result.rows.length).toBe(1);
    expect(result.truncated).toBe(false);
  }, 60000);

  it("dichiara truncated:false anche sul conteggio per commissione", async () => {
    const result = await committeeSessionsTool.execute({
      committeeUri: "http://dati.senato.it/commissione/0-14",
      chamber: "senato",
      countOnly: true,
      limit: 1,
      offset: 0,
    });
    expect(Number(result.rows[0].count)).toBeGreaterThan(0);
    expect(result.truncated).toBe(false);
  }, 60000);
});
