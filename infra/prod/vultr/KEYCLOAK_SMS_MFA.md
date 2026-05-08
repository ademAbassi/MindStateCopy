# MFA SMS OTP Keycloak

Cette stack de production garde Keycloak comme fournisseur d'identité et ajoute
un second facteur SMS OTP via un provider d'authentification Keycloak.

## Compatibilité

La stack Vultr utilise actuellement :

```bash
docker compose exec keycloak /opt/keycloak/bin/kc.sh --version
```

Famille attendue : Keycloak `26.0.x`.

Utilisez une release compatible de `netzbegruenung/keycloak-mfa-plugins`,
idéalement `v26.0.x`, pour le JAR SMS :

```text
netzbegruenung.keycloak-2fa-sms-authenticator.jar
```

N'installez pas automatiquement la dernière release du plugin si Keycloak reste
pinné sur `quay.io/keycloak/keycloak:26.0`.

## Installer le provider

Depuis `infra/prod/vultr` sur le serveur :

```bash
mkdir -p keycloak/providers
cp netzbegruenung.keycloak-2fa-sms-authenticator.jar keycloak/providers/
cp .env.sms.example .env.sms
nano .env.sms
chmod +x scripts/enable-keycloak-sms-mfa.sh
./scripts/enable-keycloak-sms-mfa.sh
```

Si Keycloak n'affiche pas l'authenticator après le redémarrage, lancez un build
dans le container recréé puis redémarrez Keycloak :

```bash
docker compose exec keycloak /opt/keycloak/bin/kc.sh build
docker compose restart keycloak
```

Important : le script installe uniquement le provider côté runtime. L'envoi SMS
ne démarre qu'après la configuration du flow Keycloak et de Twilio dans
l'interface admin.

## Configuration Twilio

Ne stockez jamais les secrets Twilio dans Git. Gardez-les dans le gestionnaire
de secrets serveur ou dans l'environnement de déploiement.

Important : si un `Auth Token` Twilio a été copié dans un chat, un ticket ou un
document partagé, il doit être rotaté dans Twilio avant toute mise en production.

Sur le serveur, mettez uniquement ces valeurs dans `infra/prod/vultr/.env.sms`
qui est ignoré par Git :

```bash
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=replace-with-rotated-token
TWILIO_FROM_NUMBER=+15551234567
```

Le service Keycloak charge ce fichier via `env_file: ./.env.sms`, donc les
secrets restent hors Git tout en etant disponibles cote container.

Compte Twilio trial : les SMS ne partiront que vers des numéros vérifiés dans
Twilio. Pour envoyer à tous les utilisateurs en prod, il faut upgrade le compte
Twilio et utiliser un numéro émetteur valide.

Dans la configuration de l'exécution Keycloak `SMS Authentication (2FA)`,
Twilio se mappe généralement comme ceci :

```text
SMS API URL: https://api.twilio.com/2010-04-01/Accounts/<ACCOUNT_SID>/Messages.json
URL encode data: enabled
Basic Auth Username: <ACCOUNT_SID>
API Secret: <TWILIO_AUTH_TOKEN>
Message Attribute: Body
Receiver Phone Number Attribute: To
Sender Phone Number Attribute: From
SenderId: <TWILIO_FROM_NUMBER>
```

Utilisez le vrai numéro émetteur Twilio comme `SenderId`, par exemple
`+15551234567`.

## Flow d'authentification

Dans l'administration Keycloak :

1. Allez dans `Authentication -> Required actions`.
2. Activez `Phone Validation`.
3. Activez `Update Mobile Number`.
4. Allez dans `Authentication -> Flows`.
5. Copiez le flow `Browser` actuel. Ne modifiez pas directement le flow natif.
6. Dans le flow copié, ajoutez `SMS Authentication (2FA)` à côté de l'étape OTP existante.
7. Mettez-le en `Alternative` si TOTP reste le facteur principal avec SMS en fallback.
8. Nommez la première exécution SMS `sms-2fa`.
9. Configurez les champs HTTP Twilio sur cette exécution.
10. Allez dans `Authentication -> Bindings`.
11. Définissez `Browser Flow` sur le flow copié.

Les utilisateurs pourront ensuite configurer leur numéro depuis la console de
compte.

## Attribut téléphone

Le plugin gère la validation du téléphone via ses required actions. Si vous
initialisez des utilisateurs manuellement, gardez les numéros au format E.164 :

```text
+33612345678
```

Si un import ou une migration custom écrit directement les attributs utilisateur,
vérifiez le nom exact attendu par la version du plugin installée.
