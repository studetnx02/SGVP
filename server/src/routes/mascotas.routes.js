const { Router } = require('express');
const { validarIdParam } = require('../utils/validaciones');
const mascotasController = require('../controllers/mascotas.controller');
const { verificarSesion, permitirRoles } = require('../middlewares/auth');

const router = Router();

// Un :id que no es número responde 400 antes de llegar a la base de datos.
router.param('id', validarIdParam);

router.get('/', verificarSesion, mascotasController.listar);
router.get('/:id', verificarSesion, mascotasController.obtenerPorId);
router.get('/:id/historial', verificarSesion, mascotasController.obtenerHistorial);
// Recepción registra mascotas; recepción y el veterinario pueden completar la ficha.
router.post('/', verificarSesion, permitirRoles('RECEPCIONISTA', 'ADMINISTRADOR'), mascotasController.crear);
router.put('/:id', verificarSesion, permitirRoles('RECEPCIONISTA', 'ADMINISTRADOR', 'VETERINARIO'), mascotasController.actualizar);

module.exports = router;
