const { Router } = require('express');
const pagosController = require('../controllers/pagos.controller');
const { verificarSesion, permitirRoles } = require('../middlewares/auth');

const router = Router();

// Solo recepción y administración ven el dinero. El cobro vive en /api/citas/:id/cobro.
router.get('/', verificarSesion, permitirRoles('RECEPCIONISTA', 'ADMINISTRADOR'), pagosController.listar);
router.get('/pendientes', verificarSesion, permitirRoles('RECEPCIONISTA', 'ADMINISTRADOR'), pagosController.pendientes);

module.exports = router;
