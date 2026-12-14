# Développement et CI

[English](../../../development-and-ci.md) · [简体中文](../../zh-CN/docs/development-and-ci.md) · [繁體中文](../../zh-TW/docs/development-and-ci.md) · [日本語](../../ja/docs/development-and-ci.md) · **Français** · [Español](../../es/docs/development-and-ci.md)

Ce document explique le démarrage local/Docker, les commandes de test et le **comportement réel actuel** de `.github/workflows/ci.yml`. Consultez [configuration.md](../../../configuration.md) pour les variables d'environnement et [production-readiness.md](../../../production-readiness.md) pour les critères de mise en production.

## Environnement d'exécution

| Composant | Convention |
|---|---|
| Python | `.python-version` (3.12) ; `pyproject.toml` requiert `>=3.11,<3.14` |
| Node.js | `.nvmrc` / GitHub Actions utilise 22.x |
| Dépendances Python | `requirements.txt`, `requirements-dev.txt` |
| Dépendances frontend | `frontend/package.json`, `frontend/package-lock.json` |

## Développement Docker

```bash
cp .env.example .env
# Éditez .env ; remplacez au moins JWT_SECRET

docker compose up --build
# Arrière-plan : docker compose up --build -d
# Arrêt :        docker compose down
```

| Service | URL |
|---|---|
| Frontend | `http://127.0.0.1:5173` |
| Contrôle de santé backend | `http://127.0.0.1:5000/health` |

Consultez [deploy-network.md](../../../deploy-network.md) pour l'accès distant et la configuration du pare-feu.

## Développement local

### Backend

```bash
python -m venv backend/.venv
# Windows : backend\.venv\Scripts\activate
source backend/.venv/bin/activate
pip install -r requirements.txt
cd backend
python -m alembic upgrade head
uvicorn app.main:asgi_app --reload --host 0.0.0.0 --port 5000
```

Vous devez utiliser `app.main:asgi_app` pour inclure Socket.IO ; `app.main:app` ne sert que le REST.

### Frontend

```bash
cd frontend
npm ci
npm run dev
```

Vite lit `.env*` depuis la racine du dépôt, et le proxy de développement pointe par défaut vers `http://127.0.0.1:5000`.

## Débogage du Training Agent

Deux modes sont actuellement conservés dans le dépôt :

| Mode | Usage | Exécute un vrai runner ? |
|---|---|---|
| `backend/scripts/agent_ingest_demo.py` | Vérifie uniquement le protocole de réclamation, journaux, métriques et fin d'exécution | Non, envoie des métriques de démonstration |
| `backend/app/tasks/training_agent_worker.py` | Worker local optionnel démarré dans le lifespan du backend | Oui, lance `tools/wave_train.py` |

L'exécution du vrai worker nécessite de définir ces deux variables :

```dotenv
JOB_AGENT_SECRET=replace-me
WAVE_TRAINING_AGENT_ENABLED=true
```

Cela convient aux environnements de développement contrôlés mono-processus. Lorsque Gunicorn en production exécute plusieurs workers web, chaque processus worker exécute lifespan — ne déployez pas plusieurs Training Agents de cette façon avant d'introduire une file autonome ou un verrou distribué.

Démo du protocole :

```bash
python backend/scripts/agent_ingest_demo.py --steps 5
python backend/scripts/agent_ingest_demo.py --steps 5 --fail-at 3
```

## Tests et vérifications

### Frontend

```bash
cd frontend
npm ci --ignore-scripts
npm run lint:ci
npm run test:ci
npm run build
```

### Backend

```bash
pip install -r requirements-dev.txt
flake8 backend/ --config backend/.flake8
cd backend
pytest tests/ -n auto --dist worksteal -q --tb=short
```

L'exécution locale requiert `pytest-xdist`, fourni par `requirements-dev.txt`.

### Scripts d'intégration locaux

| Script | Usage |
|---|---|
| `scripts/ci-local.ps1` | Vérifications locales complètes sous Windows |
| `scripts/ci-local.sh` | Vérifications locales complètes sous Unix |
| `scripts/ci-integration.sh` | Vérification d'intégration exécutant tests/build frontend + pytest backend |

Ces scripts servent aux auto-vérifications avant commit, mais ils **ne sont pas un miroir ligne par ligne des jobs GitHub Actions actuels** ; `.github/workflows/ci.yml` est la source de vérité pour les commandes CI exactes.

## Comportement réel de GitHub Actions

Déclencheurs : `pull_request` ou `push` vers `dev` et `main`. Les nouvelles exécutions sur une même ref annulent les anciennes exécutions en cours.

Actuellement, tous les jobs s'exécutent sans condition et **sans filtrage par chemin** :

| Job | Exécuté à chaque fois | Étapes réelles |
|---|---|---|
| `frontend` | Oui | Node 22 → `npm ci --ignore-scripts` → `lint:ci` → `test:ci` → `build` |
| `backend` | Oui | Fichier de version Python → installation `uv`/dépendances dev → Flake8 → `black==24.10.0 --check` → `pytest -n auto --dist worksteal` |
| `docs` | Oui | `python3 scripts/check_md_links.py` |
| `secrets` | Oui | Analyse `gitleaks` sur les commits ajoutés par la branche |
| `hygiene` | Oui | Hooks `pre-commit` d'hygiène de fichiers |
| `dependencies` | Oui (consultatif) | `npm audit --omit=dev` + `pip-audit -r requirements.txt` |

Par conséquent, modifier uniquement `docs/**` lance tout de même les jobs frontend et backend. Le dépôt **ne dispose plus** des anciens jobs `changes` ou `backend-test` décrits dans d'anciens documents, ni d'un saut automatique lorsque seuls des documents changent.

## pre-commit

`.pre-commit-config.yaml` est la configuration des hooks locaux (la CI exécute uniquement ses hooks d'hygiène de fichiers dans le job `hygiene`) :

```bash
pip install pre-commit
pre-commit install
pre-commit install --hook-type pre-push
pre-commit run --all-files
```

Les hooks principaux incluent les contrôles d'hygiène de fichiers, Black, Flake8, ESLint frontend, les tests frontend et `ci-integration` à l'étape `pre-push`. Lors d'une modification de la CI, décidez explicitement si les hooks locaux doivent également être mis à jour au lieu de supposer une parité automatique.

## Image de production

```bash
docker build -f deploy/Dockerfile -t wave-cloud:latest .
docker compose -f deploy/docker-compose.prod.yml up -d
```

L'image de production actuelle exécute Gunicorn + 4 workers Uvicorn. Avant de déployer, vous devez :

- Définir `WAVE_PRODUCTION=true` ;
- Utiliser un secret JWT autre que celui par défaut, un CORS non générique et une base de données non-SQLite ;
- Configurer un vrai nom de domaine Nginx et des certificats TLS ;
- Traiter la limitation de débit en mémoire et le démarrage des tâches d'arrière-plan par worker web.

Consultez [production-readiness.md](../../../production-readiness.md) pour la liste de contrôle complète.

## Tests ciblés Copilot

```bash
python -m pytest backend/tests/test_copilot_api.py backend/tests/test_copilot_intent.py backend/tests/test_copilot_llm.py backend/tests/test_copilot_tools.py -v
```

Consultez [backend.md](../../../backend.md) (`/api/copilot`) pour les fonctionnalités et la configuration.
