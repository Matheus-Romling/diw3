// Servidor estático opcional para desenvolvimento, sem dependências externas.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = dirname(fileURLToPath(import.meta.url));
const porta = Number(process.env.PORT || 5500);
const tipos = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".json": "application/json",
};
const servidor = createServer(async (req, res) => {
  try {
    const caminho = decodeURIComponent(
      new URL(req.url, "http://localhost").pathname,
    );
    const arquivo = resolve(
      raiz,
      "." + (caminho === "/" ? "/index.html" : caminho),
    );
    if (!arquivo.startsWith(raiz + sep)) {
      res.writeHead(403);
      res.end("Acesso negado.");
      return;
    }
    const conteudo = await readFile(arquivo);
    res.writeHead(200, {
      "Content-Type": `${tipos[extname(arquivo)] ?? "application/octet-stream"}; charset=utf-8`,
      "Cache-Control": "no-store",
    });
    res.end(conteudo);
  } catch {
    res.writeHead(404);
    res.end("Arquivo não encontrado.");
  }
});
servidor.listen(porta, "127.0.0.1", () =>
  console.log(`Campus disponível em http://localhost:${porta}`),
);
