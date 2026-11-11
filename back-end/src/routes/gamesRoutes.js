const router = require('express').Router();

const controller = require('../controllers/gamesController');
const { authenticate, requireAdmin } = require('../middleware/auth');

router.get('/', controller.getAll);
router.get('/:id', controller.getGameById);

router.post('/', authenticate, requireAdmin, controller.create);
router.put('/:id', authenticate, requireAdmin, controller.update);
router.delete('/:id', authenticate, requireAdmin, controller.remove);

module.exports = router;
