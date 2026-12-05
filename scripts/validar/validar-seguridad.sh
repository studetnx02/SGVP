#!/usr/bin/env bash
set -euo pipefail
PASS=0; FAIL=0
check() { if eval "$2" >/dev/null 2>&1; then echo "[PASS] $1"; ((PASS++)); else echo "[FAIL] $1"; ((FAIL++)); fi }

# NetworkPolicy: cross-namespace access should be blocked
check "NetworkPolicy: default→sgvp blocked" "! kubectl run audit-test --image=busybox --rm -i --restart=Never -n default --timeout=10s -- wget -qO- --timeout=3 http://sgvp-api.sgvp:4000/healthz 2>&1 | grep -q ok"

# Services are ClusterIP
check "sgvp-api is ClusterIP" "kubectl -n sgvp get svc sgvp-api -o jsonpath='{.spec.type}' | grep -q ClusterIP"
check "sgvp-web is ClusterIP" "kubectl -n sgvp get svc sgvp-web -o jsonpath='{.spec.type}' | grep -q ClusterIP"
check "mailpit is ClusterIP" "kubectl -n sgvp get svc mailpit -o jsonpath='{.spec.type}' | grep -q ClusterIP"

# /metrics not exposed via ingress
check "/metrics not exposed" "! curl -sfk --resolve sgvp.local:443:127.0.0.1 https://sgvp.local/metrics | grep -q http_requests_total"

# Secrets exist with right keys
check "Secret sgvp-secrets exists" "kubectl -n sgvp get secret sgvp-secrets"
check "Secret has DATABASE_URL" "kubectl -n sgvp get secret sgvp-secrets -o jsonpath='{.data.DATABASE_URL}' | base64 -d | grep -q ."
check "Secret has JWT_SECRET" "kubectl -n sgvp get secret sgvp-secrets -o jsonpath='{.data.JWT_SECRET}' | base64 -d | grep -q ."

# gitleaks
check "gitleaks clean" "gitleaks detect --no-git -v --exit-code 0 2>&1 | grep -q 'no leaks found'"

echo ""
echo "Results: $PASS passed, $FAIL failed"
[ "$FAIL" -eq 0 ]
