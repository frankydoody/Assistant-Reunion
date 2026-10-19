# Figures du rapport de mi-parcours

Toutes les captures viennent de l'application en mode démo (PME fictive « Atelier Boréal »). Les figures 01 à 13 montrent les vraies analyses de Gemini (`gemini-3.1-flash-lite`, prompts v1), reprises du cache de l'évaluation du 19 octobre 2026. Les figures 14 à 16 ont été prises avec l'IA simulée, parce que l'interprétation des réponses dépend des créneaux réellement envoyés et n'était pas dans le cache : le badge « IA simulée » y est visible et la légende doit le dire.

| Fichier | Légende proposée | Section du rapport |
|---|---|---|
| `20-architecture.png` | Architecture de la solution : le tableau de bord, le serveur, l'assistant, Gemini et la validation, la recherche de créneaux et les connecteurs | 2.1 Représentation visuelle |
| `22-deroulement.png` | Déroulement du traitement d'une demande, du courriel reçu à l'invitation et au suivi des réponses | 2.1 Représentation visuelle |
| `21-cycle-de-vie.png` | Cycle de vie d'une réunion gérée par l'assistant | 2.1 Représentation visuelle |
| `01-connexion.png` | Écran de connexion : services Google et Microsoft prévus, démo sans compte | 2 Prototype |
| `02-a-traiter.png` | Écran « À traiter » après la lecture des 30 courriels par Gemini | 2 Prototype |
| `03-creneaux-en-double.png` | Groupe de créneaux en double : l'utilisateur choisit la réunion prioritaire | 2 Prototype |
| `04-carte-a-confirmer.png` | Proposition à confirmer : créneau, participants extraits par Gemini et choix du mode de suivi | 2 Prototype |
| `05-date-a-verifier.png` | Demande sans place libre : l'assistant suggère une date que l'utilisateur vérifie | 2 Prototype |
| `06-autre-moment.png` | L'utilisateur peut choisir un autre moment avant de confirmer | 2 Prototype |
| `07-reunions.png` | Liste des réunions envoyées et de leurs réponses | 2 Prototype |
| `08-detail-reunion.png` | Détail d'une réunion avec son historique | 2 Prototype |
| `09-calendrier.png` | Calendrier de l'équipe : réunions de l'assistant et propositions à confirmer | 2 Prototype |
| `10-boite-recus.png` | Boîte de réception : ce que l'assistant a fait de chaque courriel | 2 Prototype |
| `11-boite-envoyes.png` | Invitation envoyée par l'assistant au nom de l'utilisateur | 2 Prototype |
| `12-parametres.png` | Configuration de l'assistant pour chaque utilisateur | 2 Prototype |
| `13-telephone.png` | Affichage sur un écran de téléphone | 2 Prototype (facultatif) |
| `23-resultats-gemini.png` | Résultats de Gemini (`gemini-3.1-flash-lite`, prompts v1) comparés aux cibles du plan | 2.2 Résultats préliminaires |
| `14-demo-reponses.png` | Mode démo : déclenchement des réponses des participants (IA simulée) | 2.2 ou 3 |
| `15-decision-apres-refus.png` | Décision requise après une demande de déplacement en suivi manuel (IA simulée); la suggestion tombe mardi alors que Mathieu demandait mercredi : limite connue | 3 Difficultés |
| `16-replanification-automatique.png` | Replanification automatique après un refus, visible dans l'historique (IA simulée) | 2.2 ou 3 |

Les sources des diagrammes (format Mermaid) sont dans `sources-diagrammes/` : elles s'affichent aussi directement sur GitHub.
