const mascotasService = require('../services/mascotas.service');
const ErrorHttp = require('../utils/ErrorHttp');
const { exigirId } = require('../utils/validaciones');

async function listar(req, res) {
  const mascotas = await mascotasService.listar(req.query.buscar);
  res.json(mascotas);
}

async function obtenerPorId(req, res) {
  const mascota = await mascotasService.obtenerPorId(Number(req.params.id));
  if (!mascota) throw new ErrorHttp(404, 'La mascota no existe.');
  res.json(mascota);
}

async function crear(req, res) {
  const mascota = await mascotasService.crear(req.body);
  res.status(201).json(mascota);
}

async function actualizar(req, res) {
  const mascota = await mascotasService.actualizar(exigirId(req.params.id, 'mascota'), req.body);
  res.json(mascota);
}

async function obtenerHistorial(req, res) {
  const historial = await mascotasService.obtenerHistorial(Number(req.params.id));
  res.json(historial);
}

module.exports = { listar, obtenerPorId, crear, actualizar, obtenerHistorial };
