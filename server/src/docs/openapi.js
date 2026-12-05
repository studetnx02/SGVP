// Documentación OpenAPI 3 de la API del SGVP. La sirve Swagger UI en /api/docs
// (ver app.js). Al agregar o cambiar una ruta, actualizar también este archivo.

const errores = {
  400: { description: 'Datos incompletos o inválidos', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
  401: { description: 'Sin token o token inválido', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
  403: { description: 'El rol no tiene permiso', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
  404: { description: 'No existe', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
  409: { description: 'Conflicto con el estado actual (horario tomado, ya pagada, etc.)', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
  429: {
    description: 'Cuenta o equipo bloqueados por intentos fallidos',
    content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' }, example: { mensaje: 'La cuenta está bloqueada por demasiados intentos fallidos. Intenta de nuevo en 15 minutos.' } } },
  },
};

// Respuesta OK + los errores que aplican a la ruta.
const respuestas = (ok, ...codigos) => ({
  ...ok,
  ...Object.fromEntries(codigos.map((codigo) => [codigo, errores[codigo]])),
});
const ok = (codigo, descripcion, schema) => ({
  [codigo]: { description: descripcion, ...(schema ? { content: { 'application/json': { schema } } } : {}) },
});
const ref = (nombre) => ({ $ref: `#/components/schemas/${nombre}` });
const lista = (nombre) => ({ type: 'array', items: ref(nombre) });
const cuerpo = (schema, ejemplo) => ({
  required: true,
  content: { 'application/json': { schema, ...(ejemplo ? { example: ejemplo } : {}) } },
});
const param = (nombre, ubicacion, descripcion, opciones = {}) => ({
  name: nombre,
  in: ubicacion,
  description: descripcion,
  required: ubicacion === 'path' || Boolean(opciones.required),
  schema: { type: opciones.type || 'string', ...(opciones.format ? { format: opciones.format } : {}) },
  ...(opciones.example !== undefined ? { example: opciones.example } : {}),
});
const idCita = param('id', 'path', 'Número de la cita', { type: 'integer', example: 36 });
const privado = [{ bearerAuth: [] }];

module.exports = {
  openapi: '3.0.3',
  info: {
    title: 'SGVP – API de la Veterinaria Paraíso',
    version: '1.0.0',
    description: [
      'API del Sistema de Gestión Veterinaria Paraíso (Express + PostgreSQL en Neon).',
      '',
      '**Cómo probar las rutas privadas:** ejecuta `POST /api/auth/login`, copia el `token` de la respuesta,',
      'pulsa **Authorize** (arriba a la derecha) y pégalo. Desde ahí las rutas con candado envían el token.',
      '',
      '**Roles:** administrador, recepcionista y veterinario. El groomer no inicia sesión (recepción registra su trabajo).',
      'Sin token las rutas privadas responden **401**; con un rol sin permiso, **403**.',
    ].join('\n'),
  },
  servers: [{ url: '/', description: 'Este servidor' }],
  tags: [
    { name: 'Sistema' },
    { name: 'Autenticación' },
    { name: 'Servicios' },
    { name: 'Disponibilidad', description: 'Horarios libres por grupo de profesionales (públicas)' },
    { name: 'Citas', description: 'Reserva web, agenda, mostrador y reprogramación' },
    { name: 'Atención y cobro', description: 'El veterinario registra lo clínico; recepción cierra y cobra' },
    { name: 'Clientes y mascotas' },
    { name: 'Pagos y reportes' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'Token que devuelve POST /api/auth/login' },
    },
    schemas: {
      Error: { type: 'object', properties: { mensaje: { type: 'string', example: 'El horario ya no está disponible.' } } },
      Servicio: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 3 },
          nombre: { type: 'string', example: 'Baño y corte' },
          descripcion: { type: 'string', example: 'Servicio de grooming completo' },
          precio: { type: 'number', example: 40 },
          duracion: { type: 'integer', description: 'Minutos', example: 60 },
          activo: { type: 'boolean', example: true },
          rol: { type: 'string', enum: ['VETERINARIO', 'GROOMER'], readOnly: true },
          ficha: { type: 'string', readOnly: true },
          reglaPropia: { type: 'boolean', readOnly: true, description: 'Si es true, el nombre no se puede cambiar' },
        },
      },
      Franja: {
        type: 'object',
        properties: {
          hora: { type: 'string', example: '10:00' },
          libre: { type: 'boolean', example: true },
          cupos: { type: 'integer', description: 'Profesionales del grupo libres en esa franja', example: 2 },
        },
      },
      Profesional: { type: 'object', properties: { id: { type: 'integer', example: 3 }, nombre: { type: 'string', example: 'Carla Salas' } } },
      Cita: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 36 },
          fecha: { type: 'string', format: 'date', example: '2026-11-03' },
          hora: { type: 'string', example: '14:30' },
          estado: { type: 'string', enum: ['PENDIENTE', 'CONFIRMADA', 'EN_ATENCION', 'ATENDIDA', 'CANCELADA'] },
          origen: { type: 'string', enum: ['WEB', 'MOSTRADOR'] },
          mascotaId: { type: 'integer' },
          servicioId: { type: 'integer' },
          veterinarioId: { type: 'integer' },
          mascota: { type: 'string', example: 'Vaca' },
          cliente: { type: 'string', example: 'Ana Pruebas' },
          servicio: { type: 'string', example: 'Consulta general' },
          precio: { type: 'number', example: 50 },
          veterinario: { type: 'string', example: 'Carla Salas' },
          ficha: { type: 'string', enum: ['CONSULTA', 'VACUNACION', 'DESPARASITACION', 'GROOMING'] },
          tieneAtencion: { type: 'boolean' },
          fechaAtencion: { type: 'string', format: 'date', nullable: true, description: 'Fecha real en que se registró la atención' },
          pagada: { type: 'boolean' },
        },
      },
      ReservaWeb: {
        type: 'object',
        required: ['cliente', 'mascota', 'servicioId', 'fecha', 'hora'],
        properties: {
          cliente: {
            type: 'object',
            required: ['nombre', 'celular', 'correo'],
            properties: { nombre: { type: 'string' }, celular: { type: 'string' }, correo: { type: 'string', format: 'email' } },
          },
          mascota: {
            type: 'object',
            required: ['nombre', 'especie'],
            properties: { nombre: { type: 'string' }, especie: { type: 'string' }, edad: { type: 'string' } },
          },
          servicioId: { type: 'integer' },
          fecha: { type: 'string', format: 'date' },
          hora: { type: 'string', example: '10:00' },
          veterinarioId: { type: 'integer', nullable: true, description: 'Opcional. Sin él se asigna al profesional libre con menos citas ese día' },
        },
      },
      Cliente: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          nombre: { type: 'string', example: 'Jorge Ramírez Soto' },
          nombres: { type: 'string', example: 'Jorge' },
          apellidos: { type: 'string', example: 'Ramírez Soto' },
          direccion: { type: 'string', nullable: true },
          celular: { type: 'string', example: '987654321' },
          correo: { type: 'string' },
          distrito: { type: 'string' },
          mascotas: { type: 'array', items: { type: 'string' } },
        },
      },
      Mascota: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          ficha: { type: 'string', example: 'M-0031' },
          nombre: { type: 'string' },
          especie: { type: 'string' },
          raza: { type: 'string' },
          edad: { type: 'string', example: '2 años' },
          peso: { type: 'string' },
          alergias: { type: 'string', example: 'Ninguna registrada' },
          sexo: { type: 'string', enum: ['M', 'H'], nullable: true },
          pesoKg: { type: 'number', nullable: true },
          fechaNacimiento: { type: 'string', format: 'date', nullable: true },
          razaRegistrada: { type: 'string', nullable: true },
          alergiasRegistradas: { type: 'string', nullable: true },
          dueno: ref('Cliente'),
        },
      },
      Pago: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          fecha: { type: 'string', format: 'date', description: 'Hora de Lima' },
          cliente: { type: 'string' },
          mascota: { type: 'string' },
          concepto: { type: 'string', example: 'Baño y corte (promo 2x1)' },
          metodoPago: { type: 'string', enum: ['EFECTIVO', 'YAPE_PLIN', 'TARJETA'] },
          total: { type: 'number' },
        },
      },
    },
  },
  paths: {
    '/api/salud': {
      get: { tags: ['Sistema'], summary: 'Comprueba que la API está encendida', responses: ok(200, 'API en línea', { type: 'object', example: { ok: true } }) },
    },

    '/api/auth/login': {
      post: {
        tags: ['Autenticación'],
        summary: 'Inicia sesión y devuelve el token JWT',
        description:
          'Tras **3 contraseñas incorrectas seguidas** con el mismo correo, la cuenta queda bloqueada **15 minutos** (responde 429 aunque luego se escriba la clave correcta). También se bloquea por 15 minutos el equipo (IP) que acumule 10 fallos. Mientras no se bloquea, el 401 indica cuántos intentos quedan.',
        requestBody: cuerpo(
          { type: 'object', required: ['correo', 'clave'], properties: { correo: { type: 'string' }, clave: { type: 'string', format: 'password' } } },
          { correo: 'recepcion@veterinariaparaiso.pe', clave: 'tu-contraseña' }
        ),
        responses: respuestas(
          ok(200, 'Sesión iniciada', {
            type: 'object',
            properties: {
              token: { type: 'string' },
              usuario: { type: 'object', properties: { id: { type: 'integer' }, nombre: { type: 'string' }, correo: { type: 'string' }, rol: { type: 'string' } } },
            },
          }),
          400, 401, 403, 429
        ),
      },
    },

    '/api/servicios': {
      get: {
        tags: ['Servicios'],
        summary: 'Catálogo de servicios activos (público)',
        description: 'Con sesión de administrador y `?todos=1` incluye los desactivados (pantalla de servicios). Cada servicio indica quién lo atiende (`rol`) y si tiene reglas propias.',
        parameters: [param('todos', 'query', 'Usar 1 para incluir los desactivados (solo administrador)', { example: '1' })],
        responses: ok(200, 'Servicios', lista('Servicio')),
      },
      post: {
        tags: ['Servicios'],
        summary: 'Crea un servicio (administrador)',
        description: 'Precio mayor que 0 y duración entera entre 5 y 480 minutos.',
        security: privado,
        requestBody: cuerpo(ref('Servicio'), { nombre: 'Corte de uñas', descripcion: 'Corte y limado', precio: 20, duracion: 20 }),
        responses: respuestas(ok(201, 'Servicio creado', ref('Servicio')), 400, 401, 403),
      },
    },
    '/api/servicios/{id}': {
      put: {
        tags: ['Servicios'],
        summary: 'Actualiza un servicio (administrador)',
        description: 'Campos parciales. `activo: true` reactiva un servicio desactivado. Los servicios con reglas propias no se pueden renombrar.',
        security: privado,
        parameters: [param('id', 'path', 'Número del servicio', { type: 'integer' })],
        requestBody: cuerpo(ref('Servicio'), { precio: 45 }),
        responses: respuestas(ok(200, 'Servicio actualizado', ref('Servicio')), 401, 403, 404),
      },
      delete: {
        tags: ['Servicios'],
        summary: 'Desactiva un servicio (administrador)',
        security: privado,
        parameters: [param('id', 'path', 'Número del servicio', { type: 'integer' })],
        responses: respuestas(ok(200, 'Servicio desactivado', ref('Servicio')), 401, 403, 404),
      },
    },

    '/api/disponibilidad': {
      get: {
        tags: ['Disponibilidad'],
        summary: 'Horarios del día con sus cupos',
        description:
          'Lunes a sábado de 9:00 a 19:00, en franjas de 30 minutos y con la duración del servicio. Sin `profesional`, cada franja tiene tantos cupos como profesionales del grupo sigan libres; con `profesional`, se calcula solo su agenda. Hoy no se ofrecen las franjas que ya empezaron.',
        parameters: [
          param('fecha', 'query', 'Día a consultar', { required: true, format: 'date', example: '2026-11-04' }),
          param('servicio', 'query', 'Número del servicio', { type: 'integer', example: 3 }),
          param('profesional', 'query', 'Número del profesional (opcional)', { type: 'integer' }),
        ],
        responses: respuestas(ok(200, 'Franjas del día', lista('Franja')), 400, 404),
      },
    },
    '/api/disponibilidad/profesionales': {
      get: {
        tags: ['Disponibilidad'],
        summary: 'Profesionales activos que atienden un servicio',
        parameters: [param('servicio', 'query', 'Número del servicio', { type: 'integer', example: 1 })],
        responses: ok(200, 'Profesionales', lista('Profesional')),
      },
    },

    '/api/citas': {
      post: {
        tags: ['Citas'],
        summary: 'Reserva web (pública)',
        description: 'Crea al cliente y a la mascota si no existen. Vuelve a validar el horario dentro de la transacción: si otra reserva ganó el cupo responde 409 "El horario ya no está disponible."',
        requestBody: cuerpo(ref('ReservaWeb'), {
          cliente: { nombre: 'José Quispe', celular: '987654321', correo: 'jose.quispe@gmail.com' },
          mascota: { nombre: 'Rocky', especie: 'Perro', edad: '3 años' },
          servicioId: 3,
          fecha: '2026-11-04',
          hora: '10:00',
        }),
        responses: respuestas(ok(201, 'Cita creada en estado PENDIENTE con origen WEB', ref('Cita')), 400, 404, 409),
      },
      get: {
        tags: ['Citas'],
        summary: 'Citas de un día o de un periodo (el veterinario solo ve las suyas)',
        description: 'Obligatorio: `fecha` o el periodo `desde` + `hasta` (máximo 92 días). Estado y profesional opcionales. Todo se filtra en SQL (índice fecha + estado).',
        security: privado,
        parameters: [
          param('fecha', 'query', 'Día', { format: 'date', example: '2026-11-24' }),
          param('desde', 'query', 'Inicio del periodo', { format: 'date' }),
          param('hasta', 'query', 'Fin del periodo', { format: 'date' }),
          param('estado', 'query', 'PENDIENTE, CONFIRMADA, EN_ATENCION, ATENDIDA o CANCELADA'),
          param('veterinario', 'query', 'Filtrar por profesional', { type: 'integer' }),
        ],
        responses: respuestas(ok(200, 'Citas', lista('Cita')), 400, 401),
      },
    },
    '/api/citas/resumen': {
      get: {
        tags: ['Citas'],
        summary: 'Indicadores del día (total, pendientes, atendidas)',
        security: privado,
        parameters: [param('fecha', 'query', 'Día', { required: true, format: 'date', example: '2026-11-03' })],
        responses: respuestas(ok(200, 'Resumen', { type: 'object', example: { total: 3, pendientes: 1, atendidas: 2 } }), 400, 401),
      },
    },
    '/api/citas/mostrador': {
      post: {
        tags: ['Citas'],
        summary: 'Cita registrada en recepción',
        security: privado,
        requestBody: cuerpo(
          {
            type: 'object',
            required: ['mascotaId', 'servicioId', 'fecha', 'hora'],
            properties: {
              mascotaId: { type: 'integer' },
              servicioId: { type: 'integer' },
              veterinarioId: { type: 'integer', nullable: true },
              fecha: { type: 'string', format: 'date' },
              hora: { type: 'string' },
              estado: { type: 'string', enum: ['PENDIENTE', 'CONFIRMADA'] },
            },
          },
          { mascotaId: 1, servicioId: 1, fecha: '2026-11-04', hora: '11:00', estado: 'CONFIRMADA' }
        ),
        responses: respuestas(ok(201, 'Cita creada con origen MOSTRADOR', ref('Cita')), 400, 401, 403, 409),
      },
    },
    '/api/citas/{id}': {
      put: {
        tags: ['Citas'],
        summary: 'Reprograma o cambia el estado (recepción)',
        description: 'Al cambiar fecha u hora valida el horario contra el grupo: mantiene al profesional si sigue libre y, si no, asigna a otro. ATENDIDA no se pone aquí (solo al cobrar).',
        security: privado,
        parameters: [idCita],
        requestBody: cuerpo(
          {
            type: 'object',
            properties: {
              fecha: { type: 'string', format: 'date' },
              hora: { type: 'string' },
              estado: { type: 'string', enum: ['PENDIENTE', 'CONFIRMADA', 'EN_ATENCION', 'CANCELADA'] },
              veterinarioId: { type: 'integer' },
            },
          },
          { fecha: '2026-11-04', hora: '15:00' }
        ),
        responses: respuestas(ok(200, 'Cita actualizada', ref('Cita')), 400, 401, 403, 404, 409),
      },
    },

    '/api/citas/{id}/atencion': {
      get: {
        tags: ['Atención y cobro'],
        summary: 'Datos de la cita para registrarla o cerrarla',
        description: 'Devuelve la cita, la mascota, la atención registrada (si existe) y, para recepción, los datos del cobro y si aplica la promo 2x1.',
        security: privado,
        parameters: [idCita],
        responses: respuestas(ok(200, 'Datos de la cita'), 401, 403, 404),
      },
      post: {
        tags: ['Atención y cobro'],
        summary: 'El veterinario registra lo clínico de su cita',
        description: 'Solo el veterinario asignado y desde el día de la cita. Campos según el servicio: consulta/control (`diagnostico` obligatorio), vacunación (`vacuna`, `motivo` RUTINARIA o ENFERMEDAD, `proximaDosis`) o desparasitación (`producto`, `dosis`).',
        security: privado,
        parameters: [idCita],
        requestBody: cuerpo(
          {
            type: 'object',
            properties: {
              diagnostico: { type: 'string' },
              tratamiento: { type: 'string' },
              indicaciones: { type: 'string' },
              proximoControl: { type: 'string', format: 'date' },
              vacuna: { type: 'string' },
              motivo: { type: 'string', enum: ['RUTINARIA', 'ENFERMEDAD'] },
              proximaDosis: { type: 'string', format: 'date' },
              producto: { type: 'string' },
              dosis: { type: 'string' },
            },
          },
          { diagnostico: 'Otitis externa leve', tratamiento: 'Otomax 5 gotas cada 12 h por 7 días' }
        ),
        responses: respuestas(ok(201, 'Atención registrada'), 400, 401, 403, 404, 409),
      },
    },
    '/api/citas/{id}/cobro': {
      post: {
        tags: ['Atención y cobro'],
        summary: 'Recepción cobra y marca atendida',
        description: 'El servicio se cobra a precio de catálogo (0 con la promo 2x1) más los extras; el total lo calcula el servidor. `marcarAtendida: false` solo en baño y corte (cobro por adelantado).',
        security: privado,
        parameters: [idCita],
        requestBody: cuerpo(
          {
            type: 'object',
            required: ['metodoPago'],
            properties: {
              metodoPago: { type: 'string', enum: ['EFECTIVO', 'YAPE_PLIN', 'TARJETA'] },
              extras: {
                type: 'array',
                items: { type: 'object', properties: { descripcion: { type: 'string' }, cantidad: { type: 'integer' }, precio: { type: 'number' } } },
              },
              observaciones: { type: 'string', description: 'Observaciones del groomer (baño y corte)' },
              aplicarPromo: { type: 'boolean' },
              marcarAtendida: { type: 'boolean', default: true },
            },
          },
          { metodoPago: 'YAPE_PLIN', extras: [{ descripcion: 'Otomax 15 ml', cantidad: 1, precio: 28 }] }
        ),
        responses: respuestas(ok(201, 'Cobro registrado'), 400, 401, 403, 404, 409),
      },
    },
    '/api/citas/{id}/atendida': {
      post: {
        tags: ['Atención y cobro'],
        summary: 'Marca atendido un baño cobrado por adelantado',
        security: privado,
        parameters: [idCita],
        requestBody: cuerpo({ type: 'object', properties: { observaciones: { type: 'string' } } }, { observaciones: 'Piel sensible en el lomo' }),
        responses: respuestas(ok(200, 'Cita atendida'), 401, 403, 404, 409),
      },
    },

    '/api/clientes': {
      get: {
        tags: ['Clientes y mascotas'],
        summary: 'Lista de clientes con sus mascotas (sin búsqueda, máximo 50)',
        security: privado,
        parameters: [param('buscar', 'query', 'Nombre o celular')],
        responses: respuestas(ok(200, 'Clientes', lista('Cliente')), 401),
      },
      post: {
        tags: ['Clientes y mascotas'],
        summary: 'Registra un cliente (recepción)',
        description: 'Celular obligatorio de 9 dígitos que empiece con 9; correo opcional con formato válido.',
        security: privado,
        requestBody: cuerpo({
            type: 'object',
            required: ['nombres', 'apellidos', 'celular'],
            properties: {
              nombres: { type: 'string' },
              apellidos: { type: 'string' },
              celular: { type: 'string', description: '9 dígitos, empieza con 9' },
              correo: { type: 'string', format: 'email' },
              direccion: { type: 'string' },
            },
          },
          { nombres: 'María', apellidos: 'Torres Quispe', celular: '912345678', correo: 'maria@gmail.com', direccion: 'Lima' }
        ),
        responses: respuestas(ok(201, 'Cliente creado', ref('Cliente')), 400, 401, 403),
      },
    },
    '/api/clientes/{id}': {
      put: {
        tags: ['Clientes y mascotas'],
        summary: 'Edita un cliente (recepción)',
        security: privado,
        parameters: [param('id', 'path', 'Número del cliente', { type: 'integer' })],
        requestBody: cuerpo({
            type: 'object',
            required: ['nombres', 'apellidos', 'celular'],
            properties: {
              nombres: { type: 'string' },
              apellidos: { type: 'string' },
              celular: { type: 'string', description: '9 dígitos, empieza con 9' },
              correo: { type: 'string', format: 'email' },
              direccion: { type: 'string' },
            },
          },
          { nombres: 'María', apellidos: 'Torres Quispe', celular: '912345678', correo: 'maria@gmail.com', direccion: 'Miraflores' }
        ),
        responses: respuestas(ok(200, 'Cliente actualizado', ref('Cliente')), 400, 401, 403, 404),
      },
    },
    '/api/mascotas': {
      get: {
        tags: ['Clientes y mascotas'],
        summary: 'Lista de mascotas (sin búsqueda, máximo 50)',
        security: privado,
        parameters: [param('buscar', 'query', 'Nombre de la mascota o del dueño')],
        responses: respuestas(ok(200, 'Mascotas', lista('Mascota')), 401),
      },
      post: {
        tags: ['Clientes y mascotas'],
        summary: 'Registra una mascota (recepción)',
        security: privado,
        requestBody: cuerpo(
          {
            type: 'object',
            required: ['clienteId', 'nombre', 'especie'],
            properties: {
              clienteId: { type: 'integer' },
              nombre: { type: 'string' },
              especie: { type: 'string' },
              raza: { type: 'string' },
              sexo: { type: 'string', enum: ['M', 'H'] },
              edad: { type: 'string', description: 'Texto como "3 años" o "6 meses" (alternativa a fechaNacimiento)' },
              fechaNacimiento: { type: 'string', format: 'date' },
              pesoKg: { type: 'number', description: 'Mayor que 0' },
              alergias: { type: 'string' },
            },
          },
          { clienteId: 1, nombre: 'Luna', especie: 'Gato', sexo: 'H', edad: '2 años', pesoKg: 4.2, alergias: 'Penicilina' }
        ),
        responses: respuestas(ok(201, 'Mascota creada', ref('Mascota')), 400, 401, 403, 404),
      },
    },
    '/api/mascotas/{id}': {
      put: {
        tags: ['Clientes y mascotas'],
        summary: 'Completa o corrige la ficha (recepción o veterinario)',
        description: 'Si no se envía `edad` ni `fechaNacimiento`, se conserva la fecha de nacimiento registrada.',
        security: privado,
        parameters: [param('id', 'path', 'Número de la mascota', { type: 'integer' })],
        requestBody: cuerpo(
          { type: 'object', required: ['nombre', 'especie'], properties: {
              clienteId: { type: 'integer' },
              nombre: { type: 'string' },
              especie: { type: 'string' },
              raza: { type: 'string' },
              sexo: { type: 'string', enum: ['M', 'H'] },
              edad: { type: 'string', description: 'Texto como "3 años" o "6 meses" (alternativa a fechaNacimiento)' },
              fechaNacimiento: { type: 'string', format: 'date' },
              pesoKg: { type: 'number', description: 'Mayor que 0' },
              alergias: { type: 'string' },
            } },
          { nombre: 'Luna', especie: 'Gato', raza: 'Mestiza', sexo: 'H', pesoKg: 4.5, alergias: 'Penicilina' }
        ),
        responses: respuestas(ok(200, 'Mascota actualizada', ref('Mascota')), 400, 401, 403, 404),
      },
      get: {
        tags: ['Clientes y mascotas'],
        summary: 'Ficha de la mascota (con alergias y dueño)',
        security: privado,
        parameters: [param('id', 'path', 'Número de la mascota', { type: 'integer' })],
        responses: respuestas(ok(200, 'Mascota', ref('Mascota')), 401, 404),
      },
    },
    '/api/mascotas/{id}/historial': {
      get: {
        tags: ['Clientes y mascotas'],
        summary: 'Historial clínico: atenciones y vacunas',
        security: privado,
        parameters: [param('id', 'path', 'Número de la mascota', { type: 'integer' })],
        responses: respuestas(ok(200, 'Historial'), 401),
      },
    },
    '/api/usuarios/personal': {
      get: { tags: ['Clientes y mascotas'], summary: 'Veterinarios y groomers activos', security: privado, responses: respuestas(ok(200, 'Personal'), 401) },
    },
    '/api/atenciones': {
      get: {
        tags: ['Atención y cobro'],
        summary: 'Historial general de atenciones de un periodo',
        security: privado,
        parameters: [
          param('desde', 'query', 'Inicio del periodo (fecha de la atención)', { required: true, format: 'date' }),
          param('hasta', 'query', 'Fin del periodo', { required: true, format: 'date' }),
        ],
        responses: respuestas(ok(200, 'Atenciones'), 400, 401),
      },
    },

    '/api/pagos': {
      get: {
        tags: ['Pagos y reportes'],
        summary: 'Comprobantes cobrados en un periodo (recepción y administrador)',
        security: privado,
        parameters: [
          param('desde', 'query', 'Inicio del periodo (fecha del pago, hora de Lima)', { required: true, format: 'date' }),
          param('hasta', 'query', 'Fin del periodo', { required: true, format: 'date' }),
        ],
        responses: respuestas(ok(200, 'Pagos', lista('Pago')), 400, 401, 403),
      },
    },
    '/api/pagos/pendientes': {
      get: {
        tags: ['Pagos y reportes'],
        summary: 'Citas listas para cobrar',
        security: privado,
        parameters: [param('hasta', 'query', 'Hasta qué fecha', { required: true, format: 'date', example: '2026-11-02' })],
        responses: respuestas(ok(200, 'Pendientes de cobro'), 400, 401, 403),
      },
    },
    '/api/reportes/resumen': {
      get: {
        tags: ['Pagos y reportes'],
        summary: 'Indicadores generales (administrador)',
        description: 'Sin fechas: todo el historial. Con `desde` y `hasta` (las dos), cada indicador se filtra por su fecha: citas, atenciones y pagos (hora de Lima). Ticket promedio = ingresos ÷ pagos del periodo.',
        security: privado,
        parameters: [
          param('desde', 'query', 'Inicio del periodo', { format: 'date' }),
          param('hasta', 'query', 'Fin del periodo', { format: 'date' }),
        ],
        responses: respuestas(ok(200, 'Resumen'), 401, 403),
      },
    },
    '/api/recordatorios/pendientes': {
      get: {
        tags: ['Pagos y reportes'],
        summary: 'Recordatorios pendientes (recepción)',
        description: 'Citas CONFIRMADAS de mañana y vacunas cuya próxima dosis vence en los próximos 7 días (hora de Lima), que todavía no tienen un recordatorio ENVIADO.',
        security: privado,
        responses: respuestas(ok(200, 'Pendientes de recordatorio', { type: 'object', properties: { citas: { type: 'array', items: { type: 'object' } }, vacunas: { type: 'array', items: { type: 'object' } } } }), 401, 403),
      },
    },
    '/api/recordatorios/enviar': {
      post: {
        tags: ['Pagos y reportes'],
        summary: 'Envía los recordatorios pendientes por correo (recepción)',
        description: 'Envía cada recordatorio por SMTP y lo registra en la tabla recordatorio (ENVIADO o FALLIDO). Las filas PROGRAMADO/FALLIDO existentes se completan, no se duplican. 409 si ya hay un envío en curso.',
        security: privado,
        responses: respuestas(ok(200, 'Resultado del envío', { type: 'object', example: { enviados: 2, fallidos: 0, detalle: [{ tipo: 'VACUNA', mascota: 'Luna', correo: 'cliente@correo.com', enviado: true }] } }), 401, 403, 409),
      },
    },
  },
};
