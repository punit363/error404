import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";

const production = process.argv.includes("--production");
const root = resolve(production ? "dist" : ".");
const port = Number(process.env.PORT || 4173);
const server = http.createServer();
const vite = production
  ? null
  : await (
      await import("vite")
    ).createServer({
      server: {
        middlewareMode: true,
        hmr: { server, clientPort: port },
      },
      appType: "custom",
    });
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

async function serveDocument(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" });
    return res.end();
  }
  try {
    const pathname = decodeURIComponent(
      new URL(req.url, "http://localhost").pathname,
    );
    const documentPath =
      pathname === "/"
        ? "/index.html"
        : pathname === "/checkout" || pathname === "/checkout/"
          ? "/checkout/index.html"
          : pathname;
    const candidate = resolve(root, `.${documentPath}`);
    let file = candidate;
    let status = 200;
    if (candidate !== root && !candidate.startsWith(root + sep)) {
      res.writeHead(400);
      return res.end("Invalid path");
    }
    try {
      if (!(await stat(file)).isFile()) throw new Error("Not a file");
    } catch {
      file = resolve(root, "404.html");
      status = 404;
    }
    let body = await readFile(file);
    if (extname(file) === ".html" && vite) {
      body = await vite.transformIndexHtml(req.url, body.toString());
    }
    res.writeHead(status, {
      "Content-Type": types[extname(file)] || "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-cache",
    });
    res.end(req.method === "HEAD" ? undefined : body);
  } catch (error) {
    if (error instanceof URIError) {
      res.writeHead(400);
      return res.end("Invalid path");
    }
    vite?.ssrFixStacktrace(error);
    console.error(error);
    res.writeHead(500);
    res.end("Unable to serve this page.");
  }
}

server.on("request", (req, res) => {
  if (vite) vite.middlewares(req, res, () => void serveDocument(req, res));
  else void serveDocument(req, res);
});
server.listen(port, "127.0.0.1", () => {
  console.log(
    `Field & Ribbon ${production ? "production" : "development"}: http://localhost:${port}`,
  );
});
async function shutdown() {
  await vite?.close();
  server.close(() => process.exit(0));
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
