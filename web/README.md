# Laboratorio web de los 5 casos

Página con sidebar izquierdo desplegable (estética inspirada en el menú de Lusion) y
billetera simulada con el patrón de la máquina dispensadora: cuentas desbloqueadas del
nodo local, ETH ficticio, actores por contrato y bitácora de transacciones.

## Arrancar

En tres terminales (o dos, reutilizando la del nodo):

```bash
npm run casos:compilar   # solo si cambiaste los .sol
npm run web:datos        # regenera contracts-data.js desde los artifacts
npm run web:cadena       # nodo Hardhat local, chainId 31337, puerto 8545
npm run web:servir       # web en http://localhost:3000, proxy /rpc -> 8545
```

Abre `http://localhost:3000`. La página detecta sola si la cadena está caída y se
reconecta cada 2,5 s.

## Cómo probar

- **MENU / CLOSE** (dos puntos) contrae o expande el sidebar; los números 01…05 siguen visibles.
- Cada caso tiene su propia temática visual y paleta: frío (hielo/termómetro), miel (panal y
  abejas), votación (urna y papeleta), AgroPay (hojas, moneda y sensor) y GovTrust
  (edificio, sello e hitos). El color de acento cambia con el contrato activo.
- Cada caso tiene sus propios actores. Haz clic en una tarjeta para elegir la billetera activa:
  las acciones se firman con esa cuenta, así que puedes provocar fallos de permisos
  (por ejemplo, autorizar un pago en AgroPay siendo Sombra).
- En **Votación**, los nombres de los candidatos se configuran antes de desplegar y se
  guardan on-chain. Su número es la posición (0, 1, 2…); la web lo muestra en la papeleta
  y en el estado, junto a los votos de cada uno. El nullifier se deriva de (proceso,
  identidad), así que una misma billetera no puede votar dos veces aunque cambie de candidato.
- Las lecturas/dictámenes/votos se firman en el navegador con `eth_sign` y se verifican
  on-chain en Cadena de frío, Miel y Votación.

## Archivos

- `index.html`, `styles.css`, `app.js`: interfaz y lógica.
- `contracts-data.js`: ABI + bytecode generados por `generar-datos.js`.
- `servidor.js`: estático + proxy JSON-RPC.

No se usa MetaMask ni dinero real: todo ocurre en la cadena local de desarrollo.
