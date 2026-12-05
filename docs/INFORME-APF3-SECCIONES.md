# SGVP - Informe de Secciones por APF

**Curso:** Servicios Cloud  
**Alumno:** Vicente Paz Vilchez - U25201155  
**Repositorio:** https://github.com/studetnx02/SGVP  
**Rama APF3:** `feature/apf3-k8s-observabilidad`

---

## Tabla de Versiones APF

| APF | Nombre | Rama / Entrega | Resumen |
|-----|--------|----------------|---------|
| APF1 | Esquema y CRUD | `main` (entrega 1) | Modelado de base de datos PostgreSQL, operaciones CRUD basicas para pacientes, propietarios, citas y usuarios. Frontend React con formularios y tablas. |
| APF2 | REST API + Swagger + Email | `main` (entrega 2) | API REST Express con autenticacion JWT, documentacion Swagger/OpenAPI, envio de correos via Brevo (Sendinblue), validaciones con express-validator. |
| APF3 | Kubernetes + Observabilidad | `feature/apf3-k8s-observabilidad` | Contenedorizacion, orquestacion K8s (k3d), Ingress TLS, NetworkPolicies, Prometheus + Grafana, alertas, logging centralizado, CI/CD con GitHub Actions. |

---

## Detalle APF3 - Criterios Evaluados

### Criterio 1: Orquestacion con Kubernetes

| Componente | Implementacion |
|------------|---------------|
| Cluster | k3d con k3s v1.31.5 (1 server + 1 agent) |
| Namespace | `sgvp` para la aplicacion, `monitoring` para observabilidad |
| Manifiestos | Kustomize con base + overlay local (`k8s/base/`, `k8s/overlays/local/`) |
| Deployments | `sgvp-api` (Express, 1 replica), `sgvp-web` (nginx+Vite, 1 replica), `mailpit` |
| Services | ClusterIP para API (4000, 9100), Web (8080), Mailpit (1025, 8025) |
| Ingress | Traefik con TLS via cert-manager (cadena self-signed CA) |
| NetworkPolicies | 5 politicas: default-deny + 4 reglas allow (traefik-web, traefik-api, monitoring-metrics, api-mailpit) |
| ConfigMap/Secret | Variables de entorno separadas (no sensibles en ConfigMap, sensibles en Secret generado con openssl) |
| Dockerfiles | Multi-stage: API con usuario non-root, Web con nginx |
| Deploy script | `scripts/k8s/deploy-local.sh` (idempotente) |
| Secretos | `scripts/k8s/generar-secretos.sh` (openssl rand, sin valores hardcodeados) |

### Criterio 4: Monitoreo y Telemetria

| Componente | Implementacion |
|------------|---------------|
| Metricas | prom-client en `:9100/metrics` con 4 metricas custom + metricas Node.js por defecto |
| Metricas custom | `http_request_duration_seconds`, `http_requests_total`, `db_query_duration_seconds`, `emails_sent_total` |
| ServiceMonitor | `api-servicemonitor.yaml` para descubrimiento automatico por Prometheus |
| Dashboard | "SGVP - Overview" en Grafana con 8 paneles (request rate, latencia, errores, CPU, memoria, event loop, DB, emails) |
| Alertas | 4 PrometheusRule: `SgvpApiHighErrorRate`, `SgvpApiHighLatency`, `SgvpApiDown`, `SgvpHighMemoryUsage` |
| AlertManager | Ruta de alertas via email a Mailpit (SMTP :1025) |
| Logging | pino + pino-http (JSON estructurado), recoleccion con Grafana Alloy, almacenamiento en Loki |

### Criterio 5: Repositorio y Documentacion

| Componente | Implementacion |
|------------|---------------|
| CI workflow | `.github/workflows/ci.yaml`: hadolint, kubeconform, gitleaks, npm build, push a GHCR |
| E2E workflow | `.github/workflows/e2e-k8s.yaml`: k3d cluster, deploy completo, verificacion de health/metrics/mailpit/prometheus |
| Seguridad | gitleaks para deteccion de secretos, hadolint para linting de Dockerfiles |
| Validacion | kubeconform para validacion de manifiestos K8s |
| Documentacion | `docs/APF3-INFORME.md` (informe principal), `docs/EVIDENCIAS-APF3.md` (comandos de verificacion), `docs/OBSERVACIONES-APF2.md` (retrospectiva) |
| Repositorio | Estructura clara con separacion: `k8s/`, `scripts/k8s/`, `.github/workflows/`, `docs/`, `server/src/` |

---

## Estructura de Archivos Clave (APF3)

```
SGVP/
├── Dockerfile.api                        # Multi-stage, usuario non-root
├── Dockerfile.web                        # Multi-stage, Vite + nginx
├── nginx.conf                            # Configuracion nginx para SPA
├── k8s/
│   ├── base/                             # Manifiestos Kustomize base
│   │   ├── kustomization.yaml
│   │   ├── namespace.yaml
│   │   ├── configmap.yaml
│   │   ├── api-deployment.yaml
│   │   ├── api-service.yaml
│   │   ├── api-servicemonitor.yaml
│   │   ├── web-deployment.yaml
│   │   └── web-service.yaml
│   ├── overlays/local/                   # Overlay: ingress, TLS, netpol, mailpit
│   │   ├── kustomization.yaml
│   │   ├── ingress.yaml
│   │   ├── cert-manager/
│   │   ├── network-policies/
│   │   └── mailpit/
│   └── monitoring/                       # Stack de observabilidad
│       ├── prometheus-rules.yaml
│       ├── alertmanager-config.yaml
│       ├── grafana-dashboard-configmap.yaml
│       ├── loki-values.yaml
│       └── alloy-values.yaml
├── scripts/k8s/
│   ├── deploy-local.sh                   # Despliegue idempotente
│   └── generar-secretos.sh               # Generacion de secretos
├── .github/workflows/
│   ├── ci.yaml                           # CI: lint, scan, build, push
│   └── e2e-k8s.yaml                      # E2E: deploy + verify en k3d
├── server/src/
│   ├── metrics.js                        # prom-client (:9100)
│   └── app.js                            # pino-http, middleware metricas
└── docs/
    ├── APF3-INFORME.md
    ├── INFORME-APF3-SECCIONES.md
    ├── EVIDENCIAS-APF3.md
    └── OBSERVACIONES-APF2.md
```
