const { Router } = require('express');
const citasController = require('../controllers/citas.controller');

const router = Router();

// Pública: se usa tanto en la reserva web como en el mostrador para ver horas libres.
router.get('/', citasController.disponibilidad);

// Pública: profesionales activos que atienden un servicio (selector "¿Prefieres un profesional?").
router.get('/profesionales', citasController.profesionales);

module.exports = router;
