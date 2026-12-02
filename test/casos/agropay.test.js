const { expect } = require('chai');
const { ethers } = require('hardhat');

describe('AgroPay', function () {
  async function desplegar() {
    const [comprador, oraculo, productor, auditor, intruso] = await ethers.getSigners();
    const AgroPay = await ethers.getContractFactory('AgroPay');
    const contrato = await AgroPay.connect(comprador).deploy(oraculo.address, auditor.address);
    await contrato.waitForDeployment();
    return { contrato, comprador, oraculo, productor, auditor, intruso };
  }

  it('deposita garantía, autoriza un lote y el productor cobra una sola vez', async function () {
    const { contrato, comprador, oraculo, productor } = await desplegar();
    const garantia = ethers.parseEther('1');
    const pago = ethers.parseEther('0.25');

    await expect(contrato.connect(comprador).depositarGarantia({ value: garantia }))
      .to.emit(contrato, 'GarantiaDepositada')
      .withArgs(comprador.address, garantia);

    await expect(contrato.connect(oraculo).autorizarPago(10, productor.address, pago))
      .to.emit(contrato, 'PagoAutorizado')
      .withArgs(10, productor.address, pago);

    expect(await contrato.loteAutorizado(10)).to.equal(true);
    expect(await contrato.garantiaDisponible()).to.equal(garantia - pago);
    expect(await contrato.saldoPendiente(productor.address)).to.equal(pago);

    const antes = await ethers.provider.getBalance(productor.address);
    const tx = await contrato.connect(productor).retirar();
    const recibo = await tx.wait();
    const gas = recibo.gasUsed * recibo.gasPrice;
    const despues = await ethers.provider.getBalance(productor.address);
    expect(despues - antes + gas).to.equal(pago);

    await expect(contrato.connect(productor).retirar())
      .to.be.revertedWithCustomError(contrato, 'SinSaldoPendiente');
  });

  it('solo el oráculo autoriza y un lote no se paga dos veces', async function () {
    const { contrato, comprador, oraculo, productor, intruso } = await desplegar();
    await contrato.connect(comprador).depositarGarantia({ value: ethers.parseEther('1') });

    await expect(contrato.connect(intruso).autorizarPago(11, productor.address, 1n))
      .to.be.revertedWithCustomError(contrato, 'SoloOraculo')
      .withArgs(intruso.address);

    await contrato.connect(oraculo).autorizarPago(11, productor.address, 1n);
    await expect(contrato.connect(oraculo).autorizarPago(11, productor.address, 1n))
      .to.be.revertedWithCustomError(contrato, 'LoteYaAutorizado')
      .withArgs(11);
  });

  it('registra dictámenes rechazados y expone el informe del auditor', async function () {
    const { contrato, comprador, oraculo } = await desplegar();
    const motivo = ethers.id('temperatura-fuera-de-rango');
    await expect(contrato.connect(oraculo).registrarRechazo(12, motivo))
      .to.emit(contrato, 'DictamenRechazado')
      .withArgs(12, motivo);

    const garantia = ethers.parseEther('0.5');
    await contrato.connect(comprador).depositarGarantia({ value: garantia });
    const informe = await contrato.informeAuditoria(12);
    expect(informe.pagado).to.equal(false);
    expect(informe.garantia).to.equal(garantia);
  });

  it('el comprador es el único que puede depositar', async function () {
    const { contrato, comprador, intruso } = await desplegar();
    await expect(contrato.connect(intruso).depositarGarantia({ value: 1n }))
      .to.be.revertedWithCustomError(contrato, 'SoloComprador')
      .withArgs(intruso.address);
    expect(comprador.address).to.not.equal(intruso.address);
  });
});
