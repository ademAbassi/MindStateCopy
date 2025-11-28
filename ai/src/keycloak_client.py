import os
from keycloak import KeycloakOpenID

KEYCLOAK_URL = os.getenv("KEYCLOAK_URL")               # http://localhost:8080
KEYCLOAK_REALM = os.getenv("KEYCLOAK_REALM")           # mindstate
KEYCLOAK_CLIENT_ID = os.getenv("KEYCLOAK_CLIENT_ID")   # frontend client
KEYCLOAK_CLIENT_SECRET = os.getenv("KEYCLOAK_CLIENT_SECRET")

keycloak_openid = KeycloakOpenID(
    server_url=KEYCLOAK_URL,
    realm_name=KEYCLOAK_REALM,
    client_id=KEYCLOAK_CLIENT_ID,
    client_secret_key=KEYCLOAK_CLIENT_SECRET,
)
