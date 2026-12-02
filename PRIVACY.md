# Privacy policy

This policy covers the remote MCP server of italianparliament-mcp (`https://italianparliament-mcp.andy-pr.workers.dev/mcp`), used by the Italian Parliament plugin for Claude and by any MCP client configured with that address. It does not cover the command-line tool and the local MCP server installed from npm, which run on your own computer and send nothing to us.

Last updated: 2026-12-03.

## What the server does

The server answers questions about the open data of the Italian Parliament. For each tool call it builds a query and sends it to the public SPARQL endpoints of the Camera dei Deputati (`dati.camera.it`) and of the Senato della Repubblica (`dati.senato.it`), then returns the results. Two tools also read other public sources:

- `amendments` reads the Senato's Akoma Ntoso bulk data, published on GitHub (repository `SenatoDellaRepubblica/AkomaNtosoBulkData`, via `github.com` and `raw.githubusercontent.com`);
- `camera-amendments` reads the amendment pages of the Camera on `documenti.camera.it`.

It needs no account, no login and no API key.

## What data is processed

- **The tool call**: the tool name and its arguments, for example a name, a bill number or a keyword. They are used to build the query and are not stored by our code.
- **The requests to these sources** (the Camera and Senato endpoints, GitHub, `documenti.camera.it`) contain those arguments, for example the bill whose amendments are requested. They are sent from Cloudflare's servers, not from your device, and carry no information about you. Each source handles them under its own terms; GitHub under the [GitHub privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).
- **Your conversation** with Claude is handled by Anthropic under its own terms; the server only receives the tool calls that Claude makes.

## Logs

The server runs on Cloudflare Workers with Cloudflare's request logging enabled (Workers Logs). For each request Cloudflare records an invocation log with request metadata, such as time, URL, method, HTTP headers, response status and network information Cloudflare adds (for example the country of the request). Our code writes no additional logs. These logs are kept for at most 7 days and are used only to monitor errors and usage of the service. They are processed by Cloudflare under its [privacy policy](https://www.cloudflare.com/privacypolicy/).

## What we do not do

We do not use cookies, we do not create user profiles, we do not sell or share data, and we keep no database or other storage of the requests.

## Contact

For questions about this policy, open an issue at https://github.com/ondata/italianparliament-mcp/issues.
