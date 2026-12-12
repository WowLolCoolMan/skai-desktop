const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const maxHtmlBytes = 5 * 1024 * 1024;

function createBenchmarkPreviewServer({ projectRoot, fsApi = fs, httpApi = http, randomBytes = crypto.randomBytes }) {
  const root = fsApi.realpathSync(projectRoot);
  const indexPath = path.join(root, "index.html");
  const token = randomBytes(24).toString("hex");
  const route = `/benchmark-${token}/index.html`;
  const server = httpApi.createServer((request, response) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
      response.writeHead(405, { Allow: "GET, HEAD", "Cache-Control": "no-store" }).end();
      return;
    }
    let pathname;
    try { pathname = new URL(request.url ?? "/", "http://127.0.0.1").pathname; }
    catch { response.writeHead(400).end(); return; }
    if (pathname !== route) { response.writeHead(404, { "Cache-Control": "no-store" }).end(); return; }
    try {
      const file = fsApi.lstatSync(indexPath);
      const realFile = fsApi.realpathSync(indexPath);
      if (!file.isFile() || file.isSymbolicLink() || realFile !== indexPath) {
        response.writeHead(404, { "Cache-Control": "no-store" }).end();
        return;
      }
      if (file.size > maxHtmlBytes) {
        response.writeHead(413, { "Cache-Control": "no-store" }).end();
        return;
      }
      const html = fsApi.readFileSync(indexPath);
      response.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Length": html.length,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Cross-Origin-Resource-Policy": "same-origin",
        "Content-Security-Policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; connect-src 'none'; font-src data:; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none';",
      });
      response.end(request.method === "HEAD" ? undefined : html);
    } catch (error) {
      if (error?.code === "ENOENT" || error?.code === "ENOTDIR") response.writeHead(404, { "Cache-Control": "no-store" }).end();
      else response.writeHead(500, { "Cache-Control": "no-store" }).end();
    }
  });

  return {
    async listen() {
      await new Promise((resolve, reject) => {
        const onError = (error) => { server.off("listening", onListening); reject(error); };
        const onListening = () => { server.off("error", onError); resolve(); };
        server.once("error", onError);
        server.once("listening", onListening);
        server.listen(0, "127.0.0.1");
      });
      const address = server.address();
      if (!address || typeof address === "string") throw new Error("The benchmark preview could not bind a local TCP port.");
      return Object.freeze({ origin: `http://127.0.0.1:${address.port}`, url: `http://127.0.0.1:${address.port}${route}`, route });
    },
    close() {
      return new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    },
    get route() { return route; },
  };
}

module.exports = { createBenchmarkPreviewServer };
