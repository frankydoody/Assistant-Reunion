# Mesure du gain de temps : planification manuelle et assistant

Le plan de projet estime à environ 5 minutes la planification manuelle d'une réunion. Le rapport de mi-parcours s'engage à mesurer cette valeur. Ce document décrit la mesure et reçoit les résultats.

**État : à faire.** Les cases « à mesurer » doivent être remplies par une vraie mesure au chronomètre. Aucune valeur ne doit être inventée ou estimée ici.

## 1. Échantillon

5 demandes de difficulté variée, prises dans `Projet/donnees/boite-reception.json` :

| Courriel | Pourquoi |
|---|---|
| M01 | Demande complète (participants, durée, dates) |
| M03 | Toute l'équipe : 5 calendriers à comparer |
| M06 | Durée absente |
| M12 | Aucune place dans les dates demandées |
| M19 | Aucune date précisée, toute l'équipe |

## 2. Mesure manuelle (sans l'assistant)

Pour chaque courriel, démarrer le chronomètre en ouvrant le courriel, puis :

1. Lire le courriel et noter le sujet, les participants, la durée et les dates.
2. Ouvrir `Projet/donnees/calendriers.json` (ou la page Calendrier de l'application, **avant** toute proposition : remettre la démo à zéro) et chercher à la main un créneau libre pour tous les participants, pendant les heures de bureau, en respectant leurs préférences (dîner, hors bureau).
3. Rédiger l'invitation (objet, date, participants) dans un éditeur de texte, comme si on l'envoyait.

Arrêter le chronomètre quand l'invitation est rédigée. Noter aussi si le créneau trouvé est en conflit avec un calendrier (erreur manuelle).

## 3. Mesure avec l'assistant

Remettre la démo à zéro (avec le cache Gemini, pour que la lecture soit identique). Pour chaque courriel, démarrer le chronomètre en ouvrant la carte dans **À traiter**, vérifier la proposition (participants, durée, créneau), puis cliquer **Confirmer et envoyer l'invitation**. Arrêter le chronomètre au message de confirmation.

Le temps de lecture par Gemini est mesuré séparément par `npm run evaluer-ia` (temps de réponse moyen par courriel) et s'ajoute au temps de l'utilisateur.

## 4. Résultats

Date de la mesure : à remplir

| Courriel | Manuel (min:s) | Erreur manuelle? | Assistant, vérification et confirmation (min:s) |
|---|---|---|---|
| M01 | à mesurer | à mesurer | à mesurer |
| M03 | à mesurer | à mesurer | à mesurer |
| M06 | à mesurer | à mesurer | à mesurer |
| M12 | à mesurer | à mesurer | à mesurer |
| M19 | à mesurer | à mesurer | à mesurer |
| **Moyenne** | | | |

Temps de lecture par Gemini (moyenne, `npm run evaluer-ia`) : voir le journal de bord, section 6.

**Gain par réunion** = moyenne manuelle − (moyenne assistant + temps de lecture Gemini).

## 5. Limites de la mesure

- Une seule personne mesure, et c'est l'auteur de l'application et des données : elle connaît déjà les calendriers, ce qui avantage la mesure manuelle à partir du 2e courriel. Commencer par la mesure manuelle et ne pas relire les calendriers entre deux courriels.
- 5 courriels seulement : l'ordre de grandeur compte plus que la valeur exacte.
- La mesure manuelle n'inclut pas le suivi des réponses (refus, replanification), où l'assistant fait gagner encore plus de temps.
