// Configuración de Express: middlewares, rutas y manejo de errores.
// El servidor (src/server.js) solo levanta esta app en un puerto.

const express = require('express');
const cors = require('cors');
const pino = require('pino');
const pinoHttp = require('pino-http');
const swaggerUi = require('swagger-ui-express');
const ErrorHttp = require('./utils/ErrorHttp');
const especificacionApi = require('./docs/openapi');
const { metricsMiddleware } = require('./metrics');

const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  redact: ['req.headers.authorization', 'req.headers.cookie', 'req.body.clave', 'req.body.password'],
  ...(process.env.NODE_ENV !== 'production' && {
    transport: { target: 'pino/file', options: { destination: 1 } },
  }),
});

const authRoutes = require('./routes/auth.routes');
const serviciosRoutes = require('./routes/servicios.routes');
const usuariosRoutes = require('./routes/usuarios.routes');
const clientesRoutes = require('./routes/clientes.routes');
const mascotasRoutes = require('./routes/mascotas.routes');
const citasRoutes = require('./routes/citas.routes');
const disponibilidadRoutes = require('./routes/disponibilidad.routes');
const atencionesRoutes = require('./routes/atenciones.routes');
const pagosRoutes = require('./routes/pagos.routes');
const reportesRoutes = require('./routes/reportes.routes');
const recordatoriosRoutes = require('./routes/recordatorios.routes');

const app = express();

// En Render las peticiones llegan a través de su proxy: así req.ip es la IP real
// del visitante (la usa el bloqueo por intentos fallidos de login).
app.set('trust proxy', 1);

// CORS_ORIGIN admite varios orígenes separados por coma (por ejemplo, el front
// publicado y el de desarrollo): "https://sgvp-web.onrender.com,http://localhost:5180".
const origenesPermitidos = (process.env.CORS_ORIGIN || 'http://localhost:5180')
  .split(',')
  .map((origen) => origen.trim())
  .filter(Boolean);
app.use(cors({ origin: origenesPermitidos }));
app.use(express.json());
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ mensaje: 'JSON inválido en el cuerpo de la solicitud.' });
  }
  next(err);
});
app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === '/healthz' || req.url === '/readyz' } }));
app.use(metricsMiddleware);

app.get('/healthz', (req, res) => res.json({ status: 'ok' }));
app.get('/readyz', (req, res) => res.json({ status: 'ok' }));
app.get('/api/salud', (req, res) => res.json({ ok: true }));

// Documentación interactiva (Swagger UI). La raíz redirige ahí para que abrir
// la URL de la API muestre algo útil en vez de "la ruta no existe".
app.get('/api/docs.json', (req, res) => res.json(especificacionApi));
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(especificacionApi, {
  customSiteTitle: 'SGVP – Documentación de la API',
  swaggerOptions: { persistAuthorization: true },
}));
app.get('/', (req, res) => res.redirect('/api/docs'));

app.use('/api/auth', authRoutes);
app.use('/api/servicios', serviciosRoutes);
app.use('/api/usuarios', usuariosRoutes);
app.use('/api/clientes', clientesRoutes);
app.use('/api/mascotas', mascotasRoutes);
app.use('/api/citas', citasRoutes);
app.use('/api/disponibilidad', disponibilidadRoutes);
app.use('/api/atenciones', atencionesRoutes);
app.use('/api/pagos', pagosRoutes);
app.use('/api/reportes', reportesRoutes);
app.use('/api/recordatorios', recordatoriosRoutes);

// Ruta no encontrada.
app.use((req, res) => {
  res.status(404).json({ mensaje: 'La ruta solicitada no existe.' });
});

// Manejador de errores centralizado: todo controlador async que lanza un
// error (o que rechaza una promesa) termina aquí gracias a Express 5.
app.use((error, req, res, next) => {
  if (error instanceof ErrorHttp) {
    return res.status(error.status).json({ mensaje: error.message });
  }

  // Última barrera: un dato con formato inválido que llegó hasta PostgreSQL
  // (número, fecha u hora mal escritos, código PG 22xxx) es un error del pedido, no del servidor.
  if (error.code && error.code.startsWith('22')) {
    return res.status(400).json({ mensaje: 'Uno de los datos enviados no tiene un formato válido.' });
  }

  // Restricciones de la base de datos que no alcanzamos a traducir antes (código PG 23xxx).
  if (error.code && error.code.startsWith('23')) {
    return res.status(409).json({ mensaje: 'La operación no cumple una regla de la base de datos.' });
  }

  req.log.error(error, 'Unhandled error');
  res.status(500).json({ mensaje: 'Ocurrió un error inesperado en el servidor.' });
});

app.logger = logger;
module.exports = app;
