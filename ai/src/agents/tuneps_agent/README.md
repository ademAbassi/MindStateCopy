# TUNEPS Agent - Documentation

Agent RAG pour les appels d'offres publics tunisiens (TUNEPS.tn).

## Fonctionnalités

- **Scraping automatique** des appels d'offres depuis tuneps.tn
- **Indexation RAG** dans Qdrant pour recherche sémantique
- **Chat intelligent** avec GPT-4.1 pour requêtes en langage naturel
- Support multilingue : Français, Arabe, Anglais

## Installation

```bash
# Installer les dépendances
pipenv install

# Installer Chromium pour Playwright
playwright install chromium
```

## Configuration

Variables d'environnement requises dans `.env`:

```env
# Obligatoire
OPENAI_API_KEY_TUNEPS=sk-...

# Déjà configurés (réutilisés)
QDRANT_URL=http://localhost:6333
EMBEDDING_MODEL=text-embedding-3-small
EMBEDDING_DIM=1536
```

## API Endpoints

| Méthode | Endpoint | Description |
|---------|----------|-------------|
| POST | `/tuneps/chat` | Chat avec l'agent RAG |
| POST | `/tuneps/scrape` | Scraper + indexer automatiquement |
| GET | `/tuneps/scrape/status` | Statut du dernier scraping |
| GET | `/tuneps/tenders` | Lister les appels d'offres |
| GET | `/tuneps/tenders/{id}` | Détails d'un appel d'offre |
| DELETE | `/tuneps/tenders/{id}` | Supprimer un appel d'offre |
| GET | `/tuneps/stats` | Statistiques |

## Utilisation

### 1. Scraper les appels d'offres

```bash
curl -X POST http://localhost:8000/tuneps/scrape \
  -H "Content-Type: application/json" \
  -d '{"max_pages": 10}'
```

**Réponse:**
```json
{
  "status": "completed",
  "pages_scraped": 10,
  "tenders_found": 45,
  "tenders_new": 30,
  "tenders_updated": 15,
  "tenders_indexed": 30
}
```

### 2. Chatter avec l'agent

```bash
curl -X POST http://localhost:8000/tuneps/chat \
  -H "Content-Type: application/json" \
  -d '{"message": "Trouvez les appels d offres pour les travaux de construction"}'
```

**Réponse:**
```json
{
  "response": "🔍 Résultats pour: travaux de construction\n\n📋 Réf: AO-2024-001\n• Titre: Construction école...",
  "conversation_id": "abc-123"
}
```

### 3. Lister les tenders

```bash
curl "http://localhost:8000/tuneps/tenders?page=1&page_size=20"
```

## Architecture

```
tuneps_agent/
├── api/
│   ├── router.py      # Endpoints FastAPI
│   └── schemas.py     # Modèles Pydantic
├── db/
│   └── models.py      # Tender, ScrapingLog
├── services/
│   ├── agent.py       # Agent LangChain
│   ├── scraper.py     # Playwright + auto-index
│   ├── rag_service.py # Indexation RAG
│   └── qdrant_service.py
├── tools/
│   ├── tender_search.py
│   └── tender_details.py
├── config.py
└── prompts.py
```

## Workflow

```
1. POST /tuneps/scrape
   ├── Playwright navigue sur tuneps.tn
   ├── Extrait les appels d'offres
   ├── Sauvegarde en PostgreSQL
   └── Indexe automatiquement dans Qdrant

2. POST /tuneps/chat
   ├── Recherche sémantique dans Qdrant
   ├── LLM génère la réponse
   └── Retourne les résultats formatés
```

## Enregistrer le Router

Dans `ai/src/main.py`:

```python
from ai.src.agents.tuneps_agent.api.router import router as tuneps_router

app.include_router(tuneps_router)
```

## Tables de Base de Données

L'agent crée automatiquement ces tables:
- `tuneps_tenders` - Appels d'offres
- `tuneps_scraping_logs` - Logs de scraping
- `tuneps_history` - Historique des conversations
