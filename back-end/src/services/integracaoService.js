const crypto = require('crypto');
const db = require('../db/db.js');
const scoreService = require('./scoreService');
const { httpError } = require('../middleware/http');

const PREFIXO = 'LUD1C@';
const MENSAGEM_INDISPONIVEL = 'Não foi possível se conectar ao jogo. Tente mais tarde.';
const FUSO = 'America/Sao_Paulo';
const TIMEOUT_STATUS_MS = 3000;
const URL_RETORNO = process.env.LUDICA_URL_RETORNO || 'http://localhost:3000/integracao/resultados';

// "Palavras Cruzadas" -> "PALAVRASCRUZADAS"
function nomeDoJogo(titulo) {
    return titulo
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '');
}

// Data de hoje no formato DDMMYYYY, no horário de Brasília
function dataDeHoje() {
    return new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO })
        .format(new Date())
        .replaceAll('/', '');
}

// LUD1C@-NOMEJOGO-JOGAR-GAMERTAG-DDMMYYYY
function montarSeed(jogo, acao, gamertag, data) {
    return `${PREFIXO}-${jogo}-${acao}-${gamertag}-${data}`;
}

function gerarHash(seed) {
    return crypto.createHash('sha256').update(seed).digest('hex');
}

function hashesIguais(recebido, esperado) {
    const a = Buffer.from(String(recebido).toLowerCase());
    const b = Buffer.from(esperado);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function buscarJogoPorId(idJogo) {
    const result = await db.query(
        'SELECT id_jogo, titulo, url_recurso, url_status FROM jogo WHERE id_jogo = $1',
        [idJogo]
    );

    if (!result.rows[0]) {
        throw httpError(404, 'Jogo não encontrado');
    }

    return result.rows[0];
}

async function buscarJogoPorNome(nome) {
    const result = await db.query('SELECT id_jogo, titulo FROM jogo');
    const jogo = result.rows.find((j) => nomeDoJogo(j.titulo) === nome);

    if (!jogo) {
        throw httpError(404, 'Jogo não encontrado');
    }

    return jogo;
}

async function buscarUsuarioPorGamertag(gamertag) {
    const result = await db.query(
        `SELECT id_usuario, nome_usuario, tipo_usuario, perfil_usuario
         FROM usuario WHERE LOWER(nome_usuario) = LOWER($1)`,
        [gamertag]
    );

    if (!result.rows[0]) {
        throw httpError(404, 'Usuário não encontrado');
    }

    return result.rows[0];
}

function tipoDoUsuario(usuario) {
    return usuario.tipo_usuario === 'Administrador' ? 'administrador' : usuario.perfil_usuario.toLowerCase();
}

exports.verificarDisponibilidade = async (jogo) => {
    const url = jogo.url_status || jogo.url_recurso;

    if (!url) {
        return false;
    }

    try {
        const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_STATUS_MS) });
        return response.ok;
    } catch {
        return false;
    }
};

exports.status = async (idJogo) => {
    const jogo = await buscarJogoPorId(idJogo);
    const disponivel = await exports.verificarDisponibilidade(jogo);

    return {
        jogo: nomeDoJogo(jogo.titulo),
        disponivel,
        ...(disponivel ? {} : { mensagem: MENSAGEM_INDISPONIVEL }),
    };
};

// Ida: dados que a Lúdica envia por POST para o jogo
exports.prepararPartida = async (idUsuario, idJogo) => {
    const jogo = await buscarJogoPorId(idJogo);

    const result = await db.query(
        `SELECT nome_usuario, email, tipo_usuario, perfil_usuario
         FROM usuario WHERE id_usuario = $1`,
        [idUsuario]
    );
    const usuario = result.rows[0];

    if (!usuario) {
        throw httpError(404, 'Usuário não encontrado');
    }

    const tipo = tipoDoUsuario(usuario);

    if (tipo === 'professor') {
        throw httpError(403, 'Professor não participa de partidas');
    }

    if (!(await exports.verificarDisponibilidade(jogo))) {
        throw httpError(503, MENSAGEM_INDISPONIVEL);
    }

    const nome = nomeDoJogo(jogo.titulo);
    const data = dataDeHoje();

    return {
        url_jogo: jogo.url_recurso,
        metodo: 'POST',
        campos: {
            tipo_usuario: tipo,
            email: usuario.email,
            gamertag: usuario.nome_usuario,
            hash: gerarHash(montarSeed(nome, 'JOGAR', usuario.nome_usuario, data)),
            jogo: nome,
            data,
            url_retorno: URL_RETORNO,
        },
    };
};

// Volta: o jogo envia o resultado da partida para a Lúdica
exports.registrarResultado = async (dados) => {
    const { jogo: nome, gamertag, data, hash } = dados;
    const pontos = Number(dados.pontos);
    const tempo = Number(dados.tempo_segundos);

    if (!nome || !gamertag || !data || !hash || dados.pontos === undefined || dados.tempo_segundos === undefined) {
        throw httpError(400, 'Campos obrigatórios: jogo, gamertag, data, pontos, tempo_segundos e hash');
    }

    if (!Number.isInteger(pontos) || pontos < 0 || !Number.isInteger(tempo) || tempo < 0) {
        throw httpError(400, 'pontos e tempo_segundos devem ser inteiros maiores ou iguais a zero');
    }

    if (!hashesIguais(hash, gerarHash(montarSeed(nome, 'JOGOU', gamertag, data)))) {
        throw httpError(401, 'Hash inválido');
    }

    if (data !== dataDeHoje()) {
        throw httpError(401, 'Hash expirado');
    }

    const jogo = await buscarJogoPorNome(nome);
    const usuario = await buscarUsuarioPorGamertag(gamertag);

    if (tipoDoUsuario(usuario) === 'professor') {
        throw httpError(403, 'Professor não participa de partidas');
    }

    const partida = await db.query(
        `INSERT INTO historico_partida (id_usuario, id_jogo, pontos_obtidos, tempo_segundos)
         VALUES ($1, $2, $3, $4)
         RETURNING id_historico, pontos_obtidos, tempo_segundos, data_partida`,
        [usuario.id_usuario, jogo.id_jogo, pontos, tempo]
    );

    await scoreService.addScore(usuario.id_usuario, jogo.id_jogo, pontos);

    return {
        mensagem: 'Resultado registrado',
        jogo: nome,
        gamertag: usuario.nome_usuario,
        partida: partida.rows[0],
    };
};

exports.nomeDoJogo = nomeDoJogo;
exports.MENSAGEM_INDISPONIVEL = MENSAGEM_INDISPONIVEL;
