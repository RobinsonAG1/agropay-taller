const { expect } = require('chai');
const { ethers } = require('hardhat');

async function firmar(signer, hash) {
  return signer.signMessage(ethers.getBytes(hash));
}

describe('CadenaFrio', function () {
  async function desplegar() {
    const [laboratorio, transportista, hospital, intruso] = await ethers.getSigners();
    const CadenaFrio = await ethers.getContractFactory('CadenaFrio');
    const contrato = await CadenaFrio.connect(laboratorio).deploy(transportista.address, hospital.address);
    await contrato.waitForDeployment();
    return { contrato, laboratorio, transportista, hospital, intruso };
  }

  function hashLectura(idLote, temperatura, nonce, direccionContrato) {
    return ethers.keccak256(
      ethers.AbiCoder.defaultAbiCoder().encode(
        ['uint256', 'int256', 'uint256', 'address'],
        [idLote, temperatura, nonce, direccionContrato]
      )
    );
  }

  it('registra lecturas firmadas dentro del rango y permite la entrega', async function () {
    const { contrato, laboratorio, hospital } = await desplegar();
    const direccion = await contrato.getAddress();
    await contrato.crearLote(1);

    const firma = await firmar(laboratorio, hashLectura(1, 5, 1, direccion));
    await expect(contrato.registrarLectura(1, 5, 1, firma))
      .to.emit(contrato, 'LecturaRegistrada')
      .withArgs(1, 5, 1, laboratorio.address);

    const lote = await contrato.verLote(1);
    expect(lote.estado).to.equal(1n); // EnTransito
    expect(lote.lecturas).to.equal(1n);

    await expect(contrato.connect(hospital).entregar(1))
      .to.emit(contrato, 'LoteEntregado')
      .withArgs(1, hospital.address);
    expect((await contrato.verLote(1)).estado).to.equal(3n); // Entregado
  });

  it('pone en cuarentena una lectura fuera de 2..8 °C y bloquea la entrega', async function () {
    const { contrato, laboratorio, hospital } = await desplegar();
    const direccion = await contrato.getAddress();
    await contrato.crearLote(7);

    const fria = await firmar(laboratorio, hashLectura(7, 1, 1, direccion));
    await expect(contrato.registrarLectura(7, 1, 1, fria)).to.emit(contrato, 'AlertaTemperatura');
    expect((await contrato.verLote(7)).estado).to.equal(2n); // Cuarentena

    await expect(contrato.connect(hospital).entregar(7)).to.be.revertedWithCustomError(
      contrato,
      'LoteEnCuarentena'
    ).withArgs(7);
  });

  it('rechaza nonce repetido, firma ajena y hospital incorrecto', async function () {
    const { contrato, laboratorio, transportista, hospital, intruso } = await desplegar();
    const direccion = await contrato.getAddress();
    await contrato.crearLote(3);

    const firma = await firmar(laboratorio, hashLectura(3, 4, 9, direccion));
    await contrato.registrarLectura(3, 4, 9, firma);
    await expect(contrato.registrarLectura(3, 4, 9, firma))
      .to.be.revertedWithCustomError(contrato, 'NonceRepetido')
      .withArgs(9);

    const firmaAjena = await firmar(transportista, hashLectura(3, 4, 10, direccion));
    await expect(contrato.registrarLectura(3, 4, 10, firmaAjena))
      .to.be.revertedWithCustomError(contrato, 'SoloLaboratorio')
      .withArgs(transportista.address);

    await expect(contrato.connect(intruso).entregar(3))
      .to.be.revertedWithCustomError(contrato, 'SoloHospital')
      .withArgs(intruso.address);

    expect(hospital.address).to.not.equal(intruso.address);
  });
});
