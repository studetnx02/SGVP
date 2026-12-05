const { Router } = require('express');
const { validarIdParam } = require('../utils/validaciones');
const serviciosController = require('../controllers/servicios.controller');
const { verificarSesion, permitirRoles, sesionOpcional } = require('../middlewares/auth');

const router = Router();

// Un :id que no es número responde 400 antes de llegar a la base de datos.
router.param('id', validarIdParam);

router.get('/', sesionOpcional, serviciosController.listar);
router.post('/', verificarSesion, permitirRoles('ADMINISTRADOR'), serviciosController.crear);
router.put('/:id', verificarSesion, permitirRoles('ADMINISTRADOR'), serviciosController.actualizar);
router.delete('/:id', verificarSesion, permitirRoles('ADMINISTRADOR'), serviciosController.eliminar);

module.exports = router;
