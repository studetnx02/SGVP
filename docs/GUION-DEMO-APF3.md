# Guion de Demo -- APF3 Servicios Cloud

**Alumno:** Vicente Paz Vilchez -- U25201155  
**Curso:** Servicios Cloud, UTP  
**Proyecto:** SGVP (Sistema de Gestion Veterinaria Paraiso)  
**Duracion estimada:** 5-7 minutos

---

## Paso 1 -- Introduccion y estructura del repositorio (30s)

**Que mostrar:** Terminal con el arbol del proyecto.

```bash
# Mostrar estructura general del proyecto
ls -la
# Mostrar la estructura de manifests Kubernetes
find k8s/ -type f | sort
# Mostrar en que rama estamos
git branch --show-current
```

**Que explicar:**
- "Este es SGVP, un sistema de gestion para clinica veterinaria."
- "El frontend es React con Vite, el backend es Express con PostgreSQL en Neon."
- "La carpeta `k8s/` tiene los manifests organizados con Kustomize: `base/` con los recursos comunes y `overlays/local/` con la configuracion especifica para k3d."
- "Tambien tenemos CI/CD con GitHub Actions en `.github/workflows/`."

---

## Paso 2 -- Cluster y pods (1 min)

**Que mostrar:** Estado del cluster k3d y los pods.

```bash
# Ver nodos del cluster
kubectl get nodes -o wide

# Ver todos los pods en el namespace sgvp
kubectl get pods -n sgvp

# Ver pods de monitoreo
kubectl get pods -n monitoring

# Ver todos los servicios
kubectl get svc -n sgvp
```

**Que explicar:**
- "El cluster k3d tiene 1 server y 1 agent, corriendo localmente con K3s."
- "En el namespace `sgvp` tenemos tres pods: `sgvp-api` (Express), `sgvp-web` (nginx sirviendo el build de React) y `mailpit` (servidor SMTP de pruebas)."
- "En el namespace `monitoring` estan Prometheus, Grafana y AlertManager, instalados con el Helm chart kube-prometheus-stack."
- "Todo se despliega con un solo script: `scripts/k8s/deploy-local.sh`."

---

## Paso 3 -- Aplicacion funcionando (1 min)

**Que mostrar:** Navegador con la app y la API.

```bash
# Abrir la app en el navegador
# Ir a: https://sgvp.local

# Verificar health de la API
curl -k https://sgvp.local/healthz

# Verificar readiness
curl -k https://sgvp.local/readyz

# Verificar endpoint de salud de la API
curl -k https://sgvp.local/api/salud

# Abrir Swagger
# Ir a: https://sgvp.local/api/docs
```

**Que explicar:**
- "La app esta accesible en `https://sgvp.local`. Traefik actua como Ingress Controller y enruta `/` al frontend y `/api` al backend."
- "El endpoint `/healthz` es el liveness probe: si falla, Kubernetes reinicia el pod."
- "El endpoint `/readyz` es el readiness probe: si falla, Kubernetes deja de enviar trafico al pod."
- "Swagger esta en `/api/docs`, documenta todos los endpoints de la API."

---

## Paso 4 -- TLS con cert-manager (30s)

**Que mostrar:** Certificado TLS en el navegador o terminal.

```bash
# Ver el certificado TLS emitido por cert-manager
openssl s_client -connect sgvp.local:443 -servername sgvp.local </dev/null 2>/dev/null | openssl x509 -noout -subject -issuer -dates

# Ver los recursos de cert-manager
kubectl get issuers,certificates -n sgvp
```

**Que explicar:**
- "Usamos cert-manager para gestionar los certificados TLS automaticamente."
- "La cadena es: un Issuer self-signed genera un CA Certificate (`sgvp-ca`), y ese CA firma el certificado TLS del Ingress."
- "El flujo es: `selfsigned Issuer` -> `sgvp-ca Certificate (isCA: true)` -> `sgvp-ca-issuer Issuer` -> certificado TLS para `sgvp.local`."
- "En produccion se reemplazaria por Let's Encrypt con un ClusterIssuer ACME."

---

## Paso 5 -- NetworkPolicies (1 min)

**Que mostrar:** Politicas de red y demo de bloqueo.

```bash
# Listar las NetworkPolicies del namespace sgvp
kubectl get networkpolicies -n sgvp

# Ver detalle de default-deny
kubectl describe networkpolicy default-deny-ingress -n sgvp

# Intentar acceder desde el namespace default (debe fallar)
kubectl run test-curl --rm -i --restart=Never --image=curlimages/curl -- \
  curl -sf --max-time 5 http://sgvp-api.sgvp.svc.cluster.local:4000/healthz || echo "BLOQUEADO por NetworkPolicy"

# Limpiar
kubectl delete pod test-curl --ignore-not-found
```

**Que explicar:**
- "Tenemos 5 NetworkPolicies implementando defensa en profundidad."
- "`default-deny-ingress` bloquea todo el trafico entrante por defecto al namespace sgvp."
- "`allow-traefik-to-web` y `allow-traefik-to-api` permiten solo trafico desde Traefik (kube-system)."
- "`allow-monitoring-to-metrics` permite a Prometheus (namespace monitoring) acceder al puerto 9100."
- "`allow-api-to-mailpit` permite que solo sgvp-api envie correos al puerto 1025 de Mailpit."
- "Como se ve, un pod en el namespace `default` no puede acceder a nada en `sgvp`."

---

## Paso 6 -- Metricas Prometheus (1 min)

**Que mostrar:** Salida del endpoint de metricas.

```bash
# Ver metricas expuestas por la API (port-forward al puerto de metricas)
kubectl port-forward -n sgvp svc/sgvp-api 9100:9100 &
sleep 2

# Consultar metricas
curl -s http://localhost:9100/metrics | head -40

# Buscar metricas custom
curl -s http://localhost:9100/metrics | grep -E "^(http_requests_total|http_request_duration|db_query_duration|emails_sent)"

# Matar el port-forward
kill %1
```

**Que explicar:**
- "La API expone metricas en un puerto separado (9100) usando la libreria `prom-client`."
- "Tenemos 4 metricas custom:"
  - "`http_requests_total` -- contador de peticiones HTTP con labels method, route, status_code"
  - "`http_request_duration_seconds` -- histograma de latencia por ruta"
  - "`db_query_duration_seconds` -- histograma de latencia de queries a la BD"
  - "`emails_sent_total` -- contador de correos enviados"
- "Ademas, `prom-client` expone metricas default del proceso Node.js (memoria, CPU, event loop)."
- "El ServiceMonitor le dice a Prometheus que haga scrape cada 15 segundos en el puerto `metrics`."

---

## Paso 7 -- Dashboard Grafana (1 min)

**Que mostrar:** Grafana con el dashboard de SGVP.

```bash
# Port-forward a Grafana
kubectl port-forward -n monitoring svc/kube-prometheus-stack-grafana 3000:80 &
sleep 2

# Abrir en navegador: http://localhost:3000
# Usuario: admin
# Contrasena: (la configurada en el deploy)

# Navegar a: Dashboards -> SGVP - Overview
```

**Que explicar:**
- "El dashboard `SGVP - Overview` se provisiona automaticamente via ConfigMap con el label `grafana_dashboard: '1'`."
- "Los paneles muestran:"
  - "Request Rate -- tasa de peticiones por segundo"
  - "Error Rate -- porcentaje de respuestas 5xx"
  - "Latencia p95 -- percentil 95 de duracion de requests"
  - "Metricas de proceso Node.js (memoria, CPU)"
- "El dashboard se refresca cada 30 segundos y muestra la ultima hora por defecto."
- "Cerrar el port-forward cuando termines."

```bash
kill %1
```

---

## Paso 8 -- Alertas (30s)

**Que mostrar:** Reglas de alerta configuradas.

```bash
# Ver las reglas de alerta en Prometheus
kubectl get prometheusrules -n monitoring

# Ver detalle de las alertas SGVP
kubectl describe prometheusrule sgvp-alerts -n monitoring
```

**Que explicar:**
- "Tenemos 4 alertas configuradas en PrometheusRule:"
  - "`SgvpApiHighErrorRate` -- se dispara si mas del 5% de requests son errores 5xx durante 2 minutos"
  - "`SgvpApiHighLatency` -- se dispara si la latencia p95 supera 1 segundo durante 2 minutos"
  - "`SgvpApiDown` -- se dispara si la API esta caida por mas de 1 minuto (severity: critical)"
  - "`SgvpHighMemoryUsage` -- se dispara si la API consume mas de 200MB de RAM durante 5 minutos"
- "El flujo es: Prometheus evalua las reglas -> si se cumple la condicion, AlertManager agrupa y envia email a Mailpit."
- "AlertManager esta configurado para enviar a `alertas@sgvp.local` via el SMTP de Mailpit."

---

## Paso 9 -- CI/CD con GitHub Actions (30s)

**Que mostrar:** Workflows en GitHub o en el repositorio local.

```bash
# Ver los workflows configurados
ls .github/workflows/

# Ver contenido resumido del CI
head -15 .github/workflows/ci.yaml

# Ver contenido resumido del E2E
head -15 .github/workflows/e2e-k8s.yaml
```

**Que explicar:**
- "Tenemos 2 workflows:"
  - "`ci.yaml` -- se ejecuta en push y PR. Tiene 3 jobs:"
    - "**lint**: valida Dockerfiles con Hadolint, manifests K8s con Kubeconform, y escanea secretos con Gitleaks"
    - "**test**: instala dependencias y hace build del frontend"
    - "**build-push**: construye y publica imagenes Docker a ghcr.io (solo si lint y test pasan)"
  - "`e2e-k8s.yaml` -- se ejecuta en push a main cuando cambian manifests K8s. Levanta un cluster k3d completo en CI, despliega todo, y verifica health de API, Web, Mailpit y metricas."
- "Los permisos estan limitados a `contents: read` y `packages: write`."

---

## Paso 10 -- Cierre y resumen (30s)

**Que explicar:**
- "En resumen, SGVP implementa una arquitectura cloud-native completa:"
  - "Contenedorizacion con Docker y orquestacion con Kubernetes (k3d)"
  - "Gestion de configuracion con Kustomize (base + overlays)"
  - "TLS automatico con cert-manager"
  - "Seguridad de red con 5 NetworkPolicies (default-deny + allow explicitos)"
  - "Observabilidad: metricas custom con prom-client, Prometheus, Grafana y 4 alertas"
  - "Logging estructurado con Pino + Loki + Alloy"
  - "CI/CD con GitHub Actions: lint, test, build, push y E2E en cluster real"
  - "Gestion segura de secretos: generacion aleatoria, exclusion de git, escaneo con Gitleaks"

---

## Notas para la demo

- **Antes de la demo:** ejecutar `scripts/k8s/deploy-local.sh` para asegurar que todo este levantado.
- **Si un pod esta en CrashLoopBackOff:** revisar logs con `kubectl logs -n sgvp <pod>`.
- **Si cert-manager no emitio el certificado:** verificar con `kubectl describe certificate -n sgvp`.
- **Tener abierto** un terminal y un navegador listos.
- **Flag `-k` en curl** es necesario porque el certificado es self-signed.
