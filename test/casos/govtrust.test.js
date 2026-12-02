const { expect } = require('chai');
const { ethers } = require('hardhat');
const { time } = require('@nomicfoundation/hardhat-network-helpers');

describe('GovTrust', function () {
  async function desplegar() {
    const [entidad, contratista, supervisor, intruso] = await ethers.getSigners();
    const GovTrust = await ethers.getContractFactory('GovTrust');
    const contrato = await GovTrust.connect(entidad).deploy(contratista.address, supervisor.address);
    await contrato.waitForDeployment();
    return { contrato, entidad, contratista, supervisor, intruso };
  }

  it('libera el pago del hito solo tras la aprobación del supervisor', async function () {
    const { contrato, entidad, contratista, supervisor } = await desplegar();
    const garantia = ethers.parseEther('2');
    const monto = ethers.parseEther('0.75');
    const plazo = (await time.latest()) + 3600;

    await contrato.connect(entidad).depositarGarantia({ value: garantia });
    await expect(contrato.connect(entidad).crearHito(1, monto, plazo))
      .to.emit(contrato, 'HitoCreado')
      .withArgs(1, monto, plazo);

    await expect(contrato.connect(contratista).pagarHito(1))
      .to.be.revertedWithCustomError(contrato, 'HitoNoAprobado')
      .withArgs(1);

    await expect(contrato.connect(supervisor).aprobarHito(1))
      .to.emit(contrato, 'HitoAprobado')
      .withArgs(1, supervisor.address);

    const antes = await ethers.provider.getBalance(contratista.address);
    const tx = await contrato.connect(contratista).pagarHito(1);
    const recibo = await tx.wait();
    const gas = recibo.gasUsed * recibo.gasPrice;
    const despues = await ethers.provider.getBalance(contratista.address);
    expect(despues - antes + gas).to.equal(monto);

    const hito = await contrato.verHito(1);
    expect(hito.aprobado).to.equal(true);
    expect(hito.pagado).to.equal(true);
    await expect(contrato.connect(contratista).pagarHito(1))
      .to.be.revertedWithCustomError(contrato, 'HitoCerrado')
      .withArgs(1);
  });

  it('rechaza aprobación de quien no es supervisor', async function () {
    const { contrato, entidad, supervisor, intruso } = await desplegar();
    const plazo = (await time.latest()) + 3600;
    await contrato.connect(entidad).depositarGarantia({ value: ethers.parseEther('1') });
    await contrato.connect(entidad).crearHito(2, ethers.parseEther('0.1'), plazo);

    await expect(contrato.connect(intruso).aprobarHito(2))
      .to.be.revertedWithCustomError(contrato, 'SoloSupervisor')
      .withArgs(intruso.address);
    expect(supervisor.address).to.not.equal(intruso.address);
  });

  it('reembolsa a la entidad si vence el plazo sin aprobación', async function () {
    const { contrato, entidad, supervisor } = await desplegar();
    const monto = ethers.parseEther('0.3');
    const plazo = (await time.latest()) + 60;

    await contrato.connect(entidad).depositarGarantia({ value: ethers.parseEther('1') });
    await contrato.connect(entidad).crearHito(3, monto, plazo);

    await expect(contrato.connect(entidad).reembolsarHito(3))
      .to.be.revertedWithCustomError(contrato, 'PlazoVigente')
      .withArgs(3);

    await time.increaseTo(plazo + 1);

    const antes = await ethers.provider.getBalance(entidad.address);
    const tx = await contrato.connect(entidad).reembolsarHito(3);
    const recibo = await tx.wait();
    const gas = recibo.gasUsed * recibo.gasPrice;
    const despues = await ethers.provider.getBalance(entidad.address);
    expect(despues - antes + gas).to.equal(monto);

    expect((await contrato.verHito(3)).reembolsado).to.equal(true);
    expect(supervisor.address).to.not.equal(entidad.address);
  });
});
