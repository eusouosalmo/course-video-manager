/**
 * Serves apps/remote on loopback against the local database, so `cvm` works on
 * a machine with no deployed API. Mints a token on start when asked.
 *
 *   tsx --env-file=../../.env scripts/local-api.ts [--mint <days>]
 *
 * Port: CVM_LOCAL_API_PORT (default 8787). Loopback only.
 */
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { createApp } from "@cvm/remote/app";
import type { RemoteRuntime } from "@cvm/remote/runtime";
import { domainServicesLayer } from "@cvm/core/layer";
import { DrizzleService } from "@cvm/core/services/drizzle-service.server";
import { ApiTokenOperationsService } from "@cvm/core/services/db-api-token-operations.server";
import { GitWorktreeProbeLive } from "@cvm/core/git-worktree";
import { Effect, Layer, ManagedRuntime } from "effect";
import { scriptDatabaseUrl } from "./script-database-url";

const { url: databaseUrl } = scriptDatabaseUrl();
if (
  !["localhost", "127.0.0.1", "::1"].includes(new URL(databaseUrl).hostname)
) {
  process.stderr.write(
    `local-api: refusing to start: DATABASE_URL is not a loopback database\n`
  );
  process.exit(1);
}

const port = Number(process.env.CVM_LOCAL_API_PORT ?? 8787);

const runtime: RemoteRuntime = ManagedRuntime.make(
  domainServicesLayer.pipe(
    Layer.provideMerge(
      DrizzleService.Default.pipe(Layer.provide(GitWorktreeProbeLive))
    )
  )
);

const mintIndex = process.argv.indexOf("--mint");
if (mintIndex !== -1) {
  const days = Number(process.argv[mintIndex + 1] ?? 90);
  const minted = await runtime.runPromise(
    Effect.flatMap(ApiTokenOperationsService, (tokens) =>
      tokens.mint({
        name: `local-api ${new Date().toISOString().slice(0, 10)}`,
        expiresAt: new Date(Date.now() + days * 24 * 60 * 60 * 1000),
      })
    )
  );
  process.stdout.write(`local-api: token ${minted.secret}\n`);
}

const app = createApp(runtime);

const handle = async (req: IncomingMessage, res: ServerResponse) => {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    for (const v of Array.isArray(value) ? value : [value])
      headers.append(key, v);
  }
  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  const response = await app.fetch(
    new Request(`http://127.0.0.1${req.url ?? "/"}`, {
      method: req.method,
      headers,
      body: hasBody ? Buffer.concat(chunks) : undefined,
    })
  );
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
};

const server = createServer((req, res) => {
  handle(req, res).catch((cause: unknown) => {
    process.stderr.write(`local-api: ${String(cause)}\n`);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  });
});

server.listen(port, "127.0.0.1", () => {
  process.stdout.write(`local-api: serving on http://127.0.0.1:${port}\n`);
});

const stop = () => server.close(() => process.exit(0));
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
