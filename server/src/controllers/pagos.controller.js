const pagosService = require('../services/pagos.service');
const ErrorHttp = require('../utils/ErrorHttp');
const { exigirFecha, exigirPeriodo } = require('../utils/validaciones');

// GET /api/pagos?desde=&hasta= (máximo un año).
async function listar(req, res) {
  const pagos = await pagosService.listar(exigirPeriodo(req.query.desde, req.query.hasta));
  res.json(pagos);
}

async function pendientes(req, res) {
  const { hasta } = req.query;
  if (!hasta) throw new ErrorHttp(400, 'Indica hasta qué fecha consultar.');
  const lista = await pagosService.listarPendientes(exigirFecha(hasta));
  res.json(lista);
}

// Recepción cobra la cita (POST /api/citas/:id/cobro).
async function cobrar(req, res) {
  const resultado = await pagosService.cobrarCita(Number(req.params.id), req.body);
  res.status(201).json(resultado);
}

// Recepción marca atendido un baño cobrado por adelantado (POST /api/citas/:id/atendida).
async function marcarAtendida(req, res) {
  const resultado = await pagosService.marcarAtendida(Number(req.params.id), req.body);
  res.json(resultado);
}

module.exports = { listar, pendientes, cobrar, marcarAtendida };
