-- =====================================================================
-- SGVP · Consultas para verificar un registro nuevo en la base de datos
-- Uso: copiar la consulta que se necesite en el SQL Editor de Neon.
-- Todas son de solo lectura (SELECT).
-- Las fechas con hora (creado_en, fecha_pago) se guardan en GMT; aquí se
-- muestran en hora de Lima.
-- =====================================================================


-- 1. Últimas 10 citas registradas (web o mostrador), con cliente, mascota,
--    servicio y profesional asignado.
SELECT ci.id_cita,
       ci.fecha,
       to_char(ci.hora, 'HH24:MI')                                       AS hora,
       ci.estado,
       ci.origen,
       cl.nombres || ' ' || cl.apellidos                                 AS cliente,
       m.nombre                                                          AS mascota,
       s.nombre                                                          AS servicio,
       u.nombres                                                         AS profesional,
       to_char(ci.creado_en AT TIME ZONE 'GMT' AT TIME ZONE 'America/Lima',
               'YYYY-MM-DD HH24:MI')                                     AS registrada_el
FROM cita ci
JOIN mascota m   ON m.id_mascota   = ci.id_mascota
JOIN cliente cl  ON cl.id_cliente  = m.id_cliente
JOIN servicio s  ON s.id_servicio  = ci.id_servicio
LEFT JOIN usuario u ON u.id_usuario = ci.id_veterinario
ORDER BY ci.id_cita DESC
LIMIT 10;


-- 2. Seguimiento completo de UNA cita: reserva → atención → cobro.
--    Por defecto toma la última cita; para otra, cambiar el subselect por el
--    número de cita, por ejemplo: WHERE ci.id_cita = 36
SELECT ci.id_cita,
       ci.fecha                                   AS fecha_cita,
       to_char(ci.hora, 'HH24:MI')                AS hora,
       ci.estado,
       ci.origen,
       m.nombre                                   AS mascota,
       s.nombre                                   AS servicio,
       uc.nombres                                 AS profesional_asignado,
       a.id_atencion,
       a.fecha                                    AS fecha_atencion,
       ua.nombres                                 AS registrada_por,
       a.diagnostico,
       a.tratamiento,
       a.indicaciones,
       a.proximo_control,
       p.id_pago,
       p.total,
       p.metodo,
       to_char(p.fecha_pago AT TIME ZONE 'GMT' AT TIME ZONE 'America/Lima',
               'YYYY-MM-DD HH24:MI')              AS pagado_el
FROM cita ci
JOIN mascota m       ON m.id_mascota  = ci.id_mascota
JOIN servicio s      ON s.id_servicio = ci.id_servicio
LEFT JOIN usuario uc ON uc.id_usuario = ci.id_veterinario
LEFT JOIN atencion a ON a.id_cita     = ci.id_cita
LEFT JOIN usuario ua ON ua.id_usuario = a.id_veterinario
LEFT JOIN pago p     ON p.id_atencion = a.id_atencion
WHERE ci.id_cita = (SELECT max(id_cita) FROM cita);


-- 3. Detalle cobrado (comprobante) de las últimas atenciones.
--    La promo 2x1 aparece como "Baño y corte (promo 2x1)" con precio 0.
SELECT a.id_atencion,
       a.id_cita,
       d.descripcion,
       d.cantidad,
       d.precio_unitario,
       d.cantidad * d.precio_unitario AS subtotal
FROM detalle_atencion d
JOIN atencion a ON a.id_atencion = d.id_atencion
ORDER BY a.id_atencion DESC, d.id_detalle
LIMIT 20;


-- 4. Pagos de hoy (hora de Lima) con su total del día.
SELECT p.id_pago,
       to_char(p.fecha_pago AT TIME ZONE 'GMT' AT TIME ZONE 'America/Lima', 'HH24:MI') AS hora,
       cl.nombres || ' ' || cl.apellidos AS cliente,
       m.nombre                          AS mascota,
       p.metodo,
       p.total,
       sum(p.total) OVER ()              AS total_del_dia
FROM pago p
JOIN atencion a ON a.id_atencion = p.id_atencion
JOIN cita ci    ON ci.id_cita    = a.id_cita
JOIN mascota m  ON m.id_mascota  = ci.id_mascota
JOIN cliente cl ON cl.id_cliente = m.id_cliente
WHERE (p.fecha_pago AT TIME ZONE 'GMT' AT TIME ZONE 'America/Lima')::date
      = (now() AT TIME ZONE 'America/Lima')::date
ORDER BY p.fecha_pago;


-- 5. Últimos clientes y sus mascotas (la reserva web los crea si no existían).
SELECT cl.id_cliente,
       cl.nombres || ' ' || cl.apellidos AS cliente,
       cl.celular,
       cl.correo,
       m.id_mascota,
       m.nombre   AS mascota,
       m.especie,
       m.fecha_nacimiento,
       m.alergias
FROM cliente cl
LEFT JOIN mascota m ON m.id_cliente = cl.id_cliente
ORDER BY cl.id_cliente DESC, m.id_mascota
LIMIT 15;


-- 6. Vacunas registradas por el veterinario (próxima dosis para recordatorios).
SELECT v.id_vacuna,
       m.nombre AS mascota,
       v.nombre AS vacuna,
       v.fecha_aplicacion,
       v.proxima_dosis
FROM vacuna v
JOIN mascota m ON m.id_mascota = v.id_mascota
ORDER BY v.id_vacuna DESC
LIMIT 10;


-- 7. Agenda de un día por profesional (cambiar la fecha). Las canceladas
--    liberan el horario y no ocupan cupo.
SELECT u.nombres              AS profesional,
       u.rol,
       to_char(ci.hora, 'HH24:MI') AS hora,
       s.nombre               AS servicio,
       s.duracion_min,
       ci.estado
FROM cita ci
JOIN usuario u  ON u.id_usuario  = ci.id_veterinario
JOIN servicio s ON s.id_servicio = ci.id_servicio
WHERE ci.fecha = (now() AT TIME ZONE 'America/Lima')::date  -- o una fecha: DATE '2026-11-24'
ORDER BY u.nombres, ci.hora;


-- 8. Catálogo de servicios y personal activo (capacidad de cada horario).
SELECT id_servicio, nombre, precio, duracion_min, activo
FROM servicio
ORDER BY id_servicio;

SELECT rol, count(*) FILTER (WHERE activo) AS activos, string_agg(nombres, ', ') AS personas
FROM usuario
GROUP BY rol
ORDER BY rol;


-- 9. Controles de las reglas del sistema. Cada fila debe dar 0.
--    (La cita 36 de Vaca, que originó la incidencia INC-01, se eliminó junto con
--    los clientes de prueba al sembrar los datos de demostración.)
SELECT 'Citas sin profesional asignado' AS control,
       count(*) AS cantidad
FROM cita WHERE id_veterinario IS NULL
UNION ALL
SELECT 'Doble reserva (mismo profesional, fecha y hora, sin canceladas)',
       count(*)
FROM (SELECT id_veterinario, fecha, hora FROM cita
      WHERE estado <> 'CANCELADA'
      GROUP BY id_veterinario, fecha, hora HAVING count(*) > 1) dobles
UNION ALL
SELECT 'Atenciones registradas antes de la fecha de su cita',
       count(*)
FROM atencion a JOIN cita ci ON ci.id_cita = a.id_cita
WHERE a.fecha < ci.fecha
UNION ALL
SELECT 'Contraseñas que no son hash bcrypt',
       count(*)
FROM usuario WHERE clave_hash NOT LIKE '$2_$%' OR length(clave_hash) <> 60;
