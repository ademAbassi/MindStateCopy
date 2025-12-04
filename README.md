# MindState AI Platform

0. AI

pipenv --rm
pipenv install
pipenv shell # To activate this project's virtualenv
pipenv lock  # optional unless you changed Pipfile
pipenv run ai


1. Env.:

setx PIPENV_DOTENV_LOCATION "C:\Users\...\MindStateAI\GitHub\app\ai\.env"

Get-ChildItem -Path HKCU:\Environment

Import-Module Microsoft.PowerShell.Management

$env:PIPENV_DOTENV_LOCATION = [System.Environment]::GetEnvironmentVariable("PIPENV_DOTENV_LOCATION", "User")



    - envs/.env.ai
    - envs/.env.api
   
      Fill keys (OPENAI_API_KEY, SERVICE_API_KEY...)

2. Start local dev:
   docker compose up --build

3. Create user:
   POST http://localhost:8001/user
   {
   "id":"userA",
   "name":"User A",
   "prompt":"You are a polite assistant for User A."
   }

4. Upload document:
   POST http://localhost:8001/documents/upload (form: user_id + file)

5. Chat:
   POST http://localhost:8001/chat
   { "user_id":"userA", "user_message":"Question..." }


## Deploy
See k8s charts and .github/workflows. Configure secrets (OPENAI, KUBE_CONFIG, GHCR_TOKEN).

kubectl apply -f namespace.yaml
kubectl apply -f secret-frontend.yaml
kubectl apply -f configmap-nginx.yaml
kubectl apply -f deployment.yaml
kubectl apply -f service.yaml
kubectl apply -f ingress.yaml
# optional
kubectl apply -f hpa.yaml

If you need to pull from a private registry, run:

kubectl create secret docker-registry regcred \
--docker-server=ghcr.io \
--docker-username=<YOUR_USER> \
--docker-password=<YOUR_TOKEN> \
--docker-email=<YOUR_EMAIL> \
-n mindstate-ai

And ensure deployment.yaml lists imagePullSecrets: - name: regcred

...

### Understand where costs come from

You’re billed by tokens, not requests.

Type	Example model	Billing unit	Approx. cost (as of Oct 2025)
Embeddings	text-embedding-3-small	per 1K tokens	$0.02 / 1M tokens
Chat/LLM	gpt-4o-mini, gpt-4o	per 1K tokens (input/output)	$0.15–$5 / 1M tokens depending on model
Example:

1 page of text ≈ 750 tokens.

Embedding 10,000 docs × 750 tokens = 7.5M tokens → $0.15 with embedding-3-small.

Chat cost: 500-token prompt + 200-token answer → 700 tokens/request.
→ 1000 queries/month = 0.7M tokens = ~$0.1–$3 depending on model.