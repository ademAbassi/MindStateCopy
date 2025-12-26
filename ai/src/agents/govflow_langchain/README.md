# GovFlow LangChain - Autonomous AI Agent

> **Version LangChain complètement refactorisée de GovFlow**

## 🎯 Vue d'Ensemble

`govflow_langchain` est une refonte complète de l'agent GovFlow utilisant LangChain et ChatOpenAI pour une sélection autonome des workflows au lieu du routing manuel.

### Différences clés avec l'original

| Aspect | GovFlow Original | GovFlow LangChain |
|--------|------------------|-------------------|
| **Routing** | Manuel (if/else) | Autonome (agent LangChain) |
| **LLM Calls** | HTTP `requests` direct | `ChatOpenAI` (LangChain natif) |
| **Workflows** | Hard-coded | Tools sélectionnés automatiquement |
| **APIs** | ✅ Identiques | ✅ Identiques |
| **Modèles DB** | ✅ Compatibles | ✅ Compatibles |

---

## 🚀 Quick Start

### 1. Installation

Les dépendances sont les mêmes que l'original + L angChain:

```bash
pip install langchain langchain-openai langchain-community
```

### 2. Configuration

Utilise la même clé API que GovFlow original (`OPENAI_API_KEY_GOVFLOW`).

### 3. Lancer l'agent

```python
from ai.src.agents.govflow_langchain.services.agent import (
    create_govflow_langchain_agent,
    create_agent_executor
)

# Créer l'agent
agent = create_govflow_langchain_agent()
agent_executor = create_agent_executor(agent)

# Utiliser via API ou directement
```

---

## 📋 Les 5 Tools Disponibles

L'agent choisit automatiquement le bon tool basé sur la requête:

### 1. `classify_document`
- **Usage**: Classifier documents par département et type
- **Trigger**: "classify", "categorize", "quel type de document"
- **Output**: Classification JSON + explication natural language

### 2. `summarize_document`
- **Usage**: Générer des résumés détaillés
- **Trigger**: "summarize", "résumé", "aperçu"
- **Output**: Résumé global + sections

### 3. `search_company`
- **Usage**: Trouver société par nom ou IU
- **Trigger**: Nom de société mentionné, demande d'IU
- **Output**: Top 3 matches avec scores de similarité

### 4. `execute_tax_control`
- **Usage**: Contrôle fiscal (VENTES vs ACHATS)
- **Trigger**: "contrôle fiscal", "tax control", "vérifier TVA"
- **Output**: Rapport détaillé avec anomalies

### 5. `answer_question`
- **Usage**: Questions générales
- **Trigger**: Tout ce qui ne relève pas d'un autre tool
- **Output**: Réponse en langage naturel

---

## 🌐 API Endpoints

### `POST /ai/govflow-langchain/initialize`

Initialise une nouvelle session.

**Response**:
```json
{
  "session_id": "uuid"
}
```

### `POST /ai/govflow-langchain/task/{session_id}`

Envoie une requête à l'agent.

**Parameters**:
- `user_query` (form): Question/commande
- `user_id` (form, optional): ID utilisateur
- `file` (form, optional): Document à analyser

**Response**:
```json
{
  "result": "Réponse de l'agent en langage naturel",
  "task": "auto",
  "raw": { /* données brutes si applicable */ }
}
```

### `GET /ai/govflow-langchain/history/{session_id}`

Récupère l'historique de conversation.

### `DELETE /ai/govflow-langchain/history/{session_id}`

Supprime l'historique de session.

---

## 🏗️ Architecture

```
govflow_langchain/
├── config.py                  # Configuration (keys, models)
├── prompt.py                  # System prompt pour l'agent
├── tools/
│   ├── classification_tool.py
│   ├── summary_tool.py
│   ├── company_search_tool.py
│   ├── tax_control_tool.py
│   └── general_qa_tool.py
├── services/
│   └── agent.py               # Agent principal LangChain
└── api/
    └── router.py              # Endpoints FastAPI
```

---

## 🔧 Comment ça fonctionne ?

### Example: Classification automatique

**User**: "Classify this document" (uploads invoice)

**Agent**:
1. Détecte que c'est une demande de classification
2. Choisit automatiquement `classify_document` tool
3. Passe le document au tool
4. Retourne résultat en langage naturel

**Ancien code** (manuel):
```python
task = llm.call_llm_json(classify_query)
if task == "classification":
    # Manual classification logic...
```

**Nouveau code** (autonome):
```python
# L'agent décide tout seul!
result = agent.invoke({"messages": messages})
```

### Example: Tax Control multi-étapes

**User**: "Tax control" (uploads ventes_delice.xlsx)

**Agent**:
1. Détecte besoin de tax control
2. Extrait "delice" du nom du fichier
3. Utilise `search_company` → Trouve "Délice Danone (IU: 12345678)"
4. Demande confirmation à l'utilisateur
5. Une fois confirmé, utilise `execute_tax_control`
6. Retourne rapport détaillé

**Tout est automatique !**

---

## 🌍 Support Multilingue

L'agent détecte automatiquement la langue:

- **Français**: "Résume ce document"
- **English**: "Summarize this document"
- **العربية**: "لخص هذا المستند"

Tous les tools retournent dans la langue de la requête.

---

## 🔄 Réutilisation des Services

Les services existants de GovFlow sont **réutilisés**:

```python
# Reuse des prompts
from ai.src.agents.govflow.prompts import Prompt

# LLM service ChatOpenAI (govflow_langchain)
from ai.src.agents.govflow_langchain.services.llm_service import llm_service

# Reuse de cross_table pour tax control
from ai.src.agents.govflow.services.cross_table_service import CrossTableService

# Reuse de file extraction
from ai.src.agents.govflow.services.extraction_service import ExtractionService
```

**Pas de duplication de code** = Maintenance facile !

---

## 📊 Comparaison Performances

| Métrique | GovFlow Original | GovFlow LangChain |
|----------|------------------|-------------------|
| **Code base** | ~1700 lignes | ~600 lignes |
| **Complexité routing** | if/else manuel | Autonome |
| **Extensibilité** | Difficile | Facile (ajouter tool) |
| **Maintenabilité** | Moyenne | Élevée |
| **APIs** | ✅ Stable | ✅ Identiques |

---

## 🧪 Testing

### Test Endpoints (Postman)

1. **Initialize**:
   ```
   POST http://localhost:8000/ai/govflow-langchain/initialize
   ```

2. **Classification**:
   ```
   POST http://localhost:8000/ai/govflow-langchain/task/{session_id}
   Form data:
   - user_query: "Classify this document"
   - file: invoice.pdf
   ```

3. **Tax Control**:
   ```
   POST http://localhost:8000/ai/govflow-langchain/task/{session_id}
   Form data:
   - user_query: "Contrôle fiscal"
   - file: ventes_delice.xlsx
   ```

---

## ⚙️ Configuration Avancée

Dans `config.py`:

```python
# Disable specific tools
ENABLE_TAX_CONTROL_TOOL = False  # Désactiver tax control

# Agent behavior
AGENT_MAX_ITERATIONS = 10  # Max tool calls per query
AGENT_VERBOSE = True  # Debug logging
```

---

## 🚧 Limitations Connues

1. **CustomChatHistory not yet implemented** - Utilise SQLChatMessageHistory standard (pas de `user_id`, `created_at` custom)
2. **MinIO upload not automatic** - Files doivent être uploadés manuellement pour l'instant
3. **Company matching flow** - Simplifié par rapport à l'original (agent gère automatiquement)

---

## 📝 Next Steps / TODO

- [ ] Implement CustomChatHistory with user_id and created_at
- [ ] Add automatic MinIO upload after tax control
- [ ] Add unit tests for each tool
- [ ] Benchmark performance vs original
- [ ] Add more tools (e.g., IS calculation, TVA analysis)

---

## 👥 Migration depuis GovFlow Original

Pour migrer:

1. **APIs restent identiques** - Changez juste le prefix:
   - `/ai/govflow/...` → `/ai/govflow-langchain/...`

2. **Aucun changement côté frontend** nécessaire

3. **Déploiement side-by-side** possible pour tests A/B

---

## 📚 Ressources

- [Guide LangChain Agent](../../../.gemini/antigravity/brain/.../guide_langchain_agent.md)
- [Implementation Plan](../../../.gemini/antigravity/brain/.../implementation_plan.md)
- GovFlow Original: `ai/src/agents/govflow/`

---

## 🤝 Support

Pour questions ou issues:
- Voir documentation  originale GovFlow
- Consulter le guide LangChain

**Version**: 1.0.0  
**Date**: 2025-12-26  
**Author**: AI Assistant
