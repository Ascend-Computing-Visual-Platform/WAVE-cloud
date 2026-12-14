# Contribuer

[English](../../../CONTRIBUTING.md) · [简体中文](../zh-CN/CONTRIBUTING.md) · [繁體中文](../zh-TW/CONTRIBUTING.md) · [日本語](../ja/CONTRIBUTING.md) · **Français** · [Español](../es/CONTRIBUTING.md)

La documentation principale du dépôt est par défaut en anglais, avec des traductions en 6 langues sous `docs/i18n/`. Les issues, pull requests et améliorations de documentation en anglais ou en chinois sont les bienvenues.

## Avant de commencer

- Vous avez besoin de **Docker** (pour l'intégration complète) ou d'installations locales de **Python 3.12** (`.python-version`) + **Node.js 22** (`.nvmrc`).
- Le frontend **utilise uniquement npm** (`packageManager` dans `frontend/package.json` est fixé à npm). Les fichiers de verrouillage de pnpm/Bun ne sont pas acceptés et sont bloqués par `.gitignore`.
- Les dépendances backend sont définies dans `requirements.txt` / `requirements-dev.txt` à la racine du dépôt ; le fichier `pyproject.toml` à la racine contient uniquement la configuration de pytest et de couverture de code.

## Développement local

```bash
# Développement local complet (frontend http://127.0.0.1:5173, API http://127.0.0.1:5000)
cp .env.example .env
docker compose up --build

# Backend : exécution locale directe
pip install -r requirements-dev.txt
cd backend && pytest tests/ -v

# Frontend : exécution locale directe
cd frontend
npm ci
npm run dev
```

Sous Windows, utilisez les scripts équivalents tels que `./scripts/docker-dev.ps1 --build` et `./scripts/ci-local.ps1`.

## Vérifications avant soumission

```bash
# Vérification locale complète alignée sur la CI (pre-commit + tests d'intégration)
bash scripts/ci-local.sh        # Windows : .\scripts\ci-local.ps1

# Vérifications d'un seul côté
cd backend && flake8 . --config .flake8 && pytest tests/ -n auto --dist worksteal -q
cd frontend && npm run lint:ci && npm run test:ci && npm run build
```

`npm run lint:ci` exécute `tsc -b` (vérification de types) avant eslint ; `npm run test:ci` est la commande de test réellement exécutée en CI. `npm run test:coverage` est occasionnellement affecté par une condition de concurrence en amont dans le fournisseur v8 de vitest (voir [#193](https://github.com/Ascend-Computing-Visual-Platform/WAVE-cloud/issues/193)) et n'est pas exécuté en CI.

## Conventions de commit

- **Conventional Commits** : `feat:`, `fix(scope):`, `ci(scope):`, `docs:`, `chore:`, `refactor:`. Utilisez le nom du module comme scope (`detect`, `deploy`, `annotate`, ...).
- Gardez chaque PR centrée sur un seul sujet ; découpez les changements importants en commits pouvant être relus indépendamment.
- Expliquez **pourquoi** dans les messages de commit, pas seulement ce qui a changé.
- Utilisez votre propre compte GitHub comme auteur du commit et n'usurpez jamais l'identité de quelqu'un d'autre ; vérifiez `git config user.email` sur les machines partagées.

## Pull requests

- Branche cible : `dev` (intégration quotidienne). `main` est la branche de publication et n'accepte que les fusions relues depuis `dev` ou les correctifs urgents (hotfixes).
- Indiquez clairement : **Ce qui a changé / Pourquoi / Comment cela a été vérifié**. Incluez les commandes réelles et leurs sorties plutôt qu'un simple « tests passés ».
- Mettez à jour les tests en même temps que les changements de comportement ; pour les changements affectant les limites de capacité, mettez également à jour `docs/project-progress.md` (la source unique de vérité pour l'état du projet).
- Tous les contrôles CI requis doivent être verts : Frontend, Backend, Docs, Repo hygiene, Secret scan.
- **Aucune signature de CLA / DCO n'est requise** pour ce projet.

## Langue et textes de l'interface

- L'interface ne **fournit actuellement que `zh-CN`** : `lng` et `fallbackLng` dans `frontend/src/i18n/index.ts` valent tous deux `zh-CN`, et les ressources existent uniquement sous `i18n/locales/zh-CN/*.json`.
- Placez toujours les chaînes d'interface nouvelles ou modifiées dans les fichiers JSON de l'espace de noms correspondant — **ne codez jamais de texte en dur** dans les composants ; ne basculez pas les textes d'interface vers l'anglais avant d'ajouter les ressources de langue.
- Pour le guide d'intégration complet destiné aux contributeurs externes (configuration de l'environnement, commandes d'auto-vérification, flux PR), consultez [docs/getting-started.md](docs/getting-started.md).

## Conventions documentaires

- Consultez l'index de la documentation dans [docs/README.md](docs/README.md).
- La documentation principale est par défaut en anglais aux chemins canoniques, avec des traductions sous `docs/i18n/{zh-CN,zh-TW,ja,fr,es}/`. Maintenez la cohérence des déclarations de statut entre les langues lors de la mise à jour des documents principaux.
- Les capacités annoncées doivent être alignées sur les définitions `implémenté` / `partiel` / `non clôturé` dans `docs/project-progress.md` : les adaptateurs, aperçus de configuration, succès simulés ou POC ponctuels ne doivent pas être décrits comme des boucles fermées prêtes pour la production.
- Les liens relatifs au dépôt sont validés par `python3 scripts/check_md_links.py` (le job Docs de la CI).
- Ne commitez jamais de vrais identifiants, de vraies IP publiques, de domaines personnels, de vrais noms de bucket ou de vrais noms de membres ; utilisez toujours des valeurs génériques (placeholders) dans les exemples.

## Sécurité

N'ouvrez pas d'issue publique pour les vulnérabilités de sécurité — utilisez les canaux privés dans [SECURITY.md](SECURITY.md).

## Contacter les mainteneurs

- **Espace de travail Linear du projet** : [https://linear.app/wave-cloud](https://linear.app/wave-cloud) — le tableau de projet de l'équipe et canal de communication interne, **accessible uniquement aux membres de l'espace de travail**.
- Les non-membres doivent passer par GitHub : utilisez les formulaires d'issue appropriés pour les fonctionnalités et anomalies, et les canaux privés dans [SECURITY.md](SECURITY.md) pour les problèmes de sécurité.
