# Cómo funcionan los 5 contratos

Documentación del taller. Los cinco contratos están en `contracts/casos/`, son **independientes**
(no comparten imports ni herencia) y usan `pragma ^0.8.24`. Todo el ETH es ficticio y la red es
local (chainId `31337`).

---

## Ideas comunes

### Datos dentro y fuera de la cadena
La columna "Dentro y fuera de la cadena" de la imagen se respeta así:

- **Dentro**: el estado mínimo verificable (lecturas firmadas, dictámenes, nullifiers, garantías,
  aprobaciones y conteos) y los **eventos**, que sirven como bitácora para construir historiales,
  reportes y alertas fuera de cadena.
- **Fuera**: censos, datos personales, informes de laboratorio, contratos legales, reglas de
  evaluación y consultas en PostgreSQL. Ningún contrato guarda información personal en claro.

### Verificación de firmas (Cadena de frío, Miel y Votación)
Los tres contratos incluyen un helper `_recoverFirmante(bytes32 hash, bytes calldata firma)`:

1. Exige una firma de 65 bytes (`r`, `s`, `v`).
2. Reconstruye el prefijo EIP-191: `keccak256("\x19Ethereum Signed Message:\n32" || hash)`.
3. Usa `ecrecover` para obtener la dirección firmante.
4. Rechaza `s` alto (malleabilidad) y firmas inválidas con `FirmaInvalida`.

El contenido firmado siempre incluye `address(this)`, para que una lectura válida en un contrato
no pueda reutilizarse en otro.

### Patrones de seguridad usados
- **Checks-Effects-Interactions (CEI)**: en los retiros se pone el saldo en cero o se marca el hito
  como pagado **antes** de hacer `call{value: ...}`, para frenar reentrada.
- **Pull payments**: los fondos los retira quien tiene saldo pendiente, no se empujan automáticamente.
- **Errores personalizados**: `revert NombreError(args)` en vez de strings, más barato y legible.
- **Idempotencia**: nonces, `loteAutorizado` y `nullifierUsado` evitan operaciones duplicadas.

### Billetera simulada
La web (`web/`) usa las cuentas desbloqueadas del nodo Hardhat con `eth_accounts`, igual que la
máquina dispensadora: tarjetas de actores con nombre, rol y saldo en ETH ficticio. La cuenta
seleccionada es la que firma la transacción; las firmas de lecturas se piden con `eth_sign`.

---

## 1. Cadena de frío — `CadenaFrio.sol`

**Actores:** Laboratorio, Transportista, Hospital.

**Objetivo:** dejar constancia on-chain de la temperatura de un lote. Si se sale del rango de
2 a 8 °C, el lote entra en cuarentena y el hospital no puede entregarlo.

### Estado
- `laboratorio`, `transportista`, `hospital`: direcciones inmutables. Quien despliega es el laboratorio.
- `lotes[id]`: struct con `estado`, `temperatura`, `lecturas` y las tres direcciones.
- `nonceUsado[idLote][nonce]`: evita repetir una lectura.
- `Estado`: `0 Registrado`, `1 EnTransito`, `2 Cuarentena`, `3 Entregado`.

### Funciones
| Función | Quién la llama | Qué hace |
|---|---|---|
| `constructor(transportista_, hospital_)` | Laboratorio | Fija a los otros dos actores; valida que no sean la dirección cero. |
| `crearLote(idLote)` | Laboratorio | Abre el expediente en estado `EnTransito`. |
| `registrarLectura(idLote, temperatura, nonce, firma)` | Laboratorio | Verifica la firma sobre `keccak256(abi.encode(idLote, temperatura, nonce, address(this)))`, guarda la lectura y, si la temperatura está fuera de 2..8, marca `Cuarentena`. |
| `entregar(idLote)` | Hospital | Solo si el lote sigue `EnTransito`; en cuarentena se revierte. |
| `verLote(idLote)` | Cualquiera | Devuelve estado, temperatura y número de lecturas. |

### Eventos y errores
- Eventos: `LoteCreado`, `LecturaRegistrada`, `AlertaTemperatura`, `LoteEntregado`.
- Errores: `DireccionInvalida`, `LoteInexistente`, `LoteYaCreado`, `SoloLaboratorio`,
  `SoloHospital`, `FirmaInvalida`, `NonceRepetido`, `EstadoInvalido`, `LoteEnCuarentena`.

**Límite:** no sustituye la vigilancia sanitaria ni prueba que la sonda estuviera bien ubicada.

---

## 2. Miel — `Miel.sol`

**Actores:** Cooperativa, Laboratorio, Comprador.

**Objetivo:** publicar el dictamen firmado del laboratorio y, si cumple los umbrales, un
certificado del lote. El informe completo se queda fuera de cadena.

### Escalas enteras
| Dato | Escala | Umbral del ejercicio |
|---|---|---|
| Humedad | centésimas de % (`2000` = 20 %) | `≤ 2000` |
| HMF | centésimas de mg/kg (`4000` = 40 mg/kg) | `≤ 4000` |
| Delta 13C | décimas de permil (`-245` = −24,5 ‰) | `≤ -245` |

### Estado
- `cooperativa` (quien despliega), `laboratorio`, `comprador`: inmutables.
- `dictamenes[id]`: struct con los tres valores, `aprobado`, `idInforme` y `existe`.
- `nonceUsado[idLote][nonce]`: anti-repetición.

### Funciones
| Función | Quién la llama | Qué hace |
|---|---|---|
| `constructor(laboratorio_, comprador_)` | Cooperativa | Fija las direcciones; valida la dirección cero. |
| `emitirDictamen(idLote, humedad, hmf, deltaC, idInforme, nonce, firma)` | Laboratorio | Verifica la firma sobre los 7 campos + `address(this)`, calcula `aprobado` con los umbrales, guarda el dictamen y emite `DictamenEmitido` (y `CertificadoEmitido` si aprueba). |
| `certificado(idLote)` | Cualquiera (el comprador) | Devuelve `aprobado` e `idInforme`. |
| `verDictamen(idLote)` | Cualquiera | Devuelve humedad, HMF, delta y veredicto. |

### Eventos y errores
- Eventos: `DictamenEmitido`, `CertificadoEmitido`.
- Errores: `DireccionInvalida`, `SoloLaboratorio`, `DictamenDuplicado`, `NonceRepetido`,
  `FirmaInvalida`, `LoteInexistente`.

**Límite:** los umbrales del ejercicio no certifican la calidad de un alimento.

---

## 3. Votación — `Votacion.sol`

**Actores:** Organizador, Votantes, Observadores.

**Objetivo:** votar por un candidato identificado por número, probando pertenencia al censo sin publicar datos
personales y evitando que una persona vote dos veces.

### Cómo funciona
1. El **organizador** construye fuera de cadena un árbol de Merkle cuyas hojas son
   `keccak256(abi.encodePacked(direccionVotante))`. Publica solo la raíz (`raizCenso`).
2. Los nombres de los candidatos se guardan on-chain en `candidatos[]`. **Su posición es el número
   por el que se vota** (`0`, `1`, `2`…). `verCandidatos()` y `verResultados()` devuelven listas
   paralelas.
3. Cada votante firma la papeleta `keccak256(abi.encode(idProceso, opcion, address(this)))` y
   envía su camino Merkle (`prueba`) junto con la firma.
4. El contrato recupera la dirección del firmante, deriva el nullifier
   `keccak256(abi.encode(idProceso, votante))` y comprueba que no se haya usado. Como depende de
   la identidad, **cambiar de opción o de prueba no permite votar otra vez**.
5. Verifica la prueba Merkle (hash ordenado de pares) y actualiza `conteo[opcion]` y `totalVotos`.

### Estado
- `organizador`, `raizCenso`, `idProceso`, `cerrado`, `totalVotos`.
- `candidatos` (array de nombres), `conteo` (votos por índice), `nullifierUsado`.

### Funciones
| Función | Quién la llama | Qué hace |
|---|---|---|
| `constructor(raizCenso_, idProceso_, candidatos_)` | Organizador | Registra 1..8 candidatos, todos con nombre no vacío, y emite `CandidatosRegistrados`. |
| `votar(idProceso_, prueba, opcion, firma)` | Votante del censo | Valida proceso abierto, opción existente, firma, nullifier y prueba Merkle; contabiliza el voto. |
| `cerrar()` | Organizador | Marca `cerrado = true`; después ya no se puede votar. |
| `nullifierDe(votante)` | Cualquiera | Muestra el nullifier que corresponde a una identidad en este proceso. |
| `verCandidatos()` / `resultados(opcion)` / `verResultados()` | Cualquiera (observadores) | Consulta de nombres y conteo. |

### Eventos y errores
- Eventos: `CandidatosRegistrados`, `VotoContabilizado`, `ProcesoCerrado`.
- Errores: `SoloOrganizador`, `ProcesoEquivocado`, `ProcesoYaCerrado`, `VotoRepetido`,
  `FueraDelCenso`, `FirmaInvalida`, `OpcionInvalida`, `CandidatosInvalidos`.

**Límite:** no resuelve la coerción ni todos los requisitos de una elección pública.

---

## 4. AgroPay — `AgroPay.sol`

**Actores:** Comprador, Oráculo evaluador, Productor, Auditor.

**Objetivo:** custodiar una garantía y liberarla solo si el oráculo autoriza un lote que no se
pagó antes. La regla y la firma de la lectura se verifican **fuera** de cadena (oráculo +
PostgreSQL); en cadena queda la garantía, la autorización y el retiro.

### Estado
- `comprador` (despliega), `oraculo`, `auditor`: inmutables.
- `garantiaDisponible`: fondos aún no comprometidos.
- `loteAutorizado[idLote]`: bandera anti-doble-pago.
- `saldoPendiente[productor]`: dinero reservado y listo para retirar.

### Funciones
| Función | Quién la llama | Qué hace |
|---|---|---|
| `constructor(oraculo_, auditor_)` | Comprador | Fija oráculo y auditor; valida dirección cero. |
| `depositarGarantia()` `payable` | Comprador | Añade `msg.value` a la garantía; rechaza monto cero. |
| `autorizarPago(idLote, productor, monto)` | Oráculo | Comprueba lote no pagado, fondos suficientes y dirección válida; descuenta la garantía y acredita el saldo del productor (CEI). |
| `registrarRechazo(idLote, motivo)` | Oráculo | Emite `DictamenRechazado` para dejar constancia del dictamen desfavorable. |
| `retirar()` | Productor | Cobra su saldo pendiente; lo pone a cero antes del `call` (CEI). |
| `informeAuditoria(idLote)` | Auditor | Devuelve si el lote está pagado y la garantía disponible. |

### Eventos y errores
- Eventos: `GarantiaDepositada`, `PagoAutorizado`, `DictamenRechazado`, `PagoRetirado`.
- Errores: `DireccionInvalida`, `MontoInvalido`, `SoloComprador`, `SoloOraculo`,
  `LoteYaAutorizado`, `FondosInsuficientes`, `SinSaldoPendiente`, `FalloTransferencia`.

**Límite:** la regla del ejercicio no reemplaza un laboratorio.

---

## 5. GovTrust — `GovTrust.sol`

**Actores:** Entidad compradora, Contratista, Supervisor.

**Objetivo:** liberar el pago de un hito solo con la aprobación del supervisor; si vence el plazo
sin aprobación, la entidad puede recuperar el dinero reservado. Contrato legal, informes y
soportes del hito se gestionan fuera de cadena.

### Estado
- `entidad` (despliega), `contratista`, `supervisor`: inmutables.
- `garantiaDisponible`: fondos sin reservar.
- `hitos[id]`: struct con `monto`, `plazo`, `aprobado`, `pagado`, `reembolsado`, `existe`.

### Funciones
| Función | Quién la llama | Qué hace |
|---|---|---|
| `constructor(contratista_, supervisor_)` | Entidad | Fija contratista y supervisor; valida dirección cero. |
| `depositarGarantia()` `payable` | Entidad | Fondea la garantía. |
| `crearHito(idHito, monto, plazo)` | Entidad | Reserva el monto y define un plazo futuro. |
| `aprobarHito(idHito)` | Supervisor | Marca `aprobado = true`; no se puede aprobar dos veces ni si ya está cerrado. |
| `pagarHito(idHito)` | Contratista | Solo si está aprobado; marca `pagado` antes de transferir (CEI). |
| `reembolsarHito(idHito)` | Entidad | Solo si no está aprobado y venció el plazo; marca `reembolsado` antes de transferir (CEI). |
| `verHito(idHito)` | Cualquiera | Devuelve el estado completo del hito. |

### Eventos y errores
- Eventos: `GarantiaDepositada`, `HitoCreado`, `HitoAprobado`, `HitoPagado`, `HitoReembolsado`.
- Errores: `DireccionInvalida`, `MontoInvalido`, `PlazoInvalido`, `SoloEntidad`,
  `SoloSupervisor`, `SoloContratista`, `HitoInexistente`, `HitoDuplicado`, `HitoYaAprobado`,
  `HitoNoAprobado`, `HitoCerrado`, `PlazoVigente`, `FondosInsuficientes`, `FalloTransferencia`.

**Límite:** no reemplaza la evaluación contractual ni las reglas legales aplicables.

---

## Cómo probarlos

### Con la web
```bash
npm run casos:compilar   # si cambiaste los .sol
npm run web:datos        # regenera ABI + bytecode para la web
npm run web:cadena       # nodo local en 127.0.0.1:8545
npm run web:servir       # web en http://localhost:3000
```
En cada caso: elige una tarjeta de actor, despliega, ejecuta las acciones y mira el estado
on-chain y el registro de transacciones. Para provocar fallos de permisos, selecciona a `Sombra`.

### Con pruebas automáticas
```bash
npm run casos:test
```
Hay un archivo de pruebas por contrato en `test/casos/`. Cubren regla válida, regla inválida,
firmas falsas, nonces repetidos, control de acceso, doble pago/retiro, conteo de votos y
prevención de doble voto.

### En Remix
Los cinco `.sol` están cargados en `default_workspace` de `https://app.remix.live/` y compilan
con solc 0.8.34. Las copias locales son la fuente de verdad.
