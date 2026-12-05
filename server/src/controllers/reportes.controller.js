const reportesService = require('../services/reportes.service');
const ErrorHttp = require('../utils/ErrorHttp');
const { exigirFecha } = require('../utils/validaciones');

// Sin fechas: todo el historial. Con fechas: las dos son obligatorias y válidas.
async function resumen(req, res) {
  const { desde, hasta } = req.query;
  if (!desde && !hasta) return res.json(await reportesService.resumen({}));
  if (!desde || !hasta) throw new ErrorHttp(400, 'Indica las dos fechas del periodo (desde y hasta).');
  const periodo = { desde: exigirFecha(desde, 'fecha de inicio'), hasta: exigirFecha(hasta, 'fecha de fin') };
  if (periodo.desde > periodo.hasta) throw new ErrorHttp(400, 'La fecha de inicio no puede ser posterior a la fecha de fin.');
  res.json(await reportesService.resumen(periodo));
}

module.exports = { resumen };
