// Datos de demostración para la sustentación:
//   npm run sembrar-demo              -> siembra (si ya hay datos demo, no hace nada)
//   npm run sembrar-demo -- --reiniciar -> borra los datos demo y los vuelve a sembrar
//
// Siembra 10 clientes con 13 mascotas y citas repartidas alrededor de HOY (hora
// de Lima, sin domingos): pasadas atendidas y cobradas, de hoy (pendientes, en
// atención y atendida) y futuras, con los 5 servicios y los 3 profesionales.
// Incluye una vacuna cuya próxima dosis vence en 3 días y citas confirmadas
// para mañana, para que los recordatorios tengan algo que enviar.
//
// No toca el esquema ni los usuarios, servicios o clientes existentes. Los
// clientes demo se reconocen por su correo @example.com (dominio reservado:
// los correos que se les envíen no llegan a nadie real).

require('dotenv').config();
const pool = require('../src/config/db');
const { hoyEnLima } = require('../src/utils/fechas');

const DOMINIO_DEMO = '@example.com';
const reiniciar = process.argv.includes('--reiniciar');

// ------------------------------------------------------------------ fechas

const desplazar = (iso, dias) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
};
const esDomingo = (iso) => new Date(`${iso}T12:00:00Z`).getUTCDay() === 0;
const diaSemana = (iso) => new Date(`${iso}T12:00:00Z`).getUTCDay();

// "Hoy" de la demo: si el script corre un domingo, la agenda de hoy es la del lunes.
const HOY = esDomingo(hoyEnLima()) ? desplazar(hoyEnLima(), 1) : hoyEnLima();
// Días hábiles relativos a HOY (los domingos se saltan hacia atrás o hacia adelante).
function dia(offset) {
  let fecha = desplazar(HOY, offset);
  while (esDomingo(fecha)) fecha = desplazar(fecha, offset < 0 ? -1 : 1);
  return fecha;
}
// Último lunes o miércoles (día de la promo 2x1) de al menos 2 días atrás.
function ultimoDiaDePromo() {
  let fecha = desplazar(HOY, -2);
  while (![1, 3].includes(diaSemana(fecha))) fecha = desplazar(fecha, -1);
  return fecha;
}

// ------------------------------------------------------------------ datos

const CLIENTES = [
  { nombres: 'Lucía', apellidos: 'Fernández Rojas', celular: '951234101', correo: 'lucia.fernandez', direccion: 'Miraflores',
    mascotas: [
      { clave: 'max', nombre: 'Max', especie: 'Perro', raza: 'Golden Retriever', sexo: 'M', peso: 28.5, nacimiento: '2019-04-12', alergias: 'Penicilina' },
      { clave: 'nala', nombre: 'Nala', especie: 'Gato', raza: 'Siamés', sexo: 'H', peso: 3.9, nacimiento: '2021-08-03' },
    ] },
  { nombres: 'Carlos', apellidos: 'Mendoza Paredes', celular: '952345102', correo: 'carlos.mendoza', direccion: 'San Borja',
    mascotas: [{ clave: 'toby', nombre: 'Toby', especie: 'Perro', raza: 'Schnauzer miniatura', sexo: 'M', peso: 7.8, nacimiento: '2022-02-20' }] },
  { nombres: 'Valeria', apellidos: 'Quispe Huamán', celular: '953456103', correo: 'valeria.quispe', direccion: 'Santiago de Surco',
    mascotas: [
      { clave: 'coco', nombre: 'Coco', especie: 'Perro', raza: 'Poodle', sexo: 'H', peso: 5.2, nacimiento: '2020-11-15' },
      { clave: 'lola', nombre: 'Lola', especie: 'Perro', raza: 'Shih Tzu', sexo: 'H', peso: 6.1, nacimiento: '2023-06-01' },
    ] },
  { nombres: 'Jorge', apellidos: 'Salazar Vega', celular: '954567104', correo: 'jorge.salazar', direccion: 'Jesús María',
    mascotas: [{ clave: 'simba', nombre: 'Simba', especie: 'Gato', raza: 'Persa', sexo: 'M', peso: 4.6, nacimiento: '2018-09-09', alergias: 'Pollo' }] },
  { nombres: 'Mariana', apellidos: 'Torres Castillo', celular: '955678105', correo: 'mariana.torres', direccion: 'Pueblo Libre',
    mascotas: [{ clave: 'bruno', nombre: 'Bruno', especie: 'Perro', raza: 'Labrador', sexo: 'M', peso: 9.5, nacimiento: '2025-08-10' }] },
  { nombres: 'Andrés', apellidos: 'Ramos Flores', celular: '956789106', correo: 'andres.ramos', direccion: 'San Miguel',
    mascotas: [{ clave: 'pelusa', nombre: 'Pelusa', especie: 'Conejo', raza: 'Cabeza de león', sexo: 'H', peso: 1.8, nacimiento: '2024-01-20' }] },
  { nombres: 'Rosa', apellidos: 'Huamaní Ccori', celular: '957890107', correo: 'rosa.huamani', direccion: 'Los Olivos',
    mascotas: [{ clave: 'kira', nombre: 'Kira', especie: 'Perro', raza: 'Pastor Alemán', sexo: 'H', peso: 27, nacimiento: '2021-03-30' }] },
  { nombres: 'Diego', apellidos: 'Castro Alvarado', celular: '958901108', correo: 'diego.castro', direccion: 'La Molina',
    mascotas: [
      { clave: 'milo', nombre: 'Milo', especie: 'Gato', raza: 'Mestizo', sexo: 'M', peso: 4.1, nacimiento: '2022-12-12' },
      { clave: 'piolin', nombre: 'Piolín', especie: 'Ave', raza: 'Canario', sexo: 'M', peso: 0.03, nacimiento: '2024-05-05' },
    ] },
  { nombres: 'Sofía', apellidos: 'Paredes León', celular: '959012109', correo: 'sofia.paredes', direccion: 'Lince',
    mascotas: [{ clave: 'thor', nombre: 'Thor', especie: 'Perro', raza: 'Bulldog francés', sexo: 'M', peso: 11.2, nacimiento: '2023-09-14', alergias: 'Ácaros y pollo' }] },
  { nombres: 'Fernando', apellidos: 'Ríos Delgado', celular: '950123110', correo: 'fernando.rios', direccion: 'Barranco',
    mascotas: [{ clave: 'canela', nombre: 'Canela', especie: 'Perro', raza: 'Beagle', sexo: 'H', peso: 10.4, nacimiento: '2020-07-07' }] },
];

const PROMO = ultimoDiaDePromo();

// prof: carla | diego (veterinarios) | pedro (groomer). servicio: nombre en la tabla servicio.
// atencion: registro del profesional. pago: cobro de recepción (metodo + extras).
const CITAS = [
  // ---------------- pasadas: atendidas y cobradas
  { mascota: 'max', servicio: 'Consulta general', prof: 'carla', fecha: dia(-21), hora: '10:00', estado: 'ATENDIDA',
    atencion: { diagnostico: 'Otitis externa leve en oído derecho', tratamiento: 'Otomax 5 gotas cada 12 h por 7 días', indicaciones: 'Evitar que se moje las orejas durante el tratamiento', proximoControl: dia(-7) },
    pago: { metodo: 'YAPE_PLIN', extras: [{ descripcion: 'Otomax 15 ml', cantidad: 1, precio: 28 }] } },
  { mascota: 'bruno', servicio: 'Vacunación', prof: 'diego', fecha: dia(-25), hora: '11:00', estado: 'ATENDIDA',
    atencion: { diagnostico: 'Vacunación preventiva (rutinaria)', indicaciones: 'Reposo de 24 h; puede presentar decaimiento leve' },
    vacuna: { nombre: 'Séxtuple (2.ª dosis)', proximaDosis: desplazar(HOY, 3) },
    pago: { metodo: 'EFECTIVO' } },
  { mascota: 'toby', servicio: 'Desparasitación', prof: 'carla', fecha: dia(-14), hora: '15:00', estado: 'ATENDIDA',
    atencion: { tratamiento: 'Drontal Plus — 1 tableta de 10 kg', proximoControl: desplazar(HOY, 76) },
    pago: { metodo: 'TARJETA' } },
  { mascota: 'simba', servicio: 'Control', prof: 'diego', fecha: dia(-12), hora: '09:30', estado: 'ATENDIDA',
    atencion: { diagnostico: 'Control de dermatitis: evolución favorable', tratamiento: 'Continuar champú medicado dos veces por semana' },
    pago: { metodo: 'EFECTIVO' } },
  { mascota: 'nala', servicio: 'Vacunación', prof: 'carla', fecha: dia(-9), hora: '16:00', estado: 'ATENDIDA',
    atencion: { diagnostico: 'Vacunación preventiva (rutinaria)' },
    vacuna: { nombre: 'Triple felina (refuerzo anual)', proximaDosis: desplazar(dia(-9), 365) },
    pago: { metodo: 'TARJETA' } },
  { mascota: 'kira', servicio: 'Baño y corte', prof: 'pedro', fecha: dia(-7), hora: '15:00', estado: 'ATENDIDA',
    atencion: { indicaciones: 'Nudos en el lomo; se recomendó cepillado semanal' },
    pago: { metodo: 'YAPE_PLIN' } },
  // promo 2x1: dos baños de la misma clienta un lunes o miércoles
  { mascota: 'coco', servicio: 'Baño y corte', prof: 'pedro', fecha: PROMO, hora: '10:00', estado: 'ATENDIDA',
    atencion: { indicaciones: 'Piel en buen estado' }, pago: { metodo: 'EFECTIVO' } },
  { mascota: 'lola', servicio: 'Baño y corte', prof: 'pedro', fecha: PROMO, hora: '11:00', estado: 'ATENDIDA',
    atencion: { indicaciones: 'Tenía pulgas: se aplicó baño antipulgas' }, pago: { metodo: 'EFECTIVO', promo: true } },
  { mascota: 'pelusa', servicio: 'Consulta general', prof: 'diego', fecha: dia(-5), hora: '12:00', estado: 'CANCELADA' },

  // ---------------- hoy
  { mascota: 'thor', servicio: 'Consulta general', prof: 'carla', fecha: HOY, hora: '09:00', estado: 'ATENDIDA',
    atencion: { diagnostico: 'Dermatitis alérgica por ácaros', tratamiento: 'Apoquel 5.4 mg, 1 tableta cada 12 h por 14 días', proximoControl: desplazar(HOY, 14) },
    pago: { metodo: 'EFECTIVO' } },
  { mascota: 'milo', servicio: 'Consulta general', prof: 'diego', fecha: HOY, hora: '10:00', estado: 'EN_ATENCION',
    atencion: { diagnostico: 'Gingivitis leve', tratamiento: 'Limpieza dental programada; enjuague con clorhexidina' } },
  { mascota: 'canela', servicio: 'Baño y corte', prof: 'pedro', fecha: HOY, hora: '11:00', estado: 'PENDIENTE' },
  { mascota: 'max', servicio: 'Control', prof: 'carla', fecha: HOY, hora: '15:00', estado: 'CONFIRMADA' },
  { mascota: 'pelusa', servicio: 'Desparasitación', prof: 'diego', fecha: HOY, hora: '16:00', estado: 'PENDIENTE' },

  // ---------------- futuras (las confirmadas de mañana reciben recordatorio)
  { mascota: 'kira', servicio: 'Consulta general', prof: 'carla', fecha: dia(1), hora: '09:30', estado: 'CONFIRMADA' },
  { mascota: 'toby', servicio: 'Baño y corte', prof: 'pedro', fecha: dia(1), hora: '10:00', estado: 'CONFIRMADA' },
  { mascota: 'piolin', servicio: 'Consulta general', prof: 'diego', fecha: dia(1), hora: '11:00', estado: 'PENDIENTE' },
  { mascota: 'bruno', servicio: 'Vacunación', prof: 'diego', fecha: dia(3), hora: '10:00', estado: 'PENDIENTE' },
  { mascota: 'coco', servicio: 'Baño y corte', prof: 'pedro', fecha: dia(4), hora: '15:00', estado: 'PENDIENTE' },
  { mascota: 'toby', servicio: 'Control', prof: 'carla', fecha: dia(5), hora: '12:00', estado: 'PENDIENTE' },
  { mascota: 'simba', servicio: 'Desparasitación', prof: 'diego', fecha: dia(6), hora: '09:00', estado: 'PENDIENTE' },
];

// ------------------------------------------------------------------ siembra

async function borrarDemo(c) {
  const clientes = `SELECT id_cliente FROM cliente WHERE correo LIKE '%' || $1`;
  const mascotas = `SELECT id_mascota FROM mascota WHERE id_cliente IN (${clientes})`;
  const citas = `SELECT id_cita FROM cita WHERE id_mascota IN (${mascotas})`;
  const atenciones = `SELECT id_atencion FROM atencion WHERE id_cita IN (${citas})`;
  const vacunas = `SELECT id_vacuna FROM vacuna WHERE id_mascota IN (${mascotas})`;
  await c.query(`DELETE FROM pago WHERE id_atencion IN (${atenciones})`, [DOMINIO_DEMO]);
  await c.query(`DELETE FROM detalle_atencion WHERE id_atencion IN (${atenciones})`, [DOMINIO_DEMO]);
  await c.query(`DELETE FROM atencion WHERE id_cita IN (${citas})`, [DOMINIO_DEMO]);
  await c.query(`DELETE FROM recordatorio WHERE id_cita IN (${citas}) OR id_vacuna IN (${vacunas})`, [DOMINIO_DEMO]);
  await c.query(`DELETE FROM vacuna WHERE id_mascota IN (${mascotas})`, [DOMINIO_DEMO]);
  await c.query(`DELETE FROM cita WHERE id_mascota IN (${mascotas})`, [DOMINIO_DEMO]);
  await c.query(`DELETE FROM mascota WHERE id_cliente IN (${clientes})`, [DOMINIO_DEMO]);
  const r = await c.query(`DELETE FROM cliente WHERE correo LIKE '%' || $1`, [DOMINIO_DEMO]);
  return r.rowCount;
}

async function main() {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');

    const existentes = Number((await c.query(`SELECT count(*) FROM cliente WHERE correo LIKE '%' || $1`, [DOMINIO_DEMO])).rows[0].count);
    if (existentes && !reiniciar) {
      console.log(`Ya hay ${existentes} clientes demo. Para volver a sembrarlos: npm run sembrar-demo -- --reiniciar`);
      await c.query('ROLLBACK');
      return;
    }
    if (existentes) console.log(`Borrados ${await borrarDemo(c)} clientes demo anteriores.`);

    // Profesionales y servicios ya existentes (no se crean).
    const profesionales = {};
    for (const [clave, correo] of [['carla', 'csalas@veterinariaparaiso.pe'], ['diego', 'drios@veterinariaparaiso.pe'], ['pedro', 'pnunez@veterinariaparaiso.pe']]) {
      const fila = (await c.query('SELECT id_usuario FROM usuario WHERE correo = $1', [correo])).rows[0];
      if (!fila) throw new Error(`No existe el usuario ${correo}`);
      profesionales[clave] = fila.id_usuario;
    }
    const servicios = Object.fromEntries(
      (await c.query('SELECT id_servicio, nombre, precio FROM servicio')).rows.map((s) => [s.nombre, { id: s.id_servicio, precio: Number(s.precio) }])
    );

    const mascotas = {};
    for (const cliente of CLIENTES) {
      const { id_cliente: idCliente } = (await c.query(
        `INSERT INTO cliente (nombres, apellidos, celular, correo, direccion) VALUES ($1, $2, $3, $4, $5) RETURNING id_cliente`,
        [cliente.nombres, cliente.apellidos, cliente.celular, `${cliente.correo}${DOMINIO_DEMO}`, cliente.direccion]
      )).rows[0];
      for (const m of cliente.mascotas) {
        mascotas[m.clave] = (await c.query(
          `INSERT INTO mascota (id_cliente, nombre, especie, raza, sexo, fecha_nacimiento, peso_kg, alergias)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id_mascota`,
          [idCliente, m.nombre, m.especie, m.raza, m.sexo, m.nacimiento, m.peso, m.alergias || null]
        )).rows[0].id_mascota;
      }
    }

    let cobradas = 0;
    for (const cita of CITAS) {
      const servicio = servicios[cita.servicio];
      if (!servicio) throw new Error(`No existe el servicio "${cita.servicio}"`);
      const idVet = profesionales[cita.prof];
      const { id_cita: idCita } = (await c.query(
        `INSERT INTO cita (id_mascota, id_servicio, id_veterinario, fecha, hora, estado, origen)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id_cita`,
        [mascotas[cita.mascota], servicio.id, idVet, cita.fecha, cita.hora, cita.estado, cita.fecha < HOY ? 'WEB' : 'MOSTRADOR']
      )).rows[0];

      if (!cita.atencion) continue;
      const a = cita.atencion;
      const { id_atencion: idAtencion } = (await c.query(
        `INSERT INTO atencion (id_cita, id_veterinario, fecha, diagnostico, tratamiento, indicaciones, proximo_control)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id_atencion`,
        [idCita, idVet, cita.fecha, a.diagnostico || null, a.tratamiento || null, a.indicaciones || null, a.proximoControl || null]
      )).rows[0];

      if (cita.vacuna) {
        await c.query(
          `INSERT INTO vacuna (id_mascota, nombre, fecha_aplicacion, proxima_dosis) VALUES ($1, $2, $3, $4)`,
          [mascotas[cita.mascota], cita.vacuna.nombre, cita.fecha, cita.vacuna.proximaDosis]
        );
      }

      if (!cita.pago) continue;
      const lineas = [
        {
          idServicio: servicio.id,
          descripcion: cita.pago.promo ? `${cita.servicio} (promo 2x1)` : cita.servicio,
          cantidad: 1,
          precio: cita.pago.promo ? 0 : servicio.precio,
        },
        ...(cita.pago.extras || []).map((e) => ({ ...e, idServicio: null })),
      ];
      let total = 0;
      for (const l of lineas) {
        await c.query(
          `INSERT INTO detalle_atencion (id_atencion, id_servicio, descripcion, cantidad, precio_unitario) VALUES ($1, $2, $3, $4, $5)`,
          [idAtencion, l.idServicio, l.descripcion, l.cantidad, l.precio]
        );
        total += l.cantidad * l.precio;
      }
      // fecha_pago se guarda en GMT, como now(): el cobro fue a las 18:00 (Lima) del día de la cita.
      await c.query(
        `INSERT INTO pago (id_atencion, total, metodo, fecha_pago)
         VALUES ($1, $2, $3, ($4::date + time '18:00') AT TIME ZONE 'America/Lima' AT TIME ZONE 'GMT')`,
        [idAtencion, total, cita.pago.metodo, cita.fecha]
      );
      cobradas++;
    }

    await c.query('COMMIT');
    const porEstado = CITAS.reduce((acc, x) => ({ ...acc, [x.estado]: (acc[x.estado] || 0) + 1 }), {});
    console.log(`Datos demo sembrados con HOY = ${HOY}:`);
    console.log(`  ${CLIENTES.length} clientes, ${Object.keys(mascotas).length} mascotas, ${CITAS.length} citas (${Object.entries(porEstado).map(([e, n]) => `${n} ${e}`).join(', ')})`);
    console.log(`  ${cobradas} atenciones cobradas, 2 vacunas (una vence el ${desplazar(HOY, 3)}), promo 2x1 el ${PROMO}`);
    console.log(`  Recordatorios pendientes: 2 citas confirmadas para el ${dia(1)} y la vacuna de Bruno.`);
  } catch (error) {
    await c.query('ROLLBACK');
    console.error('No se sembraron los datos demo:', error.message);
    process.exitCode = 1;
  } finally {
    c.release();
    await pool.end();
  }
}

main();
