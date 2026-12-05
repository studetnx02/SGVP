const usuariosService = require('../services/usuarios.service');

async function listarPersonalDeAtencion(req, res) {
  const personal = await usuariosService.listarPersonalDeAtencion();
  res.json(personal);
}

module.exports = { listarPersonalDeAtencion };
