# Architecture de WAVE-cloud

[English](../../../architecture-overview.md) · [简体中文](../../zh-CN/docs/architecture-overview.md) · [繁體中文](../../zh-TW/docs/architecture-overview.md) · [日本語](../../ja/docs/architecture-overview.md) · **Français** · [Español](../../es/docs/architecture-overview.md)

Ce document décrit uniquement les responsabilités des composants et les flux de données ; la maturité actuelle et les risques sont suivis de manière centralisée dans [project-progress.md](project-progress.md).

## Points d'entrée clés

| Chemin | Responsabilité |
|---|---|
| `frontend/src/App.tsx` | Routes navigateur et source unique de vérité pour les points d'entrée utilisateur |
| `frontend/src/api/` | Clients REST, SSE et Socket.IO |
| `backend/app/main.py` | Application FastAPI, middlewares, routeurs, lifespan et ASGI Socket.IO |
| `backend/app/routers/` | Routeurs de compatibilité `/api` et `/api/v1` |
| `backend/app/services/` | Projets, stockage, fournisseurs cloud, entraînement, workflows, Agent et services de déploiement |
| `backend/app/tasks/` | Training Agent et workers de synchronisation des tâches cloud |
| `backend/app/vela/` | Sélection de Skills WAVE Agent, LLM, politiques et protocole MCP |
| `backend/app/services/agent_gateway.py` | Passerelle d'outils fixes partagée par l'Agent intégré et le MCP externe |
| `services/auto-annotator/` | Microservice GPU autonome d'auto-annotation (Ultralytics YOLO), appelé en HTTP par les workflows |
| `plugins/wave-agent/` | Source de publication du plugin Codex/Claude/MCP et des Skills ; le backend conserve un miroir d'exécution validé |
| `tools/wave_train.py` | Runner YOLO local |
| `tools/wave_executor.py` | POC historique de commandes génériques non monté |

## Couches système

```mermaid
flowchart TD
  UI["SPA React"]
  API["FastAPI + Socket.IO"]
  DB[("Base de données SQL")]
  Store["Fichiers locaux / OBS"]
  Exec["Workflow / Training Agent / ONNX"]
  Cloud["AutoDL / ModelArts / PAI"]
  Device["POC Ascend"]
  Annot["Auto-Annotator GPU"]

  UI -->|REST / SSE / Socket.IO| API
  API --> DB
  API --> Store
  API --> Exec
  API --> Cloud
  API --> Device
  Exec --> Annot
```

- Couche présentation : projets, jeux de données, annotation, workflows, entraînement, modèles, déploiement, Marketplace, Agent et paramètres.
- Couche contrôle : authentification, permissions espace de travail/projet, états des tâches, fournisseurs, propositions et audit.
- Couche persistance : SQLAlchemy, SQLite/MySQL/PostgreSQL, fichiers locaux ou OBS.
- Couche exécution : handlers de workflow, Training Agent, synchronisation des tâches cloud, ONNX Runtime, service GPU d'auto-annotation.
- Systèmes externes : OAuth/OIDC, OBS, CodeArts, AutoDL, ModelArts, PAI et environnements sur appareil.

Les nouveaux clients utilisent `/api/v1/*` ; `/api/*` reste conservé comme préfixe de compatibilité. Le mode production rejette SQLite, tandis que le stockage partagé multi-instance, les files de tâches et la limitation de débit distribuée doivent encore être résolus au niveau de la couche de déploiement.

## Données et entraînement

```mermaid
flowchart LR
  Data["Téléversement / Annotation / Versions"] --> Export["Instantané immuable / COCO"]
  Export --> Job[TrainingJob]
  Job --> Local["Training Agent"]
  Job --> Provider["Fournisseur cloud"]
  Local --> Artifact["Journaux / Métriques / Modèle"]
  Provider --> Artifact
```

- Le stockage objet et l'accès pré-signé sont utilisés lorsqu'OBS est entièrement configuré ; sinon, il bascule sur les fichiers locaux.
- Le Training Agent local réclame les tâches et exécute `wave_train.py`.
- Les fournisseurs cloud unifient `submit`/`status`/`stop` via un registre ; les workers de synchronisation réécrivent l'état des Jobs et les artefacts.
- L'interface UI, TaskSpec, la commande exécutée et les métadonnées d'artefact doivent utiliser une sémantique de paramètres identique.

## Workflows et modèles

```mermaid
flowchart LR
  Canvas["Canevas de workflow"] --> Saved[SavedWorkflow]
  Saved --> Validate["validate/run-step/run"]
  Validate --> Real["Handlers réels"]
  Validate --> Sim["Handlers simulés explicites"]
```

L'éditeur de workflow et le moteur d'exécution sont séparés. La génération de code de modèle couvre uniquement les blocs linéaires mappables vers `nn.Sequential` ; les blocs inconnus ne doivent jamais être signalés comme un DAG arbitraire compilant proprement.

## Agent

```mermaid
flowchart LR
  Builtin["/agent"] --> Router["Routeur de conversation"]
  Router --> Chat["Chat LLM contextuel"]
  Router --> Runtime["Exécution de Skill"]
  External["Codex/Claude/MCP"] --> MCP["/api/v1/mcp"]
  Runtime --> Gateway[AgentToolGateway]
  MCP --> Gateway
  Gateway --> Policy["scope / tenant / tier"]
  Policy --> Services["Services applicatifs"]
```

Les Agents intégrés et externes partagent les Skills, la passerelle d'outils, les permissions, les propositions et l'audit. L'exécution de l'entraînement et du déploiement doit passer par une approbation humaine sur l'interface web. Voir [agent.md](agent.md) pour plus de détails.

## Déploiement et séparation des éditions

- WAVE-cloud : plan de contrôle multi-utilisateurs, fournisseurs cloud, Agent/MCP public et déploiement serveur.
- WAVE-client : édition privée locale dans un dépôt séparé ; stockage local fixe, calcul local et accès uniquement via boucle locale (loopback).
- Service ONNX : le pipeline réel actuel est le Runtime CPU mono-nœud.
- Ascend 310 : actuellement un POC sur appareil, pas encore intégré dans le cycle de vie unifié de publication.

Partager du code ne signifie pas que les deux éditions partagent les mêmes privilèges d'exécution ou frontières réseau.
