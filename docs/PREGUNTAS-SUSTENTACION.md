# Preguntas Frecuentes -- Sustentacion APF3

**Alumno:** Vicente Paz Vilchez -- U25201155  
**Curso:** Servicios Cloud, UTP  
**Proyecto:** SGVP (Sistema de Gestion Veterinaria Paraiso)

---

## 1. Por que elegiste k3d en lugar de Minikube o Kind?

k3d ejecuta K3s (una distribucion ligera de Kubernetes certificada por CNCF) dentro de contenedores Docker, lo que lo hace mas rapido de crear y destruir que Minikube. A diferencia de Kind, k3d incluye Traefik como Ingress Controller por defecto y soporta mapping de puertos del host al load balancer de forma nativa. Ademas, K3s consume menos recursos (RAM y CPU) que un Kubernetes completo, ideal para desarrollo local y CI.

## 2. Como funciona la estructura base/overlay de Kustomize?

La carpeta `k8s/base/` contiene los recursos comunes que no dependen del entorno: Deployment, Service, ConfigMap, ServiceMonitor y Namespace. La carpeta `k8s/overlays/local/` referencia la base y agrega recursos especificos del entorno local: Ingress con Traefik, certificados TLS con cert-manager, NetworkPolicies, y el deployment de Mailpit. Para desplegar se usa `kubectl apply -k k8s/overlays/local/`, que fusiona la base con el overlay. Para produccion se crearia otro overlay con valores distintos.

## 3. Que pasa si el pod de cert-manager se muere?

Si cert-manager se cae, los certificados TLS existentes siguen funcionando hasta que expiren, ya que estan almacenados como Secrets de Kubernetes. Lo que se pierde es la capacidad de emitir nuevos certificados o renovar los existentes. Kubernetes intentara reiniciar el pod automaticamente gracias al Deployment. En un escenario critico, si el certificado expira antes de que cert-manager se recupere, Traefik empezaria a rechazar conexiones TLS.

## 4. Como funcionan las NetworkPolicies? Cual es la diferencia entre Ingress y Egress?

Las NetworkPolicies son reglas de firewall a nivel de pod. Las reglas de tipo Ingress controlan que trafico puede **entrar** a un pod, mientras que las de Egress controlan que trafico puede **salir** de un pod. En SGVP usamos una politica `default-deny-ingress` que bloquea todo el trafico entrante al namespace, y luego politicas que permiten trafico especifico: Traefik hacia web y api, monitoring hacia el puerto de metricas, y api hacia mailpit.

## 5. Por que se exponen las metricas en un puerto separado (:9100) y no en el mismo que la API (:4000)?

Separar el puerto de metricas (9100) del puerto de la aplicacion (4000) aporta seguridad y aislamiento. El puerto 9100 no esta expuesto al Ingress, solo es accesible internamente por Prometheus a traves de la NetworkPolicy `allow-monitoring-to-metrics`. De esta forma, los usuarios finales no pueden acceder al endpoint `/metrics` y la informacion del sistema no se filtra. Ademas, si la API tiene problemas de rendimiento, el servidor de metricas sigue respondiendo independientemente.

## 6. Como descubre Prometheus el target de SGVP? Que es un ServiceMonitor?

Un ServiceMonitor es un CRD (Custom Resource Definition) del operador Prometheus que define como descubrir y hacer scrape de servicios. Nuestro ServiceMonitor `sgvp-api` selecciona pods con el label `app: sgvp-api` y configura el scrape en el puerto `metrics` cada 15 segundos en el path `/metrics`. Prometheus detecta automaticamente el ServiceMonitor gracias a la configuracion `serviceMonitorSelectorNilUsesHelmValue=false`, que le permite descubrir ServiceMonitors en cualquier namespace.

## 7. Cual es el flujo de una alerta? (PrometheusRule -> AlertManager -> email)

Prometheus evalua continuamente las expresiones PromQL definidas en el PrometheusRule. Si una condicion se cumple durante el tiempo indicado en `for`, la alerta pasa a estado "firing" y se envia a AlertManager. AlertManager agrupa las alertas por `alertname`, espera 30 segundos (`groupWait`) para acumular alertas del mismo grupo, y luego envia un email a `alertas@sgvp.local` a traves del SMTP de Mailpit (puerto 1025). Las alertas se reenvian cada hora (`repeatInterval`) si no se resuelven.

## 8. Por que usas Mailpit en lugar de un servidor SMTP real?

Mailpit es un servidor SMTP de desarrollo que captura todos los correos sin enviarlos realmente a internet. Esto es ideal para desarrollo y demo porque permite verificar que las alertas de AlertManager y los correos de la aplicacion se envian correctamente, sin riesgo de spam ni necesidad de configurar credenciales reales de un proveedor de email. Su interfaz web (puerto 8025) permite visualizar los correos recibidos. En produccion se reemplazaria por un servicio como SES, SendGrid o un relay SMTP corporativo.

## 9. Como se gestionan los secretos con generar-secretos.sh?

El script `generar-secretos.sh` lee el archivo `server/.env.k8s` (que ya debe contener `DATABASE_URL`) y genera valores aleatorios para `JWT_SECRET`, `DEMO_PASSWORD`, `GRAFANA_ADMIN_PASSWORD` y `SMTP_PASS` usando `openssl rand`. El archivo se protege con permisos 600. Luego, el script de deploy crea un Secret de Kubernetes con `kubectl create secret generic sgvp-secrets --from-env-file=server/.env.k8s`. Los pods acceden a los secretos via `envFrom: secretRef`, que inyecta cada clave como variable de entorno. El archivo `.env.k8s` esta excluido de git por `.gitignore`.

## 10. Que es Pino y por que logging estructurado?

Pino es una libreria de logging para Node.js que genera logs en formato JSON (structured logging). A diferencia de `console.log` con texto plano, los logs estructurados tienen campos maquina-legibles como `level`, `msg`, `timestamp`, `req`, y `res`. Esto permite que herramientas como Loki indexen y filtren logs eficientemente. Con Grafana Alloy como recolector, los logs de los pods se envian a Loki y se consultan desde Grafana usando LogQL, integrando logs y metricas en una sola plataforma.

## 11. Como funciona el pipeline de CI?

El workflow `ci.yaml` se ejecuta en push a main y feature branches, y en pull requests. Tiene 3 jobs secuenciales: (1) **lint** valida Dockerfiles con Hadolint, manifests K8s con Kubeconform, y escanea secretos filtrados con Gitleaks; (2) **test** instala dependencias de frontend y backend y hace build del frontend; (3) **build-push** (solo si lint y test pasan) construye imagenes Docker para api y web y las publica en GitHub Container Registry (ghcr.io). Adicionalmente, el workflow `e2e-k8s.yaml` levanta un cluster k3d real en CI y ejecuta verificaciones end-to-end.

## 12. Que cambiarias para llevar esto a produccion?

Para produccion cambiaria: (1) PostgreSQL gestionado (ya usamos Neon, pero con backups y failover); (2) cert-manager con ClusterIssuer ACME (Let's Encrypt) en vez de self-signed; (3) External Secrets Operator para obtener secretos de un vault externo; (4) HPA (Horizontal Pod Autoscaler) para escalar la API segun carga; (5) SMTP real (SES o SendGrid) en vez de Mailpit; (6) Politicas de Egress en NetworkPolicies; (7) Pod Security Standards (restricted); (8) RBAC mas granular; (9) Un cluster en la nube (EKS, GKE o AKS) con multiples nodos.

## 13. Como funciona el HPA que implementaste?

El proyecto tiene dos HorizontalPodAutoscalers desplegados en el namespace `sgvp`:

- **sgvp-api:** escala entre 1 y 4 replicas cuando el uso promedio de CPU supera el 70%.
- **sgvp-web:** escala entre 2 y 6 replicas con el mismo umbral de 70%.

El umbral de 70% es estandar en la industria: deja un 30% de margen antes de la saturacion, suficiente para absorber picos breves sin que la latencia se degrade. El minimo de 2 para web garantiza alta disponibilidad (si un pod cae, el otro sigue sirviendo); el maximo de 4 para la API se ajusta a la capacidad del cluster de 2 nodos.

El comportamiento de escalado tiene politicas asimetricas: scale-up rapido (hasta 2 pods cada 60s, estabilizacion 30s) y scale-down lento (1 pod cada 60s, estabilizacion 120s) para evitar flapping ante carga intermitente.

Los prerequisitos ya estan cubiertos: metrics-server corre en el cluster (viene con k3d/K3s) y los Deployments tienen `resources.requests.cpu` definidos, que es lo que el HPA usa para calcular el porcentaje de uso. Se verifica con `kubectl -n sgvp get hpa`.

## 14. Cual es la diferencia entre liveness probe y readiness probe?

El **liveness probe** verifica que el contenedor esta vivo. Si falla, Kubernetes reinicia el pod. En SGVP usa `GET /healthz` en el puerto 4000, con chequeo cada 15 segundos. El **readiness probe** verifica que el pod esta listo para recibir trafico. Si falla, Kubernetes lo saca del Service (deja de recibir requests) pero no lo reinicia. En SGVP usa `GET /readyz` cada 10 segundos. Esto permite que un pod que esta iniciando o temporalmente saturado no reciba trafico hasta estar listo.

## 15. Como enruta Traefik el trafico hacia los pods?

Traefik es el Ingress Controller por defecto de k3d/K3s. Lee los recursos Ingress del cluster y configura sus rutas automaticamente. Nuestro Ingress define que `sgvp.local` con path `/api` va al Service `sgvp-api:4000`, y `/` va al Service `sgvp-web:80`. Traefik tambien gestiona la terminacion TLS usando el Secret `sgvp-tls` generado por cert-manager. El trafico externo llega al load balancer de k3d (puertos 80/443), pasa por Traefik en kube-system, y se enruta al pod correcto en el namespace sgvp.

## 16. Que hace kubeconform en el pipeline de CI?

Kubeconform valida que los manifests YAML de Kubernetes sean sintacticamente correctos y cumplan con los schemas de la API de Kubernetes (version 1.30). Detecta errores como campos mal escritos, valores de tipo incorrecto, o recursos con campos requeridos faltantes antes de intentar aplicarlos al cluster. Se ejecuta con `--strict` para rechazar campos desconocidos y `--ignore-missing-schemas` para ignorar CRDs que no tienen schema (como ServiceMonitor).

## 17. Que es Gitleaks y por que esta en el CI?

Gitleaks es una herramienta de analisis estatico que escanea el historial de git buscando secretos filtrados accidentalmente: tokens, passwords, API keys, connection strings. Se ejecuta como step del job de lint en CI para detectar cualquier commit que contenga secretos antes de que se publique. Es una capa adicional de seguridad junto con `.gitignore` (que excluye archivos sensibles) y la generacion aleatoria de secretos con el script.

## 18. Que es un ConfigMap y en que se diferencia de un Secret?

Un ConfigMap almacena datos de configuracion no sensibles como pares clave-valor. En SGVP, el ConfigMap `sgvp-config` contiene `PORT`, `NODE_ENV`, `CORS_ORIGIN`, `SMTP_HOST`, etc. Un Secret es similar pero esta disenado para datos sensibles: Kubernetes lo almacena codificado en base64 y puede cifrarlo en etcd. En SGVP, el Secret `sgvp-secrets` contiene `DATABASE_URL`, `JWT_SECRET`, `DEMO_PASSWORD`, etc. Ambos se inyectan al pod via `envFrom`, pero la separacion asegura que los datos sensibles tengan un tratamiento diferenciado.

## 19. Que pasa si borro un pod manualmente?

Kubernetes detecta que el Deployment tiene menos replicas de las deseadas (1 en nuestro caso) y crea automaticamente un nuevo pod para reemplazarlo. Este comportamiento es parte del "reconciliation loop" del controller manager. El nuevo pod pasa por los probes (readiness y liveness) antes de recibir trafico. Si el pod estaba procesando un request, ese request se pierde, pero Kubernetes garantiza que siempre haya el numero deseado de replicas corriendo.

## 20. Que ventajas tiene el formato Kustomize sobre Helm para este proyecto?

Kustomize trabaja directamente con manifests YAML puros, sin necesidad de un lenguaje de templates. Es mas simple de entender: se ven los recursos reales, no templates con `{{ .Values }}`. Para un proyecto de tamano mediano como SGVP es suficiente. Helm es mas potente para distribuir charts reutilizables (como lo usamos con kube-prometheus-stack y cert-manager). En nuestro caso usamos ambos: Helm para instalar dependencias de terceros y Kustomize para nuestros propios manifests.
