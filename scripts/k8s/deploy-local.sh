#!/usr/bin/env bash
set -euo pipefail

CLUSTER_NAME="sgvp"
GRAFANA_PASS="${GRAFANA_ADMIN_PASSWORD:-admin}"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"

echo "=== SGVP – Deploy local k3d ==="

# 1. k3d cluster
if k3d cluster list -o json 2>/dev/null | grep -q "\"name\":\"$CLUSTER_NAME\""; then
  echo "[ok] Cluster $CLUSTER_NAME ya existe."
else
  echo "[+] Creando cluster $CLUSTER_NAME (1 server + 1 agent)..."
  k3d cluster create "$CLUSTER_NAME" \
    --servers 1 --agents 1 \
    -p "80:80@loadbalancer" \
    -p "443:443@loadbalancer" \
    --k3s-arg "--disable=servicelb@server:0" \
    --wait
fi

kubectl cluster-info --context "k3d-$CLUSTER_NAME" >/dev/null 2>&1
echo "[ok] kubectl apunta a k3d-$CLUSTER_NAME."

# 2. Helm repos
helm repo add jetstack https://charts.jetstack.io 2>/dev/null || true
helm repo add prometheus-community https://prometheus-community.github.io/helm-charts 2>/dev/null || true
helm repo add grafana https://grafana.github.io/helm-charts 2>/dev/null || true
helm repo update >/dev/null

# 3. cert-manager
if helm status cert-manager -n cert-manager >/dev/null 2>&1; then
  echo "[ok] cert-manager ya instalado."
else
  echo "[+] Instalando cert-manager..."
  helm install cert-manager jetstack/cert-manager \
    --namespace cert-manager --create-namespace \
    --set crds.enabled=true \
    --wait
fi

# 4. kube-prometheus-stack
if helm status kube-prometheus-stack -n monitoring >/dev/null 2>&1; then
  echo "[ok] kube-prometheus-stack ya instalado."
else
  echo "[+] Instalando kube-prometheus-stack..."
  helm install kube-prometheus-stack prometheus-community/kube-prometheus-stack \
    --namespace monitoring --create-namespace \
    --set grafana.adminPassword="$GRAFANA_PASS" \
    --set prometheus.prometheusSpec.serviceMonitorSelectorNilUsesHelmValue=false \
    --set prometheus.prometheusSpec.podMonitorSelectorNilUsesHelmValue=false \
    --set alertmanager.alertmanagerSpec.resources.requests.memory=64Mi \
    --set alertmanager.alertmanagerSpec.resources.limits.memory=128Mi \
    --wait --timeout 5m
fi

# 5. Loki (single binary)
if helm status loki -n monitoring >/dev/null 2>&1; then
  echo "[ok] Loki ya instalado."
else
  echo "[+] Instalando Loki..."
  helm install loki grafana/loki \
    --namespace monitoring \
    --set loki.auth_enabled=false \
    --set deploymentMode=SingleBinary \
    --set singleBinary.replicas=1 \
    --set backend.replicas=0 \
    --set read.replicas=0 \
    --set write.replicas=0 \
    --set loki.commonConfig.replication_factor=1 \
    --set loki.storage.type=filesystem \
    --set singleBinary.persistence.enabled=false \
    --wait --timeout 3m
fi

# 6. Grafana Alloy (log collector)
if helm status alloy -n monitoring >/dev/null 2>&1; then
  echo "[ok] Alloy ya instalado."
else
  echo "[+] Instalando Grafana Alloy..."
  helm install alloy grafana/alloy \
    --namespace monitoring \
    --set alloy.configMap.create=false \
    --wait --timeout 3m || echo "[!] Alloy install may need a custom config — continuing."
fi

# 7. Apply application manifests
echo "[+] Aplicando manifests (kustomize overlay local)..."
kubectl apply -k "$PROJECT_DIR/k8s/overlays/local/"

# 8. Apply monitoring configs
echo "[+] Aplicando configuraciones de monitoreo..."
kubectl apply -f "$PROJECT_DIR/k8s/monitoring/prometheus-rules.yaml"
kubectl apply -f "$PROJECT_DIR/k8s/monitoring/alertmanager-config.yaml"
kubectl apply -f "$PROJECT_DIR/k8s/monitoring/grafana-dashboard-configmap.yaml"

# 9. Wait for rollout
echo "[+] Esperando rollout de sgvp-api..."
kubectl rollout status deployment/sgvp-api -n sgvp --timeout=120s || true
echo "[+] Esperando rollout de sgvp-web..."
kubectl rollout status deployment/sgvp-web -n sgvp --timeout=120s || true

# 10. /etc/hosts
if grep -q "sgvp.local" /etc/hosts; then
  echo "[ok] sgvp.local ya está en /etc/hosts."
else
  echo "[+] Agregando sgvp.local a /etc/hosts (necesita sudo)..."
  echo "127.0.0.1 sgvp.local" | sudo tee -a /etc/hosts
fi

echo ""
echo "============================================"
echo "  SGVP desplegado en k3d-$CLUSTER_NAME"
echo "============================================"
echo "  App:         https://sgvp.local"
echo "  API:         https://sgvp.local/api/salud"
echo "  Swagger:     https://sgvp.local/api/docs"
echo "  Mailpit:     kubectl port-forward -n sgvp svc/mailpit 8025:8025"
echo "  Grafana:     kubectl port-forward -n monitoring svc/kube-prometheus-stack-grafana 3000:80"
echo "  Prometheus:  kubectl port-forward -n monitoring svc/kube-prometheus-stack-prometheus 9090:9090"
echo "============================================"
