# Providers Keycloak

Placez les fichiers JAR des providers Keycloak dans ce dossier sur le serveur.

Pour la MFA SMS OTP avec `netzbegruenung/keycloak-mfa-plugins`, utilisez une
release alignée avec la version majeure/mineure de Keycloak. La stack Vultr
utilise actuellement `quay.io/keycloak/keycloak:26.0`, donc préférez une
release plugin `v26.0.x` tant que Keycloak n'est pas mis à jour.

Ne committez ni les JAR des providers ni les secrets du fournisseur SMS.
