# Architecture de l'assistant

## 1. Comment l'assistant accède aux courriels et aux calendriers

L'assistant doit lire les courriels entrants d'un utilisateur, consulter les calendriers de l'équipe, y ajouter des rendez-vous et envoyer des invitations. Trois façons de le faire ont été comparées.

| Option | Principe | Avantages | Inconvénients |
|---|---|---|---|
| Extension de navigateur | Lit la page Gmail ou Outlook ouverte dans le navigateur | Simple à installer; voit ce que voit l'utilisateur | Ne fonctionne que si l'onglet du courriel est ouvert; dépend du code HTML de la page, qui change sans avertissement; aucune surveillance en arrière-plan; demande un accès large au navigateur |
| Module complémentaire du logiciel de courriel (Gmail ou Outlook) | Panneau affiché à côté du courriel ouvert | Intégré là où l'utilisateur lit ses courriels | Un développement différent par fournisseur (Apps Script pour Gmail, Office.js pour Outlook); s'active quand l'utilisateur ouvre un courriel, pas en arrière-plan; demande quand même un serveur; interface limitée |
| **Application web + API officielles (retenue)** | Le serveur se connecte à la boîte et aux calendriers par les API du fournisseur (Gmail API et Google Agenda API, ou Microsoft Graph), avec l'autorisation OAuth de l'utilisateur | Surveille la boîte même quand le navigateur est fermé; même pile Node.js/TypeScript du début à la fin; un connecteur par fournisseur derrière une même interface; c'est le modèle de la plupart des outils de planification | L'utilisateur ouvre un tableau de bord pour confirmer; une mise en production exigerait la vérification de Google pour l'accès à Gmail (le mode test de Google suffit pour une petite équipe) |

**Choix :** une application web avec un serveur Node.js/TypeScript. Le serveur ne parle aux courriels et aux calendriers qu'à travers une interface `Connecteur` (`src/connecteur.ts`). Deux implémentations existent :

- le **connecteur fictif** (`src/connecteur-fictif.ts`, mode démo), qui travaille sur les fichiers JSON de `donnees/`, en mémoire;
- le **connecteur boîte réelle** (`src/connecteur-courriel.ts`, ajouté le 2026-11-28), qui lit une vraie boîte par IMAP (`imapflow`, `mailparser`) et envoie les invitations par SMTP (`nodemailer`) avec un fichier de calendrier `.ics` (méthode REQUEST). Une réponse est rattachée à son invitation par l'en-tête `In-Reply-To` (identifiant `INV-<réunion>-v<version>` dans le Message-ID envoyé) ou par la réponse de calendrier (`.ics` METHOD:REPLY, UID de la réunion et SEQUENCE = version - 1). L'équipe et ses occupations connues sont dans `donnees-locales/equipe.json`; l'état (courriels lus, invitations, événements créés, réunions) dans `donnees-locales/etat.json`, écrit après chaque changement.

Le compte de la boîte réelle se configure depuis l'écran d'accueil (`src/compte.ts`, fichier `donnees-locales/compte.json`) : Gmail et « autre » par mot de passe (Gmail : mot de passe d'application), Outlook.com et Microsoft 365 par OAuth (code d'autorisation avec PKCE et retour sur `http://localhost/api/compte/microsoft/retour`, ou flux « code d'appareil » en solution de rechange; permissions déléguées `IMAP.AccessAsUser.All` et `SMTP.Send`, jeton de renouvellement gardé dans `compte.json`, jeton d'accès renouvelé au besoin). Microsoft n'accepte plus de mot de passe pour IMAP et SMTP.

**Accord avant l'envoi.** En boîte réelle, les routes qui envoient un courriel (confirmer, déplacer, passer en suivi automatique pendant une décision) exigent `accordEnvoi: true` dans la requête. Sans lui, le serveur répond 428 avec les destinataires, et l'interface demande la confirmation. Seules les automatisations activées par l'utilisateur (`src/options.ts`, `donnees-locales/options.json`) envoient sans demander; elles sont appliquées après chaque lecture de la boîte et chaque action, et notées dans l'historique.

IMAP et SMTP avec un mot de passe d'application ont été préférés à OAuth pour la boîte réelle Gmail : aucune inscription d'application chez Google, fonctionne avec la plupart des fournisseurs, et le même connecteur sert à tous. En contrepartie, les vrais calendriers ne sont pas lus. Un connecteur Google ou Microsoft (OAuth, avec les calendriers) pourrait être ajouté plus tard sans modifier l'assistant. Un module complémentaire Gmail ou Outlook pourrait aussi devenir une simple « porte d'entrée » vers le même serveur.

## 2. Vue d'ensemble

```mermaid
flowchart LR
    U[Utilisateur] -->|navigateur| F[Tableau de bord web]
    F -->|API REST| S[Serveur Express]
    S --> A[Assistant : règles et cycle de vie]
    A -->|lecture des courriels| IA[Analyseur IA]
    IA --> G[Gemini]
    IA -.-> SIM[IA simulée : résultats attendus]
    A -->|recherche de créneaux| C[creneaux.ts : code déterministe]
    A --> CO{{Connecteur}}
    CO --> CF[Connecteur fictif : JSON en mémoire]
    CO --> CR[Connecteur boîte réelle : IMAP, SMTP, .ics]
    CO -.-> CG[Connecteur Google ou Microsoft : plus tard]
```

Partage des rôles :

- **Gemini** lit le texte : il décide si un courriel demande une réunion, en extrait le sujet, les participants, la durée et les dates, et classe les réponses des participants.
- **La validation** (`src/validation.ts`) contrôle tout ce que retourne le modèle : adresses inconnues retirées, durée ou dates illisibles ignorées, participants obligatoires ajoutés.
- **Le client Gemini** (`src/ia-gemini.ts`) reprend les requêtes refusées (429, 500, 503) et, si le modèle principal reste surchargé (3 essais), dépasse le délai de 90 s ou n'a plus de quota, passe au modèle de secours (`GEMINI_MODELE_SECOURS`, même clé). L'évaluation désactive le secours pour ne mesurer qu'un modèle.
- **Le code déterministe** fait le reste : recherche de créneaux, préférences par utilisateur, conflits, envoi des invitations. Ces décisions sont donc vérifiables et testables.

## 3. Cycle de vie d'une réunion

```mermaid
stateDiagram-v2
    [*] --> a_confirmer : créneau libre trouvé
    [*] --> conflit : même créneau qu'une autre demande
    [*] --> date_a_confirmer : aucune place dans les dates demandées
    conflit --> a_confirmer : l'utilisateur choisit la prioritaire (les autres sont replacées)
    conflit --> date_a_confirmer : plus de place après le replacement
    a_confirmer --> en_attente_reponses : confirmation et choix du mode de suivi
    date_a_confirmer --> en_attente_reponses : l'utilisateur vérifie et confirme une date
    a_confirmer --> ignoree
    conflit --> ignoree
    date_a_confirmer --> ignoree
    en_attente_reponses --> planifiee : tous acceptent
    en_attente_reponses --> en_attente_reponses : refus ou déplacement, suivi automatique (2 fois au maximum)
    en_attente_reponses --> intervention_requise : refus ou déplacement, suivi manuel ou limite atteinte
    intervention_requise --> en_attente_reponses : passage en automatique, ou créneau choisi par l'utilisateur
```

Règles principales :

- **Créneau :** premier moment libre pour tous les participants, par pas de 15 minutes, du lundi au vendredi. Les préférences de chaque participant sont respectées (heure du dîner, hors des heures de bureau) : la plus restrictive l'emporte.
- **Dates :** celles du courriel si elles sont précisées; sinon la plage de recherche de l'utilisateur (14 jours dans les données fictives). Jamais avant la réception du courriel.
- **Durée :** 30 minutes si le courriel ne la précise pas; l'interface doit le signaler (`dureeParDefaut`).
- **Créneaux en double :** une demande dont le créneau chevauche celui d'une autre demande non confirmée, avec un participant commun, forme un groupe. L'utilisateur choisit la réunion prioritaire; elle garde son créneau et les autres sont replacées autour, dans l'ordre de réception.
- **Propositions stables :** un créneau proposé et pas encore confirmé est réservé; il ne bouge pas quand l'utilisateur confirme une autre réunion, sauf s'il devient occupé.
- **Aucune place :** l'assistant ne choisit rien seul; il demande à l'utilisateur de vérifier et de confirmer une date, avec une suggestion prise dans sa plage de recherche.
- **Réponses des participants :** en suivi automatique, un refus ou une demande de déplacement entraîne une replanification (le moment proposé par le participant d'abord, puis le reste de la journée proposée, puis les dates de la demande, puis la plage de recherche sans jamais remonter avant le début des dates demandées), deux fois au maximum. Les créneaux refusés et les moments où un participant a dit ne pas être libre (extraits par Gemini depuis les prompts v2) sont exclus. En suivi manuel, l'utilisateur choisit : passer en automatique, ou choisir lui-même le créneau (une suggestion est fournie).
- **Après une replanification :** une nouvelle invitation est envoyée et tous les participants doivent accepter de nouveau. Une réponse à une ancienne invitation est ignorée.

## 4. API REST

| Méthode | Route | Rôle |
|---|---|---|
| GET | `/api/sante` | État du serveur, IA et connecteur utilisés |
| GET | `/api/session` | Session en cours et services de connexion offerts |
| POST | `/api/session/demo` | Démarrer le mode démo |
| POST | `/api/session/courriel` | Connecter la boîte réelle : vérifie IMAP et SMTP, recharge l'état enregistré, lit la boîte, puis la vérifie régulièrement (option « Lire la boîte automatiquement ») |
| GET, POST, DELETE | `/api/compte` | Compte courriel (sans secret); tester et enregistrer un compte; le retirer |
| POST, GET, DELETE | `/api/compte/microsoft` | Connexion Microsoft (par le navigateur, ou `methode: "code"` pour le code d'appareil) : démarrer, suivre, annuler |
| GET | `/api/compte/microsoft/retour` | Retour de la page de Microsoft : « state » vérifié, code échangé contre les jetons (PKCE) |
| PUT | `/api/options` | Options d'automatisation |
| POST, DELETE | `/api/equipe` | Boîte réelle : ajouter ou retirer un membre de l'équipe |
| POST | `/api/session/deconnexion` | Fermer la session |
| GET | `/api/etat` | Utilisateurs, préférences et réunions |
| POST | `/api/courriels/traiter` | Lancer la lecture des nouveaux courriels (en arrière-plan; progression dans `/api/etat`) |
| GET | `/api/reunions/:id` | Détail d'une réunion, avec son historique |
| POST | `/api/reunions/:id/prioritaire` | Choisir la réunion prioritaire d'un groupe en double |
| POST | `/api/reunions/:id/confirmer` | Confirmer : `{ "modeSuivi": "automatique" \| "manuel", "debut"?: "AAAA-MM-JJTHH:MM" }` |
| POST | `/api/reunions/:id/ignorer` | Écarter une demande pas encore confirmée |
| POST | `/api/reunions/:id/mode` | Changer le suivi : `{ "modeSuivi": ... }` |
| POST | `/api/reunions/:id/creneau` | L'utilisateur choisit un nouveau créneau : `{ "debut": ... }` |
| PUT | `/api/utilisateurs/:courriel/preferences` | Modifier la configuration d'un utilisateur |
| GET | `/api/calendriers` | Calendriers de l'équipe |
| GET | `/api/envois` | Courriels envoyés par l'assistant |
| GET | `/api/demo/reponses` | Réponses fictives de participants disponibles (mode démo) |
| POST | `/api/demo/reponses/:id` | Déposer une réponse fictive dans la boîte et la traiter |
| POST | `/api/demo/reinitialiser` | Remettre la démo à son état initial et relire la boîte |

Les erreurs sont renvoyées en JSON (`{ "erreur": "..." }`) avec le code 400 (requête invalide), 404 (introuvable), 409 (action impossible dans l'état actuel) ou 428 (envoi réel sans l'accord de l'utilisateur, avec `accordEnvoi.destinataires`). L'API n'accepte que les requêtes de cet ordinateur, et refuse les actions venues d'une page d'un autre site.

## 5. Tableau de bord

Application React (dossier `web/`), construite par Vite dans `public/` et servie par le même serveur Express. Elle est **installable** (application web progressive : manifeste et service worker) : dans Chrome ou Edge, elle s'ouvre dans sa propre fenêtre, comme un logiciel.

Parcours :

1. **Connexion :** l'utilisateur connecte son service de courriel et de calendrier (Google ou Microsoft, prévus) ou choisit la **démo sans compte**. La démo charge la PME fictive et lance aussitôt la lecture de la boîte.
2. **À traiter :** demandes à confirmer (avec le choix du suivi manuel ou automatique), groupes de créneaux en double, dates à vérifier et réponses à régler après un refus. La progression de la lecture s'affiche en direct.
3. **Réunions :** réunions envoyées, réponses des participants, détail avec historique, déplacement et changement de suivi.
4. **Calendrier :** semaine de l'équipe, calendriers à afficher au choix, réunions de l'assistant et propositions à confirmer.
5. **Boîte de réception :** courriels lus (et ce que l'assistant en a fait) et courriels envoyés en votre nom.
6. **Démo : réponses :** en mode démo, déclencher les réponses fictives des participants pour voir l'assistant réagir.
7. **Paramètres :** configuration de chaque utilisateur, installation, recommencer la démo.

Choix d'interface :

- **Navigation par l'adresse** (`#/reunions/R-M02`) : le bouton Précédent, le rechargement de la page et les favoris fonctionnent sur chaque écran.
- **Couleurs :** bleu principal, rouge, jaune et vert pour les états, gris neutres, police du système (Segoe UI ou Roboto). Logo original; aucun logo ni élément graphique de Google ou de Microsoft.
- **Accessibilité :** lien « Aller au contenu », états annoncés aux lecteurs d'écran, focus visible, animations désactivées si le système le demande.
- **Petits écrans :** le menu passe en haut et défile horizontalement; aucune page ne déborde.
- **Une action à la fois :** le serveur exécute les actions de l'utilisateur une à la fois, entre deux courriels analysés, pour éviter qu'une confirmation et une analyse modifient la même réunion en même temps.

Routes ajoutées pour le tableau de bord : `GET /api/session`, `POST /api/session/demo`, `POST /api/session/deconnexion`, `GET /api/courriels`, `GET /api/demo/reponses`, `POST /api/demo/reponses/:id` et `POST /api/demo/reinitialiser` (les routes `/api/simulation/...` sont remplacées par `/api/demo/...`). Sans session, les autres routes répondent 401.

## 6. Limites connues

- Mode démo : les réunions sont gardées en mémoire; un redémarrage du serveur remet les données fictives à leur état initial. Mode boîte réelle : l'état est gardé sur le disque.
- Un refus sans précision n'exclut que le créneau refusé. Quand le participant nomme la période où il n'est pas libre (« absent toute la journée mercredi »), cette période est exclue (prompts v2); une seule période est extraite par réponse.
- Si le moment proposé par un participant n'a aucune place, le suivi automatique cherche dans le reste de la même journée, puis dans les dates de la demande d'origine, qui peuvent ne pas lui convenir.
- Les préférences modifiées s'appliquent aux propositions suivantes; elles ne déplacent pas les réunions déjà proposées.
- Les connecteurs Google et Microsoft (OAuth) ne sont pas réalisés. La boîte réelle lit et envoie de vrais courriels, mais les occupations de l'équipe sont saisies dans `equipe.json` : les vrais calendriers ne sont pas lus.
- Boîte réelle : une seule boîte, un seul fuseau horaire; une réponse qui ne cite pas l'invitation (nouveau courriel au lieu de « Répondre ») est traitée comme un courriel ordinaire.
- Une seule session à la fois : l'application est pensée pour un poste local.
