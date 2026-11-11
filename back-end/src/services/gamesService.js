const db = require('../db/db.js');
const { httpError } = require('../middleware/http');
const { nomeDoJogo } = require('./integracaoService');

const CAMPOS_TEXTO = ['titulo', 'descricao', 'faixa_etaria', 'url_recurso', 'url_status', 'url_imagem'];
const CAMPOS_NUMERO = ['tempo_estimado', 'quantidade_jogadores'];

// Mantém só os campos editáveis que vieram no corpo
function lerCampos(data, obrigatorios) {
    const campos = {};

    for (const nome of CAMPOS_TEXTO) {
        if (data[nome] !== undefined) {
            campos[nome] = data[nome] === null ? null : String(data[nome]).trim() || null;
        }
    }

    for (const nome of CAMPOS_NUMERO) {
        if (data[nome] === undefined || data[nome] === null || data[nome] === '') {
            continue;
        }

        const valor = Number(data[nome]);

        if (!Number.isInteger(valor) || valor <= 0) {
            throw httpError(400, `${nome} deve ser um número inteiro maior que zero`);
        }

        campos[nome] = valor;
    }

    for (const nome of obrigatorios) {
        if (!campos[nome]) {
            throw httpError(400, `Campo obrigatório: ${nome}`);
        }
    }

    return campos;
}

// O nome do jogo identifica o jogo na integração, então não pode repetir
async function garantirNomeUnico(titulo, idIgnorado = 0) {
    const result = await db.query('SELECT id_jogo, titulo FROM jogo WHERE id_jogo <> $1', [idIgnorado]);

    if (result.rows.some((j) => nomeDoJogo(j.titulo) === nomeDoJogo(titulo))) {
        throw httpError(409, 'Já existe um jogo com esse nome');
    }
}

exports.createGame = async (data, idAdmin) => {
    const campos = lerCampos(data, ['titulo', 'url_recurso']);
    await garantirNomeUnico(campos.titulo);

    const nomes = Object.keys(campos);
    const valores = Object.values(campos);

    const result = await db.query(
        `INSERT INTO jogo (${nomes.join(', ')}, id_admin_criador, data_criacao)
         VALUES (${nomes.map((_, i) => `$${i + 1}`).join(', ')}, $${nomes.length + 1}, NOW())
         RETURNING id_jogo`,
        [...valores, idAdmin]
    );

    const id = result.rows[0].id_jogo;

    await db.query(
        `UPDATE jogo SET codigo_jogo = 'G' || LPAD($1::text, 3, '0') WHERE id_jogo = $1`,
        [id]
    );

    return exports.getGameById(id);
};

exports.updateGame = async (id, data) => {
    const campos = lerCampos(data, []);
    const nomes = Object.keys(campos);

    if (nomes.length === 0) {
        throw httpError(400, 'Nenhum campo para atualizar');
    }

    if ('titulo' in campos && !campos.titulo) {
        throw httpError(400, 'Campo obrigatório: titulo');
    }

    if ('url_recurso' in campos && !campos.url_recurso) {
        throw httpError(400, 'Campo obrigatório: url_recurso');
    }

    if (campos.titulo) {
        await garantirNomeUnico(campos.titulo, id);
    }

    const result = await db.query(
        `UPDATE jogo SET ${nomes.map((nome, i) => `${nome} = $${i + 1}`).join(', ')}
         WHERE id_jogo = $${nomes.length + 1}`,
        [...Object.values(campos), id]
    );

    if (result.rowCount === 0) {
        throw httpError(404, 'Jogo não encontrado');
    }

    return exports.getGameById(id);
};

exports.getGameById = async (id) => {
    const result = await db.query(
        `SELECT
           j.id_jogo,
           j.codigo_jogo,
           j.titulo,
           j.descricao,
           j.tempo_estimado,
           j.faixa_etaria,
           j.quantidade_jogadores,
           j.url_recurso,
           j.url_status,
           j.url_imagem,
           j.id_admin_criador,
           u.nome_usuario AS autor,
           j.data_criacao
         FROM jogo j
         LEFT JOIN usuario u ON u.id_usuario = j.id_admin_criador
         WHERE j.id_jogo = $1`,
        [id]
    );

    return result.rows[0];
};

// Remove o jogo junto com as partidas e pontuações dele
exports.deleteGame = async (id) => {
    const client = await db.connect();

    try {
        await client.query('BEGIN');
        await client.query('DELETE FROM historico_partida WHERE id_jogo = $1', [id]);
        await client.query('DELETE FROM pontuacao WHERE id_jogo = $1', [id]);
        const result = await client.query('DELETE FROM jogo WHERE id_jogo = $1', [id]);

        if (result.rowCount === 0) {
            throw httpError(404, 'Jogo não encontrado');
        }

        await client.query('COMMIT');
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
};
