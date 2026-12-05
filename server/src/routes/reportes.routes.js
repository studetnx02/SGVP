const { Router } = require('express');
const reportesController = require('../controllers/reportes.controller');
const { verificarSesion, permitirRoles } = require('../middlewares/auth');

const router = Router();

router.get('/resumen', verificarSesion, permitirRoles('ADMINISTRADOR'), reportesController.resumen);

module.exports = router;
