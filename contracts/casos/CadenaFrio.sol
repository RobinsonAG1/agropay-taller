// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title CadenaFrio
/// @notice Caso "Cadena de frío": laboratorio, transportista y hospital.
///         El laboratorio firma cada lectura de temperatura; fuera de 2..8 °C el lote
///         entra en cuarentena y el hospital no puede entregarlo.
/// @dev Dentro de la cadena: estado del lote, lecturas firmadas, nonces y eventos de alerta.
///      Fuera: historial detallado, reportes y alertas construidos desde los eventos.
///      LÍMITE: no sustituye la vigilancia sanitaria ni prueba que la sonda estuviera bien ubicada.
contract CadenaFrio {
    enum Estado { Registrado, EnTransito, Cuarentena, Entregado }

    struct Lote {
        address laboratorio;
        address transportista;
        address hospital;
        Estado estado;
        int256 temperatura;
        uint256 lecturas;
    }

    error DireccionInvalida();
    error LoteInexistente(uint256 idLote);
    error LoteYaCreado(uint256 idLote);
    error SoloLaboratorio(address llamador);
    error SoloHospital(address llamador);
    error FirmaInvalida();
    error NonceRepetido(uint256 nonce);
    error EstadoInvalido(uint8 actual, uint8 esperado);
    error LoteEnCuarentena(uint256 idLote);

    address public immutable laboratorio;
    address public immutable transportista;
    address public immutable hospital;

    mapping(uint256 => Lote) public lotes;
    mapping(uint256 => mapping(uint256 => bool)) public nonceUsado;

    event LoteCreado(uint256 indexed idLote, address transportista, address hospital);
    event LecturaRegistrada(uint256 indexed idLote, int256 temperatura, uint256 nonce, address firmante);
    event AlertaTemperatura(uint256 indexed idLote, int256 temperatura, uint256 nonce);
    event LoteEntregado(uint256 indexed idLote, address hospital);

    constructor(address transportista_, address hospital_) {
        if (transportista_ == address(0) || hospital_ == address(0)) revert DireccionInvalida();
        laboratorio = msg.sender;
        transportista = transportista_;
        hospital = hospital_;
    }

    /// @notice El laboratorio abre el expediente de un lote.
    function crearLote(uint256 idLote) external {
        if (msg.sender != laboratorio) revert SoloLaboratorio(msg.sender);
        if (lotes[idLote].laboratorio != address(0)) revert LoteYaCreado(idLote);

        lotes[idLote] = Lote({
            laboratorio: laboratorio,
            transportista: transportista,
            hospital: hospital,
            estado: Estado.EnTransito,
            temperatura: 0,
            lecturas: 0
        });

        emit LoteCreado(idLote, transportista, hospital);
    }

    /// @notice Registra una lectura firmada por el laboratorio (EIP-191 sobre un hash determinista).
    /// @dev Si la temperatura sale de [2, 8] °C, el lote pasa a Cuarentena de forma irreversible.
    function registrarLectura(
        uint256 idLote,
        int256 temperatura,
        uint256 nonce,
        bytes calldata firma
    ) external {
        Lote storage lote = lotes[idLote];
        if (lote.laboratorio == address(0)) revert LoteInexistente(idLote);
        if (lote.estado == Estado.Entregado) revert EstadoInvalido(uint8(lote.estado), uint8(Estado.EnTransito));
        if (nonceUsado[idLote][nonce]) revert NonceRepetido(nonce);

        bytes32 contenido = keccak256(abi.encode(idLote, temperatura, nonce, address(this)));
        address firmante = _recoverFirmante(contenido, firma);
        if (firmante != laboratorio) revert SoloLaboratorio(firmante);

        nonceUsado[idLote][nonce] = true;
        lote.temperatura = temperatura;
        lote.lecturas += 1;

        if (temperatura < 2 || temperatura > 8) {
            lote.estado = Estado.Cuarentena;
            emit AlertaTemperatura(idLote, temperatura, nonce);
        }

        emit LecturaRegistrada(idLote, temperatura, nonce, firmante);
    }

    /// @notice El hospital solo puede entregar lotes que nunca salieron del rango.
    function entregar(uint256 idLote) external {
        Lote storage lote = lotes[idLote];
        if (lote.laboratorio == address(0)) revert LoteInexistente(idLote);
        if (msg.sender != hospital) revert SoloHospital(msg.sender);
        if (lote.estado == Estado.Cuarentena) revert LoteEnCuarentena(idLote);
        if (lote.estado != Estado.EnTransito) revert EstadoInvalido(uint8(lote.estado), uint8(Estado.EnTransito));

        lote.estado = Estado.Entregado;
        emit LoteEntregado(idLote, hospital);
    }

    function verLote(uint256 idLote) external view returns (Estado estado, int256 temperatura, uint256 lecturas) {
        Lote storage lote = lotes[idLote];
        return (lote.estado, lote.temperatura, lote.lecturas);
    }

    function _recoverFirmante(bytes32 hash, bytes calldata firma) internal pure returns (address firmante) {
        if (firma.length != 65) revert FirmaInvalida();

        uint8 v;
        bytes32 r;
        bytes32 s;
        assembly {
            r := calldataload(firma.offset)
            s := calldataload(add(firma.offset, 0x20))
            v := byte(0, calldataload(add(firma.offset, 0x40)))
        }
        if (v < 27) v += 27;
        if (v != 27 && v != 28) revert FirmaInvalida();
        if (uint256(s) > 0x7FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF5D576E7357A4501DDFE92F46681B20A0) {
            revert FirmaInvalida();
        }

        bytes32 digest = keccak256(abi.encodePacked("\x19Ethereum Signed Message:\n32", hash));
        firmante = ecrecover(digest, v, r, s);
        if (firmante == address(0)) revert FirmaInvalida();
    }
}
