const router = require('express').Router();
const controller = require('../controllers/integracaoController');
const { authenticate } = require('../middleware/auth');

router.get('/jogos/:id/status', controller.status);
router.post('/jogos/:id/jogar', authenticate, controller.jogar);

// Chamado pelo jogo; a autenticação é o token gerado com a seed JOGOU
router.post('/resultados', controller.registrarResultado);

module.exports = router;
