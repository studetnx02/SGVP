# SGVP - Observaciones APF2 y Decisiones para APF3

**Curso:** Servicios Cloud  
**Alumno:** Vicente Paz Vilchez - U25201155  
**Repositorio:** https://github.com/studetnx02/SGVP

---

## Proposito

Este documento describe las observaciones y lecciones aprendidas durante el APF2 que guiaron las decisiones de diseno e implementacion del APF3 (Kubernetes + Observabilidad).

---

## Tabla Comparativa: APF2 vs APF3

| Aspecto | APF2 | APF3 | Razon del Cambio |
|---------|------|------|-------------------|
| **Email** | Brevo (Sendinblue) - servicio externo SaaS | Mailpit - mock SMTP local en K8s | Eliminar dependencia de API key externa; entorno reproducible sin costo ni limites de envio |
| **Contenedorizacion** | Ninguna - ejecucion directa con `npm start` | Dockerfiles multi-stage (API con non-root, Web con nginx) | Empaquetado reproducible, aislamiento de procesos, despliegue declarativo |
| **CI/CD** | No existia pipeline automatizado | GitHub Actions: `ci.yaml` + `e2e-k8s.yaml` | Validacion automatica en cada push (lint, seguridad, build, deploy E2E) |
| **Configuracion** | Archivos `.env` locales | ConfigMap + Secret de K8s, generados por script | Separacion de configuracion del codigo; secretos gestionados por la plataforma |
| **Monitoreo** | No existia | Prometheus + Grafana + AlertManager + Loki | Visibilidad operativa: metricas, alertas, logs centralizados |
| **Seguridad de secretos** | Credenciales documentadas en texto plano en `docs/` | gitleaks en CI, secretos generados con openssl rand, sin valores en repositorio | Prevencion de filtracion de credenciales; generacion dinamica |
| **Red** | Sin restricciones de red | 5 NetworkPolicies (default-deny + allow explicito) | Principio de minimo privilegio en comunicacion entre servicios |
| **Documentacion** | Manual de instalacion con credenciales visibles | Documentacion sin secretos, scripts de generacion, evidencias con comandos | Documentacion segura y reproducible |

---

## Observaciones Detalladas

### 1. Email: Brevo a Mailpit

En APF2 se utilizo Brevo (antes Sendinblue) como proveedor de email transaccional. Esto requeria:
- Una API key registrada en la cuenta de Brevo
- Conexion a internet para enviar correos
- Limites del plan gratuito (300 emails/dia)

**Decision APF3:** Se reemplazo por Mailpit, un servidor SMTP mock desplegado como pod en el namespace `sgvp`. Esto permite:
- Verificar el flujo de email sin dependencias externas
- Inspeccionar correos en la interfaz web de Mailpit (:8025)
- Entorno completamente local y reproducible

### 2. De Ejecucion Local a Contenedores

APF2 se ejecutaba directamente con `npm start` en la maquina de desarrollo, con dependencias instaladas globalmente o en `node_modules/`.

**Decision APF3:** Se crearon dos Dockerfiles multi-stage:
- `Dockerfile.api`: Build con Node.js, ejecucion con usuario non-root (seguridad)
- `Dockerfile.web`: Build con Vite, servido con nginx (eficiencia)

Esto asegura que el artefacto de despliegue es identico en desarrollo, CI y produccion.

### 3. Pipeline CI/CD desde Cero

APF2 no tenia ningun pipeline automatizado. Las validaciones se hacian manualmente antes de cada entrega.

**Decision APF3:** Se implementaron dos workflows de GitHub Actions:
- **ci.yaml:** hadolint (Dockerfiles), kubeconform (manifiestos K8s), gitleaks (secretos), npm build, push a GHCR
- **e2e-k8s.yaml:** Crea un cluster k3d, despliega la aplicacion completa y verifica health, metricas, Mailpit y Prometheus

### 4. De .env a ConfigMap/Secret

APF2 utilizaba archivos `.env` para configurar la aplicacion (DATABASE_URL, JWT_SECRET, etc.). Estos archivos:
- No se versionaban (estan en `.gitignore`)
- Se copiaban manualmente entre entornos
- Facilitaban errores de configuracion

**Decision APF3:**
- Variables no sensibles en `ConfigMap` (PORT, CORS_ORIGIN, LOG_LEVEL, etc.)
- Variables sensibles en `Secret` (DATABASE_URL, JWT_SECRET, etc.)
- Script `generar-secretos.sh` genera valores aleatorios con `openssl rand` y los crea en K8s
- Los pods referencian ambos via `envFrom`

### 5. Monitoreo: De Nada a Observabilidad Completa

APF2 no tenia ningun mecanismo de monitoreo. Si la API fallaba, solo se detectaba al intentar usarla.

**Decision APF3:** Se implemento un stack completo de observabilidad:
- **Metricas:** prom-client expone 4 metricas custom + metricas Node.js en `:9100/metrics`
- **Dashboard:** Grafana con 8 paneles organizados en filas (HTTP Traffic, Resources, Business)
- **Alertas:** 4 PrometheusRule con AlertManager enviando a Mailpit
- **Logs:** pino + pino-http (JSON estructurado), recolectados por Alloy, almacenados en Loki

### 6. Seguridad de Secretos

En APF2, el archivo `docs/SGVP-instalacion-equipo.md` contenia credenciales en texto plano (passwords de base de datos, API keys, etc.).

**Decision APF3:**
- Se elimino todo secreto del repositorio
- gitleaks se ejecuta en CI para detectar filtraciones
- Los secretos se generan dinamicamente con `scripts/k8s/generar-secretos.sh`
- La documentacion no contiene ningun valor real de secreto

---

## Lecciones Aprendidas

### Separacion de configuracion del codigo
La configuracion de la aplicacion (puertos, URLs de bases de datos, credenciales) no debe vivir en el codigo fuente ni en archivos versionados. Kubernetes resuelve esto nativamente con ConfigMap y Secret.

### Infraestructura como codigo
Todos los componentes de infraestructura (cluster, deployments, servicios, ingress, certificados, politicas de red, monitoreo) estan definidos como manifiestos YAML versionados. Esto permite reproducir el entorno completo con un solo script (`deploy-local.sh`).

### Observabilidad desde el dia uno
El monitoreo no debe ser un agregado posterior. Incluir metricas, logs estructurados y alertas desde el inicio del diseno permite detectar problemas antes de que afecten al usuario y facilita el debugging.

### Automatizacion de validaciones
Las validaciones manuales son propensas a errores y se omiten bajo presion. CI/CD automatiza: linting de Dockerfiles, validacion de manifiestos, escaneo de secretos, build y deploy E2E.

### Principio de minimo privilegio
Las NetworkPolicies demuestran que en un cluster compartido, el trafico entre namespaces y servicios debe estar restringido por defecto (`default-deny`) y permitido explicitamente solo donde es necesario.

---

## Resumen

El APF3 construye sobre la base funcional del APF2, agregando las capas de contenedorizacion, orquestacion, seguridad, observabilidad y automatizacion necesarias para un entorno de produccion real. Cada decision de APF3 esta motivada por una limitacion concreta observada en APF2.
