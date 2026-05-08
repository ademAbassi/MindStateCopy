# MindState — Vultr Single-VM Deploy

Drop-in production stack for a single Vultr (or any Linux) VM with Docker.
Caddy fronts everything on 80/443 with auto-HTTPS via Let's Encrypt.

## Hardware target

- 8 vCPU / 32 GB RAM / 480 GB NVMe
- Ubuntu 24.04 LTS
- Ports 22/80/443 open (ufw)
- 8 GB swap configured

## DNS — point these A records to the VM IP

```
mindstate.tech            A   <VM_IP>
www.mindstate.tech        A   <VM_IP>
ai.mindstate.tech         A   <VM_IP>
api.mindstate.tech        A   <VM_IP>
keycloak.mindstate.tech   A   <VM_IP>
```

If you use Cloudflare, set proxy = **DNS only (grey cloud)** for keycloak/ai
to let Caddy handle TLS directly. Cloudflare proxy can be enabled later.

## First-time bootstrap

```bash
cd infra/prod/vultr
docker compose pull            # pull GHCR images (login first if private)
docker compose up -d
docker compose logs -f caddy   # watch HTTPS provisioning
```

Caddy will request Let's Encrypt certs on first hit. Allow 1-2 min after
DNS resolves correctly.

## After first boot

1. Open https://keycloak.mindstate.tech and log in with bootstrap admin
   (defaults: `admindstate` / `admin@MindState_2025` — **change immediately**).
2. The realm `mindstate` was auto-imported. Update the redirect URIs:
   - Realm Settings → Clients → `mindstate-ui` and `mindstate-ai`
   - Replace any `http://localhost*` with `https://mindstate.tech*` /
     `https://ai.mindstate.tech*` as needed.
3. Create your super_admin user via Users → Add user → set password
   under Credentials → assign realm role `super_admin`.

## Updates

```bash
cd infra/prod/vultr
docker compose pull
docker compose up -d
```

## Keycloak SMS MFA

The Keycloak service mounts `./keycloak/providers` into
`/opt/keycloak/providers` so SMS OTP providers can be installed without changing
the base image.

See `KEYCLOAK_SMS_MFA.md` for the compatible plugin version, Twilio field
mapping, authentication flow setup, and the helper script:

```bash
./scripts/enable-keycloak-sms-mfa.sh
```

## Troubleshooting

- `docker compose logs caddy` — TLS / routing issues
- `docker compose logs ai` — backend errors
- `docker compose logs keycloak` — auth issues (often redirect URIs)
- `docker compose ps` — see what's running

## Backups

Postgres + Qdrant data live in named volumes (`pg_data`, `qdrant_data`).
For nightly backups, set up a cron job that pipes
`docker compose exec postgres pg_dumpall -U postgres` to S3 / B2 / Vultr
Object Storage. The Vultr automatic backups feature also covers the whole
VM disk daily.
