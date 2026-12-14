# Avancement actuel de WAVE-cloud

[English](../../../project-progress.md) · [简体中文](../../zh-CN/docs/project-progress.md) · [繁體中文](../../zh-TW/docs/project-progress.md) · [日本語](../../ja/docs/project-progress.md) · **Français** · [Español](../../es/docs/project-progress.md)

| Attribut | Valeur actuelle |
|---|---|
| Date d'alignement | 2026-07-31 |
| Base de code | Base de publication publique : `main` @ `08362e2` ; les changements de préparation à la publication s'accumulent dans `dev` (politique de branches suivie dans #181). La matrice de capacités ci-dessous a été **auditée élément par élément pour la dernière fois** sur `dev` @ `e5248b3` (2026-07-31) ; `main` et `dev` ont avancé depuis sans ré-audit complet élément par élément — rafraîchissement de la matrice suivi dans #186 |
| Conclusion générale | Un plan de contrôle assez complet et plusieurs boucles fermées d'exécution réelles sont en place ; **pas encore prêt pour la production, et ne doit pas être décrit comme ayant les trois clouds, le edge-cloud, la facturation et tous les workflows entièrement clôturés** |

Ce document est la source unique de vérité pour le statut au niveau du projet et les risques de production. Voir [architecture-overview.md](architecture-overview.md) pour l'architecture et [agent.md](agent.md) pour l'Agent.

## Matrice de capacités

| Domaine | Statut | Faits actuels et limites |
|---|---|---|
| Connexion, espaces de travail, membres, équipes, rôles, corbeille | Implémenté | Les points d'entrée frontend/backend, les permissions et la persistance sont câblés |
| Projets, jeux de données, annotation par boîtes englobantes, versions, analyse, export COCO | Implémenté | La boucle de données principale fonctionne ; le lignage de données à grande échelle et le stockage distribué sortent du périmètre actuel |
| Pages d'entraînement de projet et canevas d'architecture d'entraînement | Implémenté (plan de contrôle) | Les tâches peuvent être créées et les architectures configurées ; le mappage complet des paramètres TaskSpec entre les différents exécuteurs doit encore être vérifié |
| Édition, validation, étape unique et exécution de Workflows | Partiel | Des handlers réels existent pour COCO, l'entraînement et l'export de modèle ; les blocs restants contiennent encore des handlers simulés explicites ; le DSL ne prend en charge qu'un sous-ensemble linéaire `nn.Sequential` |
| Assistant de workflow par scénario | Implémenté (génération de brouillons) | Pose des questions sur les variables clés affectant le DAG et génère un brouillon validé et modifiable ; cela ne signifie pas que tous les blocs d'un workflow peuvent s'exécuter sur des backends réels |
| Bibliothèque de modèles et Marketplace | Implémenté (MVP) | Les flux de base de navigation, téléversement et communauté existent ; pas une place de marché commerciale complète |
| WAVE Agent | Partiel | `/agent`, 6 Skills, 16 outils fixes, PAT, MCP, propositions de niveau 2 (Tier 2), approbation humaine et exécution idempotente sont câblés ; la disponibilité réelle de DeepSeek/Pangu dépend encore de `/llm/test` et de l'acceptation dans l'environnement cible |
| Training Agent local | Partiel | Réclame les Jobs en file d'attente (`queued`), exécute `tools/wave_train.py`, remonte journaux/métriques/état terminal ; file fiable, reprise après annulation, isolation et coordination multi-worker ne sont pas clôturées |
| AutoDL | Implémenté (boucle fermée réelle) | Vérifié : solde, création, entraînement, statut, artefact, arrêt/libération ; les réessais de niveau production, la compensation et le rapprochement de facturation nécessitent encore un durcissement |
| Huawei ModelArts | Implémenté (boucle fermée réelle) | Vérifié : création, statut/journal, arrêt, artefact OBS et solde BSS ; multi-région, reprise après sinistre et facturation exacte ne sont pas clôturés |
| Aliyun PAI | Non clôturé | L'adaptateur et une configuration `ALIYUN_*` indépendante existent, mais il n'y a pas encore de validation réelle de bout en bout sur compte ; ne peut pas être marqué disponible |
| Place de marché de calcul et tarification | Partiel | Le cycle de vie des fournisseurs et un portefeuille réel partiel fonctionnent ; les SKU, stocks et prix de référence incluent encore des catalogues locaux, et la facturation finale suit les factures du fournisseur |
| Service en ligne ONNX | Implémenté (boucle mono-nœud) | Service persistant, clés API à usage unique, ONNX Runtime CPU et inférence d'images réelle fonctionnent ; ni haute disponibilité, ni multi-instance, ni GPU, ni Ascend Serving |
| Déploiement et inférence génériques | Non clôturé | Des chemins génériques / à résultats fixes subsistent ; ne doivent pas être confondus avec le véritable ONNX Serving |
| Ascend 310 | Partiel | Des POC sur appareil existent pour huit classes de modèles/algorithmes ; pas encore intégrés dans un cycle de vie unifié de tâche, publication, retour arrière et supervision |
| Executor | Non clôturé | Le client historique peut exécuter shell/python/docker, mais le routeur produit n'est pas monté et les identifiants d'appareil, la file de commandes, la liste d'autorisation et le sandbox sont incomplets ; audit isolé uniquement |
| Paiements, abonnements et rapprochement plateforme | Non clôturé | Schémas/bouchons (stubs) existent ; pas de boucle réelle de paiement, remboursement ou rapprochement |
| Pages résiduelles (Vision Events, NAS/catégories de projet, etc.) | Non clôturé ou supprimé | Les routes réelles de `App.tsx` font foi ; ne jamais revendiquer une livraison sur la base de fichiers résiduels |

## Preuves réelles vérifiées

- AutoDL : exécution d'entraînement 4090 + YOLO11n couvrant création d'instance, journaux/statut, artefacts et libération.
- ModelArts : tâche d'entraînement réelle, statut/journaux, arrêt, artefacts OBS et requête de solde BSS.
- Entraînement local : Training Agent lance le vrai runner YOLO et réécrit l'état de la tâche.
- Publication de modèles : ONNX Runtime CPU mono-nœud charge des modèles et exécute une inférence réelle.
- Ascend 310 : POC d'ingénierie sur huit classes incluant détection, classification, segmentation et suivi.

Une seule exécution d'acceptation prouve que le pipeline minimal correspondant fonctionne — elle ne prouve pas que l'ordonnancement de production, la reprise après sinistre, toutes les régions/SKU ou le règlement des coûts soient complets.

## Limites clés

### Agent et exécuteurs

- WAVE Agent appelle uniquement des outils à schéma fixe ; l'entraînement et le déploiement génèrent d'abord une proposition qui doit être approuvée par un humain connecté sur l'interface web.
- MCP ne dispose d'aucun outil d'approbation de proposition, Shell, Python, Docker ou Executor.
- Training Agent n'exécute que des tâches d'entraînement déjà créées et n'accepte pas le langage naturel.
- Executor est un POC historique à haut risque non monté et ne fait pas partie de l'Agent produit actuel.

### Cloud et coûts

- AutoDL et ModelArts peuvent être décrits comme ayant « complété une boucle fermée minimale d'entraînement réel », jamais comme une « plateforme d'ordonnancement multi-cloud de niveau production ».
- PAI ne peut être décrit que comme « Adaptateur en attente d'acceptation réelle ».
- Les SKU/prix de référence, soldes simulés et aperçus de charge utile doivent explicitement étiqueter leur source.
- Les secrets cloud ne doivent jamais être stockés dans le navigateur, dans TaskSpec, dans le chat, dans les charges utiles de base de données ou dans les journaux.

### Entraînement et workflows

- Les paramètres de page, TaskSpec, la commande du runner et les métadonnées d'artefact doivent concorder ; ne jamais basculer silencieusement vers `coco8.yaml` ou des paramètres par défaut.
- Les valeurs de retour de workflow doivent étiqueter les sources réelles, simulées, POC ou génériques.
- Ce que génère l'assistant de scénario est un brouillon modifiable ; cela ne signifie pas que les modèles, sources de données, ROI ou handlers correspondants soient configurés.

## Points bloquants pour la production

| Priorité | Point bloquant | Critère de clôture |
|---|---|---|
| P0 | La limitation de débit utilise un état en mémoire du processus | Migrer vers un stockage partagé tel que Redis et réussir les tests de concurrence inter-workers |
| P0 | Les workers en arrière-plan de `lifespan` démarrent une fois par worker Gunicorn | Séparer en un service autonome ou utiliser un verrou distribué, prouvant que chaque tâche ne s'exécute qu'une fois |
| P0 | L'entraînement cloud/local manque d'une file fiable unifiée | Implémenter une file durable, l'idempotence, l'annulation, les délais d'expiration, les réessais, la reprise, la compensation en cas d'échec et la validation d'artefacts |
| P0 | Mappage multicouche de paramètres de TaskSpec vers le runner | Assertion de bout en bout garantissant la concordance entre entrées UI, commande exécutée et métadonnées d'artefact |
| P0 | Risque d'exécution de commandes arbitraires par Executor | Maintenir désactivé jusqu'à ce que l'identité d'appareil à courte durée de vie, signature/liste d'autorisation, sandbox, quotas et audit soient complets |
| P0 | Aucune acceptation réelle pour PAI | Terminer l'acceptation création/statut/journal/arrêt/artefact OSS/libération et scénarios d'échec |
| P0 | La configuration de production repose encore sur l'exactitude manuelle | Imposer `WAVE_PRODUCTION=true`, vrai TLS, base de données non-SQLite, injection de secrets et acceptation de migration/retour arrière |
| P1 | Observabilité et reprise insuffisantes | Compléter métriques, traçage, alertes, procédures d'astreinte, sauvegardes chiffrées, restauration et exercices de panne |
| P1 | Boucle fermée de paiement et de coûts manquante | Compléter paiements, remboursements, quotas, alertes budgétaires, facturation fournisseur et rapprochement plateforme |
| P1 | Confusion facile entre chemins simulés et réels | Étiqueter explicitement les sources dans API/UI et interdire tout basculement accidentel vers des chemins simulés en production |

Les garde-fous implémentés (mais pas encore suffisants) comprennent : le mode production rejette le secret JWT par défaut, CORS générique (`*`) et SQLite ; les limites de téléversement, le verrouillage de connexion, la limitation de débit des requêtes, l'image Gunicorn, les modèles TLS Nginx et les scripts de sauvegarde sont déjà en place.

## Prochaines étapes

1. Finaliser d'abord la limitation de débit partagée, le worker de tâches autonome, la file fiable et le mappage unique de TaskSpec.
2. Corriger et exécuter une acceptation réelle pour PAI ; ajouter la couverture d'idempotence, compensation, coût et scénarios d'échec pour AutoDL/ModelArts.
3. Remplacer un par un les handlers de workflow simulés et unifier le cycle de vie de publication entre modèles, artefacts, ONNX et Ascend.
4. Finaliser le TLS de production, la base de données, la supervision, la sauvegarde/restauration et les exercices de capacité/panne.
5. Réaliser l'acceptation humaine pour l'Agent et la facturation sur des environnements réels DeepSeek/Pangu et fournisseur de facturation.
