const { Router } = require('express');
const { validarIdParam } = require('../utils/validaciones');
const citasController = require('../controllers/citas.controller');
const atencionesController = require('../controllers/atenciones.controller');
const pagosController = require('../controllers/pagos.controller');
const { verificarSesion, permitirRoles } = require('../middlewares/auth');

const router = Router();

// Un :id que no es número responde 400 antes de llegar a la base de datos.
router.param('id', validarIdParam);
const recepcion = permitirRoles('RECEPCIONISTA', 'ADMINISTRADOR');

// Pública, para la reserva web (sin sesión).
router.post('/', citasController.reservarPublica);

// Privadas (agenda interna). El veterinario solo ve sus propias citas.
router.get('/', verificarSesion, citasController.listar);
router.get('/resumen', verificarSesion, citasController.resumenDelDia);
router.post('/mostrador', verificarSesion, recepcion, citasController.crearEnMostrador);
router.put('/:id', verificarSesion, recepcion, citasController.actualizar);

// Atención: el veterinario registra lo clínico; recepción cierra (cobro y atendida).
router.get('/:id/atencion', verificarSesion, permitirRoles('VETERINARIO', 'RECEPCIONISTA', 'ADMINISTRADOR'), atencionesController.obtenerDeCita);
router.post('/:id/atencion', verificarSesion, permitirRoles('VETERINARIO'), atencionesController.registrarClinica);
router.post('/:id/cobro', verificarSesion, recepcion, pagosController.cobrar);
router.post('/:id/atendida', verificarSesion, recepcion, pagosController.marcarAtendida);

module.exports = router;
