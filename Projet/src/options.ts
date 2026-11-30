// Options d'automatisation : chaque opération que l'assistant peut faire seul.
// Par défaut, rien n'est automatique sauf la lecture de la boîte (qui
// n'envoie rien) : aucune invitation ne part sans l'accord de l'utilisateur.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ErreurMetier } from "./erreurs";
import type { OptionsAutomatisation } from "./modele";

export type { OptionsAutomatisation };

export const OPTIONS_PAR_DEFAUT: OptionsAutomatisation = {
  lectureAuto: true,
  intervalleS: 60,
  prioriteAuto: false,
  dateSuggereeAuto: false,
  confirmationAuto: false,
  suiviParDefaut: "manuel",
  joindreCalendrier: true,
};

const BOOLEENS = ["lectureAuto", "prioriteAuto", "dateSuggereeAuto", "confirmationAuto", "joindreCalendrier"] as const;

// Applique des modifications après les avoir validées.
export function modifierOptions(actuelles: OptionsAutomatisation, modifs: unknown): OptionsAutomatisation {
  if (typeof modifs !== "object" || modifs === null) throw new ErreurMetier("Options invalides.");
  const nouvelles = { ...actuelles };
  for (const [cle, valeur] of Object.entries(modifs)) {
    if ((BOOLEENS as readonly string[]).includes(cle)) {
      if (typeof valeur !== "boolean") throw new ErreurMetier(`${cle} doit être vrai ou faux.`);
      (nouvelles as Record<string, unknown>)[cle] = valeur;
    } else if (cle === "intervalleS") {
      if (typeof valeur !== "number" || !Number.isInteger(valeur) || valeur < 15 || valeur > 3600) {
        throw new ErreurMetier("intervalleS doit être un nombre entier de 15 à 3600 secondes.");
      }
      nouvelles.intervalleS = valeur;
    } else if (cle === "suiviParDefaut") {
      if (valeur !== "manuel" && valeur !== "automatique") throw new ErreurMetier("suiviParDefaut doit valoir « manuel » ou « automatique ».");
      nouvelles.suiviParDefaut = valeur;
    } else {
      throw new ErreurMetier(`Option inconnue : ${cle}`);
    }
  }
  return nouvelles;
}

// Boîte réelle : options gardées dans donnees-locales/options.json.
export function lireOptions(dossier: string): OptionsAutomatisation {
  const fichier = join(dossier, "options.json");
  if (!existsSync(fichier)) return { ...OPTIONS_PAR_DEFAUT };
  try {
    return modifierOptions(OPTIONS_PAR_DEFAUT, JSON.parse(readFileSync(fichier, "utf8")));
  } catch {
    return { ...OPTIONS_PAR_DEFAUT };
  }
}

export function enregistrerOptions(dossier: string, options: OptionsAutomatisation): void {
  writeFileSync(join(dossier, "options.json"), JSON.stringify(options, null, 2) + "\n", "utf8");
}
