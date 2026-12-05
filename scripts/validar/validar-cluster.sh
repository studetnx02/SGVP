#!/usr/bin/env bash
set -euo pipefail
PASS=0; FAIL=0
check() { if eval "$2" >/dev/null 2>&1; then echo "[PASS] $1"; PASS=$((PASS+1)); else echo "[FAIL] $1"; FAIL=$((FAIL+1)); fi }

check "k3d cluster exists" "k3d cluster list -o json | grep -q sgvp"
check "2 nodes ready" "[ $(kubectl get nodes --no-headers | grep -c Ready) -ge 2 ]"
check "sgvp namespace exists" "kubectl get ns sgvp"
check "sgvp-api running" "kubectl -n sgvp get deploy sgvp-api -o jsonpath='{.status.readyReplicas}' | grep -qE '[1-9]'"
check "sgvp-web running" "kubectl -n sgvp get deploy sgvp-web -o jsonpath='{.status.readyReplicas}' | grep -qE '[1-9]'"
check "mailpit running" "kubectl -n sgvp get deploy mailpit -o jsonpath='{.status.readyReplicas}' | grep -qE '[1-9]'"
check "cert-manager running" "kubectl -n cert-manager get deploy cert-manager -o jsonpath='{.status.readyReplicas}' | grep -qE '[1-9]'"
check "prometheus running" "kubectl -n monitoring get statefulset prometheus-kube-prometheus-stack-prometheus -o jsonpath='{.status.readyReplicas}' | grep -qE '[1-9]'"
check "grafana running" "kubectl -n monitoring get deploy kube-prometheus-stack-grafana -o jsonpath='{.status.readyReplicas}' | grep -qE '[1-9]'"

echo ""
echo "Results: $PASS passed, $FAIL failed"
[ "$FAIL" -eq 0 ]
