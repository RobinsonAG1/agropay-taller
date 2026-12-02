// SPDX-License-Identifier: MIT
pragma solidity 0.8.34;

interface IGarantia {
    function retirar() external;
}

contract AtacanteRetiro {
    IGarantia public immutable garantia;
    uint256 public intentosReentrada;
    bool public reentradaExitosa;

    constructor(address garantia_) {
        garantia = IGarantia(garantia_);
    }

    function atacar() external {
        garantia.retirar();
    }

    receive() external payable {
        if (intentosReentrada == 0) {
            intentosReentrada = 1;
            try garantia.retirar() {
                reentradaExitosa = true;
            } catch {
                reentradaExitosa = false;
            }
        }
    }
}
