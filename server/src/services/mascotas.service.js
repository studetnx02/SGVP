const pool = require('../config/db');
const ErrorHttp = require('../utils/ErrorHttp');
const { mapearCliente } = require('./clientes.service');
const { edadTextoAFechaNacimiento, fechaNacimientoAEdadTexto } = require('../utils/edadMascota');
const { exigirId, exigirFecha } = require('../utils/validaciones');
const { hoyEnLima, enHoraLima, HOY_LIMA_SQL } = require('../utils/fechas');

const SEXOS = { M: 'M', H: 'H', MACHO: 'M', HEMBRA: 'H' };

// La ficha (M-0001) es solo un código de lectura fácil para el mostrador;
// no existe como columna, se arma a partir del id.
function armarFicha(idMascota) {
  return `M-${String(idMascota).padStart(4, '0')}`;
}

function mapearMascota(fila) {
  return {
    id: fila.id_mascota,
    ficha: armarFicha(fila.id_mascota),
    nombre: fila.nombre,
    especie: fila.especie,
    raza: fila.raza || 'Sin registrar',
    edad: fechaNacimientoAEdadTexto(fila.fecha_nacimiento),
    peso: fila.peso_kg != null ? `${fila.peso_kg} kg` : 'No registrado',
    alergias: fila.alergias || 'Ninguna registrada',
    // Valores sin formato, para el formulario de edición.
    sexo: fila.sexo ? fila.sexo.trim() : null,
    pesoKg: fila.peso_kg != null ? Number(fila.peso_kg) : null,
    fechaNacimiento: fila.fecha_nacimiento || null,
    razaRegistrada: fila.raza || null,
    alergiasRegistradas: fila.alergias || null,
    clienteId: fila.id_cliente,
    dueno: fila.cliente_nombres
      ? mapearCliente({
          id_cliente: fila.id_cliente,
          nombres: fila.cliente_nombres,
          apellidos: fila.cliente_apellidos,
          celular: fila.cliente_celular,
          correo: fila.cliente_correo,
          direccion: fila.cliente_direccion,
        })
      : null,
  };
}

const SELECT_CON_DUENO = `
  SELECT m.*,
         c.nombres AS cliente_nombres,
         c.apellidos AS cliente_apellidos,
         c.celular AS cliente_celular,
         c.correo AS cliente_correo,
         c.direccion AS cliente_direccion
  FROM mascota m
  JOIN cliente c ON c.id_cliente = m.id_cliente
`;

async function listar(buscar) {
  const condicion = buscar
    ? `WHERE m.nombre ILIKE $1 OR (c.nombres || ' ' || c.apellidos) ILIKE $1`
    : '';
  const parametros = buscar ? [`%${buscar}%`] : [];
  // Sin búsqueda la lista se corta en 50 filas: para encontrar una mascota se usa ?buscar.
  const { rows } = await pool.query(`${SELECT_CON_DUENO} ${condicion} ORDER BY m.nombre LIMIT 50`, parametros);
  return rows.map(mapearMascota);
}

async function obtenerPorId(id) {
  const { rows } = await pool.query(`${SELECT_CON_DUENO} WHERE m.id_mascota = $1`, [id]);
  return rows[0] ? mapearMascota(rows[0]) : null;
}

const textoOpcional = (valor) => String(valor ?? '').trim() || null;

// Fecha de nacimiento a partir de la fecha exacta o de una edad escrita
// ("3 años", "6 meses"), igual que en la reserva web. undefined = no se envió.
function leerFechaNacimiento({ fechaNacimiento, edad }) {
  if (textoOpcional(fechaNacimiento)) {
    const fecha = exigirFecha(fechaNacimiento, 'fecha de nacimiento');
    if (fecha > hoyEnLima()) throw new ErrorHttp(400, 'La fecha de nacimiento no puede ser futura.');
    return fecha;
  }
  if (textoOpcional(edad)) {
    const fecha = edadTextoAFechaNacimiento(edad);
    if (!fecha) throw new ErrorHttp(400, 'Escribe la edad como "3 años" o "6 meses".');
    return fecha;
  }
  return fechaNacimiento === undefined && edad === undefined ? undefined : null;
}

// Valida los datos del formulario de mascotas (crear y editar).
function leerDatosMascota({ nombre, especie, raza, sexo, pesoKg, alergias, ...edad }) {
  if (!textoOpcional(nombre)) throw new ErrorHttp(400, 'El nombre de la mascota es obligatorio.');
  if (!textoOpcional(especie)) throw new ErrorHttp(400, 'La especie es obligatoria.');

  let sexoFinal = null;
  if (textoOpcional(sexo)) {
    sexoFinal = SEXOS[String(sexo).trim().toUpperCase()];
    if (!sexoFinal) throw new ErrorHttp(400, 'El sexo debe ser M (macho) o H (hembra).');
  }

  let peso = null;
  if (textoOpcional(pesoKg)) {
    peso = Number(String(pesoKg).replace(',', '.'));
    if (!Number.isFinite(peso) || peso <= 0 || peso > 150) {
      throw new ErrorHttp(400, 'El peso debe ser un número mayor que 0, en kilos.');
    }
  }

  return {
    nombre: textoOpcional(nombre),
    especie: textoOpcional(especie),
    raza: textoOpcional(raza),
    sexo: sexoFinal,
    pesoKg: peso,
    alergias: textoOpcional(alergias),
    fechaNacimiento: leerFechaNacimiento(edad),
  };
}

async function crear(datos) {
  const clienteId = exigirId(datos.clienteId, 'cliente');
  const mascota = leerDatosMascota(datos);
  try {
    const { rows } = await pool.query(
      `INSERT INTO mascota (id_cliente, nombre, especie, raza, sexo, fecha_nacimiento, peso_kg, alergias)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id_mascota`,
      [clienteId, mascota.nombre, mascota.especie, mascota.raza, mascota.sexo, mascota.fechaNacimiento ?? null, mascota.pesoKg, mascota.alergias]
    );
    return obtenerPorId(rows[0].id_mascota);
  } catch (error) {
    if (error.code === '23503') throw new ErrorHttp(404, 'El cliente indicado no existe.');
    throw error;
  }
}

// Completar o corregir la ficha (por ejemplo, una mascota registrada desde la
// reserva web, que solo trae nombre, especie y edad). Si no se envía edad ni
// fecha de nacimiento, se conserva la registrada.
async function actualizar(id, datos) {
  const mascota = leerDatosMascota(datos);
  const cambiaNacimiento = mascota.fechaNacimiento !== undefined;
  const { rows } = await pool.query(
    `UPDATE mascota
     SET nombre = $2, especie = $3, raza = $4, sexo = $5, peso_kg = $6, alergias = $7,
         fecha_nacimiento = CASE WHEN $8 THEN $9::date ELSE fecha_nacimiento END
     WHERE id_mascota = $1
     RETURNING id_mascota`,
    [id, mascota.nombre, mascota.especie, mascota.raza, mascota.sexo, mascota.pesoKg, mascota.alergias, cambiaNacimiento, mascota.fechaNacimiento ?? null]
  );
  if (!rows[0]) throw new ErrorHttp(404, 'La mascota no existe.');
  return obtenerPorId(id);
}

// Reserva pública: si el cliente ya tiene una mascota con ese nombre se reutiliza,
// si no, se crea una nueva a partir del nombre/especie/edad del formulario.
// La reserva web también puede traer raza y sexo (opcionales): se validan igual
// que en la ficha. Si la mascota ya existía, solo se completan los datos que le faltaban.
async function obtenerOCrearPorReserva(conexion, clienteId, { nombre, especie, edad, raza, sexo }) {
  let sexoFinal = null;
  if (textoOpcional(sexo)) {
    sexoFinal = SEXOS[String(sexo).trim().toUpperCase()];
    if (!sexoFinal) throw new ErrorHttp(400, 'El sexo debe ser M (macho) o H (hembra).');
  }
  const razaFinal = textoOpcional(raza);

  const existente = await conexion.query(
    'SELECT id_mascota FROM mascota WHERE id_cliente = $1 AND nombre ILIKE $2',
    [clienteId, nombre]
  );
  if (existente.rows[0]) {
    await conexion.query(
      'UPDATE mascota SET raza = COALESCE(raza, $2), sexo = COALESCE(sexo, $3) WHERE id_mascota = $1',
      [existente.rows[0].id_mascota, razaFinal, sexoFinal]
    );
    return existente.rows[0].id_mascota;
  }

  const fechaNacimiento = edadTextoAFechaNacimiento(edad);
  const creada = await conexion.query(
    `INSERT INTO mascota (id_cliente, nombre, especie, raza, sexo, fecha_nacimiento)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id_mascota`,
    [clienteId, nombre, especie, razaFinal, sexoFinal, fechaNacimiento]
  );
  return creada.rows[0].id_mascota;
}

// Estado del recordatorio de una vacuna para la ficha: lo que dice la tabla
// recordatorio o, si todavía no hay fila, cuándo entra en la ventana de envío.
function textoRecordatorio(estado, fechaEnvio, proximaDosis, dias) {
  if (estado === 'ENVIADO') return fechaEnvio ? `Enviado el ${fechaEnvio.split('-').reverse().join('/')}` : 'Enviado';
  if (estado === 'FALLIDO') return 'Falló el envío (reintentar)';
  if (estado === 'PROGRAMADO') return 'Programado, pendiente de envío';
  if (!proximaDosis) return 'Sin próxima dosis';
  if (dias < 0) return 'Dosis vencida';
  if (dias <= 7) return 'Pendiente de envío';
  const desde = new Date(`${proximaDosis}T12:00:00Z`);
  desde.setUTCDate(desde.getUTCDate() - 7);
  return `Se enviará desde el ${desde.toISOString().slice(0, 10).split('-').reverse().join('/')}`;
}

// Historial clínico completo de una mascota: atenciones (con su veterinario) y vacunas.
async function obtenerHistorial(idMascota) {
  const atenciones = await pool.query(
    `SELECT a.id_atencion, a.fecha, a.diagnostico, a.tratamiento, a.indicaciones, a.proximo_control,
            u.nombres AS veterinario,
            s.nombre AS motivo,
            COALESCE(
              (SELECT SUM(d.cantidad * d.precio_unitario) FROM detalle_atencion d WHERE d.id_atencion = a.id_atencion),
              0
            ) AS total
     FROM atencion a
     JOIN cita ci ON ci.id_cita = a.id_cita
     JOIN servicio s ON s.id_servicio = ci.id_servicio
     JOIN usuario u ON u.id_usuario = a.id_veterinario
     WHERE ci.id_mascota = $1
     ORDER BY a.fecha DESC, a.id_atencion DESC`,
    [idMascota]
  );

  // Cada vacuna con su último recordatorio (tabla recordatorio) y cuántos días
  // faltan para la próxima dosis, calculado en hora de Lima.
  const vacunas = await pool.query(
    `SELECT v.id_vacuna, v.nombre AS vacuna, v.fecha_aplicacion, v.proxima_dosis,
            v.proxima_dosis - ${HOY_LIMA_SQL} AS dias_para_dosis,
            r.estado AS recordatorio_estado,
            to_char(${enHoraLima('r.fecha_envio')}, 'YYYY-MM-DD') AS recordatorio_fecha
     FROM vacuna v
     LEFT JOIN LATERAL (
       SELECT estado, fecha_envio FROM recordatorio
       WHERE id_vacuna = v.id_vacuna
       ORDER BY id_recordatorio DESC
       LIMIT 1
     ) r ON true
     WHERE v.id_mascota = $1
     ORDER BY v.fecha_aplicacion DESC`,
    [idMascota]
  );

  return {
    atenciones: atenciones.rows.map((a) => ({
      id: a.id_atencion,
      fecha: a.fecha,
      motivo: a.motivo,
      diagnostico: a.diagnostico,
      tratamiento: a.tratamiento,
      indicaciones: a.indicaciones,
      proximoControl: a.proximo_control,
      veterinario: a.veterinario,
      total: Number(a.total),
    })),
    vacunas: vacunas.rows.map((v) => {
      const dias = v.dias_para_dosis === null ? null : Number(v.dias_para_dosis);
      return {
        id: v.id_vacuna,
        vacuna: v.vacuna,
        ultimaDosis: v.fecha_aplicacion,
        proximaDosis: v.proxima_dosis,
        diasParaDosis: dias,
        // Próxima dosis dentro de los próximos 7 días (la ventana de los recordatorios).
        proximaAVencer: dias !== null && dias >= 0 && dias <= 7,
        recordatorio: textoRecordatorio(v.recordatorio_estado, v.recordatorio_fecha, v.proxima_dosis, dias),
      };
    }),
  };
}

module.exports = { listar, obtenerPorId, crear, actualizar, obtenerOCrearPorReserva, obtenerHistorial, mapearMascota };
