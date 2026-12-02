// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title Votacion
/// @notice Caso "Votación": organizador, votantes y observadores.
///         La pertenencia al censo se prueba con un árbol de Merkle (sin publicar datos personales)
///         y cada identidad usa un nullifier distinto por proceso, lo que impide votar dos veces.
/// @dev Cada candidato queda registrado on-chain con un número (su índice) y un nombre público.
///      Dentro de la cadena: prueba verificada, marca contra repetición, candidatos y conteo.
///      Fuera: censo y datos personales de los votantes; observadores leen los eventos.
///      LÍMITE: no resuelve la coerción ni todos los requisitos de una elección pública.
contract Votacion {
    error SoloOrganizador(address llamador);
    error ProcesoEquivocado(uint256 esperado, uint256 recibido);
    error ProcesoYaCerrado(uint256 idProceso);
    error VotoRepetido(bytes32 nullifier);
    error FueraDelCenso();
    error FirmaInvalida();
    error OpcionInvalida(uint256 opcion);
    error CandidatosInvalidos();

    address public immutable organizador;
    bytes32 public immutable raizCenso;
    uint256 public immutable idProceso;
    bool public cerrado;
    uint256 public totalVotos;

    /// @notice Nombres públicos de los candidatos. Su índice en el array es el número a votar.
    string[] public candidatos;

    mapping(bytes32 => bool) public nullifierUsado;
    mapping(uint256 => uint256) public conteo;

    event CandidatosRegistrados(string[] candidatos);
    event VotoContabilizado(uint256 indexed idProceso, uint256 opcion);
    event ProcesoCerrado(uint256 indexed idProceso);

    /// @param candidatos_ Nombres en orden: el candidato 0 es el que se elige con el número 0.
    constructor(bytes32 raizCenso_, uint256 idProceso_, string[] memory candidatos_) {
        if (candidatos_.length == 0 || candidatos_.length > 8) revert CandidatosInvalidos();
        for (uint256 i = 0; i < candidatos_.length; i++) {
            if (bytes(candidatos_[i]).length == 0) revert CandidatosInvalidos();
        }

        organizador = msg.sender;
        raizCenso = raizCenso_;
        idProceso = idProceso_;
        candidatos = candidatos_;

        emit CandidatosRegistrados(candidatos_);
    }

    function cerrar() external {
        if (msg.sender != organizador) revert SoloOrganizador(msg.sender);
        if (cerrado) revert ProcesoYaCerrado(idProceso);
        cerrado = true;
        emit ProcesoCerrado(idProceso);
    }

    /// @notice Voto con prueba de pertenencia al censo y firma del votante sobre la papeleta.
    /// @dev El nullifier se deriva on-chain de (proceso, identidad), no de un secreto elegido:
    ///      así una misma persona no puede votar dos veces aunque cambie de opción o de prueba.
    /// @param prueba Camino Merkle desde la hoja (hash de la dirección del votante) hasta la raíz.
    /// @param firma Firma EIP-191 del votante sobre (idProceso, opcion, este contrato).
    function votar(
        uint256 idProceso_,
        bytes32[] calldata prueba,
        uint256 opcion,
        bytes calldata firma
    ) external {
        if (idProceso_ != idProceso) revert ProcesoEquivocado(idProceso, idProceso_);
        if (cerrado) revert ProcesoYaCerrado(idProceso);
        if (opcion >= candidatos.length) revert OpcionInvalida(opcion);

        bytes32 papeleta = keccak256(abi.encode(idProceso_, opcion, address(this)));
        address votante = _recoverFirmante(papeleta, firma);
        bytes32 nullifier = nullifierDe(votante);
        if (nullifierUsado[nullifier]) revert VotoRepetido(nullifier);

        bytes32 hoja = keccak256(abi.encodePacked(votante));
        if (!_verificarPrueba(prueba, hoja, raizCenso)) revert FueraDelCenso();

        nullifierUsado[nullifier] = true;
        conteo[opcion] += 1;
        totalVotos += 1;

        emit VotoContabilizado(idProceso_, opcion);
    }

    /// @notice Nullifier de una identidad en este proceso: keccak(idProceso, votante).
    function nullifierDe(address votante) public view returns (bytes32) {
        return keccak256(abi.encode(idProceso, votante));
    }

    /// @notice Devuelve los nombres en orden; la posición es el número que debe marcar el votante.
    function verCandidatos() external view returns (string[] memory) {
        return candidatos;
    }

    function resultados(uint256 opcion) external view returns (uint256 votos) {
        return conteo[opcion];
    }

    /// @notice Resultados completos en el mismo orden que verCandidatos().
    function verResultados() external view returns (uint256[] memory votos) {
        votos = new uint256[](candidatos.length);
        for (uint256 i = 0; i < candidatos.length; i++) {
            votos[i] = conteo[i];
        }
    }

    function _verificarPrueba(bytes32[] calldata prueba, bytes32 hoja, bytes32 raiz) internal pure returns (bool) {
        bytes32 actual = hoja;
        for (uint256 i = 0; i < prueba.length; i++) {
            bytes32 vecino = prueba[i];
            actual = actual <= vecino
                ? keccak256(abi.encodePacked(actual, vecino))
                : keccak256(abi.encodePacked(vecino, actual));
        }
        return actual == raiz;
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
