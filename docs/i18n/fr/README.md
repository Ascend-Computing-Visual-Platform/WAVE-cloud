# WAVE-cloud

[English](../../../README.md) · [简体中文](../zh-CN/README.md) · [繁體中文](../zh-TW/README.md) · [日本語](../ja/README.md) · **Français** · [Español](../es/README.md)

[Index de la documentation](docs/README.md) · [Démarrage rapide](docs/getting-started.md) · [Contribuer](CONTRIBUTING.md) · [Sécurité](SECURITY.md) · [Tableau de projet (Linear)](https://linear.app/wave-cloud)

[![CI](https://github.com/Ascend-Computing-Visual-Platform/WAVE-cloud/actions/workflows/ci.yml/badge.svg)](https://github.com/Ascend-Computing-Visual-Platform/WAVE-cloud/actions/workflows/ci.yml)

Monorepo de la console web WAVE — un espace de travail d'IA visuelle de bout en bout couvrant les jeux de données et l'annotation, l'édition de workflows, l'entraînement sur calcul local et cloud, le service de modèles, une place de marché de calcul/ressources et un agent IA soumis à approbation humaine : React 19 + TypeScript + Vite (`frontend/`) et FastAPI + SQLAlchemy (`backend/`). AutoDL, Huawei ModelArts et ONNX Runtime CPU local disposent de boucles de bout en bout réelles, tandis qu'Aliyun PAI, une file de tâches fiable, la facturation de la plateforme et le durcissement pour la production restent ouverts.

- **Index de la documentation** : [docs/README.md](docs/README.md)
- **Guide de démarrage (contributeurs)** : [docs/getting-started.md](docs/getting-started.md)
- **Avancement actuel et points bloquants pour la production** : [docs/project-progress.md](docs/project-progress.md)
- **Architecture système** : [docs/architecture-overview.md](docs/architecture-overview.md)
- **WAVE Agent** : [docs/agent.md](docs/agent.md)
- **Client HarmonyOS** : [Ascend-Computing-Visual-Platform/WAVE-app](https://github.com/Ascend-Computing-Visual-Platform/WAVE-app)
- **Développement, tests et CI** : [docs/development-and-ci.md](docs/development-and-ci.md)

> **Statut : pré-version (pre-release).** Le tableau ci-dessous présente les limites de capacité honnêtes de la branche `main` actuelle. Il distingue volontairement *implémenté*, *partiel* et *non clôturé* — l'existence d'une page, l'existence d'une API, la réussite d'une simulation, un POC ponctuel et une boucle de niveau production sont cinq choses différentes. [docs/project-progress.md](docs/project-progress.md) fait office de source unique de vérité et peut être plus détaillé que ce tableau récapitulatif.

## Ce qui fonctionne aujourd'hui

| Domaine | État | Réalité |
|---|---|---|
| Connexion, espace de travail, membres, rôles, corbeille | implémenté | Les points d'entrée front/back, les permissions et la persistance sont câblés |
| Projets, jeux de données, annotation par boîtes englobantes, versions, analyse, export COCO | implémenté | La boucle de données principale fonctionne ; le lignage de données à grande échelle et le stockage distribué sont hors périmètre |
| Pages d'entraînement + canevas d'architecture | plan de contrôle | Les tâches peuvent être créées et les architectures configurées ; le mappage complet de TaskSpec par exécuteur nécessite encore du travail |
| Éditeur de workflows : validation, étape unique, exécution | partiel | Des handlers réels existent pour COCO/entraînement/export de modèle ; les autres blocs sont des handlers simulés explicites ; le DSL ne prend en charge qu'un sous-ensemble linéaire `nn.Sequential` |
| Assistant de workflow par scénario | implémenté (brouillons) | Pose des questions sur les variables affectant le DAG et produit un brouillon validé et modifiable |
| Bibliothèque de modèles / Marketplace | MVP | Les flux de navigation, téléversement et communauté existent ; ce n'est pas une place de marché commerciale |
| WAVE Agent (`/agent`) | partiel | Les outils à schéma fixe, Skills, PAT, MCP, propositions, approbation humaine et exécution idempotente sont en place ; la disponibilité réelle de DeepSeek/Pangu dépend de votre configuration |
| Training Agent local | partiel | Réclame les tâches en file d'attente, exécute `tools/wave_train.py`, remonte journaux/métriques/état terminal ; pas de file fiable, de reprise après annulation ni de coordination multi-worker |
| AutoDL | boucle fermée réelle | Vérifié : solde, création, entraînement, statut, artefact, arrêt/libération |
| Huawei ModelArts | boucle fermée réelle | Vérifié : création, statut/journaux, arrêt, artefact OBS, solde BSS |
| Aliyun PAI | **non clôturé** | L'adaptateur et la configuration existent ; aucune validation réelle de bout en bout sur compte |
| Marché de calcul et tarification | partiel | Le cycle de vie des fournisseurs et un portefeuille réel partiel fonctionnent ; les SKU, stocks et prix de référence incluent encore des catalogues locaux |
| Service en ligne ONNX | boucle mono-nœud | Service persistant, clés API à usage unique, ONNX Runtime CPU, inférence d'images réelle ; ni haute disponibilité, ni multi-instance, ni GPU, ni Ascend Serving |
| Déploiement/inférence générique | **non clôturé** | Des chemins génériques ou à résultats fixes subsistent ; ne pas confondre avec le véritable service ONNX |
| Ascend 310 | partiel | Huit classes de modèles/algorithmes disposent de POC sur appareil ; pas encore intégrées dans un cycle unifié tâche/publication/retour arrière/supervision |
| Executor | **non clôturé** | POC historique de commandes arbitraires délibérément non monté ; identifiants d'appareil, file, liste d'autorisation et sandbox incomplets |
| Paiements, abonnements, rapprochement | **non clôturé** | Schémas et bouchons (stubs) uniquement |

Les affirmations concernant le cloud et les coûts suivent les mêmes limites : AutoDL et ModelArts signifient « boucle d'entraînement réelle minimale vérifiée », jamais « ordonnanceur multi-cloud de production ». Les prix de référence et soldes simulés doivent toujours être étiquetés comme tels, et les secrets cloud ne doivent jamais être conservés dans le navigateur, dans TaskSpec, dans le chat, dans les charges utiles de base de données ou dans les journaux.

## Environnement d'exécution

- **Python** : [.python-version](../../../.python-version) ; plage prise en charge dans [pyproject.toml](../../../pyproject.toml).
- **Node.js** : [.nvmrc](../../../.nvmrc), correspondant à `engines.node` dans `frontend/package.json`.

## Démarrage rapide (Docker)

```bash
cp .env.example .env
docker compose up --build
```

| Service | URL |
|---|---|
| Frontend | `http://127.0.0.1:5173` |
| API | `http://127.0.0.1:5000` |

Scripts d'assistance pour Windows et Linux/macOS :

```powershell
./scripts/docker-dev.ps1 --build
```

```bash
./scripts/docker-dev.sh --build
```

Arrêter les conteneurs :

```bash
docker compose down
```

Consultez [docs/deploy-network.md](../../deploy-network.md) pour l'accès distant, les ports et les règles de pare-feu, et [docs/configuration.md](../../configuration.md) pour les variables d'environnement, les fournisseurs cloud et les garde-fous de production.

## Développement local et tests

Prérequis : Node.js 22 ([.nvmrc](../../../.nvmrc)) et Python 3.12 ([.python-version](../../../.python-version)). **Le frontend utilise uniquement npm.**

```bash
pip install -r requirements-dev.txt
cd backend && pytest tests/ -v

cd ../frontend
npm ci
npm run test
npm run build
```

Les scripts de parité CI locaux se trouvent dans `scripts/ci-local.*` et `scripts/ci-integration.*` (`bash scripts/ci-local.sh` ou `.\scripts\ci-local.ps1`) ; les conventions complètes sont documentées dans [docs/development-and-ci.md](docs/development-and-ci.md).

Première contribution ? Commencez par [docs/getting-started.md](docs/getting-started.md) pour la configuration, les auto-vérifications locales, le flux PR et le périmètre linguistique de l'interface.

## Structure du dépôt

```
frontend/   SPA React 19 + TypeScript (Vite, Tailwind, Zustand, canevas xyflow)
backend/    Application FastAPI : routeurs, services, fournisseurs de calcul, runtime Agent (app/vela), tâches
services/   Services compagnons (service d'inférence auto-annotator)
plugins/    wave-agent : Skills de l'agent et manifestes de plugin
deploy/     Compose de production, nginx, systemd et modèles cloud
k8s/        Manifestes Kubernetes utilisés pour l'environnement de test CCE/SWR
tools/      Scripts d'aide appareil et cloud (Ascend, AutoDL, ModelArts, Aliyun)
docs/       Documentation d'architecture, Agent, configuration, déploiement et capacités
scripts/    CI locale, sauvegarde de base de données et utilitaires d'environnement de dev
```

## Documentation

Commencez par [docs/README.md](docs/README.md). Les quatre documents fondamentaux à lire en priorité sont les limites de capacité ([docs/project-progress.md](docs/project-progress.md)), l'architecture système ([docs/architecture-overview.md](docs/architecture-overview.md)), le périmètre de l'Agent ([docs/agent.md](docs/agent.md)) et le contrat de développement et CI ([docs/development-and-ci.md](docs/development-and-ci.md)).

## Licence

Ce projet est publié sous licence **Apache-2.0** ; le texte complet figure dans [LICENSE](../../../LICENSE). Copyright © 2026 The WAVE-cloud Authors.

Les licences tierces et mentions d'attribution requises sont listées dans [THIRD-PARTY-NOTICES.md](../../../THIRD-PARTY-NOTICES.md). Un point particulier mérite d'être souligné :

- `ultralytics` (entraînement/inférence YOLO) est distribué sous licence **AGPL-3.0** et **n'est pas inclus dans l'installation par défaut**. Installez-le explicitement lorsque nécessaire via `pip install -r requirements-yolo.txt`. L'installer et l'utiliser signifie que vous acceptez la licence AGPL-3.0 pour `ultralytics` lui-même ainsi que pour toute œuvre combinée que vous distribuez ou fournissez sur un réseau. L'installation par défaut (`pip install -r requirements.txt`) ne contient aucun composant AGPL, de sorte qu'un déploiement par défaut reste cohérent avec la licence Apache-2.0 de ce dépôt.

## Sécurité et contribution

- Signalez les vulnérabilités de sécurité en privé via [SECURITY.md](SECURITY.md) — jamais dans une issue publique.
- Configuration de développement, conventions de commit et exigences pour les PR : [CONTRIBUTING.md](CONTRIBUTING.md).
- Ce projet suit le [Contributor Covenant](CODE_OF_CONDUCT.md).

## Langues

Les points d'entrée du dépôt et la documentation principale sont par défaut en **anglais**, avec des traductions synchronisées en chinois simplifié, chinois traditionnel, japonais, français et espagnol sous `docs/i18n/`. Les documents techniques spécialisés sous `docs/` restent actuellement en chinois simplifié. L'interface web ne fournit actuellement que la locale `zh-CN`. Les issues et pull requests en anglais ou en chinois sont les bienvenues.
