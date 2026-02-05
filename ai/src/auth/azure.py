import os
import requests

from ..utils.logger import log

# 🔐 Keycloak config
KEYCLOAK_URL = os.getenv("KEYCLOAK_URL")               # http://localhost:8080
KEYCLOAK_REALM = os.getenv("KEYCLOAK_REALM")           # mindstate
KEYCLOAK_CLIENT_ID = os.getenv("KEYCLOAK_CLIENT_ID")   # mindstate-ai
KEYCLOAK_CLIENT_SECRET = os.getenv("KEYCLOAK_CLIENT_SECRET")
MICROSOFT_CLIENT_ID = os.getenv("MICROSOFT_CLIENT_ID")


def get_azure_token(
    keycloak_token: str
):
    url = f"{KEYCLOAK_URL}/realms/{KEYCLOAK_REALM}/protocol/openid-connect/token"

    data = {
        "grant_type": "urn:ietf:params:oauth:grant-type:token-exchange",
        "subject_token": keycloak_token,
        "subject_token_type": "urn:ietf:params:oauth:token-type:access_token",
        "client_id": KEYCLOAK_CLIENT_ID,
        "client_secret": KEYCLOAK_CLIENT_SECRET,
        "requested_token_type": "urn:ietf:params:oauth:token-type:access_token",
        "audience": MICROSOFT_CLIENT_ID,
        "scope": "openid profile email offline_access https://graph.microsoft.com/.default"
    }

    r = requests.post(url, data=data)
    r.raise_for_status()

    log.info("azure token : %s", r)

    return r.json()


def refresh_azure_token(
    refresh_token: str,
    tenant_id: str,
    client_id: str,
    client_secret: str
):
    url = f"https://login.microsoftonline.com/{tenant_id}/oauth2/v2.0/token"

    data = {
        "grant_type": "refresh_token",
        "refresh_token": refresh_token,
        "client_id": client_id,
        "client_secret": client_secret,
        "scope": "https://graph.microsoft.com/.default offline_access"
    }

    r = requests.post(url, data=data)
    r.raise_for_status()

    log.info("azure token : %s", r)

    return r.json()

# Example : https://mindstateai139.sharepoint.com/
# site = get_sharepoint_site(
#     azure_access_token,
#     hostname="mindstateai139.sharepoint.com",
#     site_path="Site de communication"
# )
# site_id = site["id"]

def get_sharepoint_site(azure_access_token, hostname, site_path):
    url = f"https://graph.microsoft.com/v1.0/sites/{hostname}:/sites/{site_path}"
    headers = {"Authorization": f"Bearer {azure_access_token}"}

    r = requests.get(url, headers=headers)
    r.raise_for_status()

    log.info("azure site : %s", r)

    return r.json()

def list_documents(azure_access_token, site_id):
    url = f"https://graph.microsoft.com/v1.0/sites/{site_id}/drive/root/children"
    headers = {"Authorization": f"Bearer {azure_access_token}"}

    r = requests.get(url, headers=headers)
    r.raise_for_status()

    log.info("azure documents : %s", r)

    return r.json()["value"]

def download_file(azure_access_token, download_url):
    headers = {"Authorization": f"Bearer {azure_access_token}"}
    r = requests.get(download_url, headers=headers)
    r.raise_for_status()
    return r.content

