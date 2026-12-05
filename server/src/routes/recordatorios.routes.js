const { Router } = require('express');
const recordatoriosController = require('../controllers/recordatorios.controller');
const { verificarSesion, permitirRoles } = require('../middlewares/auth');

const router = Router();
const recepcion = permitirRoles('RECEPCIONISTA', 'ADMINISTRADOR');

// Citas confirmadas de mañana y vacunas que vencen en 7 días, sin recordatorio enviado.
router.get('/pendientes', verificarSesion, recepcion, recordatoriosController.listarPendientes);
// Envía esos recordatorios por correo y registra cada envío en la tabla recordatorio.
router.post('/enviar', verificarSesion, recepcion, recordatoriosController.enviar);

module.exports = router;
