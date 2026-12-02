# Italian Parliament plugin for Claude

This plugin gives Claude access to the open data of the Italian Parliament, published by the Camera dei Deputati and the Senato della Repubblica as linked open data (SPARQL endpoints `dati.camera.it` and `dati.senato.it`). It bundles two parts:

- **the `italianparliament` connector**, a remote MCP server with 43 tools: deputies and senators, bills and their iter, votes and how each member voted, speeches, parliamentary groups, committees and their sessions, government members, Atti del Governo, interrogations and other oversight acts, amendments;
- **the `italian-parliament-mcp` skill**, which tells Claude which tool to use for each question, how to chain them (from a name to its URI, from a bill to its votes), how to read the results without guessing, and how to follow a bill or an Atto del Governo step by step through the Senato iter RSS feed (`rss_url`).

The skill and the tool descriptions are written in Italian, the language of the data; Claude answers in the language of the question.

## Install

In claude.ai or the Claude desktop app, open **Plugins**, select **Add → Add marketplace** and enter `ondata/italianparliament-mcp`, then add the **Italian Parliament** plugin and connect its connector from the plugin page. The plugin then works in chat, in Cowork and in Claude Code.

In Claude Code:

```
/plugin install italianparliament --marketplace ondata/italianparliament-mcp
```

## Examples

- «Chi sono i firmatari del disegno di legge sul fine vita al Senato?»
- «Come ha votato il gruppo PD sul voto finale dell'A.C. 2715?»
- «Dammi il feed RSS per seguire l'Atto del Governo 476»

## Data and privacy

The connector reads only public data and needs no account: the SPARQL endpoints of the Camera (`dati.camera.it`) and of the Senato (`dati.senato.it`), the Senato's Akoma Ntoso bulk data on GitHub (`github.com`, `raw.githubusercontent.com`, for amendments) and the amendment pages of the Camera (`documenti.camera.it`). The server runs on Cloudflare Workers with request logging enabled (Workers Logs); it has no database or other storage of its own. Details in the [privacy policy](https://github.com/ondata/italianparliament-mcp/blob/main/PRIVACY.md).

Besides the connector, the skill may ask Claude to open public pages of the two chambers, whose addresses come from the tools' results:

- the text of a bill, on `www.camera.it` and `documenti.camera.it` (Camera) or `www.senato.it` (Senato);
- the RSS feed of the iter of a bill or of an Atto del Governo, on `www.senato.it/feed-rss/...`, to check its latest steps.

These requests contain only the address of a public page, no user data. `www.senato.it` is behind an anti-bot filter, so a plain fetch may return an empty page.

## Source and license

Source code, command-line interface and documentation: https://github.com/ondata/italianparliament-mcp. Released under the MIT license.
