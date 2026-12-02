// Servidor estático + proxy JSON-RPC hacia el nodo local de Hardhat.
// Uso: node web/servidor.js   (con el nodo arrancado en 127.0.0.1:8545)
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PUERTO = Number(process.env.PUERTO || 3000);
const RPC = { host: '127.0.0.1', port: 8545 };

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

function responderArchivo(ruta, res) {
  fs.readFile(ruta, (error, datos) => {
    if (error) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('404 - no encontrado');
      return;
    }
    res.writeHead(200, { 'content-type': MIME[path.extname(ruta)] || 'application/octet-stream' });
    res.end(datos);
  });
}

const servidor = http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PUERTO}`);

  if (url.pathname === '/rpc') {
    const partes = [];
    req.on('data', (trozo) => partes.push(trozo));
    req.on('end', () => {
      const cuerpo = Buffer.concat(partes);
      const peticion = http.request(
        {
          hostname: RPC.host,
          port: RPC.port,
          path: '/rpc',
          method: 'POST',
          headers: { 'content-type': 'application/json', 'content-length': cuerpo.length },
        },
        (respuesta) => {
          res.writeHead(respuesta.statusCode, { 'content-type': 'application/json' });
          respuesta.pipe(res);
        }
      );
      peticion.on('error', (error) => {
        res.writeHead(502, { 'content-type': 'application/json' });
        res.end(
          JSON.stringify({
            jsonrpc: '2.0',
            id: null,
            error: { code: -32000, message: `RPC local no disponible: ${error.message}` },
          })
        );
      });
      peticion.end(cuerpo);
    });
    return;
  }

  if (url.pathname === '/vendor/ethers.umd.min.js') {
    responderArchivo(
      path.join(ROOT, '..', 'node_modules', 'ethers', 'dist', 'ethers.umd.min.js'),
      res
    );
    return;
  }

  const relativa = url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\/+/, '');
  const ruta = path.resolve(ROOT, relativa);
  if (!ruta.startsWith(ROOT)) {
    res.writeHead(403);
    res.end('403');
    return;
  }
  responderArchivo(ruta, res);
});

servidor.listen(PUERTO, () => {
  console.log(`Máquina de casos en http://localhost:${PUERTO}  (RPC -> ${RPC.host}:${RPC.port})`);
});
