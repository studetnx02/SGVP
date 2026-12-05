const atencionesService = require('../services/atenciones.service');
const { exigirPeriodo } = require('../utils/validaciones');

// GET /api/atenciones?desde=&hasta= (máximo un año).
async function listar(req, res) {
  const atenciones = await atencionesService.listar(exigirPeriodo(req.query.desde, req.query.hasta));
  res.json(atenciones);
}

// Registro clínico de una cita y datos para el cierre (GET /api/citas/:id/atencion).
async function obtenerDeCita(req, res) {
  const datos = await atencionesService.obtenerDeCita(Number(req.params.id), req.usuario);
  res.json(datos);
}

// El veterinario registra lo clínico de su cita (POST /api/citas/:id/atencion).
async function registrarClinica(req, res) {
  const atencion = await atencionesService.registrarClinica(Number(req.params.id), req.usuario, req.body);
  res.status(201).json(atencion);
}

module.exports = { listar, obtenerDeCita, registrarClinica };
