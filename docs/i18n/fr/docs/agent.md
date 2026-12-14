# WAVE Agent

[English](../../../agent.md) · [简体中文](../../zh-CN/docs/agent.md) · [繁體中文](../../zh-TW/docs/agent.md) · [日本語](../../ja/docs/agent.md) · **Français** · [Español](../../es/docs/agent.md)

WAVE expose un seul Agent produit orienté utilisateur. Le nom de package Python `vela` est un nom d'implémentation interne ; `/copilot` et les anciennes API ne sont conservés que pour la compatibilité de migration.

## Deux points d'entrée, une seule frontière d'exécution

```mermaid
flowchart LR
  Builtin["WAVE /agent"] --> Router["Routeur de conversation"]
  Router --> Chat["Chat LLM contextuel"]
  Router --> Runtime["Exécution de Skill"]
  External["Codex / Claude / MCP"] --> MCP["/api/v1/mcp"]
  Runtime --> Gateway[AgentToolGateway]
  MCP --> Gateway
  Gateway --> Policy["Utilisateur / Espace de travail / Projet / scope / tier"]
  Policy --> Services["Services applicatifs"]
```

- Source de publication des Skills : `plugins/wave-agent/skills/*/SKILL.md` ; le miroir backend réside dans `backend/app/plugins/wave-agent/skills`, et la validation du plugin exige une correspondance fichier par fichier des deux côtés.
- Chemin intégré : `backend/app/vela/runtime.py`.
- Chemin externe : Streamable HTTP MCP + PAT lié à l'espace de travail.
- Les deux chemins appellent uniquement `backend/app/services/agent_gateway.py`, sans accès direct à la base de données ni accès à un exécuteur générique.

## Skills actuels

| Skill | Résultat et limites |
|---|---|
| `wave-build-workflow` | Pose des questions sur les variables clés affectant le DAG et produit un workflow validé et modifiable marqué `draft` ; n'exécute jamais de code généré arbitraire |
| `wave-project-overview` | Résume le projet, les données, versions, entraînements, modèles et déploiements tout en préservant la provenance `real`/`simulation`/`poc`/`placeholder` |
| `wave-dataset-audit` | Calcule les annotations vérifiables, classes, partitions, étiquettes vides et boîtes anormales à partir des données existantes ; les métriques non prouvables sont signalées comme `not measured` |
| `wave-train-yolo` | Valide la version immuable, les partitions, les boîtes valides, le fournisseur/SKU/solde et les paramètres pour émettre une proposition de niveau 2 (Tier 2) ; ne crée aucune ressource avant approbation |
| `wave-monitor-training` | Lit séparément les statuts WAVE et du fournisseur, en renvoyant une fin de journal (log tail) bornée à la demande |
| `wave-publish-onnx` | N'accepte que les modèles accessibles au projet courant qui peuvent réellement être chargés dans ONNX Runtime CPU de production, en générant une proposition de niveau 2 (Tier 2) |

Un `$skill-name` explicite est prioritaire ; sinon, un LLM configuré ne sélectionne un Skill qu'en cas de confiance élevée.
Les salutations, questions générales de vision par ordinateur, demandes sur les capacités et requêtes ambiguës entrent en conversation naturelle avec le contexte de session récent ; lorsque l'intention est floue, il pose d'abord une question de clarification utile sans exiger de l'utilisateur qu'il mémorise les noms des Skills.
La conversation naturelle n'invoque jamais d'outils et ne prétend jamais avoir lu ou modifié un projet. Lorsqu'aucun LLM n'est disponible, il renvoie une explication déterministe conviviale ; les requêtes explicites liées à la plateforme peuvent encore recourir à un routage limité par règles bilingues (chinois/anglais).

## Surface d'outils fixes

Il existe actuellement **16** outils à schéma fixe :

- Projets : `projects_list`, `projects_get`, `project_overview`, `workflow_create`
- Données : `datasets_list`, `datasets_get`, `dataset_audit`, `versions_list`
- Entraînement : `training_prepare`, `training_status`, `training_logs`
- Modèles / Déploiement : `models_list`, `models_get`, `deployment_prepare`, `deployment_status`
- Consultation d'approbation : `proposals_get`

Il n'existe aucun outil pour l'approbation de propositions, Shell, Python arbitraire, Docker, Executor générique ou lecture de secrets. Les sorties de listes, journaux et audits ont une longueur bornée et sont expurgées récursivement.
Les outils en lecture seule sont marqués en lecture seule, idempotents et non destructifs via les annotations MCP standard ; les outils créant des brouillons ou des propositions sont explicitement marqués comme opérations d'écriture afin que les clients puissent encore demander confirmation.

## API, PAT et LLM

| Chemin | Usage |
|---|---|
| `/api/v1/agent/status` | État sûr pour exposition publique |
| `/api/v1/agent/llm/status` | Complétude de la configuration ; ne prouve pas la connectivité réelle |
| `/api/v1/agent/llm/test` | Envoie une véritable requête de test au fournisseur/modèle sélectionné |
| `/api/v1/agent/sessions*` | Sessions, messages, SSE, historique et approbations |
| `/api/v1/agent/tokens*` | Création, rotation, révocation et expiration des PAT |
| `/api/v1/mcp` | Streamable HTTP MCP |

Les PAT en clair ne sont affichés qu'une seule fois ; la base de données ne stocke que le condensat (digest), le préfixe, les scopes, l'expiration et l'état de révocation. Scopes disponibles : `agent:read`, `agent:write`, `training:read`, `training:create`, `deployment:read`, `deployment:create` ; tout scope `create` requiert également `agent:write`.

DeepSeek, Pangu et les fournisseurs compatibles OpenAI utilisent des configurations backend isolées. `status` indique uniquement que les champs requis sont présents ; `test` ou une session réelle est nécessaire comme preuve de connectivité. La solution de repli déterministe ne contourne jamais les permissions, la validation des paramètres ou les approbations.

## Risques et approbation

| Niveau (Tier) | Exemples | Comportement |
|---|---|---|
| 0 | Interroger des projets, jeux de données, tâches, modèles | Lit directement après vérification des permissions et enregistre une trace |
| 1 | Écritures sans facturation telles que la création d'un brouillon de workflow modifiable | Exige une requête explicite, un scope d'écriture et un audit |
| 2 | Création d'entraînement, de calcul ou de services de déploiement | Émet uniquement une proposition exacte ; s'exécute de manière idempotente après approbation humaine dans l'interface web |
| 3 | Libération de calcul, suppression de services, rotation de clés | Actuellement non exposé à Agent/MCP |

Les propositions hachent les paramètres canonisés et la portée (scope), et l'état d'exécution est réclamé atomiquement dans la base de données. Les approbations en double renvoient le résultat enregistré au lieu de créer des ressources en double ; les clés API de déploiement en clair n'apparaissent que dans le résultat de l'exécution initiale. Les tests sur fournisseur factice (Fake Provider) vérifient uniquement le plan de contrôle et le protocole d'idempotence, jamais un entraînement cloud payant réel.

## Ne confondez pas les trois « Agents »

| Composant | Rôle actuel |
|---|---|
| WAVE Agent | Langage naturel, Skills, outils fixes, propositions et présentation des résultats |
| Training Agent | Réclame un `TrainingJob` existant, lance le runner et remonte le statut |
| Executor | POC historique non monté d'exécution de commandes arbitraires ; identité d'appareil, file, liste d'autorisation et sandbox ne sont pas clôturés |

Executor doit rester désactivé — et ne doit jamais être raccordé aux Skills ou au MCP — tant que des identifiants d'appareil à courte durée de vie, des baux de commandes durables, une protection anti-rejeu, la signature/liste d'autorisation des commandes, l'isolation par conteneur, les quotas de ressources et un audit complet ne sont pas achevés.

## Vérification

```powershell
Set-Location backend
python -m pytest tests/test_vela_skills.py tests/test_agent_gateway.py tests/test_wave_agent_e2e.py tests/test_wave_mcp.py -q
Pop-Location
python plugins/wave-agent/scripts/validate_plugin.py
```
