# SGVP – Sistema de Gestión Veterinaria Paraíso

[![CI](https://github.com/studetnx02/SGVP/actions/workflows/ci.yaml/badge.svg)](https://github.com/studetnx02/SGVP/actions/workflows/ci.yaml)

Sistema de citas y atención de la **Veterinaria Paraíso – Pet Shop** (Lima).
Proyecto final del curso integrador.

El proyecto tiene dos partes en el mismo repositorio:

- **Front** (React + Vite) en la raíz — las pantallas.
- **Back** (Express + PostgreSQL) en `server/` — la API REST contra la base de datos en Neon.

## Cómo correrlo

Hacen falta **dos terminales**, una para cada parte.

### 1. API (carpeta `server/`)

```bash
cd server
npm install
npm run dev
```

Queda escuchando en **http://localhost:4000**.
Necesita un archivo `server/.env`; parte de `server/.env.example` y completa los valores
(la cadena `DATABASE_URL` de Neon, el `JWT_SECRET` y la clave de demo).

### 2. Front (carpeta raíz)

```bash
npm install
npm run dev
```

Abre **http://localhost:5180**. La app arranca en `/login`.
La URL de la API se lee de `VITE_API_URL` (archivo `.env` de la raíz); por defecto es
`http://localhost:4000`.

Otros comandos del front: `npm run build` y `npm run preview`.

### Antes de la primera demo: claves de los usuarios

El script `sgvp_bd.sql` dejó en la tabla `usuario` un hash de ejemplo que no corresponde a
ninguna contraseña usable. Para poder entrar, se ejecuta **una sola vez**:

```bash
cd server
npm run reset-claves
```

Eso le pone a los 5 usuarios la contraseña que esté en `DEMO_PASSWORD` dentro de `server/.env`.

### Datos de demostración

Para que la agenda, los reportes y los recordatorios tengan datos el día de la sustentación:

```bash
cd server
npm run sembrar-demo                 # siembra si todavía no hay datos demo
npm run sembrar-demo -- --reiniciar  # los borra y los vuelve a sembrar con las fechas de hoy
```

Crea 10 clientes, 13 mascotas y 21 citas alrededor de **hoy** (hora de Lima): pasadas atendidas
y cobradas, de hoy en distintos estados y futuras, con los 5 servicios y los 3 profesionales.
Incluye una vacuna que vence en 3 días y dos citas confirmadas para mañana (para mostrar los
recordatorios) y una promo 2x1. Los clientes demo tienen correos `@example.com`: los correos que
se les envían no llegan a nadie. Para mostrar un correo real, edita el correo de un cliente demo
desde *Clientes*.

### Tildes de los datos semilla

El script `sgvp_bd.sql` cargó los textos sin tildes ni "ñ" (`Banio y corte`, `Vacunacion`,
`Pedro Nunez`…). Para dejarlos bien escritos:

```bash
cd server
npm run corregir-textos
```

Se puede ejecutar las veces que haga falta. Si vuelves a correr `sgvp_bd.sql` desde cero,
ejecútalo otra vez después.

## Usuarios de prueba

Contraseña de todos: la que esté en `DEMO_PASSWORD` dentro de `server/.env` (no se escribe en
este README porque el repositorio es público). Tras 3 intentos fallidos seguidos, la cuenta queda
bloqueada 15 minutos.

| Rol | Correo | Qué puede hacer |
|---|---|---|
| Administrador | `admin@veterinariaparaiso.pe` | Todo lo de recepción, más reportes y servicios y precios |
| Recepcionista | `recepcion@veterinariaparaiso.pe` | Agenda, citas (mostrador, reprogramar, cancelar), clientes, mascotas, cierre y cobro, recordatorios |
| Veterinaria | `csalas@veterinariaparaiso.pe` | Solo sus citas: registro clínico (consulta, vacunación, desparasitación) y fichas (Carla Salas) |
| Veterinario | `drios@veterinariaparaiso.pe` | Igual que la anterior (Diego Ríos) |
| Groomer | `pnunez@veterinariaparaiso.pe` | **No usa el sistema**: cuenta para los cupos de baño y corte; recepción registra su trabajo (Pedro Núñez) |

El **cliente no necesita usuario**: entra directo a `/reservar` o usa el enlace del login.

> La sesión y el token JWT viven en memoria (contexto de React). Si recargas la página hay que
> volver a entrar, pero los datos ya no se pierden: todo queda guardado en la base de datos.

## Pantallas

| Ruta | Acceso | Pantalla |
|---|---|---|
| `/reservar` | Pública | Reserva del cliente: 3 pasos (servicio, datos, confirmación) con el panel de horarios siempre visible |
| `/login` | Pública | Inicio de sesión del personal |
| `/agenda` | Personal | Agenda del día con indicadores; recepción además registra citas, cobra y envía recordatorios |
| `/citas` | Recepción | Citas por periodo y estado: cambiar estado, reprogramar, ver la fecha real de atención |
| `/citas/:id/cierre` | Recepción | Atención y cobro: marcar atendida, cobrar (o cobrar el baño por adelantado), promo 2x1 |
| `/clientes` | Recepción | Clientes: búsqueda, nuevo, editar y registrar mascotas |
| `/mascotas` · `/mascotas/:id` | Personal | Mascotas y ficha: alergias, historial, vacunas próximas a vencer, editar ficha |
| `/historiales` | Personal | Historial general de atenciones por periodo |
| `/atenciones/nueva?cita=` | Veterinario | Registro clínico según el servicio de la cita |
| `/pagos` | Recepción | Pendientes de cobro y comprobantes por periodo |
| `/reportes` | Administrador | Indicadores por periodo: ingresos, servicios, métodos de pago, producción |
| `/servicios` | Administrador | Servicios y precios: crear, editar, desactivar y reactivar |

## Endpoints de la API

La documentación completa e interactiva está en **Swagger**: `http://localhost:4000/api/docs`
(en producción, `https://sgvp.onrender.com/api/docs`). Ahí se puede iniciar sesión con
**Authorize** y probar cada ruta. La especificación OpenAPI está en `/api/docs.json`.

Los estados y métodos de pago viajan con los valores de la base de datos
(`PENDIENTE`, `EFECTIVO`, …); `src/services/api.js` los traduce a los textos que muestran
las pantallas (`Pendiente`, `Efectivo`, …).

| Método y ruta | Acceso | Para qué |
|---|---|---|
| `POST /api/auth/login` | Pública | Valida con bcrypt y devuelve el JWT; bloqueo tras 3 intentos fallidos |
| `GET /api/servicios` | Pública | Servicios activos (`?todos=1` con sesión de administrador incluye los desactivados) |
| `POST/PUT/DELETE /api/servicios/:id` | ADMINISTRADOR | Servicios y precios (el DELETE desactiva, no borra) |
| `GET /api/disponibilidad?fecha=&servicio=&profesional=` | Pública | Franjas del día con cupos por grupo de profesionales |
| `GET /api/disponibilidad/profesionales?servicio=` | Pública | Profesionales que atienden el servicio |
| `POST /api/citas` | Pública | Reserva web (crea cliente y mascota si no existen); 409 si el horario ya se tomó |
| `GET /api/citas?fecha=` o `?desde=&hasta=` (+ `estado`, `veterinario`) | Con sesión | Citas de un día o periodo (el veterinario solo ve las suyas) |
| `GET /api/citas/resumen?fecha=` | Con sesión | Indicadores del día |
| `POST /api/citas/mostrador` · `PUT /api/citas/:id` | Recepción | Registrar en mostrador; confirmar, reprogramar o cancelar |
| `GET /api/citas/:id/atencion` | Personal | Datos de la cita para registrarla o cerrarla |
| `POST /api/citas/:id/atencion` | VETERINARIO | Registro clínico de su cita (desde el día de la cita) |
| `POST /api/citas/:id/cobro` · `POST /api/citas/:id/atendida` | Recepción | Cobrar y marcar atendida / marcar atendido un baño cobrado por adelantado |
| `GET/POST /api/clientes` · `PUT /api/clientes/:id` | Con sesión / Recepción | Clientes (búsqueda con `?buscar=`) |
| `GET/POST /api/mascotas` · `GET/PUT /api/mascotas/:id` · `GET /api/mascotas/:id/historial` | Con sesión | Mascotas, ficha e historial (registrar: recepción; editar ficha: recepción o veterinario) |
| `GET /api/atenciones?desde=&hasta=` | Con sesión | Historial general por periodo |
| `GET /api/pagos?desde=&hasta=` · `GET /api/pagos/pendientes?hasta=` | Recepción | Comprobantes y pendientes de cobro |
| `GET /api/reportes/resumen?desde=&hasta=` | ADMINISTRADOR | Indicadores por periodo |
| `GET /api/recordatorios/pendientes` · `POST /api/recordatorios/enviar` | Recepción | Recordatorios de citas de mañana y vacunas que vencen en 7 días |
| `GET /api/usuarios/personal` | Con sesión | Veterinarios y groomers, para los selects |

## Correos

El sistema envía:

- la **confirmación de la cita** al reservar por la web, al registrarla en el mostrador y al reprogramarla;
- los **recordatorios** (citas confirmadas de mañana y vacunas que vencen en 7 días) cuando
  recepción pulsa *Recordatorios* en la agenda. Cada envío queda en la tabla `recordatorio`.

**Si no hay SMTP configurado, no se envía nada real.** Con las variables `SMTP_*` vacías, el
correo se guarda en un buzón de pruebas (Ethereal) y la consola imprime un enlace para verlo:

```
Correo: usando buzón de pruebas Ethereal (no se envía nada real).
Correo de prueba para jose@gmail.com: https://ethereal.email/message/XyZ...
```

Para enviar correos de verdad basta completar el `.env` (Gmail, Brevo u otro SMTP), sin tocar código:

```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=tucorreo@gmail.com
SMTP_PASS=la-clave-de-aplicacion-de-16-caracteres
CORREO_REMITENTE=Veterinaria Paraíso <tucorreo@gmail.com>
```

Con Gmail, la clave no es la del correo: se genera en *Cuenta de Google › Seguridad ›
Contraseñas de aplicación* (requiere la verificación en 2 pasos). Para comprobar la
configuración sin hacer una reserva: `cd server && npm run probar-correo`.

> Si el servidor de correo falla, la operación **igual se guarda**: el envío ocurre
> después de confirmar la transacción y solo se registra el error en la consola.

## Estructura del proyecto

```
src/                          FRONT
  componentes/                BarraSuperior, MenuLateral, TarjetaIndicador,
                              EtiquetaEstado, Tabla, Chip, Modal, Calendario, LayoutInterno
  contexto/SesionContexto.jsx Usuario y token JWT en memoria
  paginas/                    Una pantalla por archivo
  services/api.js             Única puerta de acceso a los datos (todas las llamadas fetch)
  utilidades/formato.js       Formato de soles y fechas
  styles.css                  Hoja de estilos (variables de color arriba)

server/                       BACK
  src/config/db.js            Pool de conexiones a PostgreSQL (SSL, que Neon exige)
  src/config/correo.js        Transporte de correo (Ethereal por defecto, SMTP real si se configura)
  src/middlewares/auth.js     Verificación del JWT y de rol
  src/routes/                 Una ruta por módulo
  src/controllers/            Leen la petición y responden
  src/services/               La lógica y las consultas SQL (siempre con $1, $2…)
  src/utils/                  Horarios, nombres, edades y el error con código HTTP
  src/config/reglasPorServicio.js  Quién atiende cada servicio, qué ficha se registra y la promo 2x1
  src/docs/openapi.js         Documentación de la API que muestra Swagger (/api/docs)
  scripts/reset-claves.js     Pone la clave de demo a los 5 usuarios
  scripts/corregir-textos.js  Arregla las tildes de los datos semilla
  scripts/sembrar-demo.js     Datos de demostración (npm run sembrar-demo)

docs/
  INCIDENCIAS.md              Fallas encontradas en las pruebas, causa, corrección y verificación
  consultas-verificacion.sql  SELECT para revisar en Neon lo que guardó cada operación
```

La base de datos **ya existe** en Neon (PostgreSQL 16) con las 10 tablas del script `sgvp_bd.sql`.
El backend no la recrea: solo la consulta respetando sus reglas (la restricción única
`(id_veterinario, fecha, hora)` contra citas cruzadas y los CHECK de estados, método de pago
y origen del recordatorio).

## Decisiones que conviene poder explicar

- **Sin ORM.** Se usa el paquete `pg` con un pool y consultas parametrizadas (`$1, $2…`),
  nunca concatenando strings, para evitar inyección SQL.
- **El total lo calcula el servidor.** Al registrar una atención se suman en el backend las
  líneas del detalle; el total que venga del navegador se ignora.
- **Una atención siempre pertenece a una cita** (la tabla lo exige). Si llega una mascota sin
  cita, recepción la registra primero en el mostrador; si llega antes de su día, se reprograma
  para hoy. No se atiende una cita antes de su fecha.
- **Cada rol hace su parte.** El veterinario registra lo clínico de sus citas; recepción marca
  atendida y cobra; el groomer no usa el sistema. La API lo exige por rol (403).
- **Disponibilidad por grupo.** La capacidad de cada horario es el número de profesionales activos
  que atienden el servicio; la cita se asigna al que está libre. Dos reservas simultáneas al
  mismo cupo: una entra y la otra recibe 409 (bloqueo en la transacción más la restricción única).
- **Hora de Lima.** La base de datos está en GMT; las fechas del negocio (hoy, horas pasadas,
  fecha de pagos) se calculan en `America/Lima` (`server/src/utils/fechas.js`).
- **La ficha (`M-0001`) y la edad no son columnas.** La ficha se arma con el id y la edad se
  calcula desde `fecha_nacimiento`; en la reserva web, el texto libre ("3 años") se convierte a
  una fecha de nacimiento aproximada.
- **Los textos de las pantallas no cambiaron.** `src/services/api.js` traduce en ambos sentidos
  los estados (`EN_ATENCION` ↔ `En atención`) y los métodos de pago (`YAPE_PLIN` ↔ `Yape/Plin`).

## Identidad visual

Los colores están como variables CSS al inicio de `src/styles.css`:

| Variable | Color | Uso |
|---|---|---|
| `--azul` | `#016ca5` | Barra superior, menú activo, selección |
| `--azul-oscuro` | `#02547f` | Títulos y cifras |
| `--rosa` | `#d458a4` | Botones de acción principal |
| `--fondo` | `#f4f9fc` | Fondo de la aplicación |
| `--texto` | `#1f3345` | Texto general |
| `--borde` | `#d6e2df` | Bordes de tarjetas y tablas |

## Nota sobre el logo

El logo real está en `src/assets/logo.jpeg` (lo usan la barra superior, el login y la reserva)
y una copia en `public/logo.jpeg` sirve como ícono de la pestaña del navegador.
Si lo cambias, reemplaza **los dos archivos** conservando el nombre.

---

## Despliegue en Kubernetes

El sistema se despliega sobre un clúster local **k3d** (K3s en Docker) con Traefik como
Ingress Controller y TLS autofirmado vía cert-manager.

### Prerrequisitos

| Herramienta | Versión mínima |
|---|---|
| Docker | 24+ |
| k3d | 5.6+ |
| kubectl | 1.28+ |
| Helm | 3.13+ |
| kustomize | 5+ |

### Inicio rápido

```bash
# 1. Generar los secretos (crea server/.env.k8s y el Secret de K8s)
bash scripts/k8s/generar-secretos.sh

# 2. Construir las imágenes
docker build -t sgvp-api:local -f server/Dockerfile .
docker build -t sgvp-web:local -f Dockerfile .

# 3. Desplegar todo (clúster, cert-manager, monitoring, app)
bash scripts/k8s/deploy-local.sh
```

### Arquitectura

```
                        ┌──────────────────────────────────┐
   navegador ──HTTPS──▶ │  Traefik Ingress (sgvp.local)    │
                        └──────┬──────────────┬────────────┘
                               │              │
                        ┌──────▼─────┐  ┌─────▼──────┐
                        │  sgvp-web  │  │  sgvp-api   │
                        │  (nginx)   │  │  :4000 app  │
                        │  :80→8080  │  │  :9100 met  │
                        └────────────┘  └──────┬──────┘
                                               │
                                        ┌──────▼──────┐
                                        │   mailpit   │
                                        │  :1025 SMTP │
                                        │  :8025 UI   │
                                        └─────────────┘
   ┌─────────────────────────────────────────────────────┐
   │  monitoring namespace                               │
   │  Prometheus ◄── ServiceMonitor ──► sgvp-api:9100    │
   │  Grafana (dashboard SGVP – Overview)                │
   └─────────────────────────────────────────────────────┘
```

### URLs después del despliegue

| Servicio | URL | Notas |
|---|---|---|
| Aplicación web | `https://sgvp.local` | Requiere `sgvp.local` en `/etc/hosts` apuntando a `127.0.0.1` |
| Grafana | `kubectl -n monitoring port-forward svc/kube-prometheus-stack-grafana 3000:80` | Usuario: `admin` / contraseña del chart |
| Prometheus | `kubectl -n monitoring port-forward svc/kube-prometheus-stack-prometheus 9090:9090` | |
| Mailpit UI | `kubectl -n sgvp port-forward svc/mailpit 8025:8025` | Buzón de correos de prueba |

## Monitoreo y Observabilidad

### Métricas

La API expone métricas de Prometheus en el puerto **9100** usando `prom-client`:

- `http_requests_total` — contador de peticiones HTTP por método, ruta y código de estado
- `http_request_duration_seconds` — histograma de latencia
- Métricas por defecto de Node.js (memoria, event loop, GC)

Un **ServiceMonitor** en el namespace `sgvp` le indica a Prometheus que raspe `sgvp-api:9100`.

### Dashboard de Grafana

El dashboard **"SGVP -- Overview"** (uid: `sgvp-overview`) muestra:

- Tasa de peticiones por segundo
- Latencia p50/p95/p99
- Tasa de errores (5xx)
- Uso de memoria y CPU del pod

Se provisiona automáticamente como ConfigMap en el namespace `monitoring`.

### Alertas

El recurso **PrometheusRule** `sgvp-alerts` define 4 alertas:

| Alerta | Condición |
|---|---|
| `SgvpApiDown` | La API no responde por más de 1 minuto |
| `SgvpHighErrorRate` | Tasa de errores 5xx > 5% por 5 minutos |
| `SgvpHighLatency` | Latencia p95 > 2 segundos por 5 minutos |
| `SgvpPodRestarting` | Pod reiniciándose más de 3 veces en 15 minutos |

### Logs

La API usa **pino** para logging estructurado en JSON, compatible con herramientas
de análisis de logs de Kubernetes. Cada línea incluye timestamp, nivel, mensaje y
contexto de la petición.

## Escalabilidad y Autoescalado

El proyecto implementa Horizontal Pod Autoscaler (HPA) para escalar automáticamente los servicios bajo carga:

| Servicio | Métrica | Umbral | Min | Máx |
|----------|---------|--------|-----|-----|
| sgvp-api | CPU | 70% | 1 | 4 |
| sgvp-web | CPU | 70% | 2 | 6 |

### Verificar estado del HPA

```bash
kubectl -n sgvp get hpa
```

### Recursos asignados

| Servicio | CPU request | CPU limit | Mem request | Mem limit |
|----------|------------|-----------|-------------|-----------|
| sgvp-api | 100m | 500m | 128Mi | 256Mi |
| sgvp-web | 50m | 200m | 64Mi | 128Mi |

### Comportamiento de escalado

- **Scale-up:** Hasta 2 pods cada 60s, estabilización 30s
- **Scale-down:** 1 pod cada 60s, estabilización 120s (evita flapping)

## Validación

El directorio `scripts/validar/` contiene scripts de validación para verificar que el
despliegue está completo y funcionando correctamente.

### Ejecutar las validaciones

```bash
# Estado del clúster y los pods
bash scripts/validar/validar-cluster.sh

# Endpoints de la API y métricas
bash scripts/validar/validar-endpoints.sh

# Seguridad: NetworkPolicies, secrets, gitleaks
bash scripts/validar/validar-seguridad.sh
```

### Qué verifica cada script

| Script | Verificaciones |
|---|---|
| `validar-cluster.sh` | Clúster k3d existe, 2 nodos Ready, namespace `sgvp`, deployments de sgvp-api/sgvp-web/mailpit/cert-manager con réplicas listas, Prometheus y Grafana corriendo |
| `validar-endpoints.sh` | Endpoints HTTPS (`/healthz`, `/readyz`, `/api/salud`, `/`), certificado TLS válido, endpoint de métricas (`:9100/metrics`), target de Prometheus activo |
| `validar-seguridad.sh` | NetworkPolicy bloquea acceso cross-namespace, servicios son ClusterIP, `/metrics` no expuesto vía ingress, Secret `sgvp-secrets` con claves `DATABASE_URL` y `JWT_SECRET`, gitleaks sin fugas |

Cada script imprime `[PASS]` o `[FAIL]` por cada comprobación y devuelve código de salida
distinto de cero si alguna falla.

## CI/CD

### ci.yaml -- Pipeline de integración continua

Se ejecuta en cada push y pull request. Pasos:

1. **hadolint** -- Lint de los Dockerfiles
2. **kubeconform** -- Validación de los manifiestos K8s contra los esquemas oficiales
3. **gitleaks** -- Escaneo de secretos en el código fuente
4. **build** -- Construcción de las imágenes Docker (sgvp-api y sgvp-web)
5. **push a GHCR** -- Publicación de imágenes en GitHub Container Registry (solo en `main`)

### e2e-k8s.yaml -- Pruebas end-to-end en Kubernetes

Levanta un clúster k3d efímero en el runner de GitHub Actions:

1. Crea el clúster k3d con la misma configuración que el local
2. Importa las imágenes Docker al clúster
3. Ejecuta `deploy-local.sh` para desplegar toda la stack
4. Verifica que los pods están corriendo y los endpoints responden
5. Destruye el clúster al finalizar

### Seguridad en el repositorio

- **5 NetworkPolicies** en el namespace `sgvp` que restringen el tráfico entre pods
  y bloquean acceso desde otros namespaces
- Los secretos se generan localmente con `generar-secretos.sh` y nunca se versionan
- El certificado TLS se emite automáticamente vía cert-manager con un CA autofirmado
