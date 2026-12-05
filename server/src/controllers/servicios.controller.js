const serviciosService = require('../services/servicios.service');
const { exigirId } = require('../utils/validaciones');

async function listar(req, res) {
  // Por defecto solo los servicios activos (reserva web, agenda, cobro). Los
  // inactivos solo los pide la pantalla de servicios del administrador (?todos=1),
  // así un administrador con sesión abierta no los ve en la reserva.
  const verTodos = req.usuario?.rol === 'ADMINISTRADOR' && req.query.todos === '1';
  const servicios = await serviciosService.listar({ soloActivos: !verTodos });
  res.json(servicios);
}

async function crear(req, res) {
  const servicio = await serviciosService.crear(req.body);
  res.status(201).json(servicio);
}

async function actualizar(req, res) {
  const servicio = await serviciosService.actualizar(exigirId(req.params.id, 'servicio'), req.body);
  res.json(servicio);
}

async function eliminar(req, res) {
  const servicio = await serviciosService.desactivar(exigirId(req.params.id, 'servicio'));
  res.json(servicio);
}

module.exports = { listar, crear, actualizar, eliminar };
