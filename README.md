# Assistant de planification de réunions pour PME

Projet universitaire du cours **INF 5114** (Université TÉLUQ), réalisé par Francis Côté.
Dépôt : https://github.com/frankydoody/Assistant-Reunion

L'assistant lit les courriels entrants d'un employé, repère avec l'IA (Gemini) ceux qui demandent une réunion, trouve un moment libre dans les calendriers de l'équipe en respectant les préférences de chacun, puis envoie les invitations après la confirmation de l'utilisateur. Il suit ensuite les réponses des participants et replanifie au besoin.

Le projet fonctionne entièrement avec des **données fictives** : une PME inventée, « Atelier Boréal », de 5 employés, avec 30 courriels et leurs calendriers. Aucune donnée réelle n'est utilisée.

![Écran « À traiter » après la lecture des courriels par Gemini](Documentations/rapport-mi-parcours/figures/02-a-traiter.png)

---

## Sommaire

1. [Démarrage rapide](#1-démarrage-rapide)
2. [Ce qu'il faut](#2-ce-quil-faut)
3. [Installation pas à pas](#3-installation-pas-à-pas)
4. [Configuration : le fichier .env](#4-configuration--le-fichier-env)
5. [Scénario de test suggéré (10 minutes)](#5-scénario-de-test-suggéré-10-minutes)
6. [Les pages de l'application](#6-les-pages-de-lapplication)
7. [Comment l'assistant décide](#7-comment-lassistant-décide)
8. [Commandes utiles](#8-commandes-utiles)
9. [Dépannage](#9-dépannage)
10. [Organisation du dépôt](#10-organisation-du-dépôt)
11. [Limites connues](#11-limites-connues)

---

## 1. Démarrage rapide

1. Télécharger le dépôt (bouton vert **Code**, puis **Download ZIP**) et le décompresser, ou le cloner avec Git.
2. Déposer le fichier **`.env`** fourni à la racine du dossier (à côté de `startup.cmd`). Sans ce fichier, l'application fonctionne quand même, avec une IA simulée.
3. Si le dossier **`cache-ia`** a été fourni, le déposer dans le dossier `Projet` (voir la section 4).
4. Double-cliquer sur **`startup.cmd`**.

Le script vérifie et installe tout ce qu'il faut, puis ouvre l'application dans le navigateur. Sur l'écran d'accueil, choisir **« Essayer la démo, sans compte »**.

La fenêtre noire doit rester ouverte : c'est le serveur. **Ctrl+C** l'arrête.

---

## 2. Ce qu'il faut

| Élément | Détail |
|---|---|
| Système | Windows 10 ou 11 (le script de démarrage est fait pour Windows; voir la section 3.3 pour macOS et Linux) |
| Navigateur | Chrome, Edge ou Firefox récent (Chrome ou Edge pour installer l'application comme un logiciel) |
| Node.js | Version 20 ou plus récente. **Le script l'installe tout seul** avec winget s'il est absent |
| Internet | Pour la première installation (Node.js et les dépendances, environ 100 Mo) et pour joindre Gemini |
| Clé Gemini | Facultative : sans clé, une IA simulée remplace Gemini. La clé est dans le fichier `.env` fourni |
| Espace disque | Environ 200 Mo |

Aucune base de données ni aucun autre logiciel n'est nécessaire.

---

## 3. Installation pas à pas

### 3.1 Avec le script (recommandé, Windows)

Double-cliquer sur `startup.cmd`. Le script affiche chaque étape avec **OK** ou un message clair :

| Étape | Ce que fait le script |
|---|---|
| 1. Projet | Vérifie que le dossier `Projet` est bien à côté du script |
| 2. Node.js | Vérifie la version 20 ou plus; sinon l'installe avec winget (une fenêtre d'autorisation de Windows peut apparaître). Pas besoin de rouvrir la fenêtre après l'installation |
| 3. Configuration | Utilise `Projet\.env`; sinon copie le `.env` déposé à la racine; sinon en crée un à partir de `.env.example` (IA simulée). Affiche l'IA et le port utilisés |
| 4. Dépendances | Installe les dépendances npm la première fois (environ une minute), puis seulement si elles ont changé |
| 5. Données | Vérifie la cohérence des données de démonstration |
| 6. Port | Vérifie que le port 3100 est libre. Si l'application tourne déjà, ouvre simplement le navigateur |
| 7. Tableau de bord | Construit l'interface web |
| 8. Démarrage | Démarre le serveur, puis ouvre l'application dans le navigateur |

Options, dans PowerShell, à la racine du dossier :

```powershell
.\startup.ps1 -TesterGemini      # vérifie la clé et le modèle Gemini avant de démarrer (1 requête)
.\startup.ps1 -Reinstaller       # réinstalle les dépendances
.\startup.ps1 -SansNavigateur    # n'ouvre pas le navigateur
```

Si PowerShell refuse d'exécuter le script, utiliser `startup.cmd`, ou :
`powershell -ExecutionPolicy Bypass -File .\startup.ps1`

### 3.2 Installer comme un logiciel

Une fois l'application ouverte dans Chrome ou Edge : menu **⋮**, puis **Installer l'application** (ou le bouton **Installer** de l'écran de connexion). Elle s'ouvre ensuite dans sa propre fenêtre, avec son icône. Le serveur doit être démarré (`startup.cmd`) pour qu'elle fonctionne.

### 3.3 Installation manuelle (Windows, macOS, Linux)

Prérequis : Node.js 20 ou plus récent (https://nodejs.org, version LTS).

```
cd Projet
npm install
copy .env.example .env        (macOS ou Linux : cp .env.example .env)
npm run demarrer
```

Puis ouvrir http://localhost:3100.

---

## 4. Configuration : le fichier .env

Le fichier `Projet/.env` contient la configuration. Il n'est **jamais** envoyé sur GitHub, car il contient la clé d'API.

| Variable | Rôle | Valeur par défaut |
|---|---|---|
| `GEMINI_API_KEY` | Clé d'API Gemini (Google AI Studio). Vide : IA simulée | vide |
| `GEMINI_MODELE` | Modèle Gemini utilisé | `gemini-3.1-flash-lite` |
| `IA_MODE` | Forcer `gemini` ou `simulee`. Vide : Gemini si une clé est présente | vide |
| `GEMINI_DELAI_MS` | Pause entre deux appels pendant l'évaluation (niveau gratuit) | `4000` |
| `CACHE_IA` | Garder les réponses de Gemini dans `Projet/cache-ia/` (`non` pour désactiver) | `oui` |
| `PORT` | Port du serveur | `3100` |

**IA réelle ou simulée.** Le badge en haut à droite de l'application indique laquelle est utilisée : **« IA : Gemini »** ou **« IA simulée »**. L'IA simulée renvoie les réponses attendues des données fictives : elle permet de tester toute l'application sans clé, mais ne mesure pas Gemini.

**Le dossier `cache-ia`.** Chaque réponse de Gemini y est gardée : un courriel déjà analysé ne coûte plus aucune requête. Le niveau gratuit de Gemini limite le nombre de requêtes par jour; si le dossier `cache-ia` fourni est déposé dans `Projet`, la démo lit les 30 courriels avec les vraies réponses de Gemini déjà obtenues, sans consommer de quota.

---

## 5. Scénario de test suggéré (10 minutes)

1. **Connexion.** Choisir « Essayer la démo, sans compte ». L'assistant lit aussitôt les 30 courriels (une barre de progression s'affiche).
2. **À traiter.** Observer les sections : créneaux en double, demandes à confirmer, dates à vérifier.
3. **Créneaux en double.** Dans un groupe, cliquer **Rendre prioritaire** sur une réunion : elle garde son créneau, les autres sont replacées et passent dans « À confirmer ».
4. **Confirmer.** Sur la réunion « Point budget T4 », choisir le suivi **Automatique**, puis **Confirmer et envoyer l'invitation**. Sur « Bogue de facturation », garder **Manuel** et confirmer.
5. **Faire répondre les participants.** Page **Démo : réponses** : envoyer la réponse de Mathieu à « Point budget T4 » (un refus) et sa réponse à « Bogue de facturation » (une demande de déplacement).
6. **Observer.** « Point budget T4 » a été replanifiée seule (voir son historique dans **Réunions**). « Bogue de facturation » apparaît dans **À traiter**, section « Réponses à régler » : choisir **Laisser l'assistant replanifier** ou la date suggérée.
7. **Vérifier.** Page **Calendrier** : les réunions confirmées (en bleu) et les propositions (en pointillé). Page **Boîte de réception** : ce que l'assistant a fait de chaque courriel, et les invitations envoyées.
8. **Configurer.** Page **Paramètres** : changer les préférences d'une personne (heure du dîner, hors des heures de bureau, plage de recherche). Elles s'appliquent aux propositions suivantes, par exemple à la prochaine replanification. « Recommencer la démo » remet aussi les préférences à leur état initial.

Avec Gemini, chaque réponse de participant envoyée à l'étape 5 utilise une requête du quota (elles ne sont pas dans le cache).

---

## 6. Les pages de l'application

La navigation se fait par le menu de gauche (en haut sur un petit écran). Chaque page a sa propre adresse : le bouton **Précédent** du navigateur, le rechargement et les favoris fonctionnent partout.

### 6.1 Connexion

![Écran de connexion](Documentations/rapport-mi-parcours/figures/01-connexion.png)

Premier écran. On y connecte son service de courriel et de calendrier, ou on essaie la démo.

- **Google** (Gmail et Google Agenda) et **Microsoft** (Outlook et Microsoft 365) : prévus, marqués « Bientôt offert ». Ils demandent une inscription OAuth chez Google ou Microsoft, hors de la portée du cours.
- **Essayer la démo, sans compte** : charge la PME fictive et lance aussitôt la lecture de la boîte de réception de Camille Tremblay, la directrice.
- **Installer l'application** : l'installe comme un logiciel (Chrome ou Edge).

### 6.2 Barre du haut

Nom de l'entreprise, badge **Mode démo**, badge de l'IA (**IA : Gemini** ou **IA simulée**), utilisateur connecté et bouton **Déconnexion**.

### 6.3 À traiter

![Écran À traiter](Documentations/rapport-mi-parcours/figures/02-a-traiter.png)

La page principale : tout ce qui attend une décision. Le compteur rouge du menu indique combien d'éléments restent.

- **Barre de lecture.** Montre la progression pendant que l'IA lit les courriels, puis le résumé de la dernière lecture. Le bouton **Lire les nouveaux courriels** relance la lecture. Si des courriels n'ont pas pu être lus (quota de Gemini, réseau), la cause s'affiche et ils sont repris à la lecture suivante.
- **Réponses à régler.** Un participant a refusé ou demande un autre moment, et la réunion est en suivi manuel (ou la limite de 2 replanifications automatiques est atteinte). Trois choix : **Laisser l'assistant replanifier** (passe en suivi automatique), **Choisir** la date suggérée, ou **Autre moment**.
- **Créneaux en double.** Plusieurs demandes veulent le même moment et ont un participant en commun. Elles sont regroupées dans un cadre pointillé; **Rendre prioritaire** garde le créneau de la réunion choisie et replace les autres.

  ![Créneaux en double](Documentations/rapport-mi-parcours/figures/03-creneaux-en-double.png)

- **À confirmer.** Chaque carte montre le sujet et les participants extraits par l'IA, le créneau proposé, la durée (avec la mention « par défaut » si le courriel ne la précisait pas) et les corrections faites par la validation. On choisit le **suivi des réponses** (manuel ou automatique), puis : **Confirmer et envoyer l'invitation**, **Choisir un autre moment**, ou **Écarter**. Rien n'est envoyé sans cette confirmation.

  ![Proposition à confirmer](Documentations/rapport-mi-parcours/figures/04-carte-a-confirmer.png)

- **Dates à vérifier.** Aucune place libre dans les dates demandées. L'assistant ne choisit rien seul : il suggère une date dans la plage de recherche de l'utilisateur, que celui-ci vérifie et confirme.

### 6.4 Réunions

![Liste des réunions](Documentations/rapport-mi-parcours/figures/07-reunions.png)

Les réunions gérées par l'assistant, filtrées par onglet : **Envoyées**, **En attente**, **Planifiées**, **Toutes**. Pour chacune : moment, nombre d'acceptations, mode de suivi et statut. Un clic ouvre le détail.

### 6.5 Détail d'une réunion

![Détail d'une réunion](Documentations/rapport-mi-parcours/figures/08-detail-reunion.png)

- **Réunion** : moment, durée, dates demandées dans le courriel, courriel d'origine, version de l'invitation et nombre de replanifications automatiques.
- **Participants** : la réponse de chacun (en attente, accepte, refuse, autre moment).
- **Suivi** : changer le mode de suivi, ou **Déplacer la réunion** à un autre moment (une nouvelle invitation part et tous doivent accepter de nouveau).
- **Historique** : chaque étape, de la détection du courriel à la planification.

### 6.6 Calendrier

![Calendrier de l'équipe](Documentations/rapport-mi-parcours/figures/09-calendrier.png)

La semaine de travail de l'équipe. Les boutons de personnes choisissent les calendriers affichés. **En bleu** : les réunions planifiées par l'assistant (un clic ouvre le détail). **En pointillé** : les propositions pas encore confirmées. Les autres blocs sont les événements existants, dans la couleur de chaque personne. **Précédente** et **Suivante** changent de semaine.

### 6.7 Boîte de réception

![Boîte de réception](Documentations/rapport-mi-parcours/figures/10-boite-recus.png)

- **Reçus** : les courriels de la boîte, avec ce que l'assistant en a fait : « Demande de réunion » (avec le lien vers la réunion), « Sans rapport », « Réponse à une invitation » ou « Pas encore lu ». Un clic affiche le texte complet.
- **Envoyés par l'assistant** : les invitations et les mises à jour envoyées au nom de l'utilisateur, avec leur texte.

### 6.8 Démo : réponses

![Réponses des participants en mode démo](Documentations/rapport-mi-parcours/figures/14-demo-reponses.png)

Offerte seulement en mode démo. Dans la vraie vie, les participants répondent par courriel; ici, on déclenche leurs 10 réponses fictives (acceptations, refus, demandes de déplacement) pour voir l'assistant réagir. Une réponse n'est possible qu'après la confirmation de la réunion concernée. **Recommencer la démo** remet tout à zéro.

### 6.9 Paramètres

![Paramètres](Documentations/rapport-mi-parcours/figures/12-parametres.png)

- **Configuration par utilisateur** : pour chaque personne, accepter ou non les réunions sur l'heure du dîner (12 h à 13 h) et hors des heures de bureau, et la plage de recherche en jours. Un créneau doit respecter les préférences de tous les participants. Les changements s'appliquent aux propositions suivantes.
- **Assistant** : IA utilisée, mode de connexion, installation de l'application, **Recommencer la démo**, **Se déconnecter**.

---

## 7. Comment l'assistant décide

![Architecture](Documentations/rapport-mi-parcours/figures/20-architecture.png)

- **Gemini lit, le code décide.** Gemini détecte les demandes de réunion et en extrait le sujet, les participants, la durée et les dates (sortie JSON imposée par un schéma). Il interprète aussi les réponses des participants. Tout le reste est du code ordinaire, vérifiable et testé.
- **Validation.** Rien de ce que retourne Gemini n'est utilisé sans contrôle : adresses inconnues retirées, durée ou dates illisibles ignorées, participants obligatoires ajoutés. Chaque correction est affichée sur la carte.
- **Créneau.** Premier moment libre pour tous les participants, par pas de 15 minutes, du lundi au vendredi, de 9 h à 17 h, en respectant les préférences de chacun. Durée de 30 minutes si le courriel ne la précise pas; jamais avant la réception du courriel.
- **Suivi des réponses.** En automatique, un refus ou une demande de déplacement entraîne une replanification (le moment proposé par le participant, puis les dates d'origine, puis la plage de recherche), 2 fois au plus. En manuel, l'utilisateur décide.
- **L'utilisateur garde le dernier mot.** Aucune invitation ne part sans sa confirmation.

Le cycle de vie complet d'une réunion et l'API sont décrits dans [Documentations/architecture.md](Documentations/architecture.md).

**Résultats de l'évaluation de Gemini** (`gemini-3.1-flash-lite`, prompts v1, 19 octobre 2026) sur les 30 courriels et les 10 réponses : détection des demandes 100 %, champs extraits 98,8 %, réponses interprétées 100 %, temps moyen 5,1 s par appel. Détails dans [Projet/resultats](Projet/resultats) et le [journal de bord](Documentations/journal-de-bord.md).

---

## 8. Commandes utiles

Dans le dossier `Projet` :

| Commande | Rôle |
|---|---|
| `npm run demarrer` | Construit le tableau de bord et démarre le serveur (ouvre le navigateur) |
| `npm run serveur` | Démarre le serveur seulement |
| `npm run tester-gemini` | Vérifie la clé et le modèle Gemini (1 requête) |
| `npm run evaluer-ia` | Mesure Gemini sur les 30 courriels et les 10 réponses; résultats dans `resultats/` |
| `npm run simuler` | Scénario complet en console avec l'IA simulée, avec vérifications |
| `npm run verifier-donnees` | Vérifie la cohérence des données fictives |
| `npm run tester-creneaux` | Teste la recherche de créneaux seule |
| `npm run typecheck` | Vérifie les types TypeScript (serveur et tableau de bord) |
| `npm run dev` et `npm run dev:web` | Développement : serveur (port 3100) et interface avec rechargement (port 5174), dans deux terminaux |

---

## 9. Dépannage

| Problème | Solution |
|---|---|
| `startup.cmd` ne fait rien ou Windows affiche « Windows a protégé votre ordinateur » | Cliquer **Informations complémentaires**, puis **Exécuter quand même**. Pour un ZIP téléchargé : clic droit sur le ZIP, **Propriétés**, cocher **Débloquer**, puis décompresser de nouveau |
| « Node.js est absent » et winget n'est pas disponible | Installer Node.js LTS depuis https://nodejs.org, puis relancer `startup.cmd` |
| « Le port 3100 est utilisé par un autre programme » | Mettre `PORT=3200` (par exemple) dans `Projet\.env`, puis relancer |
| Badge « IA simulée » alors qu'une clé est fournie | Vérifier que `.env` est bien à la racine ou dans `Projet`, et que `IA_MODE` n'est pas à `simulee` |
| « Quota gratuit de Gemini épuisé » | Le niveau gratuit limite les requêtes par jour. Attendre l'heure indiquée, déposer le dossier `cache-ia` fourni dans `Projet`, ou mettre `IA_MODE=simulee` dans `.env` |
| « Gemini a refusé la requête (code 404) » | Le modèle n'est plus offert : lancer `npm run tester-gemini` dans `Projet` pour voir les modèles disponibles, puis changer `GEMINI_MODELE` |
| La page reste blanche | Vérifier que la fenêtre du serveur est ouverte, puis recharger la page (Ctrl+F5) |
| Revenir à l'état de départ de la démo | Page **Paramètres** ou **Démo : réponses**, bouton **Recommencer la démo**. Arrêter le serveur a le même effet |

---

## 10. Organisation du dépôt

```
startup.cmd / startup.ps1     Vérification, installation et démarrage (Windows)
Documentations/
  Travail1-plan-de-projet.tex Plan de projet (Travail 1)
  journal-de-bord.md          Décisions, problèmes et solutions, prompts, résultats de tests
  architecture.md             Architecture, cycle de vie d'une réunion, API
  rapport-mi-parcours/        Rapport de mi-parcours et ses figures
Projet/
  src/                        Serveur (Node.js, TypeScript, Express)
    assistant.ts              Règles et cycle de vie des réunions
    creneaux.ts               Recherche de créneaux (code déterministe)
    prompts.ts                Prompts envoyés à Gemini
    ia-gemini.ts              Appels à Gemini (cache, limites de requêtes)
    validation.ts             Contrôle des sorties de l'IA
    connecteur-fictif.ts      Courriels et calendriers fictifs
    serveur.ts                API REST et mode démo
  web/                        Tableau de bord (React, TypeScript), construit dans public/
  donnees/                    Données fictives : boîte de réception, calendriers, réponses
  resultats/                  Résultats des évaluations de Gemini
```

---

## 11. Limites connues

- Les connecteurs Google et Microsoft ne sont pas réalisés : seul le mode démo fonctionne.
- Les réunions sont gardées en mémoire : arrêter le serveur remet la démo à zéro.
- Un refus n'exclut que le créneau refusé; si le moment proposé par un participant est complet, le suivi automatique revient aux dates d'origine.
- Une seule session à la fois : l'application est pensée pour un poste local.
