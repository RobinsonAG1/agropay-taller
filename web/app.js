/* Laboratorio de los 5 casos Solidity.
   Sidebar estilo Lusion + billetera simulada estilo máquina dispensadora.
   Todo el ETH es ficticio: chainId 31337, cuentas desbloqueadas del nodo local. */
(function () {
  const e = window.ethers;
  if (!e || !window.CONTRATOS) {
    document.getElementById('estado').textContent = 'FALTAN LIBRERÍAS';
    return;
  }

  const CASOS = [
    {
      id: 'cadena-frio', num: '01', titulo: 'Cadena de frío', contrato: 'CadenaFrio', tema: 'frio',
      subtitulo: 'Laboratorio, transportista y hospital. Cada lectura de temperatura se firma; fuera de 2..8 °C el lote entra en cuarentena y no se entrega.',
      limite: 'No sustituye la vigilancia sanitaria ni prueba que la sonda estuviera bien ubicada.',
      actores: [
        { k: 'laboratorio', n: 'Laboratorio', r: 'Firma lecturas', i: 0 },
        { k: 'transportista', n: 'Transportista', r: 'Transporte', i: 1 },
        { k: 'hospital', n: 'Hospital', r: 'Receptora', i: 2 },
        { k: 'sombra', n: 'Sombra', r: 'Atacante', i: 19 },
      ],
      args: (c) => [c[1], c[2]],
    },
    {
      id: 'miel', num: '02', titulo: 'Miel', contrato: 'Miel', tema: 'miel',
      subtitulo: 'Cooperativa, laboratorio y comprador. El dictamen firmado guarda el veredicto y el certificado; el informe completo se queda fuera.',
      limite: 'Los umbrales del ejercicio no certifican la calidad de un alimento.',
      actores: [
        { k: 'cooperativa', n: 'Cooperativa', r: 'Despliega', i: 0 },
        { k: 'laboratorio', n: 'Laboratorio', r: 'Firma dictamen', i: 1 },
        { k: 'comprador', n: 'Comprador', r: 'Consulta', i: 2 },
        { k: 'sombra', n: 'Sombra', r: 'Atacante', i: 19 },
      ],
      args: (c) => [c[1], c[2]],
    },
    {
      id: 'votacion', num: '03', titulo: 'Votación', contrato: 'Votacion', tema: 'votacion',
      subtitulo: 'Organizador, votantes y observadores. Cada candidato tiene un nombre y un número visible: vota por ese número. La prueba Merkle y el nullifier evitan el doble voto sin publicar identidad.',
      limite: 'No resuelve la coerción ni todos los requisitos de una elección pública.',
      actores: [
        { k: 'organizador', n: 'Organizador', r: 'Censo y cierre', i: 0 },
        { k: 'ana', n: 'Ana', r: 'Votante', i: 1 },
        { k: 'beto', n: 'Beto', r: 'Votante', i: 2 },
        { k: 'caro', n: 'Caro', r: 'Votante', i: 3 },
        { k: 'dani', n: 'Dani', r: 'Votante', i: 4 },
        { k: 'sombra', n: 'Sombra', r: 'Atacante', i: 19 },
      ],
      args: (c) => [
        raizCenso([c[1], c[2], c[3], c[4]]),
        1,
        [valor('v-cand-0', 'Laura Gomez'), valor('v-cand-1', 'Mario Ruiz'), valor('v-cand-2', 'Sofia Perez')],
      ],
    },
    {
      id: 'agropay', num: '04', titulo: 'AgroPay', contrato: 'AgroPay', tema: 'agro',
      subtitulo: 'Comprador, oráculo, productor y auditor. La garantía se libera solo si el oráculo autoriza un lote que no se pagó antes.',
      limite: 'La regla del ejercicio no reemplaza un laboratorio.',
      actores: [
        { k: 'comprador', n: 'Comprador', r: 'Deposita', i: 0 },
        { k: 'oraculo', n: 'Oráculo', r: 'Autoriza', i: 1 },
        { k: 'productor', n: 'Productor', r: 'Cobra', i: 2 },
        { k: 'auditor', n: 'Auditor', r: 'Consulta', i: 3 },
        { k: 'sombra', n: 'Sombra', r: 'Atacante', i: 19 },
      ],
      args: (c) => [c[1], c[3]],
    },
    {
      id: 'govtrust', num: '05', titulo: 'GovTrust', contrato: 'GovTrust', tema: 'gov',
      subtitulo: 'Entidad compradora, contratista y supervisor. El pago se libera únicamente con la aprobación del supervisor; si vence el plazo, hay reembolso.',
      limite: 'No reemplaza la evaluación contractual ni las reglas legales aplicables.',
      actores: [
        { k: 'entidad', n: 'Entidad', r: 'Compradora', i: 0 },
        { k: 'contratista', n: 'Contratista', r: 'Ejecuta', i: 1 },
        { k: 'supervisor', n: 'Supervisor', r: 'Aprueba', i: 2 },
        { k: 'sombra', n: 'Sombra', r: 'Atacante', i: 19 },
      ],
      args: (c) => [c[1], c[2]],
    },
  ];

  // Arte decorativo por temática (puro CSS/emoji, sin imágenes externas).
  const ARTES = {
    frio: `<div class="arte arte-frio" aria-hidden="true">
      <span class="copo copo-a">❄</span><span class="copo copo-b">❄</span><span class="copo copo-c">✳</span>
      <div class="escarcha"></div>
      <div class="termometro"><div class="mercurio"></div><span>2–8 °C</span></div>
      <div class="cubo"><span>LOTE</span></div>
    </div>`,
    miel: `<div class="arte arte-miel" aria-hidden="true">
      <div class="panal"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
      <span class="abeja abeja-a">🐝</span><span class="abeja abeja-b">🐝</span>
      <div class="gota-miel"></div><div class="tarro"><span>MIEL</span></div>
    </div>`,
    votacion: `<div class="arte arte-votacion" aria-hidden="true">
      <div class="urna"><div class="ranura"></div><div class="papeleta">✓</div></div>
      <span class="pulgar">☑</span>
      <div class="lote-votos"><i></i><i></i><i></i></div>
    </div>`,
    agro: `<div class="arte arte-agro" aria-hidden="true">
      <div class="surcos"></div>
      <span class="hoja">🍃</span><span class="semilla">🌱</span>
      <div class="moneda-agro">Ξ</div><div class="sensor-agro">◉</div>
    </div>`,
    gov: `<div class="arte arte-gov" aria-hidden="true">
      <span class="edificio">🏛️</span>
      <div class="sello">✓</div>
      <div class="cadena-hitos"><i></i><i></i><i></i></div>
    </div>`,
  };

  const estado = {
    provider: null,
    cuentas: [],
    caso: CASOS[0],
    activo: {},
    direcciones: {},
    balances: {},
    estados: {},
    candidatos: {},
    certificado: {},
    mielLote: '1',
    registro: {},
    valores: {},
  };

  CASOS.forEach((c) => {
    estado.activo[c.id] = c.actores[0].k;
    estado.registro[c.id] = [];
  });

  // ---------- utilidades ----------
  function cuenta(i) { return estado.cuentas[i]; }

  function actor(caso, clave) {
    return caso.actores.find((a) => a.k === (clave || estado.activo[caso.id]));
  }

  function valor(id, defecto) {
    return estado.valores[id] !== undefined ? estado.valores[id] : defecto;
  }

  function esc(texto) {
    return String(texto).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[c]);
  }

  function errorMsg(err, contrato) {
    const info = err && err.info && err.info.error;
    if (info && info.name && info.name !== 'Error') {
      const args = info.args && info.args.length ? `(${info.args.map(String).join(', ')})` : '';
      return `${info.name}${args}`;
    }
    const texto = String((err && (err.shortMessage || err.reason || err.message)) || err);
    const anidado = info && info.data && typeof info.data === 'object' ? info.data : null;
    if (anidado && anidado.message) {
      const coincide = anidado.message.match(/reverted with custom error '([^']+)'/);
      if (coincide) return coincide[1];
    }
    const datos = (err && typeof err.data === 'string' && err.data) ||
      (anidado && anidado.data) ||
      (info && typeof info.data === 'string' && info.data) ||
      (texto.match(/data="(0x[0-9a-fA-F]+)"/) || [])[1];
    if (datos && contrato) {
      try {
        const reconocido = contrato.interface.parseError(datos);
        if (reconocido) return `${reconocido.name}(${reconocido.args.map(String).join(', ')})`;
      } catch (_) { /* no era un error propio */ }
    }
    return texto.split('\n')[0].slice(0, 190);
  }

  function nodoHash(a, b) {
    return a.toLowerCase() <= b.toLowerCase()
      ? e.keccak256(e.concat([a, b]))
      : e.keccak256(e.concat([b, a]));
  }

  function hojaDireccion(dir) { return e.keccak256(e.solidityPacked(['address'], [dir])); }

  function raizCenso(dirs) {
    let nivel = dirs.map(hojaDireccion);
    while (nivel.length > 1) {
      const siguiente = [];
      for (let i = 0; i < nivel.length; i += 2) {
        siguiente.push(i + 1 < nivel.length ? nodoHash(nivel[i], nivel[i + 1]) : nivel[i]);
      }
      nivel = siguiente;
    }
    return nivel[0];
  }

  function caminoCenso(dirs, indice) {
    const prueba = [];
    let nivel = dirs.map(hojaDireccion);
    let i = indice;
    while (nivel.length > 1) {
      const siguiente = [];
      for (let j = 0; j < nivel.length; j += 2) {
        if (j === i || j + 1 === i) {
          const hermano = j === i ? nivel[j + 1] : nivel[j];
          if (hermano) prueba.push(hermano);
        }
        siguiente.push(j + 1 < nivel.length ? nodoHash(nivel[j], nivel[j + 1]) : nivel[j]);
      }
      nivel = siguiente;
      i = Math.floor(i / 2);
    }
    return prueba;
  }

  function hashAbi(tipos, valores) {
    return e.keccak256(e.AbiCoder.defaultAbiCoder().encode(tipos, valores));
  }

  async function firmar(clave, hash) {
    return estado.provider.send('eth_sign', [cuenta(actor(estado.caso, clave).i), hash]);
  }

  function registrar(caso, quien, detalle, ok) {
    estado.registro[caso.id].unshift({
      hora: new Date().toLocaleTimeString('es-CO', { hour12: false }),
      quien, detalle, ok,
    });
    estado.registro[caso.id] = estado.registro[caso.id].slice(0, 40);
  }

  async function instancia(caso, conFirma) {
    const dir = estado.direcciones[caso.id];
    if (!dir) return null;
    const abi = window.CONTRATOS[caso.contrato].abi;
    const signer = conFirma ? await estado.provider.getSigner(cuenta(actor(caso).i)) : estado.provider;
    return new e.Contract(dir, abi, signer);
  }

  async function enviar(caso, metodo, args, detalle, overrides) {
    let contrato = null;
    try {
      contrato = await instancia(caso, true);
      const parametros = overrides ? args.concat([overrides]) : args;
      const tx = await contrato[metodo](...parametros);
      const recibo = await tx.wait();
      registrar(caso, actor(caso).n, `${detalle} · bloque ${recibo.blockNumber}`, true);
    } catch (err) {
      registrar(caso, actor(caso).n, `${detalle} · ${errorMsg(err, contrato)}`, false);
    }
    await refrescar();
    pintar();
  }

  async function refrescar() {
    const caso = estado.caso;
    const saldos = await Promise.all(caso.actores.map((a) => estado.provider.getBalance(cuenta(a.i))));
    caso.actores.forEach((a, i) => { estado.balances[cuenta(a.i)] = e.formatEther(saldos[i]); });
    if (estado.direcciones[caso.id]) {
      let contrato = null;
      try {
        contrato = await instancia(caso, false);
        estado.estados[caso.id] = await estados[caso.id](contrato);
        if (caso.id === 'votacion') estado.candidatos[caso.id] = await contrato.verCandidatos();
      } catch (err) {
        estado.estados[caso.id] = ['Error al leer: ' + errorMsg(err, contrato)];
      }
    }
  }

  function hashInforme(texto) {
    const limpio = String(texto || '').trim();
    if (/^0x[0-9a-fA-F]{64}$/.test(limpio)) return limpio;
    return e.id(limpio);
  }

  function enteroValido(valorCrudo, etiqueta, permitirNegativo) {
    const limpio = String(valorCrudo ?? '').trim();
    const patron = permitirNegativo ? /^-?\d+$/ : /^\d+$/;
    if (!patron.test(limpio)) {
      throw new Error(`${etiqueta} debe ser un entero${permitirNegativo ? '' : ' no negativo'}`);
    }
    return limpio;
  }

  // ---------- lecturas de estado por caso ----------
  const estados = {
    'cadena-frio': async (c) => {
      const id = valor('cf-id', '1');
      const l = await c.verLote(id);
      const nombres = ['Registrado', 'EnTránsito', 'Cuarentena', 'Entregado'];
      return [`Lote ${id}: ${nombres[Number(l.estado)]}`, `Temperatura: ${l.temperatura.toString()} °C`, `Lecturas: ${l.lecturas.toString()}`];
    },
    'miel': async (c) => {
      const id = enteroValido(estado.mielLote || valor('m-id', '1'), 'ID del lote', false);
      const [reg, lab, comp] = await Promise.all([
        c.dictamenes(id),
        c.laboratorio(),
        c.comprador(),
      ]);
      const roles = `Lab: ${lab.slice(0, 6)}…${lab.slice(-4)} · Comprador: ${comp.slice(0, 6)}…${comp.slice(-4)}`;
      if (!reg.existe) {
        return [
          roles,
          `Lote #${id}: sin dictamen emitido`,
          `Certificado: no emitido (LoteInexistente(${id}))`,
        ];
      }
      return [
        roles,
        `Lote #${id}: ${reg.aprobado ? 'APROBADO · Certificado emitido ✔' : 'RECHAZADO · Sin certificado ✖'}`,
        `Humedad: ${reg.humedad.toString()} (${(Number(reg.humedad) / 100).toFixed(2)} %) · máx 20.00 %`,
        `HMF: ${reg.hmf.toString()} (${(Number(reg.hmf) / 100).toFixed(2)} mg/kg) · máx 40.00 mg/kg`,
        `Delta 13C: ${reg.deltaC.toString()} (${(Number(reg.deltaC) / 10).toFixed(1)} ‰) · máx -24.5 ‰`,
        `ID informe: ${reg.idInforme}`,
      ];
    },
    'votacion': async (c) => {
      const nombres = await c.verCandidatos();
      const votos = await c.verResultados();
      const filas = nombres.map((nombre, i) =>
        `${i} · ${nombre} — ${votos[i].toString()} ${votos[i] === 1n ? 'voto' : 'votos'}`
      );
      filas.push(`Total: ${(await c.totalVotos()).toString()} · Cerrado: ${await c.cerrado()}`);
      return filas;
    },
    'agropay': async (c) => {
      const id = valor('ap-id', '10');
      const r = await c.informeAuditoria(id);
      const pendiente = await c.saldoPendiente(cuenta(2));
      return [`Lote ${id} pagado: ${r.pagado}`, `Garantía disponible: ${e.formatEther(r.garantia)} ETH`, `Pendiente productor: ${e.formatEther(pendiente)} ETH`];
    },
    'govtrust': async (c) => {
      const id = valor('g-id', '1');
      try {
        const h = await c.verHito(id);
        return [`Hito ${id}: ${e.formatEther(h.monto)} ETH`, `Aprobado: ${h.aprobado} · Pagado: ${h.pagado} · Reembolsado: ${h.reembolsado}`, `Plazo: ${new Date(Number(h.plazo) * 1000).toLocaleString('es-CO')}`];
      } catch (err) {
        return [`Hito ${id}: ${errorMsg(err, c)}`, `Garantía: ${e.formatEther(await c.garantiaDisponible())} ETH`];
      }
    },
  };

  // ---------- acciones por caso ----------
  const acciones = {
    'cadena-frio': {
      crear: (caso) => enviar(caso, 'crearLote', [valor('cf-id', '1')], `Crear lote ${valor('cf-id', '1')}`),
      lectura: async (caso) => {
        const id = valor('cf-id', '1');
        const temp = valor('cf-temp', '5');
        const nonce = valor('cf-nonce', '1');
        const dir = estado.direcciones[caso.id];
        const hash = hashAbi(['uint256', 'int256', 'uint256', 'address'], [id, temp, nonce, dir]);
        const firma = await firmar(estado.activo[caso.id], hash);
        await enviar(caso, 'registrarLectura', [id, temp, nonce, firma], `Lectura ${temp} °C firmada por ${actor(caso).n} (nonce ${nonce})`);
      },
      entregar: (caso) => enviar(caso, 'entregar', [valor('cf-id', '1')], `Entregar lote ${valor('cf-id', '1')}`),
    },
    'miel': {
      dictamen: async (caso) => {
        const dir = estado.direcciones[caso.id];
        if (!dir) {
          registrar(caso, actor(caso).n, 'Emitir dictamen · Primero debes desplegar el contrato Miel', false);
          pintar();
          return;
        }
        try {
          const id = enteroValido(valor('m-id', '1'), 'ID del lote', false);
          const hum = enteroValido(valor('m-humedad', '1800'), 'Humedad', false);
          const hmf = enteroValido(valor('m-hmf', '2500'), 'HMF', false);
          const delta = enteroValido(valor('m-delta', '-250'), 'Delta 13C', true);
          const informeCrudo = String(valor('m-informe', 'informe-lote-1')).trim();
          if (!informeCrudo) throw new Error('ID del informe obligatorio');
          const informe = hashInforme(informeCrudo);
          const nonce = enteroValido(valor('m-nonce', '1'), 'Nonce', false);
          estado.mielLote = id;
          if (estado.valores['m-consulta-id'] === undefined) estado.valores['m-consulta-id'] = id;
          const hash = hashAbi(
            ['uint256', 'uint256', 'uint256', 'int256', 'bytes32', 'uint256', 'address'],
            [id, hum, hmf, delta, informe, nonce, dir]
          );
          const firma = await firmar(estado.activo[caso.id], hash);
          await enviar(caso, 'emitirDictamen', [id, hum, hmf, delta, informe, nonce, firma], `Dictamen del lote ${id} firmado por ${actor(caso).n}`);
        } catch (err) {
          registrar(caso, actor(caso).n, `Emitir dictamen · ${errorMsg(err)}`, false);
          pintar();
        }
      },
      certificado: async (caso) => {
        const dir = estado.direcciones[caso.id];
        if (!dir) {
          estado.certificado[caso.id] = { error: true, lineas: ['Primero debes desplegar el contrato Miel.'] };
          registrar(caso, actor(caso).n, 'Consultar certificado · Primero debes desplegar el contrato Miel', false);
          pintar();
          return;
        }
        let contrato = null;
        try {
          const id = enteroValido(valor('m-consulta-id', estado.mielLote || '1'), 'ID del lote', false);
          estado.mielLote = id;
          contrato = await instancia(caso, true);
          const res = await contrato.certificado(id);
          const aprobado = Boolean(res.aprobado);
          const idInforme = String(res.idInforme);
          const lineas = [
            aprobado
              ? `✔ Lote #${id} APROBADO · Certificado emitido`
              : `✖ Lote #${id} RECHAZADO · No cumple umbrales (sin certificado)`,
            `Hash informe: ${idInforme}`,
          ];
          const esperado = String(valor('m-consulta-informe', '')).trim();
          let coincide = true;
          if (esperado) {
            coincide = hashInforme(esperado).toLowerCase() === idInforme.toLowerCase();
            lineas.push(
              coincide
                ? '✔ El informe ingresado coincide con el certificado on-chain.'
                : '✖ El informe ingresado NO coincide con el certificado on-chain.'
            );
          }
          estado.certificado[caso.id] = { error: !aprobado || !coincide, lineas };
          registrar(
            caso,
            actor(caso).n,
            `Consulta certificado lote #${id}: ${aprobado ? 'APROBADO' : 'RECHAZADO'}${esperado ? (coincide ? ' · informe coincide' : ' · informe no coincide') : ''}`,
            aprobado && coincide
          );
        } catch (err) {
          const msg = errorMsg(err, contrato);
          estado.certificado[caso.id] = { error: true, lineas: [`✖ ${msg}`] };
          registrar(caso, actor(caso).n, `Consultar certificado · ${msg}`, false);
        }
        await refrescar();
        pintar();
      },
      verDictamen: async (caso) => {
        const dir = estado.direcciones[caso.id];
        if (!dir) {
          estado.certificado[caso.id] = { error: true, lineas: ['Primero debes desplegar el contrato Miel.'] };
          registrar(caso, actor(caso).n, 'Ver dictamen · Primero debes desplegar el contrato Miel', false);
          pintar();
          return;
        }
        let contrato = null;
        try {
          const id = enteroValido(valor('m-consulta-id', estado.mielLote || '1'), 'ID del lote', false);
          estado.mielLote = id;
          contrato = await instancia(caso, true);
          const reg = await contrato.dictamenes(id);
          if (!reg.existe) {
            estado.certificado[caso.id] = { error: true, lineas: [`Lote #${id}: sin dictamen registrado.`] };
            registrar(caso, actor(caso).n, `Ver dictamen lote #${id} · sin dictamen`, false);
          } else {
            const lineas = [
              `Lote #${id}: ${reg.aprobado ? 'APROBADO ✔' : 'RECHAZADO ✖'}`,
              `Humedad: ${reg.humedad.toString()} · HMF: ${reg.hmf.toString()} · Delta 13C: ${reg.deltaC.toString()}`,
              `Hash informe: ${reg.idInforme}`,
            ];
            estado.certificado[caso.id] = { error: !reg.aprobado, lineas };
            registrar(caso, actor(caso).n, `Ver dictamen lote #${id}: ${reg.aprobado ? 'APROBADO' : 'RECHAZADO'}`, true);
          }
        } catch (err) {
          const msg = errorMsg(err, contrato);
          estado.certificado[caso.id] = { error: true, lineas: [`✖ ${msg}`] };
          registrar(caso, actor(caso).n, `Ver dictamen · ${msg}`, false);
        }
        await refrescar();
        pintar();
      },
    },
    'votacion': {
      votar: async (caso) => {
        const dirs = [cuenta(1), cuenta(2), cuenta(3), cuenta(4)];
        const activo = actor(caso);
        const indice = dirs.indexOf(cuenta(activo.i));
        const opcion = valor('v-opcion', '0');
        const dir = estado.direcciones[caso.id];
        // El nullifier se deriva on-chain de (proceso, identidad): no hay secreto configurable.
        const hash = hashAbi(['uint256', 'uint256', 'address'], [1, opcion, dir]);
        const firma = await firmar(estado.activo[caso.id], hash);
        const prueba = caminoCenso(dirs, indice >= 0 ? indice : 0);
        await enviar(caso, 'votar', [1, prueba, opcion, firma], `Voto opción ${opcion} de ${activo.n}`);
      },
      cerrar: (caso) => enviar(caso, 'cerrar', [], 'Cerrar proceso'),
    },
    'agropay': {
      depositar: (caso) => enviar(caso, 'depositarGarantia', [], `Depositar ${valor('ap-garantia', '1')} ETH`, { value: e.parseEther(valor('ap-garantia', '1')) }),
      autorizar: (caso) => enviar(
        caso, 'autorizarPago',
        [valor('ap-id', '10'), valor('ap-productor', cuenta(2)), e.parseEther(valor('ap-monto', '0.25'))],
        `Autorizar lote ${valor('ap-id', '10')} por ${valor('ap-monto', '0.25')} ETH`
      ),
      rechazar: (caso) => enviar(caso, 'registrarRechazo', [valor('ap-id', '10'), e.id(valor('ap-motivo', 'lectura-fuera-de-rango'))], `Registrar rechazo del lote ${valor('ap-id', '10')}`),
      retirar: (caso) => enviar(caso, 'retirar', [], `Retirar ganancias como ${actor(caso).n}`),
    },
    'govtrust': {
      depositar: (caso) => enviar(caso, 'depositarGarantia', [], `Depositar ${valor('g-garantia', '2')} ETH`, { value: e.parseEther(valor('g-garantia', '2')) }),
      crear: (caso) => enviar(
        caso, 'crearHito',
        [valor('g-id', '1'), e.parseEther(valor('g-monto', '0.75')), Math.floor(Date.now() / 1000) + Number(valor('g-plazo', '60'))],
        `Crear hito ${valor('g-id', '1')}`
      ),
      aprobar: (caso) => enviar(caso, 'aprobarHito', [valor('g-id', '1')], `Aprobar hito ${valor('g-id', '1')} como ${actor(caso).n}`),
      pagar: (caso) => enviar(caso, 'pagarHito', [valor('g-id', '1')], `Cobrar hito ${valor('g-id', '1')} como ${actor(caso).n}`),
      reembolsar: (caso) => enviar(caso, 'reembolsarHito', [valor('g-id', '1')], `Reembolsar hito ${valor('g-id', '1')} como ${actor(caso).n}`),
    },
  };

  // ---------- render ----------
  function campo(id, etiqueta, defecto, tipo, placeholder) {
    const ph = placeholder ? ` placeholder="${esc(placeholder)}"` : '';
    return `<label for="${id}">${esc(etiqueta)}</label><input id="${id}" type="${tipo || 'text'}" value="${esc(valor(id, defecto))}"${ph} />`;
  }

  function paneles(caso) {
    const dir = estado.direcciones[caso.id];
    const cajaDespliegue = `
      <div class="caja">
        <h2>Despliegue</h2>
        ${caso.id === 'votacion' ? `
          <div class="etiqueta-seccion">CANDIDATOS · EL NÚMERO ES SU POSICIÓN</div>
          ${campo('v-cand-0', 'Candidato 0', 'Laura Gomez')}
          ${campo('v-cand-1', 'Candidato 1', 'Mario Ruiz')}
          ${campo('v-cand-2', 'Candidato 2', 'Sofia Perez')}
          <div class="resultado neutro">Estos nombres se guardan on-chain y son los que verán los votantes.</div>` : ''}
        ${dir
          ? `<div class="etiqueta-seccion">CONTRATO DESPLEGADO</div><div class="direccion">${dir}</div>
             <button class="boton secundario" data-accion="reiniciar">REINICIAR CONTRATO</button>`
          : `<div class="resultado neutro">El contrato aún no está desplegado. Lo firma el primer actor (${caso.actores[0].n}).</div>
             <button class="boton" data-accion="desplegar">DESPLEGAR ${caso.contrato.toUpperCase()}</button>`}
        <div id="res-despliegue" class="resultado"></div>
      </div>`;

    const cajaEstado = `
      <div class="caja">
        <h2>Estado on-chain</h2>
        <div id="caja-estado">${(estado.estados[caso.id] || ['Sin contrato desplegado']).map((l) => `<div class="resultado neutro">${esc(l)}</div>`).join('')}</div>
      </div>`;

    let accionesHtml = '';
    if (caso.id === 'cadena-frio') {
      accionesHtml = `
        <div class="caja"><h2>Lote y lectura firmada</h2>
          ${campo('cf-id', 'ID del lote', '1', 'number')}
          ${campo('cf-temp', 'Temperatura °C', '5', 'number')}
          ${campo('cf-nonce', 'Nonce', '1', 'number')}
          <div class="resultado neutro">Firma con el actor activo; debe ser Laboratorio. Usa 9 °C para provocar cuarentena.</div>
          <button class="boton" data-accion="crear">CREAR LOTE</button>
          <button class="boton" data-accion="lectura">REGISTRAR LECTURA</button>
          <button class="boton secundario" data-accion="entregar">ENTREGAR</button>
        </div>`;
    } else if (caso.id === 'miel') {
      const cert = estado.certificado[caso.id];
      const certHtml = cert
        ? cert.lineas.map((l) => `<div class="resultado${cert.error ? ' error' : ''}">${esc(l)}</div>`).join('')
        : '<div class="resultado neutro">Consulta pública del certificado: el comprador verifica el veredicto y el hash del informe sin acceder al informe completo.</div>';
      accionesHtml = `
        <div class="caja"><h2>Dictamen del laboratorio</h2>
          ${campo('m-id', 'ID del lote', '1', 'number')}
          ${campo('m-humedad', 'Humedad (centésimas %)', '1800', 'number')}
          ${campo('m-hmf', 'HMF (centésimas mg/kg)', '2500', 'number')}
          ${campo('m-delta', 'Delta 13C (décimas ‰)', '-250', 'number')}
          ${campo('m-informe', 'ID del informe', 'informe-lote-1')}
          ${campo('m-nonce', 'Nonce', '1', 'number')}
          <div class="resultado neutro">Firma con Laboratorio. Umbrales: humedad ≤ 2000, HMF ≤ 4000, delta ≤ −245.</div>
          <button class="boton" data-accion="dictamen">EMITIR DICTAMEN</button>
        </div>
        <div class="caja"><h2>Certificado · Vista del comprador</h2>
          ${campo('m-consulta-id', 'ID del lote a consultar', estado.mielLote || '1', 'number')}
          ${campo('m-consulta-informe', 'Verificar ID del informe (opcional)', '', 'text', 'Ej: informe-lote-1 o 0x...')}
          <button class="boton" data-accion="certificado">CONSULTAR CERTIFICADO</button>
          <button class="boton secundario" data-accion="verDictamen">VER DICTAMEN</button>
          <div id="res-certificado">${certHtml}</div>
        </div>`;
    } else if (caso.id === 'votacion') {
      accionesHtml = `
        <div class="caja"><h2>Papeleta y censo</h2>
          <div class="etiqueta-seccion">CANDIDATOS · VOTA POR SU NÚMERO</div>
          <div class="resultado neutro">${(estado.candidatos[caso.id] || []).length
            ? estado.candidatos[caso.id].map((nombre, i) => `${i} · ${esc(nombre)}`).join('<br>')
            : 'Despliega el contrato para ver los candidatos.'}</div>
          ${campo('v-opcion', 'Número del candidato (0, 1 o 2)', '0', 'number')}
          <div class="resultado neutro">El nullifier se deriva de tu identidad y del proceso: una persona no puede votar dos veces, aunque cambie de candidato. Censo: Ana, Beto, Caro y Dani. Si votas como Sombra, la prueba Merkle falla.</div>
          <button class="boton" data-accion="votar">VOTAR</button>
          <button class="boton secundario" data-accion="cerrar">CERRAR PROCESO</button>
        </div>`;
    } else if (caso.id === 'agropay') {
      accionesHtml = `
        <div class="caja"><h2>Garantía y pago por lote</h2>
          ${campo('ap-garantia', 'Garantía (ETH)', '1')}
          ${campo('ap-id', 'ID del lote', '10', 'number')}
          ${campo('ap-monto', 'Monto (ETH)', '0.25')}
          ${campo('ap-productor', 'Productor', cuenta(2))}
          ${campo('ap-motivo', 'Motivo de rechazo', 'lectura-fuera-de-rango')}
          <button class="boton" data-accion="depositar">DEPOSITAR GARANTÍA</button>
          <button class="boton" data-accion="autorizar">AUTORIZAR PAGO</button>
          <button class="boton secundario" data-accion="rechazar">REGISTRAR RECHAZO</button>
          <button class="boton secundario" data-accion="retirar">RETIRAR (PRODUCTOR)</button>
        </div>`;
    } else {
      accionesHtml = `
        <div class="caja"><h2>Hitos y supervisor</h2>
          ${campo('g-garantia', 'Garantía (ETH)', '2')}
          ${campo('g-id', 'ID del hito', '1', 'number')}
          ${campo('g-monto', 'Monto (ETH)', '0.75')}
          ${campo('g-plazo', 'Plazo (segundos)', '60', 'number')}
          <button class="boton" data-accion="depositar">DEPOSITAR GARANTÍA</button>
          <button class="boton" data-accion="crear">CREAR HITO</button>
          <button class="boton" data-accion="aprobar">APROBAR (SUPERVISOR)</button>
          <button class="boton" data-accion="pagar">COBRAR (CONTRATISTA)</button>
          <button class="boton secundario" data-accion="reembolsar">REEMBOLSAR (ENTIDAD)</button>
        </div>`;
    }

    const registro = `
      <div class="caja" style="grid-column:1/-1">
        <h2>Registro de transacciones</h2>
        ${estado.registro[caso.id].length
          ? `<ul class="registro">${estado.registro[caso.id].map((r) => `
              <li class="entrada"><span class="hora">${r.hora}</span><span class="quien">${esc(r.quien)}</span><span class="detalle">${esc(r.detalle)}</span><span class="${r.ok ? 'ok' : 'mal'}">${r.ok ? '✔' : '✖'}</span></li>`).join('')}</ul>`
          : '<div class="vacio">Aquí aparecerá cada transacción, aceptada o rechazada.</div>'}
      </div>`;

    return `<div class="panel-grid${caso.id === 'miel' ? ' panel-grid-2' : ''}">${cajaDespliegue}${cajaEstado}${accionesHtml}${registro}</div>`;
  }

  function pintarMenu() {
    const menu = document.getElementById('menu');
    menu.innerHTML = CASOS.map((c) => `
      <button class="menu-item ${c.id === estado.caso.id ? 'activo' : ''}" data-caso="${c.id}" title="${esc(c.titulo)}">
        <span class="num">${c.num}</span>
        <span class="roll"><span>${esc(c.titulo.toUpperCase())}</span><span>${esc(c.titulo.toUpperCase())}</span></span>
      </button>`).join('');
  }

  function pintar() {
    const caso = estado.caso;
    const contenido = document.getElementById('contenido');
    contenido.dataset.tema = caso.tema;
    contenido.innerHTML = `
      <div class="cabecera-tematica">
        <div class="texto-cabecera">
          <h1><span class="num">${caso.num}</span> ${esc(caso.titulo.toUpperCase())}</h1>
          <div class="subtitulo">${esc(caso.subtitulo)}</div>
          <div class="limite">LÍMITE: ${esc(caso.limite)}</div>
        </div>
        ${ARTES[caso.tema]}
      </div>
      <div class="separador"></div>
      <div class="etiqueta-seccion">BILLETERA SIMULADA · ACTOR ACTIVO</div>
      <div class="tarjetas-actores">
        ${caso.actores.map((a) => {
          const dir = cuenta(a.i);
          return `<button class="actor ${estado.activo[caso.id] === a.k ? 'activo' : ''}" data-actor="${a.k}">
            <span class="actor-nombre">${esc(a.n)}</span>
            <span class="actor-rol">${esc(a.r)}</span>
            <span class="actor-saldo" data-saldo="${dir}">${estado.balances[dir] ? `${estado.balances[dir].slice(0, 9)} ETH` : '…'}</span>
            <span class="actor-dir">${dir ? dir.slice(0, 6) + '…' + dir.slice(-4) : ''}</span>
          </button>`;
        }).join('')}
      </div>
      ${paneles(caso)}`;

    contenido.querySelectorAll('input, select').forEach((el) => {
      el.value = valor(el.id, el.value);
      el.addEventListener('input', () => {
        estado.valores[el.id] = el.value;
        if ((el.id === 'm-id' || el.id === 'm-consulta-id') && /^\d+$/.test(el.value.trim())) {
          estado.mielLote = el.value.trim();
        }
      });
      if (el.id === 'm-id' || el.id === 'm-consulta-id' || el.id === 'cf-id' || el.id === 'ap-id' || el.id === 'g-id') {
        el.addEventListener('change', async () => {
          if (!estado.direcciones[caso.id]) return;
          await refrescar();
          const caja = document.getElementById('caja-estado');
          if (caja && estado.caso.id === caso.id) {
            caja.innerHTML = (estado.estados[caso.id] || ['Sin contrato desplegado'])
              .map((l) => `<div class="resultado neutro">${esc(l)}</div>`)
              .join('');
          }
        });
      }
    });
    contenido.querySelectorAll('[data-actor]').forEach((boton) => {
      boton.addEventListener('click', () => {
        estado.activo[caso.id] = boton.dataset.actor;
        refrescar().then(pintar);
      });
    });
    contenido.querySelectorAll('[data-accion]').forEach((boton) => {
      boton.addEventListener('click', async () => {
        const accion = boton.dataset.accion;
        if (accion === 'desplegar' || accion === 'reiniciar') {
          await desplegar(caso);
          return;
        }
        const fn = acciones[caso.id][accion];
        if (fn) await fn(caso);
      });
    });
  }

  async function desplegar(caso) {
    try {
      const datos = window.CONTRATOS[caso.contrato];
      const factory = new e.ContractFactory(datos.abi, datos.bytecode, await estado.provider.getSigner(cuenta(0)));
      const contrato = await factory.deploy(...caso.args(estado.cuentas));
      await contrato.waitForDeployment();
      const dir = await contrato.getAddress();
      estado.direcciones[caso.id] = dir;
      delete estado.certificado[caso.id];
      localStorage.setItem('casos-dir-' + caso.id, dir);
      registrar(caso, caso.actores[0].n, `Despliegue confirmado en ${dir}`, true);
    } catch (err) {
      registrar(caso, caso.actores[0].n, `Despliegue fallido · ${errorMsg(err)}`, false);
    }
    await refrescar();
    pintar();
  }

  async function actualizarLinea() {
    try {
      const bloque = await estado.provider.getBlockNumber();
      document.getElementById('bloque').textContent = 'BLOQUE ' + bloque;
      document.querySelectorAll('[data-saldo]').forEach((el) => {
        if (estado.balances[el.dataset.saldo]) el.textContent = estado.balances[el.dataset.saldo].slice(0, 9) + ' ETH';
      });
    } catch (_) { /* silence */ }
  }

  async function iniciar() {
    const estadoEl = document.getElementById('estado');
    try {
      estado.provider = new e.JsonRpcProvider(window.location.origin + '/rpc');
      const red = await estado.provider.getNetwork();
      if (BigInt(red.chainId) !== 31337n) throw new Error(`ChainId ${red.chainId} no es la local`);
      estado.cuentas = await estado.provider.send('eth_accounts', []);
      for (const caso of CASOS) {
        const guardada = localStorage.getItem('casos-dir-' + caso.id);
        if (guardada && (await estado.provider.getCode(guardada)) !== '0x') {
          estado.direcciones[caso.id] = guardada;
        } else {
          localStorage.removeItem('casos-dir-' + caso.id);
        }
      }
      estadoEl.textContent = '● EN LÍNEA · CADENA LOCAL';
      estadoEl.className = 'estado ok';
      document.getElementById('menu-toggle').addEventListener('click', () => {
        document.getElementById('sidebar').classList.toggle('cerrado');
      });
      document.getElementById('menu').addEventListener('click', (ev) => {
        const boton = ev.target.closest('[data-caso]');
        if (!boton) return;
        estado.caso = CASOS.find((c) => c.id === boton.dataset.caso);
        pintarMenu();
        refrescar().then(pintar);
      });
      pintarMenu();
      await refrescar();
      pintar();
      await actualizarLinea();
      setInterval(actualizarLinea, 2500);
    } catch (err) {
      estadoEl.textContent = '● SIN CONEXIÓN · ' + errorMsg(err);
      estadoEl.className = 'estado mal';
      document.getElementById('contenido').innerHTML =
        '<div class="caja"><h2>La cadena no responde</h2><div class="resultado">Arranca el nodo local con <b>npm run web:cadena</b> y luego el servidor con <b>npm run web:servir</b>.</div></div>';
    }
  }

  iniciar();
})();
