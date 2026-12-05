#!/usr/bin/env bash
set -euo pipefail

ARCHIVO_SECRETOS="${1:-server/.env.k8s}"

if [[ ! -f "$ARCHIVO_SECRETOS" ]]; then
  echo "ERROR: no existe $ARCHIVO_SECRETOS" >&2
  exit 1
fi

grep -q '^DATABASE_URL=' "$ARCHIVO_SECRETOS" || {
  echo "ERROR: $ARCHIVO_SECRETOS no contiene DATABASE_URL" >&2
  exit 1
}

genera_si_falta() {
  local clave="$1" valor="$2"
  if grep -q "^${clave}=" "$ARCHIVO_SECRETOS"; then
    echo "  $clave ya existe, se conserva."
  else
    echo "${clave}=${valor}" >> "$ARCHIVO_SECRETOS"
    echo "  $clave generado."
  fi
}

echo "=== Generando secretos en $ARCHIVO_SECRETOS ==="

genera_si_falta "JWT_SECRET"             "$(openssl rand -hex 64)"
genera_si_falta "DEMO_PASSWORD"          "$(openssl rand -base64 18 | tr -d '/+=' | head -c 24)"
genera_si_falta "GRAFANA_ADMIN_PASSWORD" "$(openssl rand -base64 18 | tr -d '/+=' | head -c 24)"
genera_si_falta "SMTP_PASS"             "$(openssl rand -hex 16)"

chmod 600 "$ARCHIVO_SECRETOS"
echo "=== Listo. Permisos: 600 ==="
echo "  Claves en archivo: $(grep -c '=' "$ARCHIVO_SECRETOS")"
