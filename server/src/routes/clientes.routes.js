const { Router } = require('express');
const { validarIdParam } = require('../utils/validaciones');
const clientesController = require('../controllers/clientes.controller');
const { verificarSesion, permitirRoles } = require('../middlewares/auth');

const router = Router();

// Un :id que no es número responde 400 antes de llegar a la base de datos.
router.param('id', validarIdParam);
const recepcion = permitirRoles('RECEPCIONISTA', 'ADMINISTRADOR');

router.get('/', verificarSesion, clientesController.listar);
router.post('/', verificarSesion, recepcion, clientesController.crear);
router.put('/:id', verificarSesion, recepcion, clientesController.actualizar);

module.exports = router;
