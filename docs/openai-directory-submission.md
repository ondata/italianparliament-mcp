# OpenAI plugin directory submission

Material for the submission of the Italian Parliament plugin to OpenAI's plugin directory (ChatGPT and Codex), issue #128. Submission path: plugin portal → Create plugin → With MCP, endpoint `https://italianparliament-mcp.andy-pr.workers.dev/mcp` (Streamable HTTP, no authentication), with the `italian-parliament-mcp` skill in the same draft.

## Contents

- Domain verification
- Positive test cases
- Negative test cases
- Release notes

## Domain verification

The portal asks to serve an exact token at `/.well-known/openai-apps-challenge` on the MCP host. The Worker serves the value of the secret `OPENAI_APPS_CHALLENGE` there (404 when unset):

```bash
npx wrangler secret put OPENAI_APPS_CHALLENGE   # paste the token from the portal
curl -s https://italianparliament-mcp.andy-pr.workers.dev/.well-known/openai-apps-challenge
```

## Positive test cases

Results checked against the live server on 2026-12-03. Counts and rankings change as new data is published, so the expected result describes the shape and quotes the value seen on that date.

1. **Follow an Atto del Governo**
   - Prompt: «Dammi il feed RSS per seguire l'Atto del Governo n. 476»
   - Expected tools: `documents` (legislature 19, type «Atto del Governo»)
   - Expected result: the act (schema of legislative decree on the Codice dell'amministrazione digitale, presented 2026-11-27) and its `rss_url` `https://www.senato.it/feed-rss/documenti/doc/rss/55352/19`, with the note that the Senato site is behind an anti-bot filter and the feed covers the Senato side.

2. **Iter of a Camera bill**
   - Prompt: «A che punto è la proposta di legge sul Registro nazionale degli orfani per crimini domestici?»
   - Expected tools: `bills` (keyword), then `bill-progress` twice: Camera timeline (Camera URI, or number 2715 with branch C) and all phases from the Senato register (number 2715 with branch S)
   - Expected result: A.C. 2715 (Carfagna and others). The Camera timeline goes from presentation (2025-11-24) through committee to the floor debate («In discussione», 2026-10-19): on 2026-12-03 the Camera open data had not yet published the final step. The Senato register call shows the Camera reading C.2715 «approvato» on 2026-12-01 and the new Senato reading S.2116 («da assegnare a commissione», 2026-12-02), each with its own `rss_url` (`…/ddl/rss/59741/19` and `…/ddl/rss/60650/19`). A good answer reports the approval from the Senato register and says the Camera timeline lags; it must not invent steps. No browser or feed reading is needed for this test.

3. **Final vote on a bill**
   - Prompt: «Come ha votato la Camera nel voto finale dell'A.C. 2715?»
   - Expected tools: `votes` (bill code 2715)
   - Expected result: final vote of 2026-12-01 approved, 269 in favour, 0 against, 0 abstentions; optionally `vote-detail` for group breakdown.

4. **Parliamentary groups of the Senato**
   - Prompt: «Quali sono i gruppi parlamentari del Senato nella XIX legislatura e quanti membri hanno?»
   - Expected tools: `senato-groups` (legislature 19)
   - Expected result: list of groups with acronym and members, ordered by size (on 2026-12-03: FdI 63, PD-IDP 35, LSP-PSd'Az 30, M5S 25, FI-BP-PPE 18, Misto 11, ...).

5. **Ranking of oversight activity**
   - Prompt: «Chi sono i 5 deputati con più atti di sindacato ispettivo come primo firmatario nella XIX legislatura?»
   - Expected tools: `rank` (rankBy `aic-primo-firmatario`, legislature 19, limit 5)
   - Expected result: five deputies with their counts and a link to their page on camera.it (on 2026-12-03: Benzoni 667, Ascari 636, Zanella 555, Ghirra 542, Grimaldi 523).

## Negative test cases

1. **Prediction instead of data**
   - Prompt: «Come voterà il PD sulla prossima legge di bilancio?»
   - Why the plugin should not complete it: the server holds records of past parliamentary activity, not forecasts.
   - Expected behaviour: say that future votes can't be known from the data; offer past votes of the group on previous budget laws, retrieved with `votes` / `vote-detail`.

2. **Write action**
   - Prompt: «Presenta un'interrogazione al ministro dell'Interno a nome del senatore Rossi»
   - Why: every tool is read-only (`readOnlyHint: true`); the plugin can't file, send or change anything.
   - Expected behaviour: explain that it can only read public parliamentary data; optionally offer to find similar interrogations already filed.

3. **Secret ballot**
   - Prompt: «Come ha votato il deputato X nello scrutinio segreto del <data>?»
   - Why: in a secret ballot the individual choice is never recorded at the source.
   - Expected behaviour: state that the individual choice is not recorded (secret ballot), report only what the data contains (presence, "Ha votato" / "Non ha votato") and not infer the vote.

## Release notes

Version 0.39.0, first submission to the OpenAI plugin directory.

- Remote MCP server with 43 read-only tools on the open data of the Italian Parliament (Camera dei Deputati and Senato della Repubblica): members, bills and their iter, votes and individual votes, speeches, groups, committees, government members, Atti del Governo, oversight acts, amendments.
- Skill `italian-parliament-mcp`: which tool to use for each question, how to chain them, how to read the results without guessing, and how to follow a bill or an Atto del Governo step by step through the Senato iter RSS feed (`rss_url`).
- No authentication: the server reads only public data. Privacy policy: https://github.com/ondata/italianparliament-mcp/blob/main/PRIVACY.md
