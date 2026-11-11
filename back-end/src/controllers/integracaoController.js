const service = require('../services/integracaoService');
const { handle, parseId } = require('../middleware/http');

exports.status = handle((req) => service.status(parseId(req.params.id, 'jogo')));

exports.jogar = handle((req) =>
    service.prepararPartida(req.user.id, parseId(req.params.id, 'jogo'))
);

exports.registrarResultado = handle((req) => service.registrarResultado(req.body), 201);
