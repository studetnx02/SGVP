# Registro de incidencias – SGVP

Hallazgos encontrados durante las pruebas del sistema, con su causa, la corrección aplicada y cómo se verificó.

| ID | Título | Severidad | Estado |
|---|---|---|---|
| INC-01 | Se pudo atender una cita antes de su fecha y la atención quedó con la fecha de la cita | Alta | Corregida |
| INC-02 | Pagos y fechas del sistema registrados en hora GMT (día siguiente desde las 19:00) | Media | Corregida |
| INC-03 | La API aceptaba reservar o reprogramar citas en fechas pasadas | Media | Corregida |
| INC-04 | La reserva de hoy ofrecía horarios que ya habían pasado (fuera de horario) | Media | Corregida |
| INC-05 | El login permitía intentos ilimitados con contraseña incorrecta (fuerza bruta) | Alta | Corregida |
| INC-06 | Servicios desactivados visibles para el administrador y aceptados en la cita de mostrador | Media | Corregida |
| INC-07 | Los correos insertaban sin escapar los nombres escritos por el cliente (inyección de HTML) | Media | Corregida |
| INC-08 | Reportes por periodo mezclaban datos del periodo con todo el historial | Baja | Corregida |
| INC-09 | IDs, fechas y horas mal formados respondían 500 en lugar de 400 | Media | Corregida |
| INC-10 | Credenciales SMTP del entorno local rechazadas: no salían correos reales | Media | Corregida (configuración) |

---

## INC-01 · Atención registrada antes de la fecha de la cita

**Historias relacionadas:** HU03 (ficha y atención), HU08 (reprogramación).
**Detectada:** 02/11/2026, prueba manual con los roles Veterinario y Recepcionista.

### Descripción
Una cita de *Consulta general* programada para el **03/11/2026 a las 14:30** (mascota "Vaca") fue atendida y cobrada el **02/11/2026 a las 19:12**. El sistema:

1. permitió que la veterinaria registrara la atención de una cita de un día futuro;
2. guardó la atención con la **fecha de la cita (03/11)** en lugar de la fecha real en que se registró (02/11);
3. permitió que recepción la marcara como atendida y la cobrara.

### Pasos para reproducir
1. Crear una cita para mañana (reserva web o mostrador).
2. Ingresar como el veterinario asignado → *Agenda* → elegir la fecha de mañana → *Registrar atención* → guardar.
3. Ingresar como recepción → *Cobrar* → *Marcar atendida y cobrar*.

**Resultado esperado:** el sistema no permite atender una cita antes de su fecha. Si la mascota llegó antes, recepción reprograma la cita para hoy y la atención queda con la fecha real.
**Resultado obtenido:** la cita quedó *Atendida* con fecha de atención 03/11 aunque se atendió el 02/11.

### Causa
- `POST /api/citas/:id/atencion` no comparaba la fecha de la cita con la fecha actual y guardaba `atencion.fecha = cita.fecha`.
- El cierre en recepción (`POST /api/citas/:id/cobro` y `/atendida`) tampoco validaba la fecha.
- El front ofrecía *Registrar atención* para cualquier cita de la agenda, sin importar el día.
- No existía en el front una opción para reprogramar una cita, así que no había un camino correcto para el caso "la mascota llegó antes".

### Corrección
- **Regla única** `exigirQueYaSeaElDia` (`server/src/utils/fechas.js`): si la cita es de un día futuro responde **409** *"La cita es para el dd/mm/aaaa. Si la mascota llegó antes, recepción debe reprogramarla para hoy."* Se aplica al registrar la atención, al marcar atendida y cobrar, y al marcar atendido un baño pagado por adelantado.
- **La fecha de la atención es la del día en que se guarda** (hoy en hora de Lima), no la de la cita. La vacuna aplicada toma la misma fecha. En un baño cobrado por adelantado, la fecha se fija al marcarlo atendido.
- El **cobro adelantado del baño** se sigue permitiendo para citas futuras (el cliente puede dejar pagado); lo que no se permite es marcarlo atendido antes de su día.
- **Front:**
  - *Agenda (veterinario):* las citas futuras muestran "Programada" en lugar de *Registrar atención*.
  - *Cierre (recepción):* en una cita futura se ocultan *Marcar atendida* y *Marcar atendida y cobrar*, con un aviso que indica reprogramar.
  - *Citas:* nueva opción **Reprogramar** (fecha y hora con los horarios libres del servicio; mantiene al profesional si sigue libre) y nueva columna **"Atendida el"**, que muestra la fecha real de la atención y advierte cuando es distinta a la de la cita.
- **Dato corregido:** la atención de "Vaca" (cita del 03/11) se actualizó a su fecha real, **02/11/2026**. La cita conserva su fecha original y en *Citas* aparece como "Atendida el 02/11/2026 · distinta a la cita".
  *Actualización 23/11/2026:* ese registro pertenecía a una clienta de prueba y se eliminó, junto con los demás clientes de prueba, al sembrar los datos de demostración (`npm run sembrar-demo`).

### Verificación (02/11/2026, 19:22 hora de Lima)
| Caso | Resultado |
|---|---|
| Veterinario registra hoy una cita de mañana | 409 con el mensaje de reprogramar |
| Recepción marca atendida y cobra un baño de mañana | 409 |
| Recepción cobra por adelantado un baño de mañana | 201, la cita sigue *Pendiente* |
| Recepción marca atendido ese baño hoy | 409 |
| Recepción reprograma la consulta de mañana para hoy → veterinario registra → recepción cobra | 200 / 201 / 201, atención con fecha 02/11 |
| Veterinario registra hoy una cita de un día pasado (registro tardío) | 201, atención con fecha de hoy y la cita conserva su fecha |

---

## INC-02 · Fechas y horas guardadas en GMT

**Detectada:** 02/11/2026, al revisar INC-01.

### Descripción
La base de datos (Neon) trabaja en **GMT**. El pago de INC-01, hecho el 02/11 a las 19:15 en Lima, quedó guardado como `2026-11-03 00:15`, y la pantalla *Pagos* lo mostraba con fecha **03/11**. Lo mismo pasaba con cualquier cobro hecho después de las 19:00, con el filtro por fechas de *Reportes* y con el cálculo de "mañana" y "próximos 7 días" de *Recordatorios*.

### Causa
Las consultas usaban `fecha_pago` y `CURRENT_DATE` tal como los entrega la base de datos, sin convertirlos a la hora de Lima.

### Corrección
- `server/src/utils/fechas.js` concentra la zona horaria del negocio (`America/Lima`): `hoyEnLima()`, `enHoraLima(columna)` y `HOY_LIMA_SQL`.
- *Pagos* (lista y comprobante), *Reportes* (filtro por fechas de pago) y *Recordatorios* usan la hora de Lima.
- Los datos guardados no cambian: solo se convierten al mostrarlos o filtrarlos.

### Verificación
Pago registrado a las 00:22 GMT del 03/11 (19:22 del 02/11 en Lima): la API lo devuelve con fecha **02/11/2026**.

---

## INC-03 · Citas en fechas pasadas

**Detectada:** 02/11/2026, durante la verificación de INC-01.

### Descripción
El calendario de la reserva web no deja elegir días pasados, pero la API sí aceptaba `POST /api/citas`, la cita de mostrador y la reprogramación con una fecha anterior a hoy.

### Corrección
La asignación de profesional (paso común a reservar, registrar en mostrador y reprogramar) responde **400** *"No se pueden agendar citas en una fecha pasada."* El modal de reprogramar tampoco permite elegir días pasados.

### Verificación
Reservar para el 31/10/2026 → 400. Reservar para el 04/11/2026 → 201.

---

## INC-04 · Horarios ya pasados disponibles para hoy

**Historia relacionada:** HU05 (reserva web), prueba PF-05.
**Detectada:** 02/11/2026 a las 19:32 (hora de Lima), prueba manual de la reserva web.

### Descripción
Fuera del horario de atención, al elegir el día de hoy en *Reservar cita* → *Baño y corte*, el panel seguía ofreciendo todas las franjas del día, desde las **09:00**, como si el día recién empezara. Lo mismo ocurría durante el día: a las 15:10 todavía se ofrecían las franjas de la mañana.

### Pasos para reproducir
1. Después de la hora de cierre (o a cualquier hora del día), abrir `/reservar`.
2. Elegir un servicio y el día de hoy en el calendario.

**Resultado esperado:** solo se ofrecen las franjas de hoy que todavía no empezaron. Después del cierre, el día aparece sin horarios libres.
**Resultado obtenido:** se ofrecían todas las franjas del día (09:00 a 18:00) y la API aceptaba reservar a las 09:00 de un día que ya estaba terminando.

### Causa
El cálculo de disponibilidad (`calcularHorariosLibres`) solo consideraba el horario del local (lunes a sábado, 9:00 a 19:00) y las citas existentes, pero **no la hora actual**. Tampoco la creación de citas comparaba la hora elegida con la hora actual.

### Corrección
- `minutoMinimoDelDia(fecha)` (`server/src/utils/fechas.js`) devuelve desde qué minuto se puede empezar una cita: para hoy, la **hora actual de Lima**; para un día futuro, sin límite; para un día pasado, ninguno.
- **Disponibilidad** (`GET /api/disponibilidad`): las franjas que empiezan antes de ese minuto se devuelven como ocupadas (`libre: false`, `cupos: 0`). La reserva web, el modal de *Nueva cita* y el de *Reprogramar* usan esta misma respuesta, así que los tres dejan de ofrecerlas.
- **Creación y reprogramación** (reserva web, mostrador y `PUT /api/citas/:id`): si la hora elegida ya pasó responden **400** *"Esa hora ya pasó. Elige un horario posterior."*, aunque la petición no venga del front.
- Se usa la hora de Lima, no la del servidor ni la de la base de datos (que está en GMT, ver INC-02).

### Verificación
| Caso | Resultado |
|---|---|
| 02/11 a las 19:33 · disponibilidad de hoy (*Baño y corte*) | 0 de 19 franjas libres; la reserva web muestra "No quedan horarios libres este día" |
| 02/11 a las 19:33 · disponibilidad de mañana | 19 de 19 franjas libres, desde las 09:00 |
| Reservar hoy a las 09:00 (directo a la API) | 400 "Esa hora ya pasó. Elige un horario posterior." |
| Reservar mañana a las 09:00 | 201, asignada al groomer |
| Cálculo simulado a las 15:10 | 15:00 cerrada, primera franja libre 15:30 |

**Observación:** el horario configurado es el supuesto documentado del proyecto, **lunes a sábado de 9:00 a 19:00** (la última franja que se ofrece es la que termina a las 19:00). Si el horario real del local es distinto, se cambia en `server/src/utils/horarios.js` (`HORA_APERTURA_MIN` y `HORA_CIERRE_MIN`).

---

## INC-05 · Intentos de inicio de sesión ilimitados

**Historia relacionada:** HU01 (inicio de sesión), pruebas PF-02 y PNF de seguridad.
**Detectada:** 02/11/2026, prueba manual del login.

### Descripción
El login no limitaba los intentos fallidos. Con 5 contraseñas incorrectas seguidas la API respondió 5 veces *"Correo o contraseña incorrectos."* y, en el sexto intento, con la clave correcta, inició sesión sin problema. Cualquiera podía probar contraseñas sin límite (ataque de fuerza bruta).

### Pasos para reproducir
1. En `/login`, escribir un correo del personal y una contraseña incorrecta, y pulsar *Ingresar* varias veces.

**Resultado esperado:** después de 3 intentos fallidos la cuenta queda bloqueada temporalmente, aunque luego se escriba la contraseña correcta.
**Resultado obtenido:** los intentos eran ilimitados.

### Causa
`POST /api/auth/login` comparaba la contraseña con el hash bcrypt, pero no llevaba la cuenta de los fallos.

### Corrección
- `server/src/services/intentosLogin.service.js` lleva la cuenta de los fallos:
  - **Por cuenta:** al **3.er intento fallido** seguido con el mismo correo, la cuenta queda **bloqueada 15 minutos** y responde **429**, incluso si después se escribe la contraseña correcta.
  - **Por equipo (IP):** 10 fallos desde el mismo equipo, aunque sea con correos distintos, lo bloquean 15 minutos.
  - Mientras no hay bloqueo, el **401** indica cuántos intentos quedan.
  - Un inicio de sesión correcto reinicia los contadores de la cuenta y del equipo.
  - Se trata igual un correo que existe y uno que no, para no revelar qué cuentas existen.
- La API usa `trust proxy` para tomar la IP real del visitante detrás del proxy de Render.
- Los valores se pueden cambiar sin tocar el código con `LOGIN_MAX_FALLOS_CUENTA`, `LOGIN_MAX_FALLOS_IP` y `LOGIN_BLOQUEO_MINUTOS`.
- El front no necesitó cambios: la pantalla de login muestra el mensaje que devuelve la API.
- Documentado en Swagger (`POST /api/auth/login`, respuesta 429).

**Limitación conocida:** como el esquema de la base de datos está congelado, los contadores se guardan en la memoria de la API y no en la tabla `usuario`. Si la API se reinicia (en el plan gratuito de Render, por ejemplo, al "dormirse" tras unos 15 minutos sin uso), los contadores vuelven a cero.

### Verificación
Prueba en una instancia con el bloqueo reducido a 6 segundos para comprobar también el desbloqueo:

| Caso | Resultado |
|---|---|
| 1.er y 2.º intento con clave incorrecta | 401 "… Te quedan 2 intentos" / "… Te queda 1 intento antes del bloqueo." |
| 3.er intento con clave incorrecta | 429 "Superaste los intentos permitidos y la cuenta quedó bloqueada. Intenta de nuevo en … minutos." |
| 4.º intento con la clave correcta | 429 (la cuenta sigue bloqueada) |
| Otra cuenta desde el mismo equipo | 200, inicia sesión |
| Correo inexistente, 3 intentos | Mismos mensajes y mismo bloqueo |
| 2 fallos → login correcto → nuevo fallo | El contador vuelve a "Te quedan 2 intentos" |
| 10 fallos con correos distintos desde la misma IP | 429 "Demasiados intentos fallidos desde este equipo." |
| Otra IP mientras esa está bloqueada | 200, inicia sesión |
| Al terminar el tiempo de bloqueo | La cuenta y el equipo vuelven a iniciar sesión |
| Pantalla de login (3 intentos) | Muestra "Te quedan 2…", "Te queda 1…" y el mensaje de bloqueo de 15 minutos |

---

## INC-06 · Servicios desactivados todavía ofrecidos

**Historia relacionada:** HU15 (servicios y precios), HU05 y HU08.
**Detectada:** 23/11/2026, al construir la pantalla de servicios del administrador.

### Descripción
1. `GET /api/servicios` devolvía también los servicios desactivados cuando la petición llevaba el token de un administrador. Como el front envía el token en todas sus peticiones, un administrador con sesión abierta veía los servicios desactivados en la reserva web y en el modal "Nueva cita" de la agenda.
2. `POST /api/citas/mostrador` aceptaba un servicio desactivado. La reserva web sí lo rechazaba.

### Pasos para reproducir
1. Desactivar un servicio (`DELETE /api/servicios/:id`).
2. Iniciar sesión como administrador y abrir `/reservar` o "Nueva cita" en la agenda: el servicio aparece.
3. `POST /api/citas/mostrador` con ese `servicioId`: la cita se crea.

**Resultado esperado:** un servicio desactivado no se ofrece ni se puede agendar, pero conserva su historial.

### Causa
- El listado decidía "ver todos" solo por el rol del token, sin distinguir la pantalla de administración de la reserva.
- La cita de mostrador buscaba el servicio sin filtrar `activo = true`.

### Corrección
- `GET /api/servicios` devuelve solo los activos, salvo que un administrador pida explícitamente `?todos=1`, que es lo que hace la pantalla *Servicios y precios*.
- La cita de mostrador exige un servicio activo: responde 404 *"El servicio elegido no existe o ya no se ofrece."*

### Verificación
| Caso | Resultado |
|---|---|
| Catálogo público y del administrador sin `?todos=1` con un servicio desactivado | No lo incluyen |
| Administrador con `?todos=1` | Lo incluye marcado como inactivo |
| Reserva web con el servicio desactivado | 404 |
| Cita de mostrador con el servicio desactivado | 404 |
| Reactivarlo (`PUT activo: true`) | Vuelve a ofrecerse |

---

## INC-07 · Nombres sin escapar en los correos

**Historia relacionada:** HU07 (confirmación por correo), HU13 (recordatorios).
**Detectada:** 23/11/2026, al ampliar los correos a mostrador, reprogramación y recordatorios.

### Descripción
La plantilla del correo de confirmación insertaba tal cual el nombre del cliente y de la mascota, que vienen de la reserva web pública. Un nombre como `<a href="https://sitio-falso">Pagar aquí</a>` se convertía en un enlace real dentro de un correo enviado desde la cuenta de la veterinaria (inyección de HTML, útil para *phishing*).

### Pasos para reproducir
1. Reservar desde `/reservar` escribiendo HTML en el nombre del cliente o de la mascota.
2. Abrir el correo de confirmación: el HTML aparece interpretado.

**Resultado esperado:** el nombre aparece como texto.

### Causa
`plantillaConfirmacion` armaba el HTML con `${cita.cliente}` y `${cita.mascota}` sin escapar.

### Corrección
`correos.service.js` escapa (`escaparHtml`) todo dato escrito por usuarios antes de ponerlo en cualquier plantilla: confirmación, reprogramación y recordatorios de cita y de vacuna. Las cuatro plantillas usan ahora una estructura común.

### Verificación
`escaparHtml('<a href="x">Rocky</a>')` devuelve `&lt;a href=&quot;x&quot;&gt;Rocky&lt;/a&gt;`, que el correo muestra como texto.

---

## INC-08 · Reportes por periodo inconsistentes

**Historia relacionada:** HU14 (reportes).
**Detectada:** 23/11/2026, al agregar el filtro de fechas a la pantalla de Reportes.

### Descripción
Con `desde` y `hasta`, `GET /api/reportes/resumen` filtraba ingresos, citas y servicios, pero **no** el total de atenciones ni la producción por profesional, que seguían mostrando todo el historial. El ticket promedio dividía los ingresos del periodo entre todas las atenciones de la historia (incluidas las aún no cobradas), aunque la pantalla lo presentaba como "por atención cobrada".

### Causa
Las consultas de `atencion` y de producción por profesional no recibían el filtro de fechas, y el ticket se calculaba con el total de atenciones en lugar del número de pagos.

### Corrección
- Cada indicador se filtra por su propia fecha: citas por `cita.fecha`, atenciones por `atencion.fecha` y pagos por `pago.fecha_pago` (hora de Lima).
- El ticket promedio es ingresos ÷ pagos del periodo.
- La pantalla de Reportes agrega el filtro desde/hasta (por defecto el mes en curso, con "Todo el historial"). La API valida que lleguen las dos fechas, con formato válido y en orden.

### Verificación
| Caso | Resultado |
|---|---|
| Noviembre 2026 | Ingresos S/ 50, 1 pago, 1 atención; producción por profesional solo de noviembre |
| Enero 2025 (sin movimiento) | Todo en 0, incluida la producción |
| Solo `desde`, `desde` > `hasta`, fecha mal formada o inexistente (30/02) | 400 con mensaje claro |

---

## INC-09 · Entradas mal formadas respondían 500

**Historias relacionadas:** todas las que usan la API (PNF de seguridad y robustez).
**Detectada:** 23/11/2026, durante el inventario previo al cierre.

### Descripción
Un ID, una fecha o una hora con formato inválido llegaba hasta PostgreSQL y la API respondía **500** *"Ocurrió un error inesperado en el servidor."* Ejemplos: `/api/mascotas/abc`, `/api/citas?fecha=xx`, `/api/citas/abc/atencion`, `/api/disponibilidad?fecha=no-es-fecha`. Además, `/api/disponibilidad?servicio=abc` se ignoraba sin avisar y devolvía la disponibilidad general.

### Causa
Los controladores convertían los parámetros con `Number(...)` o los pasaban tal cual a la consulta, sin validar su formato.

### Corrección
- `server/src/utils/validaciones.js`: `exigirId`, `exigirFecha` (formato AAAA-MM-DD y fecha real del calendario), `exigirHora` (HH:MM) y `exigirPeriodo`.
- `router.param('id', validarIdParam)` en las rutas de citas, mascotas, clientes y servicios: un `:id` que no es número responde 400 antes de llegar a la base de datos.
- Disponibilidad, lista de citas, resumen, pendientes de cobro, reserva web, mostrador y reprogramación validan fechas, horas e IDs. Un servicio inexistente en la disponibilidad responde 400.
- Última barrera en `app.js`: cualquier error de formato de PostgreSQL (código 22xxx) responde 400 *"Uno de los datos enviados no tiene un formato válido."*

### Verificación
16 entradas mal formadas probadas (IDs con letras o decimales, fechas inválidas o inexistentes como 30/02, horas como "10am", servicio inexistente): todas responden **400** con un mensaje claro.

---

## INC-10 · Credenciales SMTP rechazadas en el entorno local

**Historias relacionadas:** HU07 (confirmación por correo), HU13 (recordatorios).
**Detectada:** 23/11/2026, en la verificación final (`npm run probar-correo`).

### Descripción
Con la configuración SMTP del `.env` local, el servidor de correo rechaza el inicio de sesión (error 535, credenciales no aceptadas). Desde ese entorno no salía ningún correo real: confirmaciones y recordatorios fallaban, la operación se guardaba igual (por diseño) y el error solo quedaba en la consola. Las pruebas funcionales anteriores usaron el buzón Ethereal, que no detecta este problema.

### Causa
La contraseña configurada no es una **contraseña de aplicación**. Gmail exige una clave de 16 caracteres generada en *Cuenta de Google › Seguridad › Contraseñas de aplicación*, con la verificación en 2 pasos activada.

### Corrección (configuración, sin cambios de código)
Google bloqueó la creación de la contraseña de aplicación con una verificación de identidad, así que se cambió el proveedor de correo a **Brevo** (plan gratuito, 300 correos al día):
1. Cuenta en Brevo, con el Gmail de la veterinaria verificado como remitente.
2. En `server/.env`: `SMTP_HOST=smtp-relay.brevo.com`, `SMTP_PORT=2525`, `SMTP_USER` = login SMTP de Brevo, `SMTP_PASS` = clave SMTP de Brevo y `CORREO_REMITENTE` = el remitente verificado. El puerto 2525 evita el posible bloqueo de SMTP en el plan gratuito de Render.
3. **Pendiente en producción:** poner las mismas variables en Render.

### Verificación
- 30/11/2026: `npm run probar-correo` → *"Conexión con el servidor de correo: OK"* y correo de prueba enviado al remitente verificado.
- Lógica (23/11/2026, con el buzón Ethereal): el log de la API registró la confirmación de una reserva web y de una cita de mostrador, y los 3 recordatorios del botón quedaron como `ENVIADO` en la tabla `recordatorio`.
