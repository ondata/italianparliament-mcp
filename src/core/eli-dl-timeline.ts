import { elQuery } from "./client.js";
import { flattenBindings } from "./flatten.js";
import { sparqlStringLiteral } from "./sparql-literal.js";

/** Il laboratorio ELI-DL copre solo la XIX legislatura. */
const ELI_DL_LEGISLATURE = "19";

export interface EliDlTimeline {
  title: string;
  /** Inizio della lettura: coincide con la presentazione dell'atto Camera. */
  start: string;
  states: { date: string; status: string }[];
  /** Tutte le letture del progetto nei due rami, in ordine di iter. */
  readings: string[];
}

/**
 * Timeline di una lettura Camera dal laboratorio ELI-DL, riserva di
 * `bill-progress` quando /sparql della Camera non risponde. Date verificate
 * identiche a quelle OCD su C.703-B e C.2696; le diciture sono più generiche
 * ("Approvato definitivamente" sia prima sia dopo la pubblicazione).
 *
 * `undefined` se l'atto non c'è: il laboratorio è in ritardo sugli atti
 * recenti, quindi il chiamante non deve leggerlo come "atto inesistente".
 */
export async function eliDlTimeline(
  legislature: string,
  id: string,
): Promise<EliDlTimeline | undefined> {
  if (legislature !== ELI_DL_LEGISLATURE) return undefined;
  const act = sparqlStringLiteral(`C.${id}`);
  const prefix = "PREFIX dl: <http://data.europa.eu/eli/eli-draft-legislation-ontology#>";

  const states = flattenBindings(
    await elQuery(`${prefix}
PREFIX skos: <http://www.w3.org/2004/02/skos/core#>
SELECT ?evento ?data ?stato WHERE {
  ?lettura dl:activity_id ${act} .
  ?evento dl:forms_part_of ?lettura ; dl:activity_date ?data ; dl:occured_at_stage ?fase .
  ?fase skos:prefLabel ?stato .
  FILTER(LANG(?stato) = "it")
}
ORDER BY ?data ?evento
LIMIT 200`),
  );
  if (states.length === 0) return undefined;

  const readings = flattenBindings(
    await elQuery(`${prefix}
SELECT ?titolo ?numero ?ordine ?inizio WHERE {
  ?cercata dl:activity_id ${act} ; dl:forms_part_of ?progetto .
  ?progetto dl:process_title ?titolo .
  ?lettura dl:forms_part_of ?progetto ; dl:activity_id ?numero ; dl:activity_order ?ordine .
  OPTIONAL { ?lettura dl:activity_start_date ?inizio }
}
ORDER BY ?ordine
LIMIT 100`),
  );

  // Lo stesso giorno può avere più stati: l'ordine sta nel suffisso numerico
  // dell'URI (stato_2, stato_10), che ORDER BY confronterebbe come testo.
  const seq = (uri?: string) => Number(uri?.match(/_(\d+)$/)?.[1] ?? 0);
  const sorted = [...states].sort(
    (a, b) => (a.data ?? "").localeCompare(b.data ?? "") || seq(a.evento) - seq(b.evento),
  );
  const seen = new Set<string>();
  return {
    title: readings[0]?.titolo ?? "",
    start: readings.find((r) => r.numero === `C.${id}`)?.inizio ?? "",
    states: sorted
      .map((r) => ({ date: r.data ?? "", status: r.stato ?? "" }))
      // Come il SELECT DISTINCT della timeline OCD.
      .filter((s) => {
        const key = `${s.date}|${s.status}`;
        return !seen.has(key) && !!seen.add(key);
      }),
    readings: [...new Set(readings.map((r) => r.numero ?? "").filter(Boolean))],
  };
}
