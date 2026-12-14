# Documentation de WAVE-cloud

[English](../../../README.md) · [简体中文](../../zh-CN/docs/README.md) · [繁體中文](../../zh-TW/docs/README.md) · [日本語](../../ja/docs/README.md) · **Français** · [Español](../../es/docs/README.md)

Les déclarations de statut sont basées sur le code de **`main` (la branche de production)**. Les modifications non publiées sur `dev` ne sont pas reflétées dans les déclarations de statut — avant de supposer qu'une capacité fonctionne aujourd'hui, vérifiez si elle a atterri dans `main` (alignement des branches suivi dans #181). Le code, les tests, la vérification sur fournisseur/appareil réel et les artefacts reproductibles priment sur les déclarations écrites.

> **Langues de la documentation** : Les points d'entrée principaux et documents de référence sont par défaut en **anglais** aux chemins canoniques, avec des traductions en chinois simplifié, chinois traditionnel, japonais, français et espagnol sous `docs/i18n/`. Les documents thématiques approfondis sous `docs/` sont actuellement rédigés en chinois simplifié.

## À lire en priorité

| Document | Responsabilité unique |
|---|---|
| [project-progress.md](project-progress.md) | Capacités implémentées, partielles et non clôturées, ainsi que les points bloquants pour la production |
| [architecture-overview.md](architecture-overview.md) | Composants système, responsabilités des modules et principaux flux de données |
| [agent.md](agent.md) | WAVE Agent, Skills, MCP, approbations, sécurité et limites d'Executor |
| [development-and-ci.md](development-and-ci.md) | Développement local, tests, CI et points d'entrée de déploiement |

Les nouveaux contributeurs doivent également lire [getting-started.md](getting-started.md).

## Documentation thématique

*(Actuellement rédigée en chinois simplifié.)*

| Domaine | Documents |
|---|---|
| Frontend et Backend | [frontend.md](../../../frontend.md), [backend.md](../../../backend.md), [ui.md](../../../ui.md), [mobile-guide.md](../../../mobile-guide.md) |
| Client natif | [Ascend-Computing-Visual-Platform/WAVE-app](https://github.com/Ascend-Computing-Visual-Platform/WAVE-app) (projet HarmonyOS et documentation de vérification) |
| Entraînement et service | [train-studio.md](../../../train-studio.md), [model-serving.md](../../../model-serving.md), [Six plans de mise en œuvre de démos interdisciplinaires](../../../cross-disciplinary-6-demo-plan.md) |
| Cloud et intégrations | [cloud-compute-integration.md](../../../cloud-compute-integration.md), [modelarts-live-operations.md](../../../modelarts-live-operations.md), [backend-b-cloud.md](../../../backend-b-cloud.md), [integrations.md](../../../integrations.md) |
| Configuration et réseau | [configuration.md](../../../configuration.md), [storage-file-structure.md](../../../storage-file-structure.md), [deploy-network.md](../../../deploy-network.md), [cloudflare-tunnel-demo.md](../../../cloudflare-tunnel-demo.md), [production-readiness.md](../../../production-readiness.md) |
| Déploiement web Huawei Cloud | [huawei-cloud-web-deployment.md](../../../huawei-cloud-web-deployment.md) |
| Backend de revue AppGallery | [release/production-backend-readiness.md](../../../release/production-backend-readiness.md), [release/account-deletion-operations.md](../../../release/account-deletion-operations.md) |
| Passation env. de test CCE / SWR | [cce-swr-deploy-guide.md](../../../cce-swr-deploy-guide.md) |
| Autres fonctionnalités produit | [marketplace-community.md](../../../marketplace-community.md), [tenant-tiers.md](../../../tenant-tiers.md) |
| Archives du projet | [project-description.md](../../../project-description.md) (description complète du projet), [built-from-scratch.md](../../../built-from-scratch.md) (journal de construction depuis zéro et manuel de reconstruction) |
| Preuves d'ingénierie | [ascend-310-vision-8-models.md](../../../ascend-310-vision-8-models.md), [workflows-block-source-index.md](../../../workflows-block-source-index.md), [members.md](../../../members.md) |

## Définitions de statut

| Statut | Critère |
|---|---|
| Implémenté | Le point d'entrée utilisateur et la chaîne d'exécution réelle existent, étayés par des tests, des requêtes réelles ou des preuves d'artefacts |
| Partiel | Le plan de contrôle ou un chemin partiel fonctionne, mais des lacunes de simulation, de configuration, de fiabilité ou de vérification subsistent |
| Non clôturé | Conception/espace réservé uniquement, ou liens critiques d'exécution, de sécurité ou de persistance inutilisables |

L'existence d'une page, l'existence d'une API, un succès simulé, un POC unique, une boucle fermée réelle et la maturité pour la production doivent être évalués séparément.

## Documentation publique vs documents internes

**Soyons clairs : ce dépôt est publié publiquement ; « documents internes » signifie donc « rédigés pour l'équipe elle-même et non mis en forme pour des lecteurs externes », et NON « confidentiels ».**
Tout ce qui ne convient pas à une divulgation publique doit être **supprimé** avant publication plutôt que simplement étiqueté « interne » — les étiquettes n'offrent aucune sécurité.

| Niveau | Critère | Documents représentatifs |
|---|---|---|
| **Public** (façade du projet) | Les lecteurs externes peuvent comprendre, exécuter et contribuer à l'aide de ces documents | [getting-started.md](getting-started.md), [project-progress.md](project-progress.md), [architecture-overview.md](architecture-overview.md), [agent.md](agent.md), [development-and-ci.md](development-and-ci.md), [project-description.md](../../../project-description.md), [built-from-scratch.md](../../../built-from-scratch.md), [members.md](../../../members.md) (noms réels retirés) |
| **Thématique** (détails techniques, également lisibles publiquement) | Étude approfondie d'un sujet unique sans contexte interne d'équipe | frontend / backend / ui / mobile-guide / train-studio / model-serving / integrations / configuration / deploy-network / storage-file-structure / tenant-tiers / marketplace-community / workflows-block-source-index / ascend-310-vision-8-models |
| **Interne** (doit être examiné au cas par cas avant publication) | Journaux de processus d'équipe, statut d'exploitation en direct, plans datés ou rapports exposant un contexte interne ou des conclusions obsolètes s'ils sont publiés tels quels | `docs/internal/reports/*` (rapports de phase de refactoring PDF/TeX, déplacés depuis `docs/reports/` le 2026-09-30), [demo1-platform-fixes.md](../../../demo1-platform-fixes.md), [cross-disciplinary-6-demo-plan.md](../../../cross-disciplinary-6-demo-plan.md), [cloudflare-tunnel-demo.md](../../../cloudflare-tunnel-demo.md), [modelarts-live-operations.md](../../../modelarts-live-operations.md), [cce-swr-deploy-guide.md](../../../cce-swr-deploy-guide.md), opérations de revue AppGallery et suppression de compte sous [release/](../../../release/), [production-readiness.md](../../../production-readiness.md) (y compris topologie de production et éléments non clôturés) |

Règles et actions :

1. Tout nouveau **document interne** doit être placé sous `docs/internal/`, et les fichiers dans `docs/internal/` ne doivent pas être référencés par la documentation publique.
2. Le maintien de chaque document interne est décidé au cas par cas : le mettre en forme et le sortir s'il convient à la documentation publique, sinon le supprimer (l'historique Git sert d'archive ; voir la règle de maintenance 5 ci-dessous).
3. **Déplacement exécuté le 2026-09-30 selon décision** : `docs/reports/` (2 PDF + 2 rapports TeX de refactoring) a été déplacé en bloc dans `docs/internal/reports/` et conservé plutôt que supprimé (décision suivie dans l'issue #176). Aucun lien n'a été cassé — une vérification sur tout le dépôt a confirmé qu'aucun document ne pointait vers ces fichiers avant le déplacement.
4. La règle de maintenance 5 régit les **nouveaux** comptes rendus de livraison et instantanés datés : ne les ajoutez pas à l'arborescence de documentation active. Les rapports historiques existants suivent la règle 3 (placés dans `docs/internal/`), sans nouvel ajout.

## Règles de maintenance

1. Le statut au niveau du projet appartient strictement à `project-progress.md` ; les documents thématiques ne doivent pas formuler d'affirmations plus optimistes.
2. Les API exactes suivent OpenAPI de FastAPI, le code source des routeurs et les tests — ne dupliquez pas les tableaux complets de points de terminaison.
3. Les nouvelles fonctionnalités doivent toujours être vérifiées entre `frontend/src/App.tsx`, `backend/app/main.py`, l'implémentation d'exécution et les tests.
4. Les adaptateurs, aperçus de configuration ou fournisseurs factices (fake providers) ne prouvent pas une capacité cloud réelle.
5. Les comptes rendus de livraison et instantanés datés ne sont pas conservés dans l'arborescence de documentation active ; l'historique Git sert d'archive.
6. Pour LaTeX, ne commitez que les fichiers `.tex`/`.pdf` conservés intentionnellement — ne commitez jamais les `.aux`, `.log` ou `.out`.

## Démarrage

```powershell
docker compose up --build
```

- Frontend : `http://127.0.0.1:5173`
- Contrôle de santé : `http://127.0.0.1:5000/health`
