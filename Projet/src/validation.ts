// Validation des sorties de l'IA. Rien de ce que retourne le modèle n'est
// utilisé sans passer par ici : les champs invalides sont corrigés ou retirés,
// et chaque correction est notée comme avertissement.

import { DUREE_PAR_DEFAUT_MINUTES } from "./creneaux";
import { ajouterMinutes, estDateValide } from "./dates";
import { ErreurIA } from "./erreurs";
import type { ContexteAnalyse } from "./ia";
import type { AnalyseCourriel, InterpretationReponse } from "./modele";
import type { CourrielRecu, Fenetre, TypeReponse } from "./types";

const DUREE_MIN = 5;
const DUREE_MAX = 8 * 60;
const TYPES_REPONSE: TypeReponse[] = ["acceptation", "refus", "deplacement"];

function estObjet(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function validerFenetre(brut: unknown, plusTot: string, avertissements: string[]): Fenetre | null {
  if (brut === null || brut === undefined) return null;
  if (!estObjet(brut) || !estDateValide(brut.debut) || !estDateValide(brut.fin) || brut.debut >= brut.fin) {
    avertissements.push("Contrainte de date illisible : ignorée.");
    return null;
  }
  if (brut.fin <= plusTot) {
    avertissements.push("Contrainte de date déjà passée : ignorée.");
    return null;
  }
  return { debut: brut.debut, fin: brut.fin };
}

function nettoyerObjet(objet: string): string {
  return objet.replace(/^\s*((re|tr|fwd?)\s*:\s*)+/i, "").trim() || "Réunion";
}

export function validerAnalyse(
  brut: unknown,
  courriel: CourrielRecu,
  ctx: ContexteAnalyse,
): { analyse: AnalyseCourriel; avertissements: string[] } {
  if (!estObjet(brut) || typeof brut.estReunion !== "boolean") {
    throw new ErreurIA("Réponse de l'IA invalide : le champ estReunion est manquant.");
  }
  const avertissements: string[] = [];
  if (!brut.estReunion) {
    return {
      analyse: { estReunion: false, sujet: null, participants: [], dureeMinutes: null, fenetre: null },
      avertissements,
    };
  }

  // Participants : des employés connus, sans doublon; le propriétaire de la
  // boîte et l'expéditeur sont toujours inclus. L'adresse de l'expéditeur vient
  // de l'en-tête du courriel (elle n'est pas inventée par l'IA) : elle est
  // gardée même si cette personne ne fait pas partie de l'équipe.
  const expediteur = courriel.de.trim().toLowerCase();
  const connus = new Set([...ctx.utilisateurs.map((u) => u.courriel), expediteur]);
  const proposes = Array.isArray(brut.participants) ? brut.participants : [];
  const participants: string[] = [];
  for (const p of proposes) {
    const adresse = typeof p === "string" ? p.trim().toLowerCase() : "";
    if (!connus.has(adresse)) {
      avertissements.push(`Participant inconnu retiré : ${String(p)}.`);
    } else if (!participants.includes(adresse)) {
      participants.push(adresse);
    }
  }
  for (const obligatoire of [ctx.proprietaire, expediteur]) {
    if (connus.has(obligatoire) && !participants.includes(obligatoire)) {
      participants.push(obligatoire);
      avertissements.push(`Participant ajouté : ${obligatoire}.`);
    }
  }
  if (!ctx.utilisateurs.some((u) => u.courriel === expediteur)) {
    avertissements.push(`L'expéditeur ne fait pas partie de l'équipe : ${expediteur} (invité quand même).`);
  }
  // Une réunion avec soi-même seulement n'en est pas une.
  if (participants.filter((p) => p !== ctx.proprietaire).length === 0) {
    avertissements.push("Aucun autre participant que le propriétaire de la boîte : pas une demande de réunion.");
    return { analyse: { estReunion: false, sujet: null, participants: [], dureeMinutes: null, fenetre: null }, avertissements };
  }

  const sujetBrut = typeof brut.sujet === "string" ? brut.sujet.trim() : "";
  const sujet = sujetBrut ? sujetBrut.slice(0, 80) : nettoyerObjet(courriel.objet);
  if (!sujetBrut) avertissements.push("Sujet manquant : objet du courriel utilisé.");

  let dureeMinutes: number | null = null;
  if (brut.dureeMinutes !== null && brut.dureeMinutes !== undefined) {
    const d = brut.dureeMinutes;
    if (typeof d === "number" && Number.isInteger(d) && d >= DUREE_MIN && d <= DUREE_MAX) dureeMinutes = d;
    else avertissements.push(`Durée invalide ignorée : ${String(d)}.`);
  }

  // Heure précise donnée sans fin (ou fin égale au début) : la réunion commence
  // à cette heure; la fenêtre couvre la durée demandée (30 minutes par défaut).
  let fenetreBrute = brut.fenetre;
  if (estObjet(fenetreBrute) && estDateValide(fenetreBrute.debut) && (!fenetreBrute.fin || fenetreBrute.fin === fenetreBrute.debut)) {
    fenetreBrute = { debut: fenetreBrute.debut, fin: ajouterMinutes(fenetreBrute.debut, dureeMinutes ?? DUREE_PAR_DEFAUT_MINUTES) };
    avertissements.push("Heure précise demandée : la réunion est proposée à cette heure.");
  }
  const fenetre = validerFenetre(fenetreBrute, courriel.date, avertissements);

  return { analyse: { estReunion: true, sujet, participants, dureeMinutes, fenetre }, avertissements };
}

// Une période illisible ou déjà passée est ignorée, mais signalée dans
// `avertissements` pour que l'utilisateur le voie dans l'historique.
export function validerInterpretation(
  brut: unknown,
  courriel: CourrielRecu,
  avertissements: string[] = [],
): InterpretationReponse {
  if (!estObjet(brut) || !TYPES_REPONSE.includes(brut.type as TypeReponse)) {
    throw new ErreurIA("Réponse de l'IA invalide : type de réponse inconnu.");
  }
  const type = brut.type as TypeReponse;
  const avertFenetre: string[] = [];
  const avertIndisponible: string[] = [];
  const fenetre = type === "deplacement" ? validerFenetre(brut.fenetre, courriel.date, avertFenetre) : null;
  const indisponible = type === "acceptation" ? null : validerFenetre(brut.indisponible, courriel.date, avertIndisponible);
  if (avertFenetre.length) avertissements.push("Moment proposé illisible ou déjà passé : ignoré.");
  if (avertIndisponible.length) avertissements.push("Moment à éviter illisible ou déjà passé : ignoré.");
  return { type, fenetre, indisponible };
}
