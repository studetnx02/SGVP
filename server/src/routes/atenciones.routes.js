const { Router } = require('express');
const atencionesController = require('../controllers/atenciones.controller');
const { verificarSesion } = require('../middlewares/auth');

const router = Router();

// Historial general. El registro de una atención vive en /api/citas/:id/atencion.
router.get('/', verificarSesion, atencionesController.listar);

module.exports = router;
