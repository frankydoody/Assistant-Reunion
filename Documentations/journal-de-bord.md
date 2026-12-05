# Journal de bord — INF 5114, assistant de planification de réunions

Ce journal garde la trace de tout ce qui servira au rapport de mi-parcours (semaine 7) et au rapport final et à la présentation du produit final (remise à la semaine 14) : le besoin, ce que l'application règle, les décisions, les problèmes rencontrés et leurs solutions, les prompts et les résultats de tests.

## 1. Besoin comblé

Dans une PME de 4 à 5 employés sans adjoint administratif, les demandes de réunion arrivent par courriel, mêlées au reste du courrier. Chacun doit les repérer, comparer les agendas à la main et envoyer les invitations. C'est lent et source d'erreurs : demandes oubliées, conflits d'horaire, participants omis.

## 2. Ce que l'application règle

| Problème | Ce que fait l'assistant | État |
|---|---|---|
| Demandes de réunion perdues dans les courriels | Surveille la boîte de réception et détecte les demandes (Gemini) | Fait; évalué avec Gemini : 30/30 |
| Relecture manuelle pour trouver qui, quoi, quand | Extrait sujet, participants, durée et contraintes de date (Gemini, JSON) | Fait; évalué avec Gemini : 79/80 champs |
| Comparaison manuelle des agendas | Trouve le premier créneau commun libre (code déterministe) | Fait, testé |
| Envoi manuel des invitations | Ajoute le rendez-vous et envoie l'invitation après confirmation | Fait, testé (connecteur fictif) |
| Suivi des réponses et replanification | Suivi automatique ou manuel, choisi à la confirmation et modifiable après un refus | Fait, testé avec l'IA simulée |
| Créneaux en double et demandes sans place | Choix de la prioritaire; date à confirmer avec suggestion | Fait, testé |

## 3. Décisions

| Date | Décision | Raison |
|---|---|---|
| 2026-10-08 | Projet 100 % autonome, sans lien avec le projet d'INF1430 | Autre cours, autre projet; évite le chevauchement signalé par le professeur |
| 2026-10-08 | Données entièrement fictives (PME « Atelier Boréal ») | Confidentialité; aucune donnée réelle envoyée à Gemini |
| 2026-10-08 | Gemini, niveau gratuit | Suffisant pour le projet, sans coût |
| 2026-10-08 | Gemini fait la compréhension, le code fait la recherche de créneau | Résultat vérifiable et testable |
| 2026-10-08 | Confirmation de l'utilisateur avant tout envoi | Une erreur du modèle ne doit pas partir sans contrôle |
| 2026-10-08 | Suivi automatique des réponses choisi réunion par réunion | L'utilisateur garde le contrôle; jamais activé par défaut |
| 2026-10-08 | Node.js avec TypeScript, version légère | Même type de codage que mes projets précédents |
| 2026-10-08 | Dépôt Git public, une seule branche | Garder le projet simple |
| 2026-10-08 | Créneaux par pas de 15 minutes, jours ouvrables, heures de bureau (9 h à 17 h) | Règles simples et prévisibles |
| 2026-10-08 | Durée par défaut de 30 minutes et fenêtre par défaut de 7 jours quand le courriel ne les précise pas | Permet de proposer un créneau même pour une demande incomplète |
| 2026-10-08 | Jamais de créneau avant la réception du courriel | Une demande « aujourd'hui » reçue à 10 h ne doit pas donner 9 h |
| 2026-10-09 | Configuration de l'assistant par utilisateur : réunions sur l'heure du dîner (oui ou non) et réunions hors des heures de bureau (oui ou non); d'autres réglages pourront s'ajouter | Chaque employé a ses propres habitudes; un seul réglage pour toute la PME serait trop rigide |
| 2026-10-09 | Un créneau doit respecter les préférences de tous les participants (le plus restrictif l'emporte) | Personne ne se fait imposer une réunion sur son dîner ou hors de ses heures |
| 2026-10-09 | Créneaux en double : l'utilisateur reçoit une seule demande de confirmation pour tout le groupe et choisit la réunion prioritaire; les autres sont replacées jusqu'à ce que toutes soient acceptées | L'utilisateur décide de ce qui passe en premier, l'assistant s'occupe du reste |
| 2026-10-09 | Plage de recherche configurable par utilisateur (14 jours dans les données fictives) | Chaque utilisateur décide jusqu'où l'assistant peut chercher |
| 2026-10-09 | Aucune place disponible : l'assistant ne place rien et demande à l'utilisateur de vérifier et de confirmer une date, avec une suggestion prise dans sa plage de recherche | L'assistant ne choisit jamais seul une date hors de ce qui a été demandé |
| 2026-10-09 | Si un participant refuse ou propose un autre créneau, l'utilisateur choisit : l'IA passe en mode automatique, ou il continue de choisir lui-même les créneaux | L'utilisateur garde le contrôle au moment où la planification se complique |
| 2026-10-16 | Architecture : application web + serveur Node.js qui accède aux courriels et calendriers par les API officielles (OAuth), plutôt qu'une extension de navigateur ou un module Gmail/Outlook | Seule option qui surveille la boîte en arrière-plan, garde une seule pile TypeScript et ne dépend pas du HTML des pages (comparaison dans `architecture.md`) |
| 2026-10-16 | Interface `Connecteur` entre l'assistant et les courriels/calendriers; seul le connecteur fictif est réalisé | Le cours exige des données fictives; un connecteur Google ou Microsoft reste possible sans changer l'assistant |
| 2026-10-16 | IA simulée (résultats attendus des données) quand aucune clé Gemini n'est configurée | Permet de développer et tester tout le reste avant d'avoir la clé |
| 2026-10-16 | La sortie de l'IA est toujours validée avant usage (`validation.ts`) | Une erreur du modèle (adresse inventée, date illisible) ne doit jamais atteindre les calendriers |
| 2026-10-16 | Propositions stables : un créneau proposé est réservé jusqu'à la confirmation | L'écran ne doit pas changer pendant que l'utilisateur confirme une autre réunion |
| 2026-10-16 | Après une replanification, tous les participants doivent accepter de nouveau; une réponse à une ancienne invitation est ignorée | Une acceptation ne vaut que pour le moment accepté |
| 2026-10-16 | En passant au suivi automatique pendant une intervention, le compteur de replanifications repart à zéro | L'utilisateur délègue de nouveau la suite à l'assistant |
| 2026-10-16 | Réunions gardées en mémoire, sans base de données | Suffisant pour une démonstration avec des données fictives; garde le projet léger |
| 2026-10-19 | Modèle `gemini-3.1-flash-lite` | Quota gratuit suffisant pour la démo et l'évaluation (le modèle Flash plein était limité à 20 requêtes par jour), avec des résultats au-dessus de toutes les cibles |
| 2026-10-19 | Script de démarrage `startup.ps1` (et `startup.cmd` à double-cliquer) : vérification et installation de Node.js, configuration, dépendances, données, port, construction et démarrage | Le professeur doit pouvoir lancer l'application sans connaître Node.js ni npm |
| 2026-10-16 | Serveur Express, API REST | Bibliothèque simple et connue, cohérente avec mes autres projets Node.js |
| 2026-10-16 | Tableau de bord en React + Vite, servi par le même serveur | Même façon de travailler que mes autres projets, en une seule petite application |
| 2026-10-16 | Application web installable (manifeste + service worker) plutôt qu'un logiciel de bureau (Electron) | « S'installe et s'ouvre » comme un logiciel, sans ajouter une deuxième technologie |
| 2026-10-16 | Parcours : connexion d'un service (Google ou Microsoft) ou démo sans compte; la démo lit aussitôt la boîte | L'IA se met au travail dès la connexion; la démo permet de présenter le projet sans compte réel |
| 2026-10-16 | Lecture de la boîte en arrière-plan, avec progression affichée | Avec Gemini, 30 courriels prennent du temps; l'utilisateur voit l'avancement au lieu d'attendre |
| 2026-10-16 | Actions de l'utilisateur exécutées une à la fois, entre deux courriels | Évite qu'une confirmation et une analyse modifient la même réunion en même temps |
| 2026-10-16 | Couleurs inspirées des suites bureautiques courantes (bleu, rouge, jaune, vert, gris neutres), logo original | Aspect familier pour une PME, sans reprendre de logo ni d'élément protégé |
| 2026-10-16 | Navigation par l'adresse (#/page) | Bouton Précédent, rechargement et favoris fonctionnent sur chaque écran |
| 2026-11-25 | Moments à éviter : la réponse d'un participant donne aussi la période où il n'est pas libre (prompts v2); l'assistant l'exclut des replanifications suivantes | Corrige la limite connue du refus d'une journée; seul le prompt des réponses change, donc les résultats d'analyse restent comparables avec la v1 |
| 2026-11-25 | Si le moment proposé est complet, chercher d'abord le reste de la même journée | Le participant a indiqué un jour qui lui convient; revenir aux dates d'origine l'ignorait (M04) |
| 2026-11-25 | La recherche de dernier recours ne remonte jamais avant le début des dates demandées | Même règle que pour une date à confirmer; une réunion demandée pour mardi ou mercredi ne doit pas être placée lundi |
| 2026-11-25 | Évaluation : temps de réponse de Gemini et temps d'attente (limites d'appels) mesurés séparément | Vérifier l'hypothèse sur les 2 appels au-dessus de 30 s |
| 2026-11-25 | Réponse fictive R11 ajoutée (11 réponses au lieu de 10) | Tester un refus qui nomme une journée d'absence; les 10 premières sont inchangées |
| 2026-11-28 | Modèle de secours (`GEMINI_MODELE_SECOURS`, par défaut `gemini-3.5-flash-lite`, même clé) quand le modèle principal reste surchargé (3 essais), dépasse 90 s ou n'a plus de quota | La surcharge du 25 novembre a bloqué un seul modèle (les autres répondaient avec la même clé); l'application ne doit pas dépendre d'un service qu'on ne contrôle pas. L'évaluation désactive le secours pour ne mesurer qu'un modèle |
| 2026-11-28 | Boîte réelle par IMAP et SMTP (mot de passe d'application), plutôt que Gmail API et Google Agenda par OAuth | Tester avec un vrai compte sans inscrire d'application chez Google; fonctionne aussi avec d'autres fournisseurs. Les vrais calendriers ne sont pas lus : l'équipe et ses occupations sont dans `donnees-locales/equipe.json` |
| 2026-11-30 | Une réponse n'est rattachée à son invitation que si elle cite le jeton aléatoire du courriel envoyé (ou de l'UID du calendrier); TLS obligatoire pour IMAP et SMTP | Revue de sécurité du commit : une réponse forgée pouvait faire replanifier une réunion; un mot de passe pouvait passer en clair sur le port 587 |
| 2026-11-30 | Prompt d'analyse v3 et expéditeur toujours invité (même hors de l'équipe) | Les données fictives ne contenaient ni message d'essai ni heure précise; son adresse vient de l'en-tête, pas de l'IA |
| 2026-12-02 | Connexion Microsoft par le navigateur (code d'autorisation avec PKCE, retour sur `http://localhost/api/compte/microsoft/retour`), le code d'appareil devenant la solution de rechange; identifiant d'application intégré au projet; fournisseur détecté d'après l'adresse; guide Gmail en trois étapes | Un utilisateur veut se connecter, pas configurer. L'adresse et le mot de passe seuls sont refusés par Google et Microsoft (vérifié dans leur documentation). L'identifiant d'un client public n'est pas un secret |
| 2026-12-02 | Pas de « Se connecter avec Google » : mot de passe d'application gardé pour Gmail | L'accès complet à Gmail est une autorisation restreinte : en mode test, 100 testeurs inscrits d'avance au plus et connexion expirée après 7 jours; publiée sans vérification, avertissement de Google et 100 utilisateurs au plus; la vérification exige une évaluation de sécurité. Limites documentées dans le rapport final |
| 2026-11-28 | Invitations avec un fichier de calendrier `.ics` (REQUEST), réponses reconnues par l'en-tête de réponse ou par le `.ics` de réponse | L'invitation s'ajoute au calendrier du participant; les boutons Oui / Non du calendrier sont compris sans IA |
| 2026-11-28 | Boîte réelle : état gardé sur le disque (`donnees-locales/etat.json`, écriture atomique après chaque courriel et chaque action) et boîte vérifiée toutes les 60 s | Un redémarrage ne doit pas perdre les réunions ni relire les courriels; les réponses arrivent sans clic |
| 2026-11-28 | API réservée à cet ordinateur, actions refusées si elles viennent d'une page d'un autre site | En mode boîte réelle, l'API donne accès à une vraie boîte et envoie des courriels en son nom |
| 2026-11-28 | Compte courriel configurable depuis l'écran d'accueil (Gmail, Outlook.com, Microsoft 365, autre), testé sans rien envoyer avant d'être enregistré | Le professeur doit pouvoir connecter son propre compte de test sans modifier de fichier |
| 2026-11-28 | Outlook.com et Microsoft 365 par OAuth (code d'appareil), avec un identifiant d'application Entra | Microsoft n'accepte plus de mot de passe pour IMAP et SMTP (vérifié dans la documentation de Microsoft); le code d'appareil évite d'avoir une adresse de redirection |
| 2026-11-28 | Accord obligatoire avant chaque envoi réel, contrôlé par le serveur (code 428 et destinataires) et non seulement par l'interface | Aucune invitation ne doit partir par erreur depuis le compte du professeur ni s'ajouter à un agenda sans accord |
| 2026-11-28 | Options d'automatisation par opération (lecture, créneaux en double, date suggérée, confirmation et envoi, invitation de calendrier, suivi par défaut), toutes désactivées sauf la lecture | Montrer que chaque opération peut être automatisée, sans risque par défaut |

## 4. Problèmes rencontrés et solutions

| Date | Problème | Solution | État |
|---|---|---|---|
| 2026-10-08 | Portée initiale trop large (« assistant de planification ») | Portée réduite à 6 fonctionnalités précises, avec une liste de limites | Réglé |
| 2026-10-08 | Risque de chevauchement avec INF1430 | Projet limité à l'avant-réunion; aucune transcription ni historique | Réglé |
| 2026-10-08 | Le suivi automatique alourdit le projet | Borné à 3 types de réponse et 2 replanifications; développé en dernier (semaines 8-9) | Réglé |
| 2026-10-08 | Plusieurs créneaux tombent sur l'heure du dîner (12 h) | Préférence par utilisateur : chacun accepte ou non les réunions sur l'heure du dîner (12 h à 13 h) | Réglé |
| 2026-10-08 | Trois demandes obtiennent le même créneau (M08, M14, M17), car chaque demande est testée seule | Détection des groupes de créneaux en double, choix d'une réunion prioritaire, puis replacement des autres; écran « Créneaux en double » fait le 2026-10-16 | Réglé |
| 2026-10-16 | Pas encore de clé d'API Gemini | IA simulée pour tester tout le reste; client Gemini testé contre un faux serveur (requête, reprise après erreur 429, lecture de la réponse, validation) | Contourné; évaluation réelle à faire |
| 2026-10-16 | Les propositions changeaient à chaque confirmation (recalcul de tout le lot), ce qui créait de nouveaux conflits | Réservation des créneaux proposés; un conflit n'est détecté qu'à l'arrivée d'une nouvelle demande | Réglé |
| 2026-10-16 | Incohérence dans les données : M14 (« d'ici jeudi », reçu mardi 16 h 10) commençait mercredi | Fenêtre attendue corrigée pour commencer mardi, comme la règle du prompt | Réglé |
| 2026-10-16 | Risque de fausser l'évaluation si les exemples du prompt reprennent des phrases des courriels de test | Exemples du prompt choisis différents des données de test (« une heure et quart », « dès que possible ») | Réglé |
| 2026-10-16 | Comparer les dates extraites au caractère près est trop sévère (9 h ou heure de réception donnent le même résultat) | Dates jugées correctes si elles mènent au même créneau que les dates attendues | Réglé |
| 2026-10-16 | Un refus n'exclut que le créneau refusé; si le moment proposé par un participant est complet, le suivi automatique revient aux dates d'origine (M04 replanifiée mardi alors que Mathieu demandait mercredi matin) | 2026-11-25 : moments à éviter (prompts v2) et recherche dans le reste de la journée proposée avant les dates d'origine; M04 est maintenant replanifiée mercredi après-midi | Réglé |
| 2026-10-16 | Le conteneur de développement ne peut pas joindre l'API Gemini (réseau limité) | L'évaluation réelle (`npm run evaluer-ia`) se lance sur mon ordinateur; le client a été testé contre un faux serveur | Contourné |
| 2026-10-16 | Le niveau gratuit de Gemini limite le nombre d'appels par minute (erreur 429) | Reprise automatique en respectant le délai indiqué par l'API (jusqu'à 5 essais, 60 s au plus) | Réglé |
| 2026-10-16 | Revue visuelle du tableau de bord : notifications empilées sur le contenu, en-tête du calendrier décalé, petits blocs coupés, débordement horizontal sur téléphone, message « 0 demande(s) » après une réponse | Notifications en bas à droite (2 au plus), en-tête du calendrier corrigé, blocs courts sur une ligne, colonnes sans largeur minimale, résumé sans les nombres nuls | Réglé |
| 2026-10-16 | Toutes les lectures échouaient en mode démo, sans explication à l'écran | Cause affichée sous la barre de lecture et dans la console; nouvelle commande `npm run tester-gemini` qui vérifie la clé et le modèle | Réglé |
| 2026-10-16 | Le modèle `gemini-2.5-flash` n'est plus offert aux nouveaux utilisateurs (erreur 404); la clé, elle, est acceptée | Modèle remplacé par `gemini-3.8-flash`, recommandé par l'API | Réglé |
| 2026-10-17 | Le niveau gratuit de `gemini-3.8-flash` ne permet que 20 requêtes par jour, alors qu'une démo en demande 30 (une par courriel) et l'évaluation 40; l'application continuait d'appeler Gemini après l'épuisement du quota | Réponses de Gemini gardées dans `cache-ia/` (un courriel déjà analysé ne coûte plus rien); arrêt immédiat de la lecture et de l'évaluation au quota épuisé, avec l'heure de reprise; l'évaluation reprend où elle s'est arrêtée | Réglé en partie : choisir un modèle au quota plus élevé |
| 2026-10-17 | Gemini 3 dépassait parfois le délai de 30 secondes (le modèle réfléchit avant de répondre) | Délai porté à 90 secondes; les parties de réflexion sont ignorées dans la réponse | Réglé |
| 2026-10-19 | Sujet de M20 jugé incorrect : « Plan de développement professionnel » au lieu de « Mentorat » | Le sujet obtenu est raisonnable; c'est la mesure par mots communs qui est stricte. Gardé tel quel dans les résultats, discuté dans le rapport | Expliqué |
| 2026-10-19 | 6 appels sur 40 ont pris plus de 10 s, dont 2 plus de 30 s (N05 : 30,9 s; R01 : 43,1 s), alors que la moyenne est de 5,1 s | Le temps mesuré inclut probablement les attentes imposées par la limite d'appels par minute (reprise automatique après une erreur 429). 2026-11-25 : le client compte maintenant le temps d'attente à part, vérifié contre un faux serveur (429 avec 2 s : 2 500 ms d'attente, 350 ms de réponse). 2026-11-28 : évaluation complète refaite. Les 2 appels au-dessus de 30 s (M09 : 60,2 s; R09 : 47,6 s) n'avaient aucune pause ou seulement 2 s : l'hypothèse est **contredite**. La lenteur vient de pics de latence de Gemini, sur des courriels différents d'une évaluation à l'autre | Expliqué |
| 2026-10-16 | Les connecteurs Google et Microsoft demandent une inscription OAuth (Google Cloud, Microsoft Entra) | Boutons affichés comme « Bientôt offert »; la démo sans compte couvre le cours. 2026-11-28 : boîte réelle par IMAP et SMTP ajoutée (sans OAuth, sans les vrais calendriers) | Réglé en partie (OAuth facultatif) |
| 2026-10-09 | Après replacement, une demande n'a plus aucun créneau dans sa fenêtre (M12 : toute l'équipe, 1 heure, lundi ou mardi) | L'assistant demande à l'utilisateur de vérifier et de confirmer une date, et suggère le premier créneau libre de sa plage de recherche; écran « Dates à vérifier » fait le 2026-10-16 | Réglé |
| 2026-11-25 | En suivi automatique, quand les dates demandées étaient complètes, la plage de recherche partait de la date de la réponse : « Point budget T4 », demandée pour mardi ou mercredi, était replacée lundi | La recherche de dernier recours commence au début des dates demandées | Réglé |
| 2026-11-25 | Première évaluation v2 : Gemini surchargé (erreur 503 « high demand ») et délai de 90 s dépassé dès les 2 premiers courriels | Évaluation arrêtée pour ne pas gaspiller le quota; à relancer plus tard. Le nouveau compteur a bien séparé l'attente (« 37 040 ms, dont 30 000 ms d'attente »). 2026-11-28 : évaluation complète refaite; modèle de secours ajouté | Réglé |
| 2026-11-30 | Test sur la vraie boîte Gmail de l'auteur : « un petit test pour discuter simplement et vérifier si tout fonctionne avec l'application de réunion » détecté comme demande de réunion; « jeudi le 3 décembre à 14h30 » : date ignorée (« Contrainte de date illisible »); l'expéditeur, hors de l'équipe, retiré des participants | Prompt d'analyse v3 : demande explicite de rencontre exigée, dates et heures précises traitées; validation : heure précise acceptée (fin = début + durée), expéditeur toujours invité, réunion sans autre participant écartée | Réglé |
| 2026-11-28 | Évaluation v2 : 2 courriels sur 30 (M04, M07) sans réponse de Gemini en 90 s, comptés comme des erreurs de détection et de champs | Modèle de secours ajouté pour l'application; l'évaluation le désactive, donc ces 2 échecs restent dans les résultats et sont expliqués dans les rapports | Expliqué |
| 2026-11-28 | `npm install` (npm 11) bloque par défaut le script d'installation d'esbuild | Sans effet : esbuild utilise son paquet propre à la plateforme; `vite build` et `tsx` vérifiés après l'installation | Vérifié |
| 2026-11-25 | Le fichier `resultats/evaluation-gemini-2026-11-25T17-59-59.json` vient d'une évaluation faite pendant la surcharge : 25 appels sur 41 en échec (19 erreurs 503, 6 délais de 90 s dépassés), comptés comme des erreurs; ses pourcentages ne mesurent donc pas Gemini | Ne pas l'utiliser dans les rapports. Les 16 appels réussis sont tous corrects (13 courriels, 3 réponses), mais leur temps (jusqu'à 80 s sans les pauses) reflète la surcharge. Remplacé par l'évaluation complète du 2026-11-28 | Réglé |

## 5. Prompts

Les prompts sont dans `Projet/src/prompts.ts`. Chaque changement augmente `VERSION_PROMPTS` et est noté ici avec les résultats de `npm run evaluer-ia`.

| Version | Date | Contenu | Résultats |
|---|---|---|---|
| v1 | 2026-10-16 | Analyse : rôle, liste des employés, heures de bureau et 6 règles (quoi est une demande, participants obligatoires, sujet court, durée seulement si précisée, conversion des expressions de temps en dates, valeurs nulles). Réponse : 3 types (acceptation, refus, déplacement) et fenêtre si un moment est proposé. Sortie JSON imposée par un schéma, température 0 | 2026-10-19, `gemini-3.1-flash-lite` : détection 100 %, champs 98,8 %, réponses 100 % (voir section 6). Aucune modification nécessaire pour l'instant |
| v3 | 2026-11-30 | Analyse : rencontre explicitement demandée (« discuter » ou « réunion » ne suffisent pas; message d'essai, échange par courriel : false); expéditeur toujours inclus; date précise et heure précise (fin = début + durée, jamais égale au début). Réponse : inchangée | 2026-11-30, sans cache : détection 29/30 (96,7 %), champs 74/80 (92,5 %), réponses 11/11, moments à éviter 2/2 et 0/9. Courriel manqué : M01, sans réponse en 90 s; sur les 29 appels répondus, 29/29 et 74/76 (M20 sujet, M14 période commencée un jour trop tard). Temps moyen 9,5 s, 2 appels sur 40 au-dessus de 30 s (87,9 s et 60,4 s, 2 s d'attente chacun) |
| v2 | 2026-11-25 | Analyse : inchangée. Réponse : ajoute indisponibleDebut et indisponibleFin, la période où le participant dit ne pas être libre (exemples différents des données de test : « mardi je suis en déplacement », « absent lundi matin »); le moment prévu désigné par « ce moment-là » n'en est pas une | 2026-11-28, `gemini-3.1-flash-lite`, sans cache : détection 28/30 (93,3 %), champs 71/80 (88,8 %), réponses 11/11 (100 %), moments à éviter trouvés 2/2, inventés 0/9. Les 2 courriels manqués sont 2 délais de 90 s dépassés; sur les 39 appels qui ont répondu : détection 28/28, champs 71/72 (même seule erreur qu'en v1 : M20). Temps moyen 5,0 s; 2 appels au-dessus de 30 s sans pause |

## 6. Résultats de tests

| Date | Test | Résultat |
|---|---|---|
| 2026-10-08 | Validation des données fictives (`npm run verifier-donnees`) | 5 utilisateurs, 40 événements, 30 courriels (20 demandes, 10 sans rapport) : données valides |
| 2026-10-08 | Recherche de créneaux sur les 20 demandes, à partir des résultats attendus (`npm run tester-creneaux`) | 20 créneaux trouvés sur 20, aucun conflit |
| 2026-10-09 | Même test avec les préférences par utilisateur et la résolution des créneaux en double (choix de la prioritaire simulé) | 4 groupes de créneaux en double détectés; 19 réunions placées sur 20; aucun conflit avec les calendriers, aucun conflit entre réunions, toutes les préférences respectées |
| 2026-10-09 | Même test avec la plage de recherche et la demande de confirmation de date | 19 réunions placées sur 20; 1 date à confirmer (M12, suggestion : mercredi 28 octobre, 14 h 30); aucun conflit; toutes les préférences respectées |
| 2026-10-16 | Scénario complet avec l'IA simulée (`npm run simuler`) : 30 courriels, 5 groupes en double, 20 confirmations, 10 réponses, 2 interventions de l'utilisateur | 20 réunions envoyées (20 invitations, 5 mises à jour), 2 planifiées; aucun chevauchement dans les calendriers; calendriers et invitations cohérents |
| 2026-10-16 | Mesure avec l'IA simulée (`npm run evaluer-ia`) | 100 % partout, comme attendu : la mesure fonctionne |
| 2026-10-16 | Client Gemini contre un faux serveur | Reprise après une erreur 429; adresses inconnues retirées, durée en texte et date illisible ignorées par la validation |
| 2026-10-16 | Routes de l'API testées une à une | Réponses correctes, y compris les erreurs (statut invalide, créneau occupé, mode invalide, JSON mal formé, route inconnue) |
| 2026-10-16 | Parcours complet du tableau de bord dans un navigateur automatisé (Chromium) : connexion démo, créneaux en double, confirmations, réponses de démo, détail, calendrier, boîte, paramètres, téléphone, déconnexion | Tout fonctionne; aucune erreur dans la console; rechargement et bouton Précédent corrects; aucun débordement sur un écran de 390 px |
| 2026-10-16 | Lecture en arrière-plan contre un faux serveur Gemini | Progression affichée (0 → 24 → 30 sur 30); reprise après une erreur 429; corrections de la validation visibles dans la carte |
| 2026-10-17 | Cache et quota contre un faux serveur Gemini (quota épuisé au 4e appel) | 1re évaluation arrêtée net au quota avec l'heure de reprise; 2e évaluation : 3 réponses reprises du cache, puis 3 nouvelles, puis arrêt; les parties de réflexion sont ignorées |
| 2026-10-19 | **Évaluation de Gemini** (`gemini-3.1-flash-lite`, prompts v1, `npm run evaluer-ia`) sur 30 courriels et 10 réponses | Détection : 30/30 (100 %, cible 90 %). Champs : 79/80 (98,8 %, cible 85 %) : sujet 95 %, participants 100 %, durée 100 %, dates 100 %. Réponses : 10/10 (100 %, cible 90 %). Temps : moyenne 5,1 s, maximum 43,1 s (cible 30 s : 2 appels au-dessus). Aucune correction de la validation nécessaire. Détails : `Projet/resultats/evaluation-gemini-2026-10-19T12-51-24.json` |
| 2026-10-19 | `startup.ps1` sur une copie neuve du projet (PowerShell 7) : premier lancement, relancement pendant que le serveur tourne, port occupé par un autre programme, `.env` déposé à la racine | Installation, construction et démarrage complets; relancement : ouverture du navigateur sans second serveur; port occupé : message clair; `.env` copié dans `Projet` |
| 2026-11-25 | Validation des données (`npm run verifier-donnees`) avec R11 et les périodes indisponibles | 11 réponses : données valides |
| 2026-11-25 | Vérification des types (`npm run typecheck`) | Aucune erreur (serveur et interface) |
| 2026-11-25 | Mesure avec l'IA simulée (`npm run evaluer-ia`, prompts v2) | 100 % partout, y compris les moments à éviter (11/11) : la mesure fonctionne |
| 2026-11-25 | Client Gemini contre un faux serveur : erreur 429 avec un délai de 2 s, puis réponse | 2 essais, 2 500 ms d'attente comptés à part, 350 ms de réponse; périodes regroupées correctement |
| 2026-11-25 | Scénario complet (`npm run simuler`) avec R11 et la nouvelle vérification des moments à éviter | 20 invitations, 6 mises à jour; aucun chevauchement; calendriers et invitations cohérents; aucune réunion sur un moment à éviter. R11 : « Point budget T4 » replacée jeudi (hors du mercredi); M04 : mercredi après-midi |
| 2026-11-25 | Recherche de créneaux (`npm run tester-creneaux`) | Inchangée : 19 placées, 1 date à confirmer, 0 conflit, préférences respectées |
| 2026-11-25 | Interface (navigateur automatisé, IA simulée) : démo, créneaux en double, confirmation, réponses R03, R04, R11, toutes les pages, rechargement | Section « Moments à éviter » affichée; état conservé au rechargement; aucune erreur de l'application dans la console |
| 2026-11-28 | **Évaluation de Gemini** (`gemini-3.1-flash-lite`, prompts v2, `CACHE_IA=non npm run evaluer-ia`, sans modèle de secours) sur 30 courriels et 11 réponses | Détection : 28/30 (93,3 %, cible 90 %). Champs : 71/80 (88,8 %, cible 85 %). Réponses : 11/11 (100 %, cible 90 %). Moments à éviter : trouvés 2/2, inventés 0/9. Temps : moyenne 5,0 s, maximum 60,2 s; 5 appels sur 39 ont attendu 2 s (limite par minute); 2 au-dessus de 30 s, sans pause. M04 et M07 : aucune réponse en 90 s. Fichier `resultats/evaluation-gemini-2026-11-28T16-48-18.json` |
| 2026-11-28 | Modèle de secours contre un faux serveur (principal toujours 503) | Avec secours : 3 essais sur le principal, puis réponse du secours en 6 s; sans secours (évaluation) : 5 essais puis échec, comme avant |
| 2026-11-28 | Boîte réelle de bout en bout avec un compte de test Ethereal (vrais serveurs IMAP et SMTP, aucune livraison) et Gemini | Demande lue et analysée; créneau qui évite une occupation de `equipe.json`; invitation envoyée avec `.ics` (REQUEST); refus rattaché par `In-Reply-To`, citation retirée, replanification automatique et mise à jour (v2); acceptation par réponse de calendrier (`.ics` REPLY) reconnue; état rechargé après redémarrage; invitations envoyées par l'assistant non relues comme des demandes |
| 2026-11-28 | Boîte réelle dans l'interface (navigateur automatisé, compte Ethereal) | « Ma boîte courriel » sur l'écran d'accueil; badge « Boîte réelle »; demande affichée, confirmée, invitation envoyée; réponse d'un participant détectée par la vérification automatique et affichée sans clic; moment proposé et moment à éviter extraits; date suggérée choisie, mise à jour envoyée; aucune erreur dans la console |
| 2026-11-28 | Régression après ces changements : `typecheck`, `verifier-donnees`, `evaluer-ia` (IA simulée), `simuler`, `tester-creneaux`, syntaxe de `startup.ps1` | Inchangés : 100 % avec l'IA simulée; 20 invitations, 6 mises à jour, aucun chevauchement; 19 placées, 1 date à confirmer, 0 conflit; aucune erreur de syntaxe |
| 2026-11-28 | Corrections après la revue indépendante du connecteur boîte réelle, 13 tests ciblés | Double lecture concurrente refusée (1 seul appel à l'IA); état enregistré après chaque courriel; réponse légitime contenant « a écrit : » gardée, citations Gmail FR/EN retirées; retour chariot seul échappé dans le `.ics`; PARTSTAT lu sur la ligne ATTENDEE; domaine de l'UID ancré; réponse de calendrier sans SEQUENCE rattachée à la dernière invitation : 13/13. Test Ethereal de bout en bout refait : identique |
| 2026-11-28 | Accès à l'API (serveur de test) | GET local : 200; POST avec une origine externe : 403; POST depuis l'application : 200; IPv4 et IPv6 locaux acceptés. Le refus des autres ordinateurs du réseau est vérifié par lecture du code seulement |
| 2026-11-28 | Compte, connexion Microsoft et automatisations (15 tests; faux serveur Microsoft; remplacé par `npm run tester-automatisation`, ci-dessous) | Code d'appareil affiché, attente puis connexion réussie, adresse tirée du jeton, compte Outlook construit avec les bons serveurs, jeton renouvelé et nouveau jeton de renouvellement enregistré; Gmail sans mot de passe refusé; résumé du compte sans secret. Démo : par défaut rien n'est envoyé; « créneaux en double » seul : plus aucun conflit, rien envoyé; tout automatique : 20 réunions confirmées et 20 invitations, suivi automatique, historique annoté : 15/15 |
| 2026-11-28 | API en boîte réelle (compte Ethereal configuré par l'API, comme depuis l'écran) : 19 vérifications (remplacé par `npm run tester-boite-reelle`, ci-dessous) | Sans compte : connexion refusée; mauvais mot de passe : refusé et rien enregistré; compte testé et enregistré, mot de passe jamais renvoyé, modification sans retaper le mot de passe; membres ajoutés; demande détectée; confirmer sans accord : 428 avec les 2 destinataires et aucun envoi; avec accord : 1 invitation; options enregistrées; option inconnue refusée; déplacer sans accord : 428; propriétaire non retirable; compte retiré : 19/19 |
| 2026-11-28 | Interface (navigateur automatisé) : écran d'accueil sans compte, onglets Gmail et Outlook, compte « Autre » configuré, connexion, membre ajouté, demande lue, confirmation | Fenêtre d'accord affichée avec la destinataire; « Oui, envoyer » envoie l'invitation (1 envoi, état enregistré). Connexion Microsoft non testée avec un vrai compte (identifiant d'application requis) |
| 2026-11-28 | Deuxième revue indépendante (compte, accord, automatisations), puis corrections | Envoi en panne : la réunion revenait faussement « en attente de réponses »; l'invitation part maintenant avant tout changement. Activer l'envoi automatique et passer en suivi automatique demandent l'accord; la fenêtre le précise. Focus initial sur « Annuler ». Accord lié à la réunion, sa version et ses destinataires, joint à une seule requête. En-tête Host vérifié. Plus d'automatisation après déconnexion. Jeton Microsoft renouvelé enregistré seulement pour le compte enregistré. Bogue trouvé en testant l'interface : la clé d'accord était écrasée par celle de l'action; corrigé et revérifié dans le navigateur |
| 2026-11-28 | `npm run tester-automatisation` (sans réseau) | 18/18 : connexion Microsoft (faux serveur), options d'automatisation en démo, envoi en panne sans faux état et confirmation réussie ensuite |
| 2026-11-28 | `npm run tester-boite-reelle` (boîte Ethereal, Gemini) | 23/23 : compte, lecture, accord requis et lié à la réunion (accord quelconque refusé), suivi automatique et envoi automatique soumis à l'accord, options, équipe, origine externe refusée, compte retiré |
| 2026-11-30 | Prompt v3 sur 10 cas (les 2 courriels réels de l'auteur, même texte et même date, et 8 variantes : remerciement, facture, compte rendu, essai de l'outil, conversation, rencontres vagues et précises) | 10/10; « jeudi le 3 décembre à 14h30 » : 2026-12-03, 14 h 30 à 15 h |
| 2026-11-30 | Vraie boîte Gmail : 5 courriels de test déposés (IMAP APPEND, expéditeur « Testeur Assistant ») puis lus par l'application | 5/5 : 3 non-réunions; « jeudi le 3 décembre à 10 h, 45 minutes » : 10 h à 10 h 45; « vendredi après-midi » : vendredi 13 h; expéditeur hors équipe invité; rien envoyé |
| 2026-11-30 | Évaluation complète v3 (`CACHE_IA=non npm run evaluer-ia`) | Aucune régression : 29/30, 74/80, 11/11 (voir section 5) |
| 2026-11-30 | Réponse forgée (identifiant d'invitation deviné, faux UID de calendrier) sur une boîte de test | Non rattachée à la réunion; vraies réponses (courriel et bouton du calendrier) toujours reconnues |
| 2026-12-02 | `npm run tester-automatisation` après l'ajout de la connexion Microsoft par le navigateur (faux serveur Microsoft) | 27/27 (après la revue du vérificateur) : lien avec PKCE S256, retour localhost, portée IMAP et SMTP et adresse proposée d'avance; « state » étranger ignoré; connexion réussie et adresse lue; retour rejoué refusé; deux retours simultanés : un seul accepté; adresse différente du compte connecté chez Microsoft refusée; refus de l'utilisateur affiché; code d'appareil toujours fonctionnel. Écran : adresse `@outlook.com` détectée comme Outlook.com. Non testé avec un vrai compte Microsoft |
| 2026-11-25 | Période illisible ou déjà passée dans une réponse (fin manquante, date passée, période valide) | Les deux premières sont ignorées avec un avertissement noté dans l'historique; la troisième est gardée |

À ajouter : pour chaque essai avec Gemini, la version du prompt et les métriques (détection, extraction, créneaux, temps).

## 7. Séances de travail

### 2026-10-08

- Plan de projet rédigé (Travail 1).
- Squelette Node.js/TypeScript créé dans `Projet/`.
- Données fictives créées : 5 utilisateurs, 40 événements de calendrier, 30 courriels, chacun avec son résultat attendu.
- Script de validation des données écrit et exécuté sans erreur.
- Dépôt Git public créé et envoyé sur GitHub (branche `main` seulement).
- Recherche de créneaux écrite (`src/creneaux.ts`) et testée sur les 20 demandes.
- À faire ensuite : premier prompt Gemini (détection et extraction), puis les 10 réponses fictives de participants.

### 2026-10-09

- Préférences par utilisateur ajoutées aux données fictives et à la recherche de créneaux (heure du dîner, hors bureau).
- Détection des créneaux en double et replacement autour de la réunion prioritaire (`detecterGroupesEnConflit`, `planifierLot` dans `src/creneaux.ts`).
- Plage de recherche par utilisateur et demande de confirmation de date quand aucune place n'est disponible.
- Test refait sur les 20 demandes.
- À faire ensuite : premier prompt Gemini (détection et extraction), l'écran de confirmation, puis les réponses des participants (semaines 8-9).

### 2026-10-16

- Choix d'architecture comparé et documenté (`Documentations/architecture.md`).
- Backend complet : connecteur fictif, analyseurs IA (Gemini et simulé), prompts v1, validation, assistant (cycle de vie des réunions), serveur Express.
- 10 réponses fictives de participants ajoutées (`donnees/reponses.json`).
- Scripts `simuler` et `evaluer-ia` écrits et exécutés.
- À faire ensuite : obtenir la clé Gemini et lancer `npm run evaluer-ia`; construire le tableau de bord; rédiger le rapport de mi-parcours.
- Tableau de bord React installable : connexion (Google et Microsoft prévus, démo sans compte), À traiter, Réunions et détail, Calendrier, Boîte de réception, Démo, Paramètres.
- Serveur : session, mode démo, lecture en arrière-plan avec progression, actions une à la fois, ouverture automatique du navigateur.
- Clé Gemini ajoutée dans `Projet/.env` (jamais envoyée sur GitHub).
- À faire ensuite : lancer `npm run evaluer-ia` avec Gemini et noter les résultats; rédiger le rapport de mi-parcours.

### 2026-10-19

- Clé Gemini validée avec `npm run tester-gemini`; modèle `gemini-3.1-flash-lite` choisi pour son quota.
- Première évaluation complète de Gemini : toutes les cibles atteintes, sauf le temps maximum (2 appels sur 40 au-dessus de 30 s).
- À faire ensuite : mesurer séparément le temps d'attente dû aux limites d'appels; rédiger le rapport de mi-parcours.
- Figures du rapport de mi-parcours produites (`Documentations/rapport-mi-parcours/figures/`) : 16 captures, 3 diagrammes, 1 graphique.
- Script de démarrage `startup.ps1` / `startup.cmd` écrit et testé.
- README réécrit pour la correction : prérequis, installation, configuration, scénario de test, explication de chaque page, dépannage.
- Rapport de mi-parcours rédigé en LaTeX (`Documentations/rapport-mi-parcours/`), compilé sans erreur (17 pages).

### 2026-11-25

- Mesure séparée du temps de réponse de Gemini et du temps d'attente dû aux limites d'appels (`ia-gemini.ts`, `evaluer-ia.ts`).
- Moments à éviter : prompts v2, validation, replanification qui exclut les périodes indisponibles, affichage dans le détail d'une réunion, réponse de test R11.
- Replanification : reste de la journée proposée avant les dates d'origine; jamais avant le début des dates demandées.
- Protocole de mesure du temps manuel (`Documentations/mesure-gain-de-temps.md`).
- Rapport final commencé (`Documentations/rapport-final/rapport-final.tex`), avec la figure 17.
- Évaluation réelle de Gemini tentée : service surchargé (503), à relancer.
- Revue indépendante : un moment proposé ou à éviter illisible était ignoré sans trace; il est maintenant signalé dans l'historique de la réunion.
- Version 1.0.0 pour la remise finale.
- Rapport final réorganisé selon le gabarit du cours (8 sections : contexte, méthodologie, résultats, efficacité en entreprise, difficultés, apprentissages, vidéo, conclusion).
- Présentation du produit final rédigée selon son gabarit (`Documentations/presentation-produit/presentation-produit.tex`); remise des deux documents et de l'application à la semaine 14.
- À faire ensuite : relancer `npm run evaluer-ia` (avec `CACHE_IA=non` pour mesurer le temps de tous les appels); mesurer le temps manuel; tester `startup.cmd` sur un poste neuf; compléter les passages « À FAIRE » du rapport final; compiler le rapport.

### 2026-11-28

- Gemini de nouveau disponible : évaluation complète v2 sans cache (résultats en section 6). Hypothèse sur les appels lents contredite.
- Modèle de secours `gemini-3.5-flash-lite` (même clé) quand le modèle principal est surchargé ou sans quota.
- Boîte réelle par IMAP et SMTP : connecteur, invitations `.ics`, réponses par courriel ou par calendrier, état sur le disque, vérification automatique, écran d'accueil, `npm run tester-courriel`. Bibliothèques ajoutées : `imapflow`, `nodemailer`, `mailparser`.
- Correction : la règle `.gitignore` des évaluations simulées visait `resultats/` à la racine au lieu de `Projet/resultats/`.
- Le tableau de bord ne recharge les écrans que si l'état a changé (rafraîchissement toutes les 15 s en mode boîte réelle).
- Revue indépendante (agent vérificateur) du connecteur et des rapports. Corrigé : double lecture concurrente de la boîte (2 appels à l'IA par courriel), état enregistré seulement en fin de lecture, API accessible depuis le réseau local et depuis d'autres sites, courriels ignorés retéléchargés à chaque vérification, citation retirée trop largement, détails du `.ics` (retour chariot, PARTSTAT, SEQUENCE, domaine), état illisible, formulation de la cible de temps dans les rapports.
- Écran d'accueil : configuration et modification du compte courriel (Gmail, Outlook.com, Microsoft 365, autre); connexion Microsoft par OAuth; accord obligatoire avant tout envoi réel; options d'automatisation par opération; équipe modifiable dans Paramètres.
- À faire ensuite : test avec le compte Gmail créé pour l'occasion; si possible, test Outlook avec une application inscrite dans Entra; mesure du temps manuel; test de `startup.cmd` sur un autre poste; compilation des rapports.

### 2026-11-30

- Revue de sécurité du commit : jeton aléatoire exigé pour rattacher une réponse à son invitation; TLS obligatoire.
- Test de l'auteur sur sa vraie boîte Gmail : un message d'essai pris pour une demande de réunion, et une heure précise ignorée. Prompt d'analyse v3, validation corrigée; testé sur 10 cas, sur 5 courriels déposés dans la vraie boîte, puis évaluation complète sans régression (29/30, 74/80, 11/11).
- Rapports, README et graphique mis à jour avec les résultats v3.

### 2026-12-02

- Connexion plus simple : fournisseur détecté d'après l'adresse; bouton « Se connecter avec Microsoft » qui ouvre la page de Microsoft et revient seul à l'application (PKCE), code d'appareil en solution de rechange; guide Gmail en trois étapes avec un bouton vers la bonne page.
- Constat : aucune connexion « adresse et mot de passe » n'est possible chez Google et Microsoft. Limites décrites dans le rapport final (section « Limites : connexion aux comptes courriel »).
- Abonnement Azure impossible à activer : aucun identifiant d'application Microsoft n'est fourni avec la version remise. Le bouton « Se connecter avec Microsoft » explique ce qui manque au lieu d'être grisé. Limites détaillées dans le rapport final, avec le cas d'un compte Microsoft 365 d'établissement (TÉLUQ) : identifiant, accord des administrateurs, envoi SMTP authentifié.
- Audit final indépendant, depuis un clone propre : `npm ci`, construction, `verifier-donnees`, `tester-creneaux`, `tester-automatisation` (27/27), `simuler`, puis `startup.cmd` de bout en bout et démo sans clé Gemini (30 courriels traités). Aucun défaut bloquant.
- Corrections après l'audit : un `.env` déposé à la racine après un premier lancement remplace maintenant `Projet\.env` (ancien gardé sous `.env.ancien`), au lieu d'être ignoré; fins de ligne CRLF imposées pour `startup.cmd` et `startup.ps1` (`.gitattributes`); dépannage du README complété (pare-feu Windows).
- Rapports terminés : date de remise (4 décembre 2026), gain de temps déclaré non mesuré (estimation du plan non vérifiée), aucune vidéo, conclusions corrigées avec les chiffres v3 (9,5 s, 2 appels sur 40 au-dessus de 30 s). PDF compilés avec MiKTeX (rapport final : 28 pages; présentation du produit : 22 pages); le tableau des difficultés peut maintenant continuer sur la page suivante.
