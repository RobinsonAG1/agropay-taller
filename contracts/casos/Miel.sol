// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title Miel
/// @notice Caso "Miel": cooperativa, laboratorio y comprador.
///         El laboratorio firma el dictamen; el contrato guarda ONLY el veredicto y el
///         certificado del lote, nunca el informe completo.
/// @dev Escalas enteras: humedad en centésimas de % (20% = 2000),
///      HMF en centésimas de mg/kg (40 mg/kg = 4000), delta 13C en décimas de permil (-24,5 = -245).
///      Dentro de la cadena: dictamen y certificado. Fuera: informe completo del laboratorio.
///      LÍMITE: los umbrales del ejercicio no certifican la calidad de un alimento.
contract Miel {
    struct Dictamen {
        uint256 humedad;
        uint256 hmf;
        int256 deltaC;
        bool aprobado;
        bytes32 idInforme;
        bool existe;
    }

    error DireccionInvalida();
    error SoloLaboratorio(address llamador);
    error DictamenDuplicado(uint256 idLote);
    error NonceRepetido(uint256 nonce);
    error FirmaInvalida();
    error LoteInexistente(uint256 idLote);

    uint256 public constant HUMEDAD_MAX = 2000;
    uint256 public constant HMF_MAX = 4000;
    int256 public constant DELTA_C_MAX = -245;

    address public immutable cooperativa;
    address public immutable laboratorio;
    address public immutable comprador;

    mapping(uint256 => Dictamen) public dictamenes;
    mapping(uint256 => mapping(uint256 => bool)) public nonceUsado;

    event DictamenEmitido(uint256 indexed idLote, bool aprobado, address laboratorio);
    event CertificadoEmitido(uint256 indexed idLote, bool aprobado, bytes32 idInforme);

    constructor(address laboratorio_, address comprador_) {
        if (laboratorio_ == address(0) || comprador_ == address(0)) revert DireccionInvalida();
        cooperativa = msg.sender;
        laboratorio = laboratorio_;
        comprador = comprador_;
    }

    /// @notice Emite el dictamen firmado por el laboratorio y, si aplica, el certificado del lote.
    function emitirDictamen(
        uint256 idLote,
        uint256 humedad,
        uint256 hmf,
        int256 deltaC,
        bytes32 idInforme,
        uint256 nonce,
        bytes calldata firma
    ) external {
        if (msg.sender != laboratorio) revert SoloLaboratorio(msg.sender);
        if (dictamenes[idLote].existe) revert DictamenDuplicado(idLote);
        if (nonceUsado[idLote][nonce]) revert NonceRepetido(nonce);

        bytes32 contenido = keccak256(
            abi.encode(idLote, humedad, hmf, deltaC, idInforme, nonce, address(this))
        );
        address firmante = _recoverFirmante(contenido, firma);
        if (firmante != laboratorio) revert FirmaInvalida();

        nonceUsado[idLote][nonce] = true;
        bool aprobado = humedad <= HUMEDAD_MAX && hmf <= HMF_MAX && deltaC <= DELTA_C_MAX;

        dictamenes[idLote] = Dictamen({
            humedad: humedad,
            hmf: hmf,
            deltaC: deltaC,
            aprobado: aprobado,
            idInforme: idInforme,
            existe: true
        });

        emit DictamenEmitido(idLote, aprobado, firmante);
        if (aprobado) emit CertificadoEmitido(idLote, true, idInforme);
    }

    /// @notice Consulta pública del certificado: el comprador verifica el veredicto sin el informe.
    function certificado(uint256 idLote) external view returns (bool aprobado, bytes32 idInforme) {
        Dictamen storage dictamen = dictamenes[idLote];
        if (!dictamen.existe) revert LoteInexistente(idLote);
        return (dictamen.aprobado, dictamen.idInforme);
    }

    function verDictamen(uint256 idLote) external view returns (uint256 humedad, uint256 hmf, int256 deltaC, bool aprobado) {
        Dictamen storage dictamen = dictamenes[idLote];
        return (dictamen.humedad, dictamen.hmf, dictamen.deltaC, dictamen.aprobado);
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
