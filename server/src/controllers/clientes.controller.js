const clientesService = require('../services/clientes.service');
const { exigirId } = require('../utils/validaciones');

async function listar(req, res) {
  const clientes = await clientesService.listar(req.query.buscar);
  res.json(clientes);
}

async function crear(req, res) {
  const cliente = await clientesService.crear(req.body);
  res.status(201).json(cliente);
}

async function actualizar(req, res) {
  const cliente = await clientesService.actualizar(exigirId(req.params.id, 'cliente'), req.body);
  res.json(cliente);
}

module.exports = { listar, crear, actualizar };
