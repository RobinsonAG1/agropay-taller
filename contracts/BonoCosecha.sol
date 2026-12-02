// SPDX-License-Identifier: MIT
pragma solidity 0.8.34;

/// @title BonoCosecha
/// @notice Contrato seguro de bono agrícola que implementa el patrón Checks-Effects-Interactions (CEI).
contract BonoCosecha {
    error SoloAgricultor();
    error SinBonoDisponible();
    error FalloEnvio();

    address public immutable agricultor;
    uint256 public bonoAcumulado;

    constructor(address agricultor_) {
        agricultor = agricultor_;
    }

    // 1. Función payable para recibir fondos
    function depositarBono() external payable {
        bonoAcumulado += msg.value;
    }

    // 2. Retiro seguro con Checks-Effects-Interactions
    function reclamarBono() external {
        if (msg.sender != agricultor) revert SoloAgricultor();
        uint256 monto = bonoAcumulado;
        if (monto == 0) revert SinBonoDisponible();

        bonoAcumulado = 0; // Effect antes de Interaction
        (bool ok, ) = agricultor.call{value: monto}("");
        if (!ok) revert FalloEnvio();
    }
}
