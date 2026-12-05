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
6. [Boîte réelle : utiliser son propre courriel](#6-boîte-réelle--utiliser-son-propre-courriel)
7. [Les pages de l'application](#7-les-pages-de-lapplication)
8. [Comment l'assistant décide](#8-comment-lassistant-décide)
9. [Commandes utiles](#9-commandes-utiles)
10. [Dépannage](#10-dépannage)
11. [Organisation du dépôt](#11-organisation-du-dépôt)
12. [Limites connues](#12-limites-connues)

---

## 1. Démarrage rapide

**ZIP de remise du cours** (`INF5114-Assistant-Reunions-remise.zip`) : le `.env` et le dossier `Projet/cache-ia` y sont déjà placés. Débloquer le ZIP (clic droit, **Propriétés**, **Débloquer**), le décompresser, puis passer directement à l'étape 4.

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
| 3. Configuration | Utilise `Projet\.env`; copie le `.env` déposé à la racine s'il n'y en a pas, ou s'il est plus récent (l'ancien est gardé sous `Projet\.env.ancien`); sinon en crée un à partir de `.env.example` (IA simulée). Affiche l'IA et le port utilisés |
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
| `GEMINI_MODELE_SECOURS` | Modèle de secours (même clé) si le modèle principal reste surchargé (erreur 503, délai dépassé) ou si son quota du jour est épuisé. Vide : aucun | `gemini-3.5-flash-lite` |
| `PORT` | Port du serveur | `3100` |
| `COURRIEL_*`, `IMAP_*`, `SMTP_*` | Boîte réelle (facultatif) : un compte peut aussi être configuré ici plutôt que depuis l'écran d'accueil (section 6) | vide |
| `MICROSOFT_CLIENT_ID` | Identifiant de l'application inscrite dans Microsoft Entra, pour Outlook.com et Microsoft 365 (section 6.3) | vide |

**IA réelle ou simulée.** Le badge en haut à droite de l'application indique laquelle est utilisée : **« IA : Gemini »** ou **« IA simulée »**. L'IA simulée renvoie les réponses attendues des données fictives : elle permet de tester toute l'application sans clé, mais ne mesure pas Gemini.

**Modèle de secours.** Si `gemini-3.1-flash-lite` est surchargé (3 essais en échec) ou n'a plus de quota, l'assistant passe automatiquement au modèle de secours, avec la même clé. Le nom complet de l'IA (survol du badge, page **Paramètres**) indique combien d'appels le secours a traités. L'évaluation (`npm run evaluer-ia`) n'utilise jamais le secours : elle mesure un seul modèle.

**Le dossier `cache-ia`.** Chaque réponse de Gemini y est gardée : un courriel déjà analysé ne coûte plus aucune requête. Le niveau gratuit de Gemini limite le nombre de requêtes par jour; si le dossier `cache-ia` fourni est déposé dans `Projet`, la démo lit les 30 courriels avec les vraies réponses de Gemini déjà obtenues, sans consommer de quota.

---

## 5. Scénario de test suggéré (10 minutes)

1. **Connexion.** Choisir « Essayer la démo, sans compte ». L'assistant lit aussitôt les 30 courriels (une barre de progression s'affiche).
2. **À traiter.** Observer les sections : créneaux en double, demandes à confirmer, dates à vérifier.
3. **Créneaux en double.** Dans un groupe, cliquer **Rendre prioritaire** sur une réunion : elle garde son créneau, les autres sont replacées et passent dans « À confirmer ».
4. **Confirmer.** Sur la réunion « Point budget T4 », choisir le suivi **Automatique**, puis **Confirmer et envoyer l'invitation**. Sur « Bogue de facturation », garder **Manuel** et confirmer.
5. **Faire répondre les participants.** Page **Démo : réponses** : envoyer la réponse de Mathieu à « Point budget T4 » (un refus) et sa réponse à « Bogue de facturation » (une demande de déplacement).
6. **Observer.** « Point budget T4 » a été replanifiée seule (voir son historique dans **Réunions**). « Bogue de facturation » apparaît dans **À traiter**, section « Réponses à régler » : choisir **Laisser l'assistant replanifier** ou la date suggérée.
   Puis envoyer la réponse de Sarah à « Point budget T4 » (en formation toute la journée mercredi) : la réunion est replanifiée hors du mercredi, et le détail de la réunion affiche « Moments à éviter ».
7. **Vérifier.** Page **Calendrier** : les réunions confirmées (en bleu) et les propositions (en pointillé). Page **Boîte de réception** : ce que l'assistant a fait de chaque courriel, et les invitations envoyées.
8. **Configurer.** Page **Paramètres** : changer les préférences d'une personne (heure du dîner, hors des heures de bureau, plage de recherche). Elles s'appliquent aux propositions suivantes, par exemple à la prochaine replanification. « Recommencer la démo » remet aussi les préférences à leur état initial.

Avec Gemini, chaque réponse de participant envoyée à l'étape 5 utilise une requête du quota (elles ne sont pas dans le cache).

---

## 6. Boîte réelle : utiliser son propre courriel

En plus de la démo, l'assistant peut travailler sur une **vraie boîte de courriel** : il la lit, envoie les invitations depuis elle et suit les réponses. Chaque invitation peut contenir un fichier de calendrier (`.ics`) : Gmail, Outlook ou Apple Calendar l'ajoutent alors à l'agenda du participant, avec les boutons Oui / Non. L'assistant reconnaît ces réponses comme les réponses écrites.

Il faut Gemini (une clé dans `.env`) : l'IA simulée ne connaît que les courriels fictifs. **Le texte des courriels reçus est envoyé à Gemini** : avec le niveau gratuit, Google peut s'en servir pour améliorer ses modèles. Utiliser un compte réservé aux essais et des messages de test, jamais une boîte qui contient des données réelles.

**Aucune invitation n'est envoyée sans votre accord.** Avant chaque envoi (confirmation, déplacement, passage en suivi automatique), l'application affiche les destinataires et attend « Oui, envoyer ». Le serveur refuse lui-même tout envoi qui n'a pas cet accord, et l'accord ne vaut que pour cette réunion et ces destinataires. Ensuite, seuls envoient sans redemander : le suivi automatique d'une réunion (mises à jour après un refus, 2 au plus), et l'option « Confirmer et envoyer les invitations sans attendre » (section 6.5), dont l'activation demande elle aussi votre accord.

### 6.1 Configurer le compte depuis l'écran d'accueil

Sur l'écran d'accueil, **Configurer mon compte courriel** (ou **Modifier le compte** s'il en existe déjà un), choisir le fournisseur, remplir les champs, puis **Tester et enregistrer**. L'application vérifie la lecture (IMAP) et l'envoi (SMTP) **sans rien envoyer**, puis enregistre le compte sur cet ordinateur, dans `Projet/donnees-locales/compte.json` (jamais envoyé sur GitHub). Le mot de passe n'est jamais réaffiché; pour le garder lors d'une modification, laisser le champ vide. **Retirer le compte** efface ce fichier.

![Configuration du compte](Documentations/rapport-mi-parcours/figures/19-configuration-compte.png)

| Fournisseur | Ce qu'il faut |
|---|---|
| **Gmail** | L'adresse et un **mot de passe d'application** (section 6.2). Les serveurs sont trouvés automatiquement |
| **Outlook.com** (personnel) | Une connexion Microsoft (section 6.3) : Microsoft n'accepte plus de mot de passe pour IMAP et SMTP |
| **Microsoft 365** (entreprise, école) | Une connexion Microsoft (section 6.3), et l'envoi SMTP authentifié permis par l'administrateur |
| **Autre** | Adresse, mot de passe, serveurs et ports IMAP (993) et SMTP (465, ou 587 en STARTTLS) |

Le compte peut aussi être défini dans `Projet/.env` (`COURRIEL_ADRESSE`, `COURRIEL_MOT_DE_PASSE`, et `IMAP_HOTE` et `SMTP_HOTE` hors Gmail); un compte enregistré depuis l'écran a priorité.

### 6.2 Gmail : mot de passe d'application

Google refuse le mot de passe habituel du compte dans les autres applications. L'écran guide ces étapes, avec un bouton qui ouvre la bonne page :

1. Ouvrir https://myaccount.google.com/apppasswords (connecté au compte Gmail de test). Si Google indique que l'option n'est pas disponible, activer d'abord la **validation en deux étapes** (https://myaccount.google.com/signinoptions/twosv).
2. Nom de l'application : « Assistant réunions », puis **Créer**.
3. Copier les 16 lettres affichées dans le champ **Mot de passe d'application**.

Un bouton « Se connecter avec Google » n'a pas été retenu : l'accès complet à Gmail est une autorisation restreinte chez Google. En mode test, seuls 100 testeurs inscrits d'avance peuvent se connecter, et la connexion expire après 7 jours; publiée sans vérification, l'application afficherait un avertissement de Google et resterait limitée à 100 utilisateurs. La vérification d'une autorisation restreinte exige une évaluation de sécurité, à la charge du développeur.

Le mot de passe d'application ne sert qu'à cette application et se supprime à tout moment depuis la même page. Le mot de passe du compte n'est jamais utilisé.

### 6.3 Outlook.com et Microsoft 365 : connexion Microsoft

Microsoft exige une connexion OAuth pour lire et envoyer des courriels depuis une autre application; le mot de passe du compte ne fonctionne pas. Pour l'utilisateur :

1. Entrer l'adresse (une adresse `@outlook.com`, `@hotmail.com` ou `@live.com` choisit Outlook.com automatiquement).
2. **Se connecter avec Microsoft** : la page de Microsoft s'ouvre dans un nouvel onglet. Se connecter avec le compte à utiliser, accepter, puis fermer l'onglet. Le mot de passe est entré chez Microsoft seulement.
3. **Tester et enregistrer**.

Si l'onglet est bloqué, **Se connecter avec un code à la place** affiche un code à entrer sur https://microsoft.com/devicelogin (flux « code d'appareil »).

**Inscription de l'application (une seule fois, par le développeur).** La connexion demande l'identifiant d'une application inscrite dans Microsoft Entra. Ce n'est pas un secret : une fois obtenu, il est intégré au projet (`CLIENT_ID_MICROSOFT_PROJET` dans `Projet/src/compte.ts`) et l'utilisateur n'a plus rien à configurer. Avec un compte Microsoft personnel, il faut d'abord un annuaire : créer un compte Azure gratuit (https://azure.microsoft.com/free).

1. Ouvrir https://entra.microsoft.com, **Applications**, **Inscriptions d'applications**, **Nouvelle inscription**.
2. Nom : « Assistant réunions ». Types de comptes : **Comptes dans un annuaire organisationnel et comptes Microsoft personnels**. URI de redirection : plateforme **Client public/natif (mobile et bureau)**, adresse `http://localhost/api/compte/microsoft/retour` (Microsoft ignore le port des adresses `localhost`). **S'inscrire**.
3. **Authentification**, **Paramètres avancés** : **Autoriser les flux clients publics** = **Oui** (nécessaire pour la connexion par code). Enregistrer.
4. **Autorisations d'API**, **Ajouter une autorisation**, **API utilisées par mon organisation**, **Office 365 Exchange Online**, **Autorisations déléguées** : cocher `IMAP.AccessAsUser.All` et `SMTP.Send`.
5. Copier l'**ID d'application (client)** dans `CLIENT_ID_MICROSOFT_PROJET`, dans `Projet/.env` (`MICROSOFT_CLIENT_ID=...`), ou dans le champ **Identifiant d'application** de l'écran.

État : la connexion Microsoft (par le navigateur et par code) est testée contre un faux serveur Microsoft (`npm run tester-automatisation`), pas avec un vrai compte Microsoft.

Microsoft 365 (compte d'entreprise ou d'école) : l'administrateur peut devoir approuver l'application, et l'**envoi SMTP authentifié** doit être permis pour la boîte (centre d'administration Exchange, boîte aux lettres, applications de messagerie). Sans cela, la lecture fonctionne mais le test d'envoi échoue avec un message qui l'indique.

### 6.4 Équipe et premier essai

Seules les personnes de l'équipe peuvent être invitées. Après la connexion à la boîte : **Paramètres**, section **Équipe**, ajouter les membres (adresse, nom, rôle). Utiliser des adresses que vous consultez (par exemple votre adresse personnelle), car les invitations leur sont réellement envoyées après votre accord. Les occupations connues (moments où quelqu'un n'est pas libre) se saisissent dans `Projet/donnees-locales/equipe.json`, champ `evenements` : l'assistant ne lit pas les vrais calendriers, il évite ces moments et les réunions qu'il a lui-même créées.

1. Sur l'écran d'accueil, **Se connecter à ma boîte**. La barre du haut affiche **Boîte réelle**.
2. Depuis l'adresse d'un membre de l'équipe, écrire à la boîte, par exemple : « Peux-tu nous trouver un moment d'une heure mardi après-midi pour parler du budget? ».
3. La boîte est vérifiée toutes les 60 secondes (ou bouton **Lire les nouveaux courriels**). La demande apparaît dans **À traiter**.
4. **Confirmer et envoyer l'invitation** : une fenêtre affiche les destinataires; **Oui, envoyer** envoie l'invitation, **Annuler** n'envoie rien.
5. L'invitation arrive chez le participant. Répondre au courriel (« Mardi je ne peux pas, plutôt mercredi matin ») ou utiliser les boutons Oui / Non du calendrier.
6. La réponse apparaît dans **À traiter** (suivi manuel) ou la réunion est replanifiée seule (suivi automatique).

![Accord avant l'envoi](Documentations/rapport-mi-parcours/figures/25-accord-envoi.png)

Seuls les courriels reçus depuis la première connexion (et ceux des 2 derniers jours) sont lus. L'état (réunions, courriels lus, invitations) est gardé dans `Projet/donnees-locales/etat.json` et survit au redémarrage. Pour repartir à zéro, arrêter le serveur et supprimer `etat.json`. Commande de vérification, sans rien envoyer : `npm run tester-courriel` (dans `Projet`).

### 6.5 Automatisation

Chaque opération peut être faite par l'assistant seul. Les réglages sont dans **Paramètres**, section **Automatisation**, et sont gardés dans `donnees-locales/options.json` (en démo, ils repartent des valeurs par défaut à chaque démo). Le bandeau de la page **À traiter** rappelle les automatisations actives.

| Option | Par défaut | Effet |
|---|---|---|
| Lire la boîte automatiquement | Activée (toutes les 60 s, réglable) | Vérifie les nouveaux courriels; n'envoie rien |
| Régler seul les créneaux en double | Désactivée | La demande reçue en premier garde son créneau; les autres sont replacées |
| Retenir la date suggérée quand il n'y a aucune place | Désactivée | La suggestion devient une proposition à confirmer |
| Confirmer et envoyer les invitations sans attendre | Désactivée | Chaque proposition sans conflit est confirmée et **envoyée sans demander** (avertissement affiché) |
| Joindre l'invitation de calendrier (.ics) | Activée | La réunion peut s'ajouter à l'agenda des participants |
| Suivi des réponses proposé par défaut | Manuel | Automatique : après un refus, l'assistant replanifie seul (2 fois au plus) et envoie la mise à jour |

Chaque opération faite automatiquement est notée dans l'historique de la réunion. En démo, toutes les options peuvent être essayées sans risque : aucun courriel réel n'est envoyé.

---

## 7. Les pages de l'application

La navigation se fait par le menu de gauche (en haut sur un petit écran). Chaque page a sa propre adresse : le bouton **Précédent** du navigateur, le rechargement et les favoris fonctionnent partout.

### 7.1 Connexion

![Écran de connexion](Documentations/rapport-mi-parcours/figures/01-connexion.png)

Premier écran. On y configure et connecte son compte courriel, ou on essaie la démo.

- **Votre compte courriel** : sans compte, le formulaire **Configurer mon compte courriel** (Gmail, Outlook.com, Microsoft 365 ou autre; section 6). Avec un compte : **Se connecter à ma boîte** ou **Modifier le compte**.
- Rappel : aucune invitation n'est envoyée sans votre accord; les automatisations sont désactivées par défaut.
- **Essayer la démo, sans compte** : charge la PME fictive et lance aussitôt la lecture de la boîte de réception de Camille Tremblay, la directrice.
- **Installer l'application** : l'installe comme un logiciel (Chrome ou Edge).

### 7.2 Barre du haut

Nom de l'entreprise, badge **Mode démo** ou **Boîte réelle**, badge de l'IA (**IA : Gemini** ou **IA simulée**), utilisateur connecté et bouton **Déconnexion**.

### 7.3 À traiter

![Écran À traiter](Documentations/rapport-mi-parcours/figures/02-a-traiter.png)

La page principale : tout ce qui attend une décision. Le compteur rouge du menu indique combien d'éléments restent.

- **Barre de lecture.** Montre la progression pendant que l'IA lit les courriels, puis le résumé de la dernière lecture. Le bouton **Lire les nouveaux courriels** relance la lecture. Si des courriels n'ont pas pu être lus (quota de Gemini, réseau), la cause s'affiche et ils sont repris à la lecture suivante.
- **Réponses à régler.** Un participant a refusé ou demande un autre moment, et la réunion est en suivi manuel (ou la limite de 2 replanifications automatiques est atteinte). Trois choix : **Laisser l'assistant replanifier** (passe en suivi automatique), **Choisir** la date suggérée, ou **Autre moment**.
- **Créneaux en double.** Plusieurs demandes veulent le même moment et ont un participant en commun. Elles sont regroupées dans un cadre pointillé; **Rendre prioritaire** garde le créneau de la réunion choisie et replace les autres.

  ![Créneaux en double](Documentations/rapport-mi-parcours/figures/03-creneaux-en-double.png)

- **À confirmer.** Chaque carte montre le sujet et les participants extraits par l'IA, le créneau proposé, la durée (avec la mention « par défaut » si le courriel ne la précisait pas) et les corrections faites par la validation. On choisit le **suivi des réponses** (manuel ou automatique), puis : **Confirmer et envoyer l'invitation**, **Choisir un autre moment**, ou **Écarter**. Rien n'est envoyé sans cette confirmation.

  ![Proposition à confirmer](Documentations/rapport-mi-parcours/figures/04-carte-a-confirmer.png)

- **Dates à vérifier.** Aucune place libre dans les dates demandées. L'assistant ne choisit rien seul : il suggère une date dans la plage de recherche de l'utilisateur, que celui-ci vérifie et confirme.

### 7.4 Réunions

![Liste des réunions](Documentations/rapport-mi-parcours/figures/07-reunions.png)

Les réunions gérées par l'assistant, filtrées par onglet : **Envoyées**, **En attente**, **Planifiées**, **Toutes**. Pour chacune : moment, nombre d'acceptations, mode de suivi et statut. Un clic ouvre le détail.

### 7.5 Détail d'une réunion

![Détail d'une réunion](Documentations/rapport-mi-parcours/figures/08-detail-reunion.png)

- **Réunion** : moment, durée, dates demandées dans le courriel, courriel d'origine, version de l'invitation et nombre de replanifications automatiques.
- **Participants** : la réponse de chacun (en attente, accepte, refuse, autre moment).
- **Suivi** : changer le mode de suivi, ou **Déplacer la réunion** à un autre moment (une nouvelle invitation part et tous doivent accepter de nouveau).
- **Historique** : chaque étape, de la détection du courriel à la planification.

### 7.6 Calendrier

![Calendrier de l'équipe](Documentations/rapport-mi-parcours/figures/09-calendrier.png)

La semaine de travail de l'équipe. Les boutons de personnes choisissent les calendriers affichés. **En bleu** : les réunions planifiées par l'assistant (un clic ouvre le détail). **En pointillé** : les propositions pas encore confirmées. Les autres blocs sont les événements existants, dans la couleur de chaque personne. **Précédente** et **Suivante** changent de semaine.

### 7.7 Boîte de réception

![Boîte de réception](Documentations/rapport-mi-parcours/figures/10-boite-recus.png)

- **Reçus** : les courriels de la boîte, avec ce que l'assistant en a fait : « Demande de réunion » (avec le lien vers la réunion), « Sans rapport », « Réponse à une invitation » ou « Pas encore lu ». Un clic affiche le texte complet.
- **Envoyés par l'assistant** : les invitations et les mises à jour envoyées au nom de l'utilisateur, avec leur texte.

### 7.8 Démo : réponses

![Réponses des participants en mode démo](Documentations/rapport-mi-parcours/figures/14-demo-reponses.png)

Offerte seulement en mode démo. Dans la vraie vie, les participants répondent par courriel; ici, on déclenche leurs 11 réponses fictives (acceptations, refus, demandes de déplacement) pour voir l'assistant réagir. Une réponse n'est possible qu'après la confirmation de la réunion concernée. **Recommencer la démo** remet tout à zéro.

### 7.9 Paramètres

![Paramètres](Documentations/rapport-mi-parcours/figures/12-parametres.png)

- **Configuration par utilisateur** : pour chaque personne, accepter ou non les réunions sur l'heure du dîner (12 h à 13 h) et hors des heures de bureau, et la plage de recherche en jours. Un créneau doit respecter les préférences de tous les participants. Les changements s'appliquent aux propositions suivantes.
- **Automatisation** : les opérations que l'assistant fait seul (section 6.5).
- **Équipe** (boîte réelle) : ajouter ou retirer les personnes qui peuvent être invitées.
- **Assistant** : IA utilisée, mode de connexion, installation de l'application, **Recommencer la démo**, **Se déconnecter**.

---

## 8. Comment l'assistant décide

![Architecture](Documentations/rapport-mi-parcours/figures/20-architecture.png)

- **Gemini lit, le code décide.** Gemini détecte les demandes de réunion et en extrait le sujet, les participants, la durée et les dates (sortie JSON imposée par un schéma). Il interprète aussi les réponses des participants. Tout le reste est du code ordinaire, vérifiable et testé.
- **Validation.** Rien de ce que retourne Gemini n'est utilisé sans contrôle : adresses inconnues retirées, durée ou dates illisibles ignorées, participants obligatoires ajoutés. Chaque correction est affichée sur la carte.
- **Créneau.** Premier moment libre pour tous les participants, par pas de 15 minutes, du lundi au vendredi, de 9 h à 17 h, en respectant les préférences de chacun. Durée de 30 minutes si le courriel ne la précise pas; jamais avant la réception du courriel.
- **Suivi des réponses.** En automatique, un refus ou une demande de déplacement entraîne une replanification (le moment proposé par le participant, puis le reste de la journée proposée, puis les dates d'origine, puis la plage de recherche, jamais avant le début des dates demandées), 2 fois au plus. En manuel, l'utilisateur décide.
- **Moments à éviter.** Si un participant dit quand il n'est pas libre (« je suis en formation toute la journée mercredi »), Gemini extrait cette période et l'assistant ne place plus la réunion à ce moment-là. Les moments à éviter sont affichés dans le détail de la réunion.
- **L'utilisateur garde le dernier mot.** Aucune invitation ne part sans sa confirmation.

Le cycle de vie complet d'une réunion et l'API sont décrits dans [Documentations/architecture.md](Documentations/architecture.md).

**Résultats de l'évaluation de Gemini** (`gemini-3.1-flash-lite`, prompts v3, 30 novembre 2026, sans cache) sur les 30 courriels et les 11 réponses : détection des demandes 96,7 % (29/30), champs extraits 92,5 % (74/80), réponses interprétées 100 % (11/11), moments à éviter trouvés 2/2 et aucun inventé, temps moyen 9,5 s par appel. Le courriel manqué est un appel resté sans réponse en 90 secondes (compté comme une erreur); sur les 29 appels qui ont répondu, la détection est de 29/29 et les champs de 74/76. Le prompt v3 corrige deux défauts trouvés sur une vraie boîte : un message d'essai pris pour une demande de réunion, et une heure précise ignorée. Avant : prompts v2 (28 novembre) 93,3 %, 88,8 %, 100 %; mi-parcours (prompts v1, 19 octobre) 100 %, 98,8 %, 100 %. Détails dans [Projet/resultats](Projet/resultats) et le [journal de bord](Documentations/journal-de-bord.md).

---

## 9. Commandes utiles

Dans le dossier `Projet` :

| Commande | Rôle |
|---|---|
| `npm run demarrer` | Construit le tableau de bord et démarre le serveur (ouvre le navigateur) |
| `npm run serveur` | Démarre le serveur seulement |
| `npm run tester-gemini` | Vérifie la clé et le modèle Gemini (1 requête) |
| `npm run tester-courriel` | Vérifie la boîte réelle (connexion IMAP et SMTP, équipe), sans rien envoyer |
| `npm run tester-automatisation` | Tests sans réseau : connexion Microsoft (faux serveur), options d'automatisation, envoi en panne |
| `npm run tester-boite-reelle` | Test de bout en bout sur une boîte jetable Ethereal (aucun courriel livré) : compte, lecture, accord d'envoi, options. Internet et clé Gemini nécessaires |
| `npm run evaluer-ia` | Mesure Gemini sur les 30 courriels et les 11 réponses (temps de réponse et temps d'attente séparés); résultats dans `resultats/` |
| `npm run simuler` | Scénario complet en console avec l'IA simulée, avec vérifications |
| `npm run verifier-donnees` | Vérifie la cohérence des données fictives |
| `npm run tester-creneaux` | Teste la recherche de créneaux seule |
| `npm run typecheck` | Vérifie les types TypeScript (serveur et tableau de bord) |
| `npm run dev` et `npm run dev:web` | Développement : serveur (port 3100) et interface avec rechargement (port 5174), dans deux terminaux |

---

## 10. Dépannage

| Problème | Solution |
|---|---|
| `startup.cmd` ne fait rien ou Windows affiche « Windows a protégé votre ordinateur » | Cliquer **Informations complémentaires**, puis **Exécuter quand même**. Pour un ZIP téléchargé : clic droit sur le ZIP, **Propriétés**, cocher **Débloquer**, puis décompresser de nouveau |
| « Node.js est absent » et winget n'est pas disponible | Installer Node.js LTS depuis https://nodejs.org, puis relancer `startup.cmd` |
| « Le port 3100 est utilisé par un autre programme » | Mettre `PORT=3200` (par exemple) dans `Projet\.env`, puis relancer |
| Badge « IA simulée » alors qu'une clé est fournie | Déposer le `.env` fourni à la racine puis relancer `startup.cmd` : un `.env` de la racine plus récent remplace `Projet\.env` (l'ancien est gardé sous `Projet\.env.ancien`). Vérifier aussi que `IA_MODE` n'est pas à `simulee` |
| Windows demande d'« autoriser node.exe » sur les réseaux | Refuser ou annuler est sans effet : l'application n'accepte de toute façon que les connexions de cet ordinateur |
| « Quota gratuit de Gemini épuisé » | Le niveau gratuit limite les requêtes par jour. Attendre l'heure indiquée, déposer le dossier `cache-ia` fourni dans `Projet`, ou mettre `IA_MODE=simulee` dans `.env` |
| « Gemini a refusé la requête (code 404) » | Le modèle n'est plus offert : lancer `npm run tester-gemini` dans `Projet` pour voir les modèles disponibles, puis changer `GEMINI_MODELE` |
| La page reste blanche | Vérifier que la fenêtre du serveur est ouverte, puis recharger la page (Ctrl+F5) |
| Boîte réelle : « Connexion IMAP refusée » (Gmail) | Utiliser un mot de passe d'application, pas le mot de passe du compte; vérifier que la validation en deux étapes est active (section 6.2) |
| Boîte réelle : bouton « Se connecter à ma boîte » grisé | Il faut une clé Gemini dans `Projet/.env` (l'IA simulée ne connaît que la démo) |
| Microsoft : « Autoriser les flux clients publics » dans le message | Dans Entra, Authentification, Paramètres avancés : mettre l'option à Oui (section 6.3) |
| Microsoft 365 : la lecture fonctionne mais l'envoi SMTP est refusé | L'administrateur doit permettre l'envoi SMTP authentifié pour la boîte (section 6.3) |
| Boîte réelle : un participant n'est pas invité | Il doit figurer dans l'équipe (Paramètres, « Équipe »), avec l'adresse exacte |
| « Gemini a refusé la requête (code 503) » | Surcharge temporaire chez Google : le modèle de secours prend le relais (`GEMINI_MODELE_SECOURS`). Sinon, réessayer plus tard |
| Revenir à l'état de départ de la démo | Page **Paramètres** ou **Démo : réponses**, bouton **Recommencer la démo**. Arrêter le serveur a le même effet |

---

## 11. Organisation du dépôt

```
startup.cmd / startup.ps1     Vérification, installation et démarrage (Windows)
Documentations/
  Travail1-plan-de-projet.tex Plan de projet (Travail 1)
  journal-de-bord.md          Décisions, problèmes et solutions, prompts, résultats de tests
  architecture.md             Architecture, cycle de vie d'une réunion, API
  rapport-mi-parcours/        Rapport de mi-parcours et ses figures (aussi utilisées par les documents finaux)
  rapport-final/              Rapport final du projet
  presentation-produit/       Présentation du produit final (rapport de remise)
  mesure-gain-de-temps.md     Protocole de mesure du temps de planification manuelle
Projet/
  src/                        Serveur (Node.js, TypeScript, Express)
    assistant.ts              Règles et cycle de vie des réunions
    creneaux.ts               Recherche de créneaux (code déterministe)
    prompts.ts                Prompts envoyés à Gemini
    ia-gemini.ts              Appels à Gemini (cache, limites de requêtes, modèle de secours)
    validation.ts             Contrôle des sorties de l'IA
    connecteur-fictif.ts      Courriels et calendriers fictifs (mode démo)
    connecteur-courriel.ts    Boîte réelle : IMAP, SMTP et invitations .ics
    compte.ts                 Compte courriel (écran d'accueil) et connexion Microsoft (OAuth)
    options.ts                Options d'automatisation
    serveur.ts                API REST, mode démo et boîte réelle
  web/                        Tableau de bord (React, TypeScript), construit dans public/
  donnees/                    Données fictives : boîte de réception, calendriers, réponses
  resultats/                  Résultats des évaluations de Gemini
  donnees-locales/            Boîte réelle : compte, équipe, options et état (créé au besoin, jamais envoyé sur GitHub)
```

---

## 12. Limites connues

- Les connecteurs Google et Microsoft (OAuth, avec les vrais calendriers) ne sont pas réalisés. La boîte réelle passe par IMAP et SMTP : elle lit et envoie de vrais courriels, mais les occupations de l'équipe sont saisies dans `equipe.json` au lieu d'être lues dans les calendriers.
- En mode démo, les réunions sont gardées en mémoire : arrêter le serveur remet la démo à zéro. En mode boîte réelle, l'état est gardé dans `donnees-locales/etat.json`.
- Boîte réelle : une seule boîte et un seul fuseau horaire; une réponse est rattachée à son invitation par l'en-tête de réponse du courriel ou par le fichier de calendrier.
- Outlook.com et Microsoft 365 demandent une application inscrite une fois dans Microsoft Entra (section 6.3); cette connexion a été testée contre un faux serveur Microsoft, pas avec un vrai compte Microsoft. **Aucun identifiant d'application n'est fourni avec cette version** (l'inscription demande un abonnement Azure, qui n'a pas pu être activé pour ce projet universitaire) : sans identifiant, le bouton « Se connecter avec Microsoft » explique ce qui manque. Un compte Microsoft 365 d'établissement (par exemple TÉLUQ) demande en plus que ses administrateurs permettent l'application et l'envoi SMTP authentifié. Pour essayer l'application : le mode démo, ou une boîte Gmail de test.
- Ni Google ni Microsoft n'acceptent une connexion avec la seule adresse et le mot de passe du compte : Gmail demande un mot de passe d'application, Outlook une connexion sur la page de Microsoft (rapport final, section « Limites : connexion aux comptes courriel »).
- Le compte (mot de passe d'application ou jeton Microsoft) est gardé en clair dans `donnees-locales/compte.json`, sur cet ordinateur seulement, comme la clé Gemini dans `.env`.
- Un refus sans précision (« ce moment-là ne me convient pas ») n'exclut que le créneau refusé. Une seule période à éviter est extraite par réponse.
- L'utilisateur qui choisit lui-même un créneau peut passer outre un moment à éviter : l'assistant ne vérifie alors que les calendriers.
- Une seule session à la fois : l'application est pensée pour un poste local.
