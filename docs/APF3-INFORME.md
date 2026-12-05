# APF3 – Kubernetes y Observabilidad

**Curso:** Servicios Cloud  
**Alumno:** Vicente Paz Vilchez – U25201155  
**Repositorio:** https://github.com/studetnx02/SGVP  
**Rama:** `feature/apf3-k8s-observabilidad`

---

## 1. Arquitectura desplegada

```
                    Internet / localhost
                         │
                   ┌─────┴─────┐
                   │  Traefik   │  (k3d loadbalancer, TLS)
                   │  Ingress   │
                   └──┬─────┬──┘
                      │     │
              ┌───────┘     └───────┐
              ▼                     ▼
         ┌─────────┐         ┌──────────┐
         │sgvp-web │:80      │ sgvp-api │:4000
         │ (nginx) │         │ (Express)│──── :9100 → Prometheus
         └─────────┘         └────┬─────┘
                                  │ SMTP :1025
                                  ▼
                            ┌──────────┐
                            │ Mailpit  │:8025 (UI)
                            └──────────┘

   Namespace: monitoring
   ┌──────────────────────────────────────────┐
   │ Prometheus ◄── ServiceMonitor (sgvp-api) │
   │ Grafana    ◄── Dashboard ConfigMap       │
   │ Alertmanager ── email → Mailpit          │
   │ Loki + Alloy ◄── logs de sgvp pods      │
   └──────────────────────────────────────────┘
```

**Cluster:** k3d (k3s) – 1 server + 1 agent  
**Plataforma:** VM local con Docker, kubectl, Helm, k3d

---

## 2. Criterio 1 – Orquestación con Kubernetes

### 2.1 Manifiestos Kustomize

| Archivo | Descripción |
|---|---|
| `k8s/base/namespace.yaml` | Namespace `sgvp` |
| `k8s/base/configmap.yaml` | ConfigMap con variables no sensibles |
| `k8s/base/api-deployment.yaml` | Deployment API (probes, resources, envFrom) |
| `k8s/base/api-service.yaml` | Service API (ports 4000, 9100) |
| `k8s/base/web-deployment.yaml` | Deployment Web (nginx) |
| `k8s/base/web-service.yaml` | Service Web (port 80 → 8080) |
| `k8s/base/api-servicemonitor.yaml` | ServiceMonitor para Prometheus |

**Overlay local:** `k8s/overlays/local/` agrega Ingress, cert-manager, NetworkPolicies y Mailpit.

### 2.2 Ingress con TLS

- **Controlador:** Traefik (incluido en k3d)
- **Certificado:** Cadena self-signed CA con cert-manager:
  1. `Issuer/selfsigned` → emite certificado CA
  2. `Certificate/sgvp-ca` → CA raíz (`isCA: true`)
  3. `Issuer/sgvp-ca-issuer` → emite certificados TLS con la CA
- **Host:** `sgvp.local` con TLS (secret `sgvp-tls`)
- **Rutas:** `/` → web, `/api` → API

### 2.3 ConfigMaps y Secrets

- **ConfigMap `sgvp-config`:** PORT, JWT_EXPIRES_IN, CORS_ORIGIN, SMTP_HOST (Mailpit), LOG_LEVEL, NODE_ENV
- **Secret `sgvp-secrets`:** DATABASE_URL, JWT_SECRET, DEMO_PASSWORD, GRAFANA_ADMIN_PASSWORD, SMTP_PASS
- Los secretos se generan con `scripts/k8s/generar-secretos.sh` (openssl rand) y se crean en K8s vía `kubectl create secret`

### 2.4 NetworkPolicies

| Policy | Efecto |
|---|---|
| `default-deny-ingress` | Bloquea todo el tráfico ingress por defecto |
| `allow-traefik-to-web` | Traefik → sgvp-web:8080 |
| `allow-traefik-to-api` | Traefik → sgvp-api:4000 |
| `allow-monitoring-to-metrics` | monitoring ns → sgvp-api:9100 |
| `allow-api-to-mailpit` | sgvp-api → mailpit:1025, Traefik → mailpit:8025 |

---

## 3. Criterio 4 – Monitoreo y Telemetría

### 3.1 Métricas Prometheus (prom-client)

Servidor de métricas separado en `:9100/metrics`:

| Métrica | Tipo | Labels |
|---|---|---|
| `http_request_duration_seconds` | Histogram | method, route, status_code |
| `http_requests_total` | Counter | method, route, status_code |
| `db_query_duration_seconds` | Histogram | operation |
| `emails_sent_total` | Counter | status |
| `process_cpu_seconds_total` | Counter | (default) |
| `nodejs_heap_size_used_bytes` | Gauge | (default) |

### 3.2 Dashboard Grafana

**"SGVP – Overview"** (uid: `sgvp-overview`) con 8 paneles:

| Fila | Panel | Query |
|---|---|---|
| HTTP Traffic | Request Rate | `rate(http_requests_total[5m])` by status_code |
| HTTP Traffic | Latency p50/p95/p99 | `histogram_quantile` sobre `http_request_duration_seconds` |
| HTTP Traffic | Error Rate % | 5xx / total × 100 |
| Resources | CPU Usage | `rate(process_cpu_seconds_total[5m])` |
| Resources | Memory Usage | `process_resident_memory_bytes` en MB |
| Resources | Event Loop Lag | `nodejs_eventloop_lag_seconds` |
| Business | DB Query p95 | `histogram_quantile(0.95, db_query_duration_seconds)` |
| Business | Emails Sent | `increase(emails_sent_total[1h])` by status |

### 3.3 Alertas

| Alerta | Condición | Severidad |
|---|---|---|
| `SgvpApiHighErrorRate` | >5% errores 5xx en 5min | warning |
| `SgvpApiHighLatency` | p95 > 1s en 5min | warning |
| `SgvpApiDown` | `up == 0` por 1min | critical |
| `SgvpHighMemoryUsage` | RSS > 200MB por 5min | warning |

**Ruta de alertas:** AlertManager → email vía Mailpit (SMTP :1025)

### 3.4 Logging centralizado

- **Formato:** pino + pino-http (JSON estructurado)
- **Recolección:** Grafana Alloy (DaemonSet) → Loki (single-binary)
- **Consulta:** Grafana > Explore > Loki > `{namespace="sgvp"}`

---

## 4. Criterio 5 – Repositorio y Documentación

### 4.1 Estructura del repositorio

```
├── Dockerfile.api              Multi-stage API
├── Dockerfile.web              Multi-stage Web (Vite + nginx)
├── nginx.conf                  Config nginx para SPA
├── k8s/
│   ├── base/                   Manifiestos base (Kustomize)
│   ├── overlays/local/         Overlay local (ingress, TLS, netpol, mailpit)
│   └── monitoring/             Prometheus rules, Grafana dashboard, AlertManager, Loki, Alloy
├── scripts/k8s/
│   ├── generar-secretos.sh     Genera secretos seguros
│   └── deploy-local.sh         Script de despliegue idempotente
├── .github/workflows/
│   ├── ci.yaml                 CI: hadolint, kubeconform, gitleaks, build, push GHCR
│   └── e2e-k8s.yaml           E2E: k3d cluster, deploy, verify
├── server/src/
│   ├── metrics.js              prom-client setup (:9100)
│   ├── app.js                  pino-http, metricsMiddleware, /healthz, /readyz
│   └── ...
└── docs/
    └── APF3-INFORME.md         Este documento
```

### 4.2 Workflows CI/CD

| Workflow | Trigger | Qué hace |
|---|---|---|
| `ci.yaml` | Push/PR a main y feature/* | hadolint, kubeconform, gitleaks, npm build, push a GHCR |
| `e2e-k8s.yaml` | Push a main (paths k8s/, Dockerfile.*) + dispatch | Crea k3d, despliega, verifica health/metrics/mailpit/prometheus |

### 4.3 Cómo reproducir

```bash
# 1. Crear secretos
bash scripts/k8s/generar-secretos.sh

# 2. Construir imágenes
docker build --network=host -f Dockerfile.api -t sgvp-api:local .
docker build --network=host -f Dockerfile.web -t sgvp-web:local .

# 3. Desplegar (k3d + Helm + manifests)
bash scripts/k8s/deploy-local.sh

# 4. Importar imágenes y parchear
k3d image import sgvp-api:local sgvp-web:local -c sgvp
kubectl -n sgvp set image deployment/sgvp-api sgvp-api=sgvp-api:local
kubectl -n sgvp set image deployment/sgvp-web sgvp-web=sgvp-web:local
kubectl -n sgvp patch deployment sgvp-api -p '{"spec":{"template":{"spec":{"containers":[{"name":"sgvp-api","imagePullPolicy":"Never"}]}}}}'
kubectl -n sgvp patch deployment sgvp-web -p '{"spec":{"template":{"spec":{"containers":[{"name":"sgvp-web","imagePullPolicy":"Never"}]}}}}'

# 5. Crear secret
kubectl -n sgvp create secret generic sgvp-secrets \
  $(grep -v '^#' server/.env.k8s | grep '=' | sed 's/^/--from-literal=/')

# 6. Verificar
curl -sk https://sgvp.local/healthz       # API
curl -sk https://sgvp.local/               # Web
kubectl port-forward -n monitoring svc/kube-prometheus-stack-grafana 3000:80
# Abrir http://localhost:3000 (admin/admin) → Dashboard SGVP – Overview
```

---

## 5. Evidencia de verificación

| Check | Resultado |
|---|---|
| Pods Running (3/3) | sgvp-api, sgvp-web, mailpit |
| API /healthz | `{"status":"ok"}` |
| API /readyz | `{"status":"ok"}` |
| Web /healthz (nginx) | `{"status":"ok"}` |
| Métricas :9100/metrics | http_request_duration_seconds, http_requests_total, db_query_duration_seconds, emails_sent_total + defaults |
| Prometheus target sgvp-api | health=up |
| Grafana dashboard | "SGVP – Overview" (uid: sgvp-overview), 8 paneles |
| TLS certificate | Issuer: sgvp-ca, válido 3 meses |
| NetworkPolicies | 5 policies (default-deny + 4 allow) |
| Alertas Prometheus | 4 reglas activas |
| Mailpit | API responde `{"total":0,...}` |
| Logs JSON (pino) | `{"level":30,"time":...,"req":{...},"res":{...},"responseTime":2}` |
| gitleaks | 0 hallazgos en historial |
| hadolint | 0 warnings |
| kubeconform | 6 valid, 0 invalid |

---

## 6. Criterio 3 -- Escalabilidad (HPA)

### 6.1 Configuracion del Horizontal Pod Autoscaler

Se implementaron dos recursos HPA en `k8s/base/` para escalar automaticamente los servicios bajo carga:

| Servicio | Metrica | Umbral | Min replicas | Max replicas |
|----------|---------|--------|--------------|--------------|
| sgvp-api | CPU | 70% | 1 | 4 |
| sgvp-web | CPU | 70% | 2 | 6 |

### 6.2 Justificacion de los parametros

- **Umbral de CPU al 70%:** Es el estandar de la industria. Un umbral mas bajo (50%) provocaria escalados innecesarios; uno mas alto (90%) no dejaria margen antes de la saturacion. El 70% permite que el pod absorba picos breves sin escalar, pero actua antes de que la latencia se degrade.

- **sgvp-api min=1, max=4:** El minimo de 1 garantiza disponibilidad base. El maximo de 4 se ajusta a la capacidad de un cluster de 2 nodos (1 server + 1 agent), evitando que los pods compitan por recursos con el sistema y el stack de monitoring.

- **sgvp-web min=2, max=6:** El minimo de 2 asegura alta disponibilidad (HA) del frontend: si un pod falla, el otro sigue sirviendo. El maximo de 6 es mayor que el de la API porque nginx sirve contenido estatico con un footprint de CPU y memoria muy bajo (50m CPU request, 64Mi RAM), permitiendo mas replicas por nodo.

### 6.3 Comportamiento de escalado

Se configuraron politicas de escalado para evitar oscilaciones (flapping):

- **Scale-up:** Hasta 2 pods nuevos cada 60 segundos, con ventana de estabilizacion de 30 segundos.
- **Scale-down:** Maximo 1 pod removido cada 60 segundos, con ventana de estabilizacion de 120 segundos.

La estabilizacion asimetrica (30s up vs 120s down) es deliberada: se escala rapido ante carga creciente pero se reduce lentamente para absorber posibles picos recurrentes.

### 6.4 Prerequisitos de infraestructura

- **metrics-server:** Desplegado en el cluster (incluido en k3d/K3s), provee las metricas de CPU que el controlador HPA consulta via la API `metrics.k8s.io`.
- **Resource requests:** Los Deployments de sgvp-api y sgvp-web tienen `resources.requests.cpu` definidos, requisito obligatorio para que el HPA calcule el porcentaje de uso.

### 6.5 Verificacion

```bash
# Ver estado de los HPAs
kubectl -n sgvp get hpa

# Ver detalle del HPA de la API
kubectl -n sgvp describe hpa sgvp-api
```
