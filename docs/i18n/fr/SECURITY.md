# Politique de sécurité

[English](../../../SECURITY.md) · [简体中文](../zh-CN/SECURITY.md) · [繁體中文](../zh-TW/SECURITY.md) · [日本語](../ja/SECURITY.md) · **Français** · [Español](../es/SECURITY.md)

## Versions prises en charge

Seul le dernier commit de la branche `main` est activement maintenu. Ce projet n'a pas encore publié de version stable ; il n'est pas garanti que `dev` et les tags historiques reçoivent des correctifs de sécurité.

## Signaler une vulnérabilité

**Veuillez ne pas signaler de vulnérabilités de sécurité via des issues GitHub publiques.** Utilisez l'un des canaux privés ci-dessous :

1. **Signalement privé de vulnérabilité GitHub (recommandé)** : Dépôt → `Security` → `Report a vulnerability` (canal privé GitHub Security Advisories).
2. Si ce point d'entrée n'est pas disponible : ouvrez une issue dans le dépôt **sans aucun détail technique**, en indiquant uniquement que vous avez besoin d'un canal de communication privé, et les mainteneurs prendront le relais.
3. **Espace de travail Linear du projet (membres de l'équipe uniquement)** : [https://linear.app/wave-cloud](https://linear.app/wave-cloud). Ce canal est **réservé aux membres de l'espace de travail** pour le tri et l'attribution en interne ; les personnes externes doivent utiliser les deux canaux ci-dessus.

Veuillez inclure autant d'éléments que possible parmi les suivants : versions/commits affectés, étapes de reproduction ou PoC, évaluation de l'impact et (si disponible) suggestion de correction. Ne joignez **jamais** de véritables identifiants de comptes tiers.

## Nos engagements

- Accuser réception sous 5 jours ouvrés ;
- Fournir une décision sous 30 jours (correctif, atténuation ou refus motivé) ;
- Ne pas divulguer les détails publiquement avant la publication d'un correctif ; une mention publique ne sera accordée qu'avec le consentement préalable du signalant.

## Périmètre

Les domaines d'intérêt prioritaire incluent (sans s'y limiter) :

- Authentification et sessions : validation JWT, callbacks OAuth et autorisations à usage unique, chemins de comptes de test partagés ;
- Stockage des identifiants : AK/SK cloud liés au compte (chiffrement Fernet), expiration et portée des URL pré-signées OBS ;
- Agent et surface d'outils : listes d'autorisation d'outils dans `backend/app/vela/`, approbation de propositions, limites MCP et isolation du POC historique Executor (qui ne doit **jamais** être raccordé aux Skills/MCP) ;
- Isolation multi-locataire et quotas : lectures non autorisées entre espaces de travail/projets, contournement de quotas ;
- Pipelines d'entraînement/déploiement : scripts envoyés à des exécuteurs distants et surfaces d'injection de commandes.

**Hors périmètre** : découvertes nécessitant un accès physique au niveau du fournisseur, ou reposant uniquement sur des valeurs génériques d'exemple documentées publiquement (comme `<bucket>` dans `.env.example`).

## Mesures de protection du dépôt

- La CI exécute une analyse de secrets gitleaks sur **les commits ajoutés par chaque PR** (le job `secrets` dans `.github/workflows/ci.yml`, déclenché sur les PR et les pushs).
- Une analyse gitleaks sur tout l'historique s'exécute dans `.github/workflows/secret-scan.yml` selon une planification hebdomadaire et sur déclenchement manuel : les fuites historiques ne peuvent être effacées par un simple push, et un déclenchement sur les pushs maintiendrait `dev`/`main` en échec permanent ; elle est donc séparée de l'analyse incrémentale.
- `.gitleaks.toml` n'autorise explicitement que des faux positifs vérifiés manuellement (jeux de tests et exemples de documentation) par motif exact, jamais de véritables identifiants.

### Limite de secrets pour la CI et le déploiement (scénario de fork)

Une fois le dépôt public, n'importe qui peut le forker et ouvrir des PR ; les déclencheurs et permissions des workflows constituent donc la frontière de sécurité. État vérifié actuel :

| Workflow | Déclencheur | `permissions:` | Secrets utilisés |
|---|---|---|---|
| `ci.yml` | `pull_request` [dev, main], `push` [dev, main] | `contents: read` | Aucun |
| `secret-scan.yml` | Cron hebdomadaire, `workflow_dispatch` | `contents: read` | Aucun |
| `deploy.yml` | `workflow_dispatch` uniquement (manuel) | `contents: read` | `DEPLOY_SSH_KEY`, `DEPLOY_HOST`, `DEPLOY_USER` |

Frontières de sécurité résultantes :

1. **Les PR ne reçoivent aucun secret** : les trois workflows utilisent `pull_request` plutôt que `pull_request_target` ; `pull_request_target` n'existe pas dans le dépôt. Les PR issues de forks ne reçoivent ni Secrets ni `GITHUB_TOKEN` avec droits d'écriture — les PR non approuvées ne peuvent pas accéder à `DEPLOY_SSH_KEY`.
2. **Les déploiements ne peuvent être déclenchés que manuellement depuis ce dépôt** : `deploy.yml` ne répond désormais qu'à `workflow_dispatch` et **ne s'exécute plus automatiquement lors d'un push sur `main`** — sans protection de branche sur `main`, « quiconque peut pousser sur `main` déploie en production » constitue le défaut le plus risqué et transformerait une promotion de branche en mise en production silencieuse. Le job de déploiement conserve également une garde `github.repository == 'Ascend-Computing-Visual-Platform/WAVE-cloud'`, de sorte que même un déclenchement manuel dans un fork ne l'exécutera pas.
3. **Permissions au moindre privilège déclarées explicitement** : les trois workflows déclarent explicitement `permissions: contents: read` au lieu de s'appuyer sur les valeurs par défaut du dépôt (qui peuvent être en lecture-écriture sur les dépôts récents).

**Durcissement prévu après publication** (indisponible sur un dépôt privé en forfait Free, suivi sous WAV-55) :

- Ajouter `environment: production` au job de déploiement dans `deploy.yml`, avec des relecteurs requis et des restrictions de branche configurées sur l'Environment afin que les déploiements en production exigent une approbation humaine ;
- Activer la protection de branche sur `main` : exiger des PR, exiger la réussite des contrôles `ci.yml` et interdire les pushs directs ;
- À moyen/long terme, envisager de remplacer la clé persistante `DEPLOY_SSH_KEY` par des identifiants OIDC à courte durée de vie pour éliminer les clés statiques.

**Liste de contrôle lors de l'ajout d'un workflow** : ne jamais utiliser `pull_request_target` ; déclarer explicitement le minimum dans `permissions:` ; ne jamais référencer `secrets.` dans les jobs déclenchés par PR ; toujours protéger les jobs de déploiement par une vérification du dépôt.
