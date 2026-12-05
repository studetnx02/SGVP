# SGVP - Evidencias APF3: Comandos de Verificacion

**Curso:** Servicios Cloud  
**Alumno:** Vicente Paz Vilchez - U25201155  
**Repositorio:** https://github.com/studetnx02/SGVP  
**Rama:** `feature/apf3-k8s-observabilidad`

> Este documento lista los comandos de verificacion y la salida esperada para cada componente del APF3. No contiene valores reales de secretos ni credenciales.

---

## 1. Estado del Cluster

### Nodos

```bash
kubectl get nodes
```

Salida esperada:

```
NAME                 STATUS   ROLES                  AGE   VERSION
k3d-sgvp-server-0    Ready    control-plane,master   ...   v1.31.5+k3s1
k3d-sgvp-agent-0     Ready    <none>                 ...   v1.31.5+k3s1
```

### Pods en namespace sgvp

```bash
kubectl get pods -n sgvp
```

Salida esperada:

```
NAME                        READY   STATUS    RESTARTS   AGE
sgvp-api-xxxxxxxxxx-xxxxx   1/1     Running   0          ...
sgvp-web-xxxxxxxxxx-xxxxx   1/1     Running   0          ...
mailpit-xxxxxxxxxx-xxxxx    1/1     Running   0          ...
```

### Services en namespace sgvp

```bash
kubectl get svc -n sgvp
```

Salida esperada:

```
NAME        TYPE        CLUSTER-IP      EXTERNAL-IP   PORT(S)          AGE
sgvp-api    ClusterIP   10.43.x.x      <none>        4000/TCP,9100/TCP  ...
sgvp-web    ClusterIP   10.43.x.x      <none>        8080/TCP           ...
mailpit     ClusterIP   10.43.x.x      <none>        1025/TCP,8025/TCP  ...
```

### Ingress

```bash
kubectl get ingress -n sgvp
```

Salida esperada:

```
NAME          CLASS     HOSTS        ADDRESS        PORTS     AGE
sgvp-ingress  traefik   sgvp.local   10.x.x.x      80, 443   ...
```

---

## 2. Verificacion TLS

### Health check via HTTPS

```bash
curl -sk https://sgvp.local/api/salud
```

Salida esperada:

```json
{"status":"ok","timestamp":"2026-...","uptime":...}
```

### Verificar certificado TLS

```bash
curl -svk https://sgvp.local 2>&1 | grep -E "subject|issuer|expire"
```

Salida esperada (fragmento):

```
*  subject: CN=sgvp.local
*  issuer: CN=sgvp-ca
*  expire date: ...
```

> Nota: Se usa `-k` porque el certificado es self-signed. En produccion se usaria un emisor real (Let's Encrypt).

---

## 3. Verificacion de Metricas

### Endpoint de metricas (desde dentro del cluster)

```bash
kubectl exec -n sgvp deploy/sgvp-api -- wget -qO- http://localhost:9100/metrics
```

Salida esperada (fragmento):

```
# HELP http_requests_total Total number of HTTP requests
# TYPE http_requests_total counter
http_requests_total{method="GET",route="/api/salud",status_code="200"} ...

# HELP http_request_duration_seconds Duration of HTTP requests in seconds
# TYPE http_request_duration_seconds histogram
http_request_duration_seconds_bucket{le="0.005",method="GET",route="/api/salud",status_code="200"} ...

# HELP db_query_duration_seconds Duration of database queries
# TYPE db_query_duration_seconds histogram

# HELP emails_sent_total Total emails sent
# TYPE emails_sent_total counter

# HELP process_cpu_seconds_total Total user and system CPU time
# TYPE process_cpu_seconds_total counter
process_cpu_seconds_total ...

# HELP nodejs_heap_size_used_bytes Process heap size used
# TYPE nodejs_heap_size_used_bytes gauge
nodejs_heap_size_used_bytes ...
```

---

## 4. Prometheus Targets

### Port-forward a Prometheus

```bash
kubectl port-forward -n monitoring svc/kube-prometheus-stack-prometheus 9090:9090
```

### Verificar que sgvp-api es target activo

```bash
curl -s http://localhost:9090/api/v1/targets | \
  python3 -c "import sys,json; targets=json.load(sys.stdin)['data']['activeTargets']; [print(t['labels'].get('job',''),t['health']) for t in targets if 'sgvp' in t['labels'].get('job','')]"
```

Salida esperada:

```
sgvp-api up
```

### Verificar que las alertas estan cargadas

```bash
curl -s http://localhost:9090/api/v1/rules | \
  python3 -c "import sys,json; groups=json.load(sys.stdin)['data']['groups']; [print(r['name'],r['state']) for g in groups for r in g['rules'] if 'sgvp' in g['name'].lower()]"
```

Salida esperada:

```
SgvpApiHighErrorRate inactive
SgvpApiHighLatency inactive
SgvpApiDown inactive
SgvpHighMemoryUsage inactive
```

> `inactive` indica que la alerta esta definida pero no disparada (condicion normal).

---

## 5. Grafana Dashboard

### Port-forward a Grafana

```bash
kubectl port-forward -n monitoring svc/kube-prometheus-stack-grafana 3000:80
```

### Acceso

- URL: `http://localhost:3000`
- Usuario: `admin`
- Password: (valor generado por `generar-secretos.sh`, almacenado en Secret de K8s)

### Verificar dashboard via API

```bash
curl -s -u admin:<PASSWORD> http://localhost:3000/api/dashboards/uid/sgvp-overview | \
  python3 -c "import sys,json; d=json.load(sys.stdin); print('Titulo:', d['dashboard']['title']); print('Paneles:', len(d['dashboard']['panels']))"
```

Salida esperada:

```
Titulo: SGVP - Overview
Paneles: 8
```

> No se incluye el password real. Sustituir `<PASSWORD>` por el valor del Secret `sgvp-secrets`.

---

## 6. NetworkPolicies

### Listar politicas

```bash
kubectl get networkpolicies -n sgvp
```

Salida esperada:

```
NAME                         POD-SELECTOR     AGE
default-deny-ingress         <none>           ...
allow-traefik-to-web         app=sgvp-web     ...
allow-traefik-to-api         app=sgvp-api     ...
allow-monitoring-to-metrics  app=sgvp-api     ...
allow-api-to-mailpit         app=mailpit      ...
```

### Verificar bloqueo cross-namespace (desde namespace default)

```bash
kubectl run test-netpol --rm -i --restart=Never --image=busybox -n default -- \
  wget --timeout=3 -qO- http://sgvp-api.sgvp.svc.cluster.local:4000/api/salud
```

Salida esperada:

```
wget: download timed out
pod "test-netpol" deleted
pod default/test-netpol terminated (Error)
```

> El trafico desde `default` namespace hacia `sgvp` esta bloqueado por la politica `default-deny-ingress`.

---

## 7. Alertas y AlertManager

### Port-forward a AlertManager

```bash
kubectl port-forward -n monitoring svc/kube-prometheus-stack-alertmanager 9093:9093
```

### Verificar estado

```bash
curl -s http://localhost:9093/api/v2/status | python3 -c "import sys,json; s=json.load(sys.stdin); print('Estado:', s['cluster']['status'])"
```

Salida esperada:

```
Estado: ready
```

### Verificar configuracion de ruta (email via Mailpit)

```bash
curl -s http://localhost:9093/api/v2/status | python3 -c "import sys,json; s=json.load(sys.stdin); print(s['config']['original'])" | grep -E "smtp_smarthost|receiver"
```

Salida esperada (fragmento):

```
  receiver: 'email-sgvp'
  smtp_smarthost: 'mailpit.sgvp.svc.cluster.local:1025'
```

---

## 8. Logs Estructurados (JSON)

### Ver logs del API

```bash
kubectl logs -n sgvp deploy/sgvp-api --tail=5
```

Salida esperada (formato pino JSON):

```json
{"level":30,"time":1733...,"pid":1,"hostname":"sgvp-api-...","req":{"id":"...","method":"GET","url":"/api/salud"},"res":{"statusCode":200},"responseTime":2,"msg":"request completed"}
```

### Verificar que los logs NO contienen secretos

```bash
kubectl logs -n sgvp deploy/sgvp-api --tail=100 | grep -iE "password|secret|token|jwt_secret" || echo "OK: No se encontraron secretos en logs"
```

Salida esperada:

```
OK: No se encontraron secretos en logs
```

---

## 9. CI - gitleaks (Sin Secretos Filtrados)

### Ejecutar localmente

```bash
gitleaks detect --source . --verbose
```

Salida esperada:

```
    ○
    │╲
    │ ○
    ○ ░
    ░    gitleaks

... no leaks found
```

---

## 10. CI - hadolint (Dockerfiles Validos)

### Ejecutar localmente

```bash
hadolint Dockerfile.api
hadolint Dockerfile.web
```

Salida esperada:

```
(sin salida = sin errores ni advertencias)
```

---

## 11. CI - kubeconform (Manifiestos K8s Validos)

### Ejecutar localmente

```bash
kustomize build k8s/overlays/local | kubeconform -strict -summary
```

Salida esperada:

```
Summary: X resource(s) found - Valid: X, Invalid: 0, Errors: 0, Skipped: 0
```

> Algunos recursos custom (Certificate, Issuer, NetworkPolicy) pueden ser Skipped si no se proporcionan CRD schemas.

---

## 12. Resumen de Verificacion

| Componente | Comando Clave | Estado Esperado |
|------------|---------------|-----------------|
| Nodos | `kubectl get nodes` | 2 nodos Ready |
| Pods sgvp | `kubectl get pods -n sgvp` | 3 pods Running |
| TLS | `curl -sk https://sgvp.local/api/salud` | JSON con status ok |
| Metricas | `wget :9100/metrics` | 4 metricas custom + defaults |
| Prometheus | targets API | sgvp-api health=up |
| Grafana | dashboard API | 8 paneles |
| NetworkPolicies | cross-namespace test | Timeout (bloqueado) |
| AlertManager | status API | ready |
| Logs | `kubectl logs` | JSON estructurado (pino) |
| gitleaks | `gitleaks detect` | No leaks found |
| hadolint | `hadolint Dockerfile.*` | Sin errores |
| kubeconform | `kustomize build \| kubeconform` | Valid, Invalid: 0 |
