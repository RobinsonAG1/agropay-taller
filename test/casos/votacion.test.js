const { expect } = require('chai');
const { ethers } = require('hardhat');

function nodo(a, b) {
  return a.toLowerCase() <= b.toLowerCase()
    ? ethers.keccak256(ethers.concat([a, b]))
    : ethers.keccak256(ethers.concat([b, a]));
}

function raiz(hojas) {
  let nivel = hojas.slice();
  while (nivel.length > 1) {
    const siguiente = [];
    for (let i = 0; i < nivel.length; i += 2) {
      siguiente.push(i + 1 < nivel.length ? nodo(nivel[i], nivel[i + 1]) : nivel[i]);
    }
    nivel = siguiente;
  }
  return nivel[0];
}

function camino(hojas, indice) {
  const prueba = [];
  let nivel = hojas.slice();
  let i = indice;
  while (nivel.length > 1) {
    const siguiente = [];
    for (let j = 0; j < nivel.length; j += 2) {
      if (j === i || j + 1 === i) {
        const hermano = j === i ? nivel[j + 1] : nivel[j];
        if (hermano) prueba.push(hermano);
      }
      siguiente.push(j + 1 < nivel.length ? nodo(nivel[j], nivel[j + 1]) : nivel[j]);
    }
    nivel = siguiente;
    i = Math.floor(i / 2);
  }
  return prueba;
}

function hojaDe(direccion) {
  return ethers.keccak256(ethers.solidityPacked(['address'], [direccion]));
}

async function firmar(signer, hash) {
  return signer.signMessage(ethers.getBytes(hash));
}

const CANDIDATOS = ['Laura Gomez', 'Mario Ruiz', 'Sofia Perez'];

describe('Votacion', function () {
  async function desplegar() {
    const [organizador, ana, beto, caro, dani, intruso] = await ethers.getSigners();
    const votantes = [ana, beto, caro, dani];
    const hojas = votantes.map((v) => hojaDe(v.address));
    const contratoFactory = await ethers.getContractFactory('Votacion');
    const contrato = await contratoFactory.connect(organizador).deploy(raiz(hojas), 1, CANDIDATOS);
    await contrato.waitForDeployment();
    return { contrato, organizador, votantes, intruso, hojas };
  }

  function hashPapeleta(idProceso, opcion, direccionContrato) {
    return ethers.keccak256(
      ethers.AbiCoder.defaultAbiCoder().encode(
        ['uint256', 'uint256', 'address'],
        [idProceso, opcion, direccionContrato]
      )
    );
  }

  it('registra los candidatos con su número y los muestra en orden', async function () {
    const { contrato } = await desplegar();
    expect(await contrato.verCandidatos()).to.deep.equal(CANDIDATOS);
    expect(await contrato.candidatos(0)).to.equal(CANDIDATOS[0]);
    expect(await contrato.candidatos(2)).to.equal(CANDIDATOS[2]);
    expect((await contrato.verResultados()).length).to.equal(3);
  });

  it('rechaza una lista de candidatos vacía o con un nombre vacío', async function () {
    const [organizador, ana, beto, caro, dani] = await ethers.getSigners();
    const raizCenso = raiz([ana, beto, caro, dani].map((v) => hojaDe(v.address)));
    const fabrica = await ethers.getContractFactory('Votacion');
    await expect(fabrica.connect(organizador).deploy(raizCenso, 1, []))
      .to.be.revertedWithCustomError(fabrica, 'CandidatosInvalidos');
    await expect(fabrica.connect(organizador).deploy(raizCenso, 1, ['', 'Mario Ruiz']))
      .to.be.revertedWithCustomError(fabrica, 'CandidatosInvalidos');
  });

  it('contabiliza un voto de una identidad del censo', async function () {
    const { contrato, votantes, hojas } = await desplegar();
    const direccion = await contrato.getAddress();
    const ana = votantes[0];
    const firma = await firmar(ana, hashPapeleta(1, 0, direccion));

    await expect(contrato.connect(ana).votar(1, camino(hojas, 0), 0, firma))
      .to.emit(contrato, 'VotoContabilizado')
      .withArgs(1, 0);

    expect(await contrato.resultados(0)).to.equal(1n);
    expect(await contrato.totalVotos()).to.equal(1n);
  });

  it('cuenta bien varios votos de votantes distintos', async function () {
    const { contrato, votantes, hojas } = await desplegar();
    const direccion = await contrato.getAddress();
    const opciones = [0, 1, 1, 2];

    for (let i = 0; i < votantes.length; i++) {
      const firma = await firmar(votantes[i], hashPapeleta(1, opciones[i], direccion));
      await expect(contrato.connect(votantes[i]).votar(1, camino(hojas, i), opciones[i], firma))
        .to.emit(contrato, 'VotoContabilizado')
        .withArgs(1, opciones[i]);
    }

    expect(await contrato.verResultados()).to.deep.equal([1n, 2n, 1n]);
    expect(await contrato.totalVotos()).to.equal(4n);
  });

  it('una misma persona no puede votar dos veces aunque cambie de opción', async function () {
    const { contrato, votantes, hojas } = await desplegar();
    const direccion = await contrato.getAddress();
    const ana = votantes[0];
    const prueba = camino(hojas, 0);
    const nul = await contrato.nullifierDe(ana.address);

    const firmaUno = await firmar(ana, hashPapeleta(1, 0, direccion));
    await contrato.connect(ana).votar(1, prueba, 0, firmaUno);

    const firmaDos = await firmar(ana, hashPapeleta(1, 2, direccion));
    await expect(contrato.connect(ana).votar(1, prueba, 2, firmaDos))
      .to.be.revertedWithCustomError(contrato, 'VotoRepetido')
      .withArgs(nul);

    const firmaTres = await firmar(ana, hashPapeleta(1, 1, direccion));
    await expect(contrato.connect(ana).votar(1, prueba, 1, firmaTres))
      .to.be.revertedWithCustomError(contrato, 'VotoRepetido')
      .withArgs(nul);

    expect(await contrato.verResultados()).to.deep.equal([1n, 0n, 0n]);
    expect(await contrato.totalVotos()).to.equal(1n);
  });

  it('rechaza a quien no está en el censo y al proceso equivocado', async function () {
    const { contrato, votantes, hojas, intruso } = await desplegar();
    const direccion = await contrato.getAddress();
    const firmaIntruso = await firmar(intruso, hashPapeleta(1, 0, direccion));

    await expect(contrato.connect(intruso).votar(1, camino(hojas, 1), 0, firmaIntruso))
      .to.be.revertedWithCustomError(contrato, 'FueraDelCenso');

    const ana = votantes[0];
    const firmaOtroProceso = await firmar(ana, hashPapeleta(2, 0, direccion));
    await expect(contrato.connect(ana).votar(2, camino(hojas, 0), 0, firmaOtroProceso))
      .to.be.revertedWithCustomError(contrato, 'ProcesoEquivocado')
      .withArgs(1, 2);
  });

  it('el organizador cierra el proceso y ya no se puede votar', async function () {
    const { contrato, organizador, votantes, hojas } = await desplegar();
    const direccion = await contrato.getAddress();
    const ana = votantes[0];
    const firma = await firmar(ana, hashPapeleta(1, 2, direccion));

    await expect(contrato.cerrar()).to.emit(contrato, 'ProcesoCerrado').withArgs(1);
    await expect(contrato.connect(ana).votar(1, camino(hojas, 0), 2, firma))
      .to.be.revertedWithCustomError(contrato, 'ProcesoYaCerrado')
      .withArgs(1);

    await expect(contrato.connect(ana).cerrar())
      .to.be.revertedWithCustomError(contrato, 'SoloOrganizador')
      .withArgs(ana.address);
    expect(organizador.address).to.not.equal(ana.address);
  });
});
