const recordatoriosService = require('../services/recordatorios.service');

async function listarPendientes(req, res) {
  const pendientes = await recordatoriosService.listarPendientes();
  res.json(pendientes);
}

async function enviar(req, res) {
  const resultado = await recordatoriosService.enviarRecordatoriosPendientes();
  res.json(resultado);
}

module.exports = { listarPendientes, enviar };
