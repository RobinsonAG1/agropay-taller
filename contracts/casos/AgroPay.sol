// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title AgroPay
/// @notice Caso "AgroPay": comprador, oráculo evaluador, productor y auditor.
///         El comprador deposita la garantía; el oráculo autoriza el pago de un lote
///         solo cuando el dictamen (temperatura y acidez) aprueba y el lote no se pagó antes.
/// @dev Dentro de la cadena: garantía, autorización por lote y retiro.
///      Fuera: regla de evaluación, firma de la lectura y consultas en PostgreSQL.
///      LÍMITE: la regla del ejercicio no reemplaza un laboratorio.
contract AgroPay {
    error DireccionInvalida();
    error MontoInvalido();
    error SoloComprador(address llamador);
    error SoloOraculo(address llamador);
    error LoteYaAutorizado(uint256 idLote);
    error FondosInsuficientes(uint256 disponible, uint256 solicitado);
    error SinSaldoPendiente();
    error FalloTransferencia();

    address public immutable comprador;
    address public immutable oraculo;
    address public immutable auditor;

    uint256 public garantiaDisponible;
    mapping(uint256 => bool) public loteAutorizado;
    mapping(address => uint256) public saldoPendiente;

    event GarantiaDepositada(address indexed depositante, uint256 monto);
    event PagoAutorizado(uint256 indexed idLote, address indexed productor, uint256 monto);
    event DictamenRechazado(uint256 indexed idLote, bytes32 motivo);
    event PagoRetirado(address indexed productor, uint256 monto);

    constructor(address oraculo_, address auditor_) {
        if (oraculo_ == address(0) || auditor_ == address(0)) revert DireccionInvalida();
        comprador = msg.sender;
        oraculo = oraculo_;
        auditor = auditor_;
    }

    /// @notice El comprador fondea la garantía que respaldará los pagos.
    function depositarGarantia() external payable {
        if (msg.sender != comprador) revert SoloComprador(msg.sender);
        if (msg.value == 0) revert MontoInvalido();

        garantiaDisponible += msg.value;
        emit GarantiaDepositada(msg.sender, msg.value);
    }

    /// @notice Solo el oráculo, tras verificar la lectura firmada fuera de cadena, reserva el pago.
    function autorizarPago(uint256 idLote, address productor, uint256 monto) external {
        if (msg.sender != oraculo) revert SoloOraculo(msg.sender);
        if (productor == address(0)) revert DireccionInvalida();
        if (monto == 0) revert MontoInvalido();
        if (loteAutorizado[idLote]) revert LoteYaAutorizado(idLote);
        if (monto > garantiaDisponible) revert FondosInsuficientes(garantiaDisponible, monto);

        // Efectos antes de cualquier interacción externa.
        loteAutorizado[idLote] = true;
        garantiaDisponible -= monto;
        saldoPendiente[productor] += monto;

        emit PagoAutorizado(idLote, productor, monto);
    }

    /// @notice Registro on-chain de un dictamen desfavorable (el informe completo vive fuera).
    function registrarRechazo(uint256 idLote, bytes32 motivo) external {
        if (msg.sender != oraculo) revert SoloOraculo(msg.sender);
        emit DictamenRechazado(idLote, motivo);
    }

    /// @notice Retiro del productor siguiendo Checks-Effects-Interactions.
    function retirar() external {
        uint256 monto = saldoPendiente[msg.sender];
        if (monto == 0) revert SinSaldoPendiente();

        saldoPendiente[msg.sender] = 0;
        (bool exito, ) = msg.sender.call{value: monto}("");
        if (!exito) revert FalloTransferencia();

        emit PagoRetirado(msg.sender, monto);
    }

    /// @notice Consulta para el auditor: estado de un lote y fondos aún disponibles.
    function informeAuditoria(uint256 idLote) external view returns (bool pagado, uint256 garantia) {
        return (loteAutorizado[idLote], garantiaDisponible);
    }
}
