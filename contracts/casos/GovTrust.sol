// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title GovTrust
/// @notice Caso "GovTrust": entidad compradora, contratista y supervisor.
///         La entidad fondea la garantía; el supervisor aprueba el avance de cada hito
///         y solo entonces el contratista puede cobrar. Si no se aprueba a tiempo, se reembolsa.
/// @dev Dentro de la cadena: garantía, aprobación, pago o reembolso.
///      Fuera: contrato legal, informes y soportes del hito.
///      LÍMITE: no reemplaza la evaluación contractual ni las reglas legales aplicables.
contract GovTrust {
    struct Hito {
        uint256 monto;
        uint256 plazo;
        bool aprobado;
        bool pagado;
        bool reembolsado;
        bool existe;
    }

    error DireccionInvalida();
    error MontoInvalido();
    error PlazoInvalido();
    error SoloEntidad(address llamador);
    error SoloSupervisor(address llamador);
    error SoloContratista(address llamador);
    error HitoInexistente(uint256 idHito);
    error HitoDuplicado(uint256 idHito);
    error HitoYaAprobado(uint256 idHito);
    error HitoNoAprobado(uint256 idHito);
    error HitoCerrado(uint256 idHito);
    error PlazoVigente(uint256 idHito);
    error FondosInsuficientes(uint256 disponible, uint256 solicitado);
    error FalloTransferencia();

    address public immutable entidad;
    address public immutable contratista;
    address public immutable supervisor;

    uint256 public garantiaDisponible;
    mapping(uint256 => Hito) public hitos;

    event GarantiaDepositada(address indexed depositante, uint256 monto);
    event HitoCreado(uint256 indexed idHito, uint256 monto, uint256 plazo);
    event HitoAprobado(uint256 indexed idHito, address supervisor);
    event HitoPagado(uint256 indexed idHito, address contratista, uint256 monto);
    event HitoReembolsado(uint256 indexed idHito, address entidad, uint256 monto);

    constructor(address contratista_, address supervisor_) {
        if (contratista_ == address(0) || supervisor_ == address(0)) revert DireccionInvalida();
        entidad = msg.sender;
        contratista = contratista_;
        supervisor = supervisor_;
    }

    function depositarGarantia() external payable {
        if (msg.sender != entidad) revert SoloEntidad(msg.sender);
        if (msg.value == 0) revert MontoInvalido();

        garantiaDisponible += msg.value;
        emit GarantiaDepositada(msg.sender, msg.value);
    }

    /// @notice La entidad reserva fondos y define el plazo de evaluación del hito.
    function crearHito(uint256 idHito, uint256 monto, uint256 plazo) external {
        if (msg.sender != entidad) revert SoloEntidad(msg.sender);
        if (hitos[idHito].existe) revert HitoDuplicado(idHito);
        if (monto == 0) revert MontoInvalido();
        if (plazo <= block.timestamp) revert PlazoInvalido();
        if (monto > garantiaDisponible) revert FondosInsuficientes(garantiaDisponible, monto);

        garantiaDisponible -= monto;
        hitos[idHito] = Hito({
            monto: monto,
            plazo: plazo,
            aprobado: false,
            pagado: false,
            reembolsado: false,
            existe: true
        });

        emit HitoCreado(idHito, monto, plazo);
    }

    /// @notice Solo el supervisor definido puede aprobar el avance del hito.
    function aprobarHito(uint256 idHito) external {
        Hito storage hito = hitos[idHito];
        if (!hito.existe) revert HitoInexistente(idHito);
        if (msg.sender != supervisor) revert SoloSupervisor(msg.sender);
        if (hito.pagado || hito.reembolsado) revert HitoCerrado(idHito);
        if (hito.aprobado) revert HitoYaAprobado(idHito);

        hito.aprobado = true;
        emit HitoAprobado(idHito, supervisor);
    }

    /// @notice El contratista cobra un hito aprobado (CEI).
    function pagarHito(uint256 idHito) external {
        Hito storage hito = hitos[idHito];
        if (!hito.existe) revert HitoInexistente(idHito);
        if (msg.sender != contratista) revert SoloContratista(msg.sender);
        if (hito.pagado || hito.reembolsado) revert HitoCerrado(idHito);
        if (!hito.aprobado) revert HitoNoAprobado(idHito);

        uint256 monto = hito.monto;
        hito.pagado = true;
        (bool exito, ) = contratista.call{value: monto}("");
        if (!exito) revert FalloTransferencia();

        emit HitoPagado(idHito, contratista, monto);
    }

    /// @notice Si vence el plazo sin aprobación, la entidad recupera el fondo reservado (CEI).
    function reembolsarHito(uint256 idHito) external {
        Hito storage hito = hitos[idHito];
        if (!hito.existe) revert HitoInexistente(idHito);
        if (msg.sender != entidad) revert SoloEntidad(msg.sender);
        if (hito.pagado || hito.reembolsado) revert HitoCerrado(idHito);
        if (hito.aprobado) revert HitoYaAprobado(idHito);
        if (block.timestamp <= hito.plazo) revert PlazoVigente(idHito);

        uint256 monto = hito.monto;
        hito.reembolsado = true;
        (bool exito, ) = entidad.call{value: monto}("");
        if (!exito) revert FalloTransferencia();

        emit HitoReembolsado(idHito, entidad, monto);
    }

    function verHito(uint256 idHito) external view returns (uint256 monto, uint256 plazo, bool aprobado, bool pagado, bool reembolsado) {
        Hito storage hito = hitos[idHito];
        if (!hito.existe) revert HitoInexistente(idHito);
        return (hito.monto, hito.plazo, hito.aprobado, hito.pagado, hito.reembolsado);
    }
}
