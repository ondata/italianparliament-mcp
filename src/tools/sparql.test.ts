import { afterEach, describe, it, expect, vi } from "vitest";
import { sparqlTool, validateSelectQuery } from "./sparql.js";

describe("sparql tool", () => {
  describe("validateSelectQuery", () => {
    it("rifiuta un update che nasconde una SELECT più avanti", () => {
      expect(() =>
        validateSelectQuery(
          "INSERT DATA { <http://x/a> <http://x/b> 1 } ; SELECT ?s WHERE { ?s ?p ?o }",
        ),
      ).toThrow("Solo query SELECT supportate");
    });

    it("rifiuta un update concatenato dopo una SELECT", () => {
      expect(() =>
        validateSelectQuery("SELECT ?s WHERE { ?s ?p ?o } ; DROP GRAPH <http://x/g>"),
      ).toThrow("keyword di scrittura DROP");
    });

    it("ignora una keyword di scrittura che sta dentro un commento", () => {
      expect(() =>
        validateSelectQuery("# DELETE WHERE { ?s ?p ?o }\nSELECT ?s WHERE { ?s ?p ?o }"),
      ).not.toThrow();
    });

    it("non scambia per scrittura un letterale che contiene una keyword", () => {
      expect(() =>
        validateSelectQuery(
          'SELECT ?t WHERE { ?s ?p ?t . FILTER(CONTAINS(?t, "delete")) }',
        ),
      ).not.toThrow();
    });

    it("non scambia per scrittura un IRI che contiene una keyword", () => {
      expect(() =>
        validateSelectQuery(
          "PREFIX x: <http://dati.camera.it/ocd/add-drop/> SELECT ?s WHERE { ?s a x:cosa }",
        ),
      ).not.toThrow();
    });
  });

  describe("validation", () => {
    it("rejects non-SELECT queries", async () => {
      await expect(
        sparqlTool.execute({
          query: "CONSTRUCT { ?s ?p ?o } WHERE { ?s ?p ?o }",
          endpoint: "camera",
          limit: 10,
        }),
      ).rejects.toThrow("Solo query SELECT supportate");
    });

    it("rejects DELETE queries", async () => {
      await expect(
        sparqlTool.execute({
          query: "DELETE WHERE { ?s ?p ?o }",
          endpoint: "camera",
          limit: 10,
        }),
      ).rejects.toThrow("Solo query SELECT supportate");
    });

    it("accepts a one-line SELECT with a #-terminated PREFIX before SELECT (regression)", async () => {
      const result = await sparqlTool.execute({
        query:
          "PREFIX ocd: <http://dati.camera.it/ocd/> PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#> SELECT ?label WHERE { ?o a ocd:legislatura ; rdfs:label ?label }",
        endpoint: "camera",
        limit: 1,
      });
      expect(result.rows.length).toBe(1);
    }, 30000);
  });

  describe("eli-dl", () => {
    const query = `PREFIX dl: <http://data.europa.eu/eli/eli-draft-legislation-ontology#>
SELECT ?numero ?inizio WHERE {
  ?cercato dl:activity_id "C.2721" ; dl:forms_part_of ?progetto .
  ?lettura dl:forms_part_of ?progetto ; dl:activity_id ?numero ; dl:activity_order ?ordine .
  OPTIONAL { ?lettura dl:activity_start_date ?inizio }
} ORDER BY ?ordine`;

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it("da un numero Camera restituisce le letture dei due rami", async () => {
      const result = await sparqlTool.execute({ query, endpoint: "eli-dl", limit: 10 });
      expect(result.rows).toEqual([
        { numero: "S.1519", inizio: "2025-06-03" },
        { numero: "C.2721", inizio: "2025-11-27" },
      ]);
    }, 30000);

    it("su 403 spiega il filtro della Camera e non ritenta", async () => {
      const spy = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValue(new Response("Richiesta non consentita", { status: 403 }));
      await expect(
        sparqlTool.execute({ query, endpoint: "eli-dl", limit: 10 }),
      ).rejects.toThrow("filtro di sicurezza della Camera");
      expect(spy).toHaveBeenCalledTimes(1);
    });
  });

  describe("integration", () => {
    it("executes a count query on Camera", async () => {
      const result = await sparqlTool.execute({
        query: "PREFIX ocd: <http://dati.camera.it/ocd/> SELECT (COUNT(?s) AS ?n) WHERE { ?s a ocd:legislatura }",
        endpoint: "camera",
        limit: 1,
      });
      expect(result.rows.length).toBe(1);
      expect(Number(result.rows[0].n)).toBeGreaterThan(0);
    }, 30000);

    it("executes a count query on Senato", async () => {
      const result = await sparqlTool.execute({
        query: "PREFIX osr: <http://dati.senato.it/osr/> SELECT (COUNT(?s) AS ?n) WHERE { ?s a osr:Senatore }",
        endpoint: "senato",
        limit: 1,
      });
      expect(result.rows.length).toBe(1);
      expect(Number(result.rows[0].n)).toBeGreaterThan(0);
    }, 30000);
  });
});
