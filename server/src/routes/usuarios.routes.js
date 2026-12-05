const { Router } = require('express');
const usuariosController = require('../controllers/usuarios.controller');
const { verificarSesion } = require('../middlewares/auth');

const router = Router();

// Personal que puede atender citas (veterinarios y groomers), para los selects del front.
router.get('/personal', verificarSesion, usuariosController.listarPersonalDeAtencion);

module.exports = router;
