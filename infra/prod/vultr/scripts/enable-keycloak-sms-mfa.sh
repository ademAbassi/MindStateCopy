#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PROVIDERS_DIR="${ROOT_DIR}/keycloak/providers"
JAR_GLOB="${PROVIDERS_DIR}/netzbegruenung.keycloak-2fa-sms-authenticator"*.jar
SMS_ENV_FILE="${ROOT_DIR}/.env.sms"

cd "${ROOT_DIR}"

if [ -f "${SMS_ENV_FILE}" ]; then
  set -a
  # shellcheck disable=SC1090
  . "${SMS_ENV_FILE}"
  set +a
fi

echo "==> Verification du provider SMS Keycloak"
mkdir -p "${PROVIDERS_DIR}"

shopt -s nullglob
sms_jars=(${JAR_GLOB})
shopt -u nullglob

if [ "${#sms_jars[@]}" -eq 0 ]; then
  echo "ERREUR: aucun JAR SMS trouve dans ${PROVIDERS_DIR}"
  echo
  echo "Ajoute d'abord un JAR compatible Keycloak 26.0.x, par exemple:"
  echo "  ${PROVIDERS_DIR}/netzbegruenung.keycloak-2fa-sms-authenticator.jar"
  echo
  echo "Puis relance:"
  echo "  ./scripts/enable-keycloak-sms-mfa.sh"
  exit 1
fi

echo "Provider detecte:"
for jar in "${sms_jars[@]}"; do
  echo "  - ${jar}"
done

echo
echo "==> Version Keycloak actuelle"
docker compose run --rm --entrypoint /opt/keycloak/bin/kc.sh keycloak --version || true

echo
echo "==> Reconstruction runtime Keycloak avec le provider monte"
docker compose up -d --force-recreate keycloak

echo
echo "==> Verification rapide des logs Keycloak"
docker compose logs --tail=120 keycloak

echo
echo "Provider installe cote container."
echo
echo "==> Verification de la configuration Twilio locale"
missing_twilio=0
for required_var in TWILIO_ACCOUNT_SID TWILIO_AUTH_TOKEN TWILIO_FROM_NUMBER; do
  if [ -z "${!required_var:-}" ]; then
    echo "ERREUR: ${required_var} est absent. Cree ${SMS_ENV_FILE} depuis .env.sms.example."
    missing_twilio=1
  fi
done

if [ "${missing_twilio}" -eq 1 ]; then
  exit 1
fi

masked_sid="${TWILIO_ACCOUNT_SID:0:6}********************************"
echo "Twilio Account SID: ${masked_sid}"
echo "Twilio sender: ${TWILIO_FROM_NUMBER}"
echo "Twilio Auth Token: present, non affiche"
echo
echo "Dans l'execution Keycloak 'SMS Authentication (2FA)', utilise:"
echo "  SMS API URL: https://api.twilio.com/2010-04-01/Accounts/${TWILIO_ACCOUNT_SID}/Messages.json"
echo "  URL encode data: enabled"
echo "  Basic Auth Username: ${TWILIO_ACCOUNT_SID}"
echo "  API Secret: valeur de TWILIO_AUTH_TOKEN dans ${SMS_ENV_FILE}"
echo "  Message Attribute: Body"
echo "  Receiver Phone Number Attribute: To"
echo "  Sender Phone Number Attribute: From"
echo "  SenderId: ${TWILIO_FROM_NUMBER}"
echo
echo "Il reste a configurer dans l'admin Keycloak:"
echo "  1. Authentication -> Required actions -> activer Phone Validation et Update Mobile Number"
echo "  2. Authentication -> Flows -> copier Browser"
echo "  3. Ajouter SMS Authentication (2FA)"
echo "  4. Configurer Twilio dans l'execution SMS"
echo "  5. Authentication -> Bindings -> Browser Flow = ton flow copie"
echo
echo "Runbook detaille: infra/prod/vultr/KEYCLOAK_SMS_MFA.md"
