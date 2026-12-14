# Prise en main pour développeurs (contributeurs externes)

[English](../../../getting-started.md) · [简体中文](../../zh-CN/docs/getting-started.md) · [繁體中文](../../zh-TW/docs/getting-started.md) · [日本語](../../ja/docs/getting-started.md) · **Français** · [Español](../../es/docs/getting-started.md)

Ce guide s'adresse aux **contributeurs externes visitant le dépôt pour la première fois** : comment faire tourner le projet, comment apporter des modifications, quels contrôles doivent passer avant soumission et quels sont les pièges courants.
L'objectif est de vous permettre d'être opérationnel avec une PR prête pour revue en moins de 30 minutes.

> Pour le détail des variables d'environnement et le débogage du Training Agent, consultez [development-and-ci.md](development-and-ci.md) et [configuration.md](../../../configuration.md) ;
> pour l'état actuel du projet (ce qui fonctionne vs ce qui est partiel), consultez [project-progress.md](project-progress.md).

## Structure du dépôt

| Répertoire | Contenu |
|---|---|
| `frontend/` | Console React + Vite + TypeScript (gestion d'état Zustand, textes UI via i18n) |
| `backend/` | Service FastAPI : authentification, espaces de travail/projets, jeux de données, API d'entraînement et de déploiement, Agent (`backend/app/vela/`) |
| `tools/` | Scripts utilitaires d'entraînement/inférence/déploiement. **Remarque** : certains scripts sont téléversés de manière autonome vers des environnements d'entraînement distants et doivent rester autonomes (n'importez pas de modules frères dans le même répertoire) |
| `deploy/` · `k8s/` | Manifestes et exemples de déploiement Huawei Cloud / CCE |
| `packaging/wave-client/` | Packaging du client local (Docker + scripts de démarrage/arrêt) |
| `docs/` | Documentation. Voir [docs/README.md](README.md) pour la séparation entre documentation publique et interne |
| `scripts/` | Scripts de vérification locale et outillage alignés sur la CI |

## Prérequis

| Dépendance | Version | Remarques |
|---|---|---|
| Python | 3.12 (compatible 3.11–3.13) | Voir `.python-version` et `pyproject.toml` |
| Node.js | 22 | Voir `.nvmrc`, correspondant à `engines.node` dans `frontend/package.json` |
| uv | dernière | Utilisé par la CI pour installer les dépendances (`pip install uv`) |
| Docker | optionnel | Pour le développement full-stack en une commande ; vous pouvez aussi lancer frontend/backend séparément |
| git + clé SSH | — | Requis pour pousser vers ce dépôt ; voir [CONTRIBUTING.md](../CONTRIBUTING.md) |

## Lancer le projet

### A. Développement Docker en une commande (le plus simple)

```bash
cp .env.example .env      # Remplacez au moins JWT_SECRET
docker compose up --build
```

| Service | URL |
|---|---|
| Frontend | http://127.0.0.1:5173 |
| API | http://127.0.0.1:5000 |

Sous Windows, utilisez `./scripts/docker-dev.ps1 --build` ; arrêtez avec `docker compose down`.

### B. Processus séparés (plus rapide lors des itérations sur le code)

```bash
# Backend (dépendances installées depuis la racine du dépôt)
pip install -r requirements-dev.txt
cd backend && pytest tests/ -v          # Vérifiez d'abord que l'environnement fonctionne

# Frontend
cd frontend
npm ci
npm run dev
```

## Installer d'abord les hooks locaux

`pre-commit` et `black` ne sont **pas** dans `requirements-dev.txt` et doivent être installés séparément (en cohérence avec [development-and-ci.md](development-and-ci.md)) :

```bash
pip install pre-commit
pre-commit install                      # Au commit
pre-commit install --hook-type pre-push # Au push (exécute ci-integration)
pre-commit run --all-files              # Tout exécuter manuellement une fois
```

## Auto-vérifications obligatoires avant soumission

Ces commandes constituent la base exacte utilisée par la CI. **Exécutez-les localement avant de pousser** pour éviter un échec complet sur un aller-retour CI :

```bash
# Vérification locale complète alignée sur la CI (pre-commit + tests d'intégration)
bash scripts/ci-local.sh                # Windows : .\scripts\ci-local.ps1

# Ou exécutez uniquement le côté que vous avez modifié
cd backend && flake8 . --config .flake8 && pytest tests/ -n auto --dist worksteal -q
pre-commit run black --all-files        # Ou : uvx black==24.10.0 --check backend/ (la CI utilise 24.10.0)
cd frontend && npm run lint:ci && npm run test:ci && npm run build
python3 scripts/check_md_links.py       # Liens de documentation relatifs au dépôt
```

Pièges courants :

- **Largeurs de ligne différentes entre `black` et `flake8`** : `flake8` est configuré pour 120 colonnes, tandis que la CI exécute également `black==24.10.0 --check` (88 colonnes par défaut). Les deux doivent passer, et c'est `black` qui décide du retour à la ligne des lignes longues — en réussir un seul ne garantit pas le passage en CI. `black` est fourni via `pre-commit` ou une installation séparée, pas dans `requirements-dev.txt`.
- **`npm run test:coverage` n'est pas sur le chemin CI** : il peut échouer par intermittence à cause d'une condition de concurrence en amont dans le fournisseur v8 de vitest (voir issue #193) ; la CI exécute `test:ci`.
- **Les tests backend sont lents** (~20 minutes sur 4 cœurs) : lors de modifications de dépendances ou de versions de framework, exécutez d'abord un sous-ensemble ciblé par mot-clé pour un retour rapide, puis lancez la suite complète comme validation finale ; `-n auto --dist worksteal` correspond au partitionnement de la CI.
- Une fois installé, `pre-commit` s'exécute automatiquement au commit/push ; `scripts/ci-local.sh` est l'équivalent manuel.

## Flux de travail PR

1. **Toutes les PR doivent cibler `dev`.** `main` est la branche de production ; les PR directes et les pushs forcés vers `main` ne sont pas acceptés.
2. Utilisez Conventional Commits (`fix(detect):`, `ci(deploy):`, `docs:`, ...), en prenant le nom du module comme scope.
3. Portes CI : Frontend, Backend, Docs (liens relatifs), Secret scan (commits ajoutés par la branche uniquement), Repo hygiene (hooks d'hygiène de fichiers), Dependency audit (consultatif, non bloquant).
4. **Au moins une relecture (review) est requise.** Des vérifications vertes seules ne valent pas approbation ; si une relecture a été demandée et n'a pas eu lieu (par exemple en raison d'un dépassement de quota d'un bot), attendez la fin de la relecture avant de fusionner.
5. Pour votre première contribution, envisagez d'ouvrir d'abord une issue pour décrire votre intention et éviter le refus de changements importants.

## Périmètre de prise en charge linguistique de l'interface

**Actuellement, seul `zh-CN` est pris en charge** — c'est un fait de configuration, pas une supposition :

- Dans `frontend/src/i18n/index.ts`, `lng` et `fallbackLng` valent tous deux `zh-CN`, et `resources` n'enregistre que `zh-CN` ;
- Les ressources de chaînes résident dans `frontend/src/i18n/locales/zh-CN/*.json` (10 espaces de noms : `common` / `nav` / `workspace` / `workflows` / `agent` / `projects` / `auth` / `deploy` / `models` / `trainStudio`).

Exigences pour les contributeurs :

- **Placez toujours les chaînes UI nouvelles ou mises à jour dans le fichier JSON de l'espace de noms correspondant** — ne codez jamais de chaînes en dur dans les composants ;
- Ne passez pas les chaînes de l'interface en anglais ou dans une autre langue avant d'avoir ajouté les ressources de locale correspondantes ;
- Pour ajouter une nouvelle langue d'interface : ajoutez un répertoire `i18n/locales/<lng>/`, enregistrez-le dans `index.ts` et ajoutez une entrée de sélecteur de langue — ouvrez d'abord une issue pour aligner le périmètre.

## Dépendances optionnelles et licences

- L'installation par défaut (`requirements.txt`) est propre sous **Apache-2.0**.
- **L'entraînement/inférence YOLO dépend de `ultralytics`, qui est distribué sous AGPL-3.0** et est donc **exclu de l'installation par défaut**. Installez-le explicitement si nécessaire via `pip install -r requirements-yolo.txt` ; l'installer et l'utiliser signifie accepter la licence AGPL-3.0 (pour `ultralytics` lui-même et toute œuvre combinée que vous distribuez ou fournissez en tant que service réseau). Lorsque la dépendance est absente, le code fournit un message d'erreur exploitable plutôt qu'une `ImportError` non gérée.
- Les licences des dépendances tierces et les exigences d'attribution figurent dans [THIRD-PARTY-NOTICES.md](../../../../THIRD-PARTY-NOTICES.md).

## Sécurité et canaux de communication

- **Vulnérabilités : n'ouvrez pas d'issue publique** — utilisez les canaux privés dans [SECURITY.md](../SECURITY.md).
- Questions générales et suggestions : utilisez les modèles d'issue du dépôt ; veuillez d'abord rechercher s'il existe déjà des issues similaires.
- Les modifications apportées à la liste d'autorisation des outils de l'Agent, aux approbations de propositions et aux limites MCP sont sensibles pour la sécurité — expliquez-en la motivation dans la description de votre PR.
