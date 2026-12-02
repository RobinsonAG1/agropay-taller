# Los 5 casos de la imagen

Para una explicación detallada de la lógica de cada contrato, funciones, eventos y límites,
consulta [`../../CONTRATOS.md`](../../CONTRATOS.md).

Cada caso es un contrato Solidity **independiente**: no comparten imports, herencia ni bibliotecas.
Todos usan `pragma ^0.8.24` y ETH ficticio de la red local (chainId 31337).

| Contrato | Actores (billeteras simuladas) | Regla on-chain | Lo que queda fuera de cadena |
|---|---|---|---|
| `CadenaFrio.sol` | Laboratorio, Transportista, Hospital | Lectura firmada; fuera de 2..8 °C → cuarentena y entrega bloqueada | Historial, reportes, alertas; vigilancia sanitaria |
| `Miel.sol` | Cooperativa, Laboratorio, Comprador | Dictamen firmado: humedad ≤ 20%, HMF ≤ 40 mg/kg, δ¹³C ≤ −24,5 ‰ → certificado | Informe completo del laboratorio |
| `Votacion.sol` | Organizador, Votantes, Observadores | Candidatos on-chain con nombre y número (índice); prueba Merkle + nullifier = hash(proceso, identidad) → conteo sin guardar identidad ni permitir doble voto | Censo y datos personales; coerción |
| `AgroPay.sol` | Comprador, Oráculo, Productor, Auditor | Garantía, autorización por lote (solo oráculo), retiro CEI, anti-doble-pago | Regla, firma de lectura, consultas PostgreSQL |
| `GovTrust.sol` | Entidad compradora, Contratista, Supervisor | Garantía, aprobación del supervisor, pago o reembolso CEI | Contrato legal, informes y soportes |

## Escalas usadas en Miel
- Humedad: centésimas de % (2000 = 20%).
- HMF: centésimas de mg/kg (4000 = 40 mg/kg).
- Delta 13C: décimas de permil (-245 = −24,5 ‰).

## Ejecutar
El config original de Hardhat usa solc 0.8.24 y los contratos de práctica piden 0.8.34, por lo que
se añadió un config aislado que solo compila esta carpeta:

```bash
npm run casos:compilar
npm run casos:test
```

Alternativamente: `npx hardhat --config hardhat.casos.config.js compile|test`.

Los mismos 5 archivos están cargados en el workspace `default_workspace` de Remix
(`https://app.remix.live/`) y compilan allí con solc 0.8.34.
