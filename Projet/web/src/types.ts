// Types partagés avec le serveur (importés sans code) et types propres à l'interface.

export type { CourrielEnvoye, EtatReponse, ModeSuivi, Reunion, StatutReunion } from "../../src/modele";
export type { Calendriers, CourrielRecu, Evenement, Preferences, Utilisateur } from "../../src/types";
export type { OptionsAutomatisation } from "../../src/modele";
import type { OptionsAutomatisation } from "../../src/modele";
import type { CourrielRecu, Utilisateur } from "../../src/types";
import type { Reunion } from "../../src/modele";

export type FournisseurCourriel = "gmail" | "outlook" | "microsoft365" | "autre";

// Compte courriel configuré (sans secret).
export interface ResumeCompte {
  fournisseur: FournisseurCourriel;
  adresse: string;
  nom: string;
  source: "ecran" | "env";
  imapHote: string;
  imapPort: number;
  smtpHote: string;
  smtpPort: number;
  motDePasseEnregistre: boolean;
  microsoftConnecte: boolean;
}

export interface EtatConnexionMicrosoft {
  methode: "navigateur" | "code";
  etat: "en_attente" | "reussie" | "echec";
  codeUtilisateur: string;
  adresseVerification: string;
  adresse: string | null;
  erreur: string | null;
}

// Envoi réel qui attend l'accord de l'utilisateur.
export interface DemandeAccord {
  cle: string;
  sujet: string;
  destinataires: { courriel: string; nom: string }[];
  calendrier: boolean;
  suiviAutomatique: boolean; // l'assistant pourra ensuite envoyer seul des mises à jour
  message: string | null; // texte propre à l'action (par exemple l'envoi automatique)
}

export interface Session {
  connecte: boolean;
  mode: "demo" | "courriel" | null;
  utilisateur: Utilisateur | null;
  entreprise: string | null;
  ia: string;
  iaReelle: boolean;
  compte: ResumeCompte | null;
  envoiAutomatique: boolean; // boîte réelle : option « confirmer et envoyer sans attendre » active
}

export interface Progression {
  enCours: boolean;
  total: number;
  traites: number;
  erreurs: { courriel: string; message: string }[];
  dernierResultat: { reunionsDetectees: string[]; courrielsSansRapport: number; reponsesTraitees: number } | null;
}

export interface Etat {
  ia: string;
  proprietaire: string;
  utilisateurs: Utilisateur[];
  reunions: Reunion[];
  progression: Progression;
  options: OptionsAutomatisation;
}

export interface CourrielBoite extends CourrielRecu {
  traite: boolean;
  reunionId: string | null;
}

export interface ReponseDemo {
  id: string;
  demande: string;
  de: string;
  corps: string;
  reunionId: string | null;
  disponible: boolean;
  dejaEnvoyee: boolean;
}
