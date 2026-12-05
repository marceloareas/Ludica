// Jogo de exemplo para testar a integração com a Lúdica (sem dependências externas).
const http = require('http');
const crypto = require('crypto');

const PORTA = Number(process.env.PORTA) || 4000;
const NOME_JOGO = 'PALAVRASCRUZADAS';
const LUDICA_URL_RETORNO = process.env.LUDICA_URL_RETORNO || 'http://localhost:3000/integracao/resultados';
const LUDICA_FRONT = process.env.LUDICA_FRONT || 'http://localhost:5173/home';

function dataDeHoje() {
    return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' })
        .format(new Date())
        .replaceAll('/', '');
}

// SHA-256 da seed LUD1C@-NOMEJOGO-ACAO-GAMERTAG-DDMMYYYY
function gerarHash(acao, gamertag, data) {
    const seed = `LUD1C@-${NOME_JOGO}-${acao}-${gamertag}-${data}`;
    return crypto.createHash('sha256').update(seed).digest('hex');
}

function lerCorpo(req) {
    return new Promise((resolve) => {
        let corpo = '';
        req.on('data', (parte) => { corpo += parte; });
        req.on('end', () => {
            if ((req.headers['content-type'] || '').includes('application/json')) {
                try { return resolve(JSON.parse(corpo || '{}')); } catch { return resolve({}); }
            }
            resolve(Object.fromEntries(new URLSearchParams(corpo)));
        });
    });
}

function escapar(texto) {
    return String(texto ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function responder(res, status, conteudo, html) {
    if (html) {
        res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Palavras Cruzadas</title>
<style>body{font-family:system-ui,sans-serif;background:#f8f4f1;color:#13213c;max-width:560px;margin:60px auto;padding:0 16px}
input,button{font:inherit;padding:8px 12px;margin:4px 0;border-radius:8px;border:1px solid #ccc}button{background:#13213c;color:#fff;border:0;cursor:pointer}</style>
</head><body>${conteudo}</body></html>`);
    }
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(conteudo));
}

function validarIda(dados) {
    const { tipo_usuario, email, gamertag, hash } = dados;
    const data = dataDeHoje();

    if (!tipo_usuario || !email || !gamertag || !hash) {
        return 'Dados de entrada incompletos';
    }
    if (hash !== gerarHash('JOGAR', gamertag, data)) {
        return 'Hash inválido';
    }
    return null;
}

async function enviarResultado(gamertag, pontos, tempo) {
    const data = dataDeHoje();
    const corpo = {
        jogo: NOME_JOGO,
        gamertag,
        data,
        pontos: Number(pontos),
        tempo_segundos: Number(tempo),
        hash: gerarHash('JOGOU', gamertag, data),
    };

    const response = await fetch(LUDICA_URL_RETORNO, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(corpo),
    });

    return { status: response.status, resposta: await response.json() };
}

const servidor = http.createServer(async (req, res) => {
    const viaFormulario = (req.headers['content-type'] || '').includes('application/x-www-form-urlencoded');

    if (req.method === 'GET' && req.url === '/status') {
        return responder(res, 200, { jogo: NOME_JOGO, status: 'online' });
    }

    if (req.method === 'POST' && req.url === '/jogar') {
        const dados = await lerCorpo(req);
        const erro = validarIda(dados);

        if (erro) {
            return responder(res, 401, viaFormulario ? `<h1>${escapar(erro)}</h1>` : { error: erro }, viaFormulario);
        }

        if (!viaFormulario) {
            return responder(res, 200, {
                mensagem: 'Hash válido. Partida liberada.',
                gamertag: dados.gamertag,
                tipo_usuario: dados.tipo_usuario,
            });
        }

        return responder(res, 200, `
<h1>Palavras Cruzadas</h1>
<p>Olá, <b>@${escapar(dados.gamertag)}</b> (${escapar(dados.tipo_usuario)}). Hash válido, partida liberada.</p>
<p>Simule o fim da partida:</p>
<form method="post" action="/finalizar">
  <input type="hidden" name="gamertag" value="${escapar(dados.gamertag)}">
  <label>Pontos <input type="number" name="pontos" value="750" min="0"></label><br>
  <label>Tempo (segundos) <input type="number" name="tempo_segundos" value="180" min="0"></label><br>
  <button type="submit">Finalizar e enviar resultado</button>
</form>`, true);
    }

    if (req.method === 'POST' && req.url === '/finalizar') {
        const dados = await lerCorpo(req);

        try {
            const { status, resposta } = await enviarResultado(dados.gamertag, dados.pontos, dados.tempo_segundos);
            const ok = status === 201;

            return responder(res, 200, `
<h1>${ok ? 'Resultado enviado!' : 'A Lúdica recusou o resultado'}</h1>
<pre>${escapar(JSON.stringify(resposta, null, 2))}</pre>
<p><a href="${escapar(LUDICA_FRONT)}">Voltar para a Lúdica</a></p>`, true);
        } catch {
            return responder(res, 200, '<h1>Não foi possível se conectar à Lúdica.</h1>', true);
        }
    }

    responder(res, 404, { error: 'Rota não encontrada' });
});

servidor.listen(PORTA, () => {
    console.log(`Jogo de exemplo (${NOME_JOGO}) rodando na porta ${PORTA}`);
});
