const citasService = require('../services/citas.service');
const ErrorHttp = require('../utils/ErrorHttp');
const { exigirFecha, exigirId, exigirPeriodo } = require('../utils/validaciones');

const ESTADOS = ['PENDIENTE', 'CONFIRMADA', 'EN_ATENCION', 'ATENDIDA', 'CANCELADA'];
// La lista de citas se pide por día o por un periodo acotado (nunca la tabla completa).
const MAXIMO_DIAS_LISTA = 92;

const idOpcional = (valor, nombre) => (valor === undefined || valor === '' ? null : exigirId(valor, nombre));

async function disponibilidad(req, res) {
  const { fecha, servicio, profesional } = req.query;
  if (!fecha) throw new ErrorHttp(400, 'Indica la fecha a consultar.');
  const horarios = await citasService.disponibilidad(
    exigirFecha(fecha),
    idOpcional(servicio, 'servicio'),
    idOpcional(profesional, 'profesional')
  );
  res.json(horarios);
}

async function profesionales(req, res) {
  const lista = await citasService.listarProfesionales(idOpcional(req.query.servicio, 'servicio'));
  res.json(lista);
}

async function reservarPublica(req, res) {
  const cita = await citasService.crearReservaPublica(req.body);
  res.status(201).json(cita);
}

// GET /api/citas?fecha=AAAA-MM-DD  o  ?desde=…&hasta=… (máximo 92 días), con ?estado= y ?veterinario= opcionales.
async function listar(req, res) {
  const { fecha, desde, hasta, estado, veterinario } = req.query;
  const filtros = {};
  if (fecha) {
    filtros.fecha = exigirFecha(fecha);
  } else if (desde || hasta) {
    Object.assign(filtros, exigirPeriodo(desde, hasta, { maximoDias: MAXIMO_DIAS_LISTA }));
  } else {
    throw new ErrorHttp(400, 'Indica la fecha (?fecha=) o el periodo (?desde=&hasta=) de las citas.');
  }
  if (estado) {
    if (!ESTADOS.includes(estado)) throw new ErrorHttp(400, 'El estado de la cita no es válido.');
    filtros.estado = estado;
  }
  filtros.veterinarioId = veterinarioDeLaConsulta(req, veterinario);
  res.json(await citasService.listar(filtros));
}

// El veterinario solo consulta su propia agenda, mande el filtro que mande.
function veterinarioDeLaConsulta(req, veterinario) {
  if (req.usuario.rol === 'VETERINARIO') return req.usuario.id;
  return idOpcional(veterinario, 'profesional') ?? undefined;
}

async function crearEnMostrador(req, res) {
  const { mascotaId, servicioId, veterinarioId, fecha, hora, estado } = req.body;
  if (!mascotaId || !servicioId || !fecha || !hora) {
    throw new ErrorHttp(400, 'Elige la mascota, el servicio y la hora.');
  }
  const cita = await citasService.crearCitaMostrador({
    mascotaId: exigirId(mascotaId, 'mascota'),
    servicioId: exigirId(servicioId, 'servicio'),
    veterinarioId: idOpcional(veterinarioId, 'profesional'),
    fecha,
    hora,
    estado,
  });
  res.status(201).json(cita);
}

async function actualizar(req, res) {
  const cita = await citasService.actualizar(Number(req.params.id), req.body);
  res.json(cita);
}

async function resumenDelDia(req, res) {
  const { fecha } = req.query;
  if (!fecha) throw new ErrorHttp(400, 'Indica la fecha a consultar.');
  const resumen = await citasService.obtenerResumenDia(exigirFecha(fecha), veterinarioDeLaConsulta(req, req.query.veterinario) || null);
  res.json(resumen);
}

module.exports = { disponibilidad, profesionales, reservarPublica, listar, crearEnMostrador, actualizar, resumenDelDia };
