# Seguridad y Gestion de Secretos -- SGVP

**Alumno:** Vicente Paz Vilchez -- U25201155  
**Curso:** Servicios Cloud, UTP  
**Proyecto:** SGVP (Sistema de Gestion Veterinaria Paraiso)

---

## Principios de seguridad

1. **Nunca hardcodear secretos.** Ninguna contrasena, token o connection string aparece en el codigo fuente.
2. **Exclusion de archivos sensibles.** El archivo `.gitignore` excluye:
   - `server/.env`, `server/.env.k8s`, `*.env.k8s*` (variables con secretos)
   - `k8s/**/secret*.yaml` (manifests de Secrets)
   - `*.pem`, `*.key` (claves privadas)
   - `kubeconfig*` (acceso al cluster)
3. **Escaneo automatizado.** Gitleaks se ejecuta en cada push y PR como parte del pipeline de CI, buscando secretos filtrados en el historial de git.
4. **Permisos minimos.** El archivo `.env.k8s` se protege con permisos 600 (solo lectura/escritura para el propietario).

---

## Flujo de secretos

```
generar-secretos.sh
      |
      | (openssl rand genera valores aleatorios)
      v
server/.env.k8s          <-- archivo local, excluido de git
      |
      | (kubectl create secret generic sgvp-secrets --from-env-file)
      v
Kubernetes Secret         <-- almacenado en etcd del cluster
      |
      | (envFrom: secretRef en el Deployment)
      v
Variables de entorno      <-- disponibles en el pod sgvp-api
```

### Detalle del script generar-secretos.sh

1. Verifica que `server/.env.k8s` exista y contenga `DATABASE_URL`.
2. Para cada secreto que falte, genera un valor aleatorio:
   - `JWT_SECRET`: `openssl rand -hex 64` (128 caracteres hex)
   - `DEMO_PASSWORD`: `openssl rand -base64 18` (24 caracteres alfanumericos)
   - `GRAFANA_ADMIN_PASSWORD`: `openssl rand -base64 18` (24 caracteres alfanumericos)
   - `SMTP_PASS`: `openssl rand -hex 16` (32 caracteres hex)
3. No sobreescribe valores existentes (funcion `genera_si_falta`).
4. Aplica permisos `chmod 600` al archivo.

---

## Contenido del Secret de Kubernetes

El Secret `sgvp-secrets` contiene las siguientes claves (se listan los nombres, NO los valores):

| Clave                    | Proposito                                         |
|--------------------------|----------------------------------------------------|
| `DATABASE_URL`           | Connection string a PostgreSQL (Neon)              |
| `JWT_SECRET`             | Clave para firmar y verificar tokens JWT           |
| `DEMO_PASSWORD`          | Contrasena para usuarios demo de la aplicacion     |
| `GRAFANA_ADMIN_PASSWORD` | Contrasena del usuario admin de Grafana            |
| `SMTP_PASS`              | Contrasena del servidor SMTP (Mailpit en local)    |

> **IMPORTANTE:** Nunca registrar, imprimir ni compartir los valores reales de estos secretos.

---

## ConfigMap vs Secret

| Caracteristica  | ConfigMap (`sgvp-config`)             | Secret (`sgvp-secrets`)            |
|-----------------|----------------------------------------|------------------------------------|
| Datos           | No sensibles                          | Sensibles                         |
| Ejemplos        | PORT, NODE_ENV, CORS_ORIGIN, SMTP_HOST | DATABASE_URL, JWT_SECRET           |
| Almacenamiento  | Texto plano en etcd                   | Base64 en etcd (cifrable)          |
| Acceso en pod   | `envFrom: configMapRef`               | `envFrom: secretRef`               |
| En git          | Si, versionado                        | No, excluido por .gitignore        |

Configuracion actual del ConfigMap:

- `PORT`: 4000
- `METRICS_PORT`: 9100
- `NODE_ENV`: production
- `CORS_ORIGIN`: https://sgvp.local
- `SMTP_HOST`: mailpit.sgvp.svc.cluster.local
- `SMTP_PORT`: 1025
- `LOG_LEVEL`: info
- Otros: `JWT_EXPIRES_IN`, `LOGIN_MAX_FALLOS_CUENTA`, `LOGIN_MAX_FALLOS_IP`, `LOGIN_BLOQUEO_MINUTOS`

---

## TLS -- Gestion de certificados

cert-manager automatiza la emision y renovacion de certificados TLS:

```
Issuer (selfsigned)
      |
      | emite
      v
Certificate (sgvp-ca)        <-- isCA: true, duracion: 10 anios
      |
      | almacena clave en Secret sgvp-ca-key-pair
      v
Issuer (sgvp-ca-issuer)      <-- firma certificados con el CA
      |
      | emite (anotacion cert-manager.io/issuer en Ingress)
      v
Secret (sgvp-tls)            <-- certificado TLS para sgvp.local
      |
      | referenciado por
      v
Ingress (sgvp-ingress)       <-- Traefik termina TLS
```

- El certificado TLS se renueva automaticamente antes de expirar.
- En produccion: reemplazar el Issuer self-signed por un ClusterIssuer ACME (Let's Encrypt).

---

## NetworkPolicies -- Defensa en profundidad

Las NetworkPolicies implementan el principio de minimo privilegio a nivel de red:

### 1. default-deny-ingress
- **Efecto:** Bloquea TODO el trafico entrante al namespace `sgvp`.
- **Alcance:** Todos los pods (`podSelector: {}`).
- **Razon:** Seguridad por defecto; solo se permite lo explicitamente autorizado.

### 2. allow-traefik-to-web
- **Permite:** Traefik (kube-system) -> sgvp-web (puerto 8080).
- **Razon:** El frontend debe ser accesible desde el Ingress.

### 3. allow-traefik-to-api
- **Permite:** Traefik (kube-system) -> sgvp-api (puerto 4000).
- **Razon:** La API debe ser accesible desde el Ingress para rutas `/api`.

### 4. allow-monitoring-to-metrics
- **Permite:** Pods de monitoring (namespace monitoring) -> sgvp-api (puerto 9100).
- **Razon:** Prometheus necesita hacer scrape de metricas, pero solo al puerto de metricas, no al de la app.

### 5. allow-api-to-mailpit
- **Permite:**
  - sgvp-api -> mailpit (puerto 1025, SMTP).
  - Traefik -> mailpit (puerto 8025, interfaz web).
- **Razon:** Solo la API puede enviar correos. La interfaz web de Mailpit es accesible para desarrollo.

### Resumen visual

```
[Internet] -> Traefik (kube-system)
                 |
     +-----------+-----------+
     |                       |
sgvp-web:8080         sgvp-api:4000
                         |
                   mailpit:1025
                   
Prometheus (monitoring) -> sgvp-api:9100

Cualquier otro trafico -> BLOQUEADO
```

---

## Seguridad en CI/CD

### Pipeline ci.yaml

1. **Gitleaks:** Escanea el repositorio buscando secretos filtrados. Si detecta alguno, el pipeline falla.
2. **Hadolint:** Valida Dockerfiles contra mejores practicas de seguridad (usuario no-root, etc.).
3. **Kubeconform:** Valida manifests K8s contra schemas oficiales, detectando errores antes del deploy.
4. **Permisos minimos:** Los workflows usan `permissions: contents: read, packages: write`, sin acceso de escritura al repositorio.
5. **No se imprimen secretos:** Los secrets de GitHub (`GITHUB_TOKEN`, `GITLEAKS_LICENSE`) se inyectan como variables de entorno y nunca se hacen echo.

### Pipeline e2e-k8s.yaml

- Crea secretos de prueba con valores ficticios (no reales) para el cluster de CI.
- El cluster se destruye al finalizar (`k3d cluster delete`).

---

## Aislamiento de tokens -- gh-sgvp / git-sgvp

Para prevenir contaminacion entre cuentas de GitHub cuando se trabaja con multiples identidades:

- Se usan wrappers (`gh-sgvp`, `git-sgvp`) que apuntan a credenciales especificas del proyecto.
- Esto evita que un `git push` accidentalmente use credenciales de otra cuenta.
- Cada wrapper configura `GH_CONFIG_DIR` o `GIT_SSH_COMMAND` apuntando a la identidad correcta.

---

## Recomendaciones para produccion

| Area               | Estado actual                      | Recomendacion para produccion               |
|--------------------|------------------------------------|----------------------------------------------|
| **Secretos**       | Script local + kubectl             | External Secrets Operator + AWS SSM o Vault  |
| **TLS**            | Self-signed via cert-manager       | Let's Encrypt (ACME) via ClusterIssuer       |
| **RBAC**           | Permisos por defecto de k3d        | Roles y RoleBindings granulares por servicio  |
| **Pod Security**   | Sin restricciones                  | Pod Security Standards (restricted)           |
| **Network**        | Ingress policies solamente         | Agregar Egress policies (ej: solo DNS y Neon) |
| **Registry**       | ghcr.io publico                    | Registry privado con image scanning           |
| **Backups**        | No configurados                    | Velero para backups del cluster               |
| **Autoscaling**    | Replicas fijas (1)                 | HPA basado en CPU y metricas custom           |
| **Observabilidad** | Loki filesystem sin persistencia   | Loki con backend S3 y retencion configurada   |
| **SMTP**           | Mailpit (captura)                  | SES, SendGrid o relay SMTP corporativo        |
| **Secretos en CI** | GitHub Secrets                     | OIDC federation (sin secretos de larga vida)  |
| **Auditoria**      | No configurada                     | Audit logging de Kubernetes habilitado        |
