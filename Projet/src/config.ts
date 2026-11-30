// Configuration de l'application, lue dans Projet/.env (voir .env.example).

import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const RACINE_PROJET = join(dirname(fileURLToPath(import.meta.url)), "..");
// Boîte réelle : compte, équipe, options et état (jamais envoyés sur GitHub).
export const DOSSIER_LOCAL = process.env.DONNEES_LOCALES?.trim() || join(RACINE_PROJET, "donnees-locales");

// Charge Projet/.env s'il existe, sans écraser les variables déjà définies.
function chargerFichierEnv(): void {
  const chemin = join(RACINE_PROJET, ".env");
  if (!existsSync(chemin)) return;
  for (const ligne of readFileSync(chemin, "utf8").split(/\r?\n/)) {
    if (ligne.trimStart().startsWith("#")) continue;
    const m = ligne.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    const valeur = m[2].replace(/^(['"])(.*)\1$/, "$2");
    if (process.env[m[1]] === undefined) process.env[m[1]] = valeur;
  }
}
chargerFichierEnv();

const modeIA = process.env.IA_MODE?.trim() ?? "";
if (modeIA !== "" && modeIA !== "gemini" && modeIA !== "simulee") {
  throw new Error(`IA_MODE doit valoir « gemini » ou « simulee » (reçu : « ${modeIA} »).`);
}

export const config = {
  port: Number(process.env.PORT ?? 3100),
  cleGemini: process.env.GEMINI_API_KEY?.trim() || null,
  modeleGemini: process.env.GEMINI_MODELE?.trim() || "gemini-3.1-flash-lite",
  urlApiGemini: process.env.GEMINI_URL_API?.trim() || "https://generativelanguage.googleapis.com/v1beta",
  // Vide : Gemini si une clé est présente, sinon l'IA simulée.
  modeIA: modeIA as "" | "gemini" | "simulee",
  // Pause entre deux appels pendant l'évaluation, pour respecter les limites du niveau gratuit.
  delaiEntreAppelsMs: Number(process.env.GEMINI_DELAI_MS ?? 4000),
  // Garder les réponses de Gemini dans cache-ia/ (« non » pour désactiver).
  cacheIA: process.env.CACHE_IA?.trim().toLowerCase() !== "non",
  // Modèle de secours, avec la même clé, quand le modèle principal reste
  // surchargé (erreur 503 ou délai dépassé) après toutes les reprises. Vide : aucun.
  modeleSecours: (process.env.GEMINI_MODELE_SECOURS ?? "gemini-3.5-flash-lite").trim() || null,
};

// Mode « boîte réelle » : connecteur IMAP (lecture) et SMTP (envoi).
// Serveurs devinés pour Gmail si l'adresse se termine par gmail.com.
const adresse = process.env.COURRIEL_ADRESSE?.trim().toLowerCase() || null;
const gmail = adresse?.endsWith("@gmail.com") ?? false;
export const configCourriel = {
  adresse,
  // Mot de passe d'application (Gmail : validation en 2 étapes, puis « Mots de passe des applications »).
  motDePasse: process.env.COURRIEL_MOT_DE_PASSE?.replace(/\s+/g, "") || null,
  imapHote: process.env.IMAP_HOTE?.trim() || (gmail ? "imap.gmail.com" : null),
  imapPort: Number(process.env.IMAP_PORT ?? 993),
  smtpHote: process.env.SMTP_HOTE?.trim() || (gmail ? "smtp.gmail.com" : null),
  smtpPort: Number(process.env.SMTP_PORT ?? 465),
  // Fuseau horaire des dates (courriels reçus, invitations envoyées).
  fuseau: process.env.FUSEAU_HORAIRE?.trim() || Intl.DateTimeFormat().resolvedOptions().timeZone,
  // Courriels plus anciens que ce nombre de jours ignorés à la première connexion.
  joursHistorique: Number(process.env.COURRIEL_JOURS_HISTORIQUE ?? 2),
};

// Nombre de replanifications automatiques permises par réunion avant de
// redonner la main à l'utilisateur.
export const MAX_REPLANIFICATIONS_AUTO = 2;
