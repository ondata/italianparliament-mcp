import { createServer, registerAll } from "./server.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";

/**
 * Variabili d'ambiente del Worker. `OPENAI_APPS_CHALLENGE` è il codice che il
 * portale di invio dei plugin OpenAI chiede di servire per verificare il
 * dominio del server MCP (#128). Si imposta come segreto, non nel repo:
 * `npx wrangler secret put OPENAI_APPS_CHALLENGE`.
 */
export interface Env {
  OPENAI_APPS_CHALLENGE?: string;
}

export default {
  async fetch(request: Request, env: Env = {}): Promise<Response> {
    const url = new URL(request.url);

    // Verifica del dominio per la directory dei plugin OpenAI: il portale legge
    // il codice esatto, quindi niente a capo né altro testo. Senza segreto, 404.
    if (request.method === "GET" && url.pathname === "/.well-known/openai-apps-challenge") {
      const token = env.OPENAI_APPS_CHALLENGE?.trim();
      return token
        ? new Response(token, { headers: { "Content-Type": "text/plain; charset=utf-8" } })
        : new Response("Not Found", { status: 404 });
    }

    // Root — info page
    if (request.method === "GET" && url.pathname === "/") {
      return new Response(
        JSON.stringify({
          name: "italianparliament-mcp",
          version: "0.39.1",
          description:
            "MCP server for querying Italian Parliament SPARQL endpoints (Camera + Senato)",
          mcp_endpoint: "/mcp",
          tools: 43,
        }),
        {
          headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
          },
        },
      );
    }

    // Health check
    if (request.method === "GET" && url.pathname === "/health") {
      return new Response(
        JSON.stringify({ status: "ok", runtime: "cloudflare-workers" }),
        {
          headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
          },
        },
      );
    }

    // CORS preflight
    if (request.method === "OPTIONS" && url.pathname === "/mcp") {
      return new Response(null, {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
        },
      });
    }

    // MCP endpoint
    if (request.method === "POST" && url.pathname === "/mcp") {
      try {
        const server = createServer();
        registerAll(server);

        const transport = new WebStandardStreamableHTTPServerTransport({
          sessionIdGenerator: undefined, // stateless
        });

        await server.connect(transport);
        const response = await transport.handleRequest(request);
        const headers = new Headers(response.headers);
        headers.set("Access-Control-Allow-Origin", "*");
        return new Response(response.body, {
          status: response.status,
          statusText: response.statusText,
          headers,
        });
      } catch (err) {
        return new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            error: {
              code: -32603,
              message: err instanceof Error ? err.message : String(err),
            },
            id: null,
          }),
          {
            status: 500,
            headers: {
              "Content-Type": "application/json",
              "Access-Control-Allow-Origin": "*",
            },
          },
        );
      }
    }

    return new Response("Not Found", { status: 404 });
  },
};
