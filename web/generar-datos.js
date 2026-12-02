// Genera web/contracts-data.js a partir de los artifacts de Hardhat.
// Ejecutar: node web/generar-datos.js  (tras npm run casos:compilar)
const fs = require('fs');
const path = require('path');

const nombres = ['CadenaFrio', 'Miel', 'Votacion', 'AgroPay', 'GovTrust'];
const datos = {};

for (const nombre of nombres) {
  const archivo = path.join(
    __dirname,
    '..',
    'artifacts-casos',
    'contracts',
    'casos',
    `${nombre}.sol`,
    `${nombre}.json`
  );
  const artefacto = JSON.parse(fs.readFileSync(archivo, 'utf8'));
  datos[nombre] = { abi: artefacto.abi, bytecode: artefacto.bytecode };
}

const destino = path.join(__dirname, 'contracts-data.js');
fs.writeFileSync(destino, `window.CONTRATOS = ${JSON.stringify(datos)};\n`);
console.log(`Generado ${destino} con ${nombres.length} contratos.`);
