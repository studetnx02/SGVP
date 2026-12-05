#!/usr/bin/env bash
set -euo pipefail
PASS=0; FAIL=0
check() { if eval "$2" >/dev/null 2>&1; then echo "[PASS] $1"; ((PASS++)); else echo "[FAIL] $1"; ((FAIL++)); fi }

check "API /healthz HTTPS" "curl -sfk --resolve sgvp.local:443:127.0.0.1 https://sgvp.local/healthz | grep -q ok"
check "API /readyz HTTPS" "curl -sfk --resolve sgvp.local:443:127.0.0.1 https://sgvp.local/readyz | grep -q ok"
check "API /api/salud HTTPS" "curl -sfk --resolve sgvp.local:443:127.0.0.1 https://sgvp.local/api/salud | grep -q ok"
check "Web / HTTPS" "curl -sfk --resolve sgvp.local:443:127.0.0.1 https://sgvp.local/ | grep -q html"
check "TLS certificate valid" "echo | openssl s_client -connect 127.0.0.1:443 -servername sgvp.local 2>/dev/null | openssl x509 -noout -dates"

# Metrics (via pod exec to avoid needing port-forward)
API_POD=$(kubectl -n sgvp get pod -l app=sgvp-api -o jsonpath='{.items[0].metadata.name}')
check "Metrics endpoint" "kubectl -n sgvp exec $API_POD -- wget -qO- http://localhost:9100/metrics | grep -q http_requests_total"
check "Prometheus target up" "kubectl -n monitoring port-forward statefulset/prometheus-kube-prometheus-stack-prometheus 19090:9090 &>/dev/null & PF_PID=\$!; sleep 2; curl -sf 'http://localhost:19090/api/v1/targets?state=active' 2>/dev/null | grep -q sgvp-api; RC=\$?; kill \$PF_PID 2>/dev/null; exit \$RC"

echo ""
echo "Results: $PASS passed, $FAIL failed"
[ "$FAIL" -eq 0 ]
