# SGVP – Resumen técnico para el informe final

Documento de insumo para redactar el informe del proyecto integrador. Reúne qué se construyó, cómo se probó, qué fallas se encontraron y en qué estado queda el sistema. Todo lo que aquí se afirma está verificado contra el código, la base de datos o los despliegues al **30/11/2026**.

Documentos complementarios del repositorio:
- `README.md`: cómo ejecutar, usuarios, pantallas, endpoints y decisiones de diseño.
- `docs/INCIDENCIAS.md`: las 10 incidencias con pasos, causa, corrección y verificación.
- `docs/consultas-verificacion.sql`: consultas SQL para revisar en Neon lo que guarda cada operación.
- Swagger (documentación interactiva de la API): `https://sgvp.onrender.com/api/docs`.

---

## 1. El sistema

**SGVP – Sistema de Gestión Veterinaria Paraíso** (Veterinaria Paraíso – Pet Shop, Lima). Gestiona reservas de citas en línea, agenda, atención clínica, cobro, historial de mascotas, recordatorios por correo y reportes.

| Aspecto | Detalle |
|---|---|
| Front | React 18 + Vite 5, React Router 6, íconos Lucide. Publicado en **Vercel**: `https://sgvp-rho.vercel.app` |
| API | Node.js ≥ 20 + Express 5, JWT, bcrypt, nodemailer, Swagger UI. Publicada en **Render**: `https://sgvp.onrender.com` |
| Base de datos | PostgreSQL en **Neon**, 10 tablas: usuario, cliente, mascota, servicio, cita, atencion, detalle_atencion, pago, vacuna, recordatorio. **Esquema congelado**: no se creó ni modificó ninguna tabla, columna ni restricción; toda la lógica vive en la API y el front |
| Correo | SMTP de **Brevo** (plan gratuito, puerto 2525) |
| Tamaño | 13 pantallas, 13 componentes, 11 módulos de rutas, 12 servicios de negocio, **32 endpoints** documentados, ~8 300 líneas de JavaScript/JSX |

**Arquitectura de la API:** rutas → controladores (leen la petición) → servicios (reglas de negocio y SQL). Sin ORM: consultas con el paquete `pg`, siempre parametrizadas (`$1, $2…`) y dentro de transacciones cuando una operación toca varias tablas.

---

## 2. Roles y flujo de trabajo

| Rol | Qué hace en el sistema |
|---|---|
| **Cliente** (sin cuenta) | Reserva su cita en `/reservar`: elige servicio, día y hora libre, y deja sus datos y los de su mascota |
| **Recepcionista** | Agenda del día, citas de mostrador, reprogramar y cancelar, clientes y mascotas, cierre de la cita (marcar atendida y cobrar), envío de recordatorios |
| **Veterinario** | Ve solo **sus** citas y registra lo clínico según el servicio: consulta o control (diagnóstico, tratamiento), vacunación (vacuna y próxima dosis) o desparasitación (producto y dosis). No cobra ni marca atendida |
| **Groomer** | **No usa el sistema**. Cuenta como profesional para los cupos de "Baño y corte"; recepción anota sus observaciones al cerrar la cita |
| **Administrador** | Todo lo de recepción, más reportes y la pantalla de servicios y precios |

**Flujo de una cita:** reserva (web o mostrador, estado PENDIENTE) → confirmación por correo → el profesional registra la atención (desde el día de la cita) → recepción cobra y marca ATENDIDA → queda en el historial de la mascota y en los reportes. Los baños se pueden cobrar por adelantado y marcar atendidos después.

---

## 3. Reglas de negocio implementadas

1. **Horario:** lunes a sábado de 9:00 a 19:00, en franjas de 30 minutos y con la duración de cada servicio.
2. **Disponibilidad por grupo de profesionales:** la capacidad de cada horario es el número de profesionales activos que atienden ese servicio (veterinarios para consultas, vacunas, desparasitación y control; groomers para baño y corte). La cita se asigna automáticamente al profesional libre con menos citas ese día, o al que elija el cliente.
3. **Sin doble reserva:** el horario se vuelve a validar dentro de la transacción, bloqueando a los profesionales del grupo; la restricción única `uq_cita_horario (id_veterinario, fecha, hora)` queda como última barrera. Si el cupo se tomó, responde **409** *"El horario ya no está disponible."*
4. **Nada en el pasado:** no se reserva ni se reprograma en fechas pasadas ni en horas de hoy que ya pasaron.
5. **No se atiende antes del día de la cita.** Si la mascota llega antes, recepción reprograma la cita para hoy. La atención lleva la fecha real en que se registra.
6. **Hora de negocio America/Lima** para todo cálculo de fechas (la base de datos está en GMT).
7. **Cobro:** el servicio se cobra a precio de catálogo y el total lo calcula el servidor. **Promo 2x1** en baño y corte los lunes y miércoles: por cada dos baños del mismo cliente ese día, uno no se cobra.
8. **Servicios:** se desactivan (no se borran) para conservar su historial; uno desactivado ya no se ofrece. Precio mayor que 0 y duración entera de 5 a 480 minutos.
9. **Validaciones:** celular de 9 dígitos que empiece con 9, correo con formato válido, sexo M/H, peso mayor que 0, edad como "3 años" o "6 meses".
10. **Seguridad:** JWT con roles (401 sin sesión, 403 sin permiso), contraseñas con bcrypt y **bloqueo tras 3 intentos fallidos** (15 minutos por cuenta; 10 fallos por equipo/IP).

---

## 4. Estado de las 15 historias de usuario

**Las 15 están completas** (en API y front) y desplegadas.

| HU | Historia | Qué se implementó |
|---|---|---|
| HU01 | Iniciar sesión con control de acceso por roles | Login con JWT y bcrypt; menú y rutas por rol; 401/403 en la API; bloqueo tras 3 intentos fallidos |
| HU02 | Registrar clientes | Formulario nuevo y edición; búsqueda por nombre o celular en el servidor; celular y correo validados en front y API |
| HU03 | Registrar mascotas con su ficha | Formulario nuevo y "Editar ficha" (raza, sexo, peso, edad, alergias); alergias resaltadas en la cabecera de la ficha |
| HU04 | Buscar clientes y mascotas | Búsqueda en la API para clientes y mascotas, también dentro del modal de nueva cita |
| HU05 | Reservar cita en línea | Asistente rediseñado: servicio y horario → tus datos → confirmación. La cita queda PENDIENTE, con origen WEB y profesional asignado |
| HU06 | Mostrar solo horarios disponibles en tiempo real | Solo se ofrecen franjas libres, calculadas por grupo de profesionales; las de hoy que ya pasaron no se ofrecen |
| HU07 | Confirmación por correo | Al reservar por la web, al registrar en mostrador y al reprogramar; envío real por Brevo |
| HU08 | Gestionar citas | Registro en mostrador, reprogramación (valida el nuevo horario y conserva al profesional si sigue libre) y cancelación (libera el horario) |
| HU09 | Agenda del día con estados e indicadores | Agenda por día y profesional con indicadores y la acción que corresponde a cada rol |
| HU10 | Registrar la atención | Registro clínico del veterinario según el servicio, solo en sus citas y desde el día de la cita |
| HU11 | Historial clínico y control de vacunas | Historial por mascota y general; vacunas con próxima dosis, estado del recordatorio y aviso de vacunas por vencer en 7 días |
| HU12 | Registrar el pago | Cierre en recepción: servicio y productos extra, método de pago, promo 2x1, cobro adelantado de baños, pendientes de cobro |
| HU13 | Recordatorios de citas y vacunas | Botón "Recordatorios" en la agenda: citas confirmadas de mañana y vacunas que vencen en 7 días; cada envío queda en la tabla `recordatorio` |
| HU14 | Reportes | Ingresos, ticket promedio, servicios más pedidos, métodos de pago y producción por profesional, filtrados por periodo |
| HU15 | Servicios y precios (administrador) | Pantalla para crear, editar, desactivar y reactivar servicios, con validación de precio y duración |

---

## 5. Pruebas realizadas

### 5.1 Pruebas funcionales del documento (PF) y no funcionales (PNF)

| Prueba | Resultado | Evidencia |
|---|---|---|
| PF-01 Login redirige según rol y muestra solo sus opciones | **Pasa** | Recepción ve 6 opciones de menú, el veterinario 3 y el administrador 8; las rutas no permitidas redirigen; la API responde 403 |
| PF-02 Clave errónea → mensaje sin iniciar sesión | **Pasa** | 401 "Correo o contraseña incorrectos. Te quedan N intentos"; al tercer fallo 429 con bloqueo de 15 minutos |
| PF-03 Cliente sin celular → campo obligatorio, no guarda | **Pasa** | Front y API rechazan; también celular de 8 dígitos o que no empieza con 9 (400) |
| PF-04 Alergias visibles en la cabecera de la ficha | **Pasa** | Aviso resaltado en la cabecera de la ficha, en el formulario del veterinario y en el cierre de recepción |
| PF-05 Reserva web → PENDIENTE con origen WEB | **Pasa** | Probada de punta a punta en el navegador; la cita queda con profesional asignado |
| PF-06 Doble reserva en el mismo horario | **Corregida y pasa** | Dos reservas simultáneas al mismo profesional y hora: una 201 y otra **409** |
| PF-07 Reprogramar valida el nuevo horario y libera el anterior | **Pasa** | Mantiene al profesional si sigue libre; 409 si el grupo está lleno; el horario anterior queda libre |
| PNF Seguridad: 401 sin token o con token inválido | **Pasa** | 7 rutas internas probadas sin token y con token inválido |
| PNF Seguridad: contraseñas con bcrypt | **Pasa** | Control SQL: 0 contraseñas que no sean hash bcrypt |
| PNF Seguridad: consultas parametrizadas | **Pasa** | Revisión de todas las consultas: ningún dato del usuario se concatena al SQL |
| PNF Rendimiento: disponibilidad con índices | **Pasa** | `EXPLAIN ANALYZE`: usa el índice `uq_cita_horario` y tarda 0,06 ms; la lista de citas por periodo y estado usa `idx_cita_fecha` |
| PNF Usabilidad: reserva en máximo 4 pasos | **Pasa** | 3 etapas con 2 decisiones del cliente |

### 5.2 Pruebas de las funciones agregadas (23/11/2026)

Pruebas automatizadas contra la API y la base de datos reales. Cada prueba crea sus propios datos y los borra al terminar. **90 verificaciones, todas OK.**

| Bloque | Verificaciones | Qué se comprobó |
|---|---|---|
| Clientes y mascotas (HU02, HU03) | 22 | Formatos inválidos (400), permisos por rol (403), alta y edición, búsqueda en la API, edad y peso, conservar la fecha de nacimiento al editar |
| Servicios y precios (HU15) | 13 | Precio y duración inválidos, renombrar un servicio con reglas propias (400), servicio desactivado rechazado en web y mostrador, reactivación |
| Correos y recordatorios (HU07, HU13) | 6 + revisión del log | Confirmación en mostrador y al reprogramar; envío y registro de recordatorios; dos envíos simultáneos (uno pasa, el otro 409); sin duplicados |
| Reportes por periodo (HU14) | 8 | Periodos válidos e inválidos, producción y ticket por periodo, solo administrador |
| Calidad de la API | 27 | 16 entradas mal formadas responden 400 (antes 500); citas, pagos e historiales exigen periodo y filtran en SQL |
| Pasada final de reglas | 14 | Doble reserva (409), fecha pasada (400), hora pasada (400), atender antes del día (409), 401 sin token, confirmación web y mostrador, recordatorios |

También se probaron el **2/11/2026**: la disponibilidad por grupo (dos groomers aceptan dos baños a la misma hora, el tercero 409, con un groomer desactivado solo uno), la atención por rol, la promo 2x1 y el bloqueo de login.

### 5.3 Otras verificaciones

- **Interfaz:** recorridos completos en un navegador automatizado (Chrome) en escritorio (1440 y 1920 px) y celular (390 px), con capturas por rol: reserva web, agenda, cierre, ficha, servicios, reportes, citas y pagos.
- **Controles de reglas en la base de datos:** 0 citas sin profesional, 0 dobles reservas, 0 atenciones antes de su cita, 0 contraseñas sin bcrypt.
- **Despliegue:** la API arranca en un entorno limpio sin `.env`; CORS permite el dominio de Vercel; Render y Vercel tienen la última versión.
- **Correo:** `npm run probar-correo` conecta con Brevo y envía (30/11/2026).

---

## 6. Incidencias encontradas y corregidas

Detalle completo en `docs/INCIDENCIAS.md`.

| ID | Falla | Severidad | Corrección |
|---|---|---|---|
| INC-01 | Se pudo atender una cita del día siguiente y la atención quedó con la fecha de la cita | Alta | No se atiende antes del día de la cita; la atención lleva la fecha real; opción para reprogramar |
| INC-02 | Pagos después de las 19:00 aparecían con la fecha del día siguiente (base de datos en GMT) | Media | Fechas en hora de Lima en pagos, reportes y recordatorios |
| INC-03 | La API aceptaba reservar o reprogramar en fechas pasadas | Media | Validación en la asignación de profesional (400) |
| INC-04 | Fuera de horario se ofrecían franjas de hoy que ya habían pasado | Media | Se ocultan las franjas que ya empezaron y la API las rechaza |
| INC-05 | Intentos de login ilimitados (fuerza bruta) | Alta | Bloqueo tras 3 intentos por cuenta y 10 por equipo (429) |
| INC-06 | Servicios desactivados visibles para el administrador y aceptados en mostrador | Media | Solo activos salvo en la pantalla de administración; el mostrador los rechaza |
| INC-07 | Nombres escritos por el cliente sin escapar en el HTML de los correos | Media | Se escapan todos los datos del usuario en las plantillas |
| INC-08 | Reportes por periodo mezclaban datos del periodo con todo el historial | Baja | Cada indicador se filtra por su propia fecha; ticket = ingresos ÷ pagos |
| INC-09 | IDs, fechas y horas mal formados respondían 500 | Media | Validación de formato con respuesta 400 y barrera para errores de PostgreSQL |
| INC-10 | Las credenciales SMTP eran rechazadas: no salían correos reales | Media | Configuración con Brevo (sin cambios de código) |

---

## 7. Rediseño de la reserva web

A partir de una referencia de diseño del equipo:

- **Identidad:** paleta del logo (azul `#0879A8`, rosa `#D64FA4`, fondo `#F4F8FC`), Merriweather para títulos e Inter para textos, íconos Lucide por servicio, botón primario rosa y secundario con borde azul.
- **Estructura:** cabecera solo con logo y "Soy del personal"; paso 1 en tres columnas (servicio, calendario, horarios) que entra en una pantalla de escritorio sin desplazarse; paso 2 con los datos y el resumen de la cita al costado; paso 3 de confirmación.
- **Celular:** una columna, tarjetas compactas y desplazamiento automático a lo siguiente al elegir servicio, día y hora.
- **Decisiones frente a la referencia:** el sábado queda habilitado (se atiende de lunes a sábado), se muestran los precios, el botón del paso 2 dice "Confirmar reserva" y la etiqueta dice "Celular" (se exige celular de 9 dígitos).

---

## 8. Despliegue y configuración

| Componente | Servicio | Configuración |
|---|---|---|
| Front | Vercel, rama `master` | Variable `VITE_API_URL`; `vercel.json` redirige todas las rutas a la aplicación |
| API | Render, rama `master`, carpeta `server` | `npm install` / `npm start`; health check en `/api/salud` |
| Base de datos | Neon (PostgreSQL) | Cadena en `DATABASE_URL` |
| Correo | Brevo | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `CORREO_REMITENTE` |

Variables de la API: `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CORS_ORIGIN` (admite varios dominios separados por coma), las 5 de correo, y opcionalmente `LOGIN_MAX_FALLOS_CUENTA`, `LOGIN_MAX_FALLOS_IP` y `LOGIN_BLOQUEO_MINUTOS`. Los valores nunca se suben al repositorio.

---

## 9. Datos de demostración

`npm run sembrar-demo -- --reiniciar` (en `server/`) crea 10 clientes, 13 mascotas y 21 citas alrededor de la fecha en que se ejecuta: pasadas atendidas y cobradas, de hoy en varios estados y futuras, con los 5 servicios y los 3 profesionales. Incluye una vacuna que vence en 3 días, dos citas confirmadas para el día siguiente (recordatorios) y una promo 2x1. Los clientes demo usan correos `@example.com`. **Se debe ejecutar el día de la sustentación** para que las fechas coincidan.

---

## 10. Historial de cambios

Trabajo organizado en una rama por tema, integrada a `master` sin commits de merge.

| Fecha | Cambios |
|---|---|
| 02/11/2026 | Disponibilidad por grupo de profesionales; reserva con profesional opcional; atención por rol (veterinario registra, recepción cobra); INC-01 a INC-05; despliegue en Render y Vercel; Swagger; consultas de verificación |
| 23/11/2026 | Formularios de clientes y mascotas; servicios y precios; historial de vacunas; correos de mostrador, reprogramación y recordatorios; reportes por periodo; calidad de la API (400, filtros en SQL); datos de demostración; README; rediseño de la reserva web; INC-06 a INC-10 |
| 30/11/2026 | Correo real configurado con Brevo (INC-10 resuelta) |

En total: 26 commits.

---

## 11. Limitaciones y recomendaciones

- **Bloqueo de login en memoria:** como el esquema está congelado, los contadores de intentos viven en la memoria de la API; si Render la reinicia, se reinician.
- **Sesión en memoria:** al recargar la página hay que volver a iniciar sesión.
- **Columnas sin índice:** `atencion.fecha` y `pago.fecha_pago` no tienen índice (no se puede agregar). Se filtran por periodo en SQL, pero sin índice.
- **Plan gratuito de Render:** la API se "duerme" tras unos 15 minutos sin uso y la primera petición tarda cerca de un minuto. Conviene abrir `/api/salud` antes de la demo.
- **Contraste del rosa:** el texto blanco sobre `#D64FA4` no alcanza el mínimo de accesibilidad WCAG AA para texto normal; se recomienda el rosa oscuro `#B8408A` en botones.
- **Pendiente recomendado:** cambiar la contraseña de demostración en producción (quedó en el historial público del README) y borrar la rama `main` de GitHub, que quedó desactualizada.
