const { expect } = require('chai');
const { ethers } = require('hardhat');

async function firmar(signer, hash) {
  return signer.signMessage(ethers.getBytes(hash));
}

describe('Miel', function () {
  async function desplegar() {
    const [cooperativa, laboratorio, comprador, otro] = await ethers.getSigners();
    const Miel = await ethers.getContractFactory('Miel');
    const contrato = await Miel.connect(cooperativa).deploy(laboratorio.address, comprador.address);
    await contrato.waitForDeployment();
    return { contrato, cooperativa, laboratorio, comprador, otro };
  }

  function hashDictamen(idLote, humedad, hmf, deltaC, idInforme, nonce, direccionContrato) {
    return ethers.keccak256(
      ethers.AbiCoder.defaultAbiCoder().encode(
        ['uint256', 'uint256', 'uint256', 'int256', 'bytes32', 'uint256', 'address'],
        [idLote, humedad, hmf, deltaC, idInforme, nonce, direccionContrato]
      )
    );
  }

  it('emite certificado cuando los tres umbrales se cumplen', async function () {
    const { contrato, laboratorio } = await desplegar();
    const direccion = await contrato.getAddress();
    const informe = ethers.id('informe-lote-1');
    const hash = hashDictamen(1, 2000, 4000, -245, informe, 1, direccion);
    const firma = await firmar(laboratorio, hash);

    await expect(contrato.connect(laboratorio).emitirDictamen(1, 2000, 4000, -245, informe, 1, firma))
      .to.emit(contrato, 'CertificadoEmitido')
      .withArgs(1, true, informe);

    const certificado = await contrato.certificado(1);
    expect(certificado.aprobado).to.equal(true);
    expect(certificado.idInforme).to.equal(informe);
  });

  it('rechaza el dictamen cuando humedad, HMF o delta exceden el umbral', async function () {
    const { contrato, laboratorio } = await desplegar();
    const direccion = await contrato.getAddress();
    const informe = ethers.id('informe-lote-2');
    const humedad = 2001;
    const hash = hashDictamen(2, humedad, 4000, -245, informe, 2, direccion);
    const firma = await firmar(laboratorio, hash);

    await expect(contrato.connect(laboratorio).emitirDictamen(2, humedad, 4000, -245, informe, 2, firma))
      .to.emit(contrato, 'DictamenEmitido')
      .withArgs(2, false, laboratorio.address)
      .and.to.not.emit(contrato, 'CertificadoEmitido');

    expect((await contrato.verDictamen(2)).aprobado).to.equal(false);
  });

  it('impide duplicar dictamen y firma falsificada', async function () {
    const { contrato, laboratorio, otro } = await desplegar();
    const direccion = await contrato.getAddress();
    const informe = ethers.id('informe-lote-3');
    const firma = await firmar(laboratorio, hashDictamen(3, 1500, 1000, -270, informe, 3, direccion));

    await contrato.connect(laboratorio).emitirDictamen(3, 1500, 1000, -270, informe, 3, firma);
    await expect(contrato.connect(laboratorio).emitirDictamen(3, 1500, 1000, -270, informe, 4, firma))
      .to.be.revertedWithCustomError(contrato, 'DictamenDuplicado')
      .withArgs(3);

    const firmaFalsa = await firmar(otro, hashDictamen(4, 1500, 1000, -270, informe, 4, direccion));
    await expect(contrato.connect(laboratorio).emitirDictamen(4, 1500, 1000, -270, informe, 4, firmaFalsa))
      .to.be.revertedWithCustomError(contrato, 'FirmaInvalida');

    await expect(contrato.connect(otro).emitirDictamen(4, 1500, 1000, -270, informe, 4, firma))
      .to.be.revertedWithCustomError(contrato, 'SoloLaboratorio')
      .withArgs(otro.address);
  });
});
