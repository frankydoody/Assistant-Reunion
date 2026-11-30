// Analyseur Gemini : appelle l'API REST generateContent avec une sortie JSON
// imposée par un schéma. Température 0 pour des résultats reproductibles.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { config, RACINE_PROJET } from "./config";
import { ErreurIA, ErreurQuota } from "./erreurs";
import type { AnalyseurIA, ContexteAnalyse, ContexteReponse } from "./ia";
import { promptAnalyse, promptReponse, SCHEMA_ANALYSE, SCHEMA_REPONSE } from "./prompts";
import type { CourrielRecu } from "./types";

const ESSAIS_MAX = 5;
const ATTENTE_MAX_MS = 60_000;
const DELAI_EXPIRATION_MS = 90_000; // les modèles Gemini 3 réfléchissent avant de répondre
const DOSSIER_CACHE = join(RACINE_PROJET, "cache-ia");
const CODES_A_REESSAYER = new Set([429, 500, 503]);

const attendre = (ms: number) => new Promise((resoudre) => setTimeout(resoudre, ms));

// Le modèle ne répond pas (surcharge 500 ou 503 après toutes les reprises,
// délai dépassé) : le modèle de secours peut prendre le relais.
class ErreurIndisponible extends ErreurIA {}

// Gemini retourne chaque période en deux champs à plat (fenetreDebut et
// fenetreFin, indisponibleDebut et indisponibleFin); on les regroupe pour la validation.
function regrouperFenetre(brut: unknown): unknown {
  if (typeof brut !== "object" || brut === null) return brut;
  const resultat: Record<string, unknown> = { ...(brut as Record<string, unknown>) };
  for (const nom of ["fenetre", "indisponible"]) {
    const debut = resultat[`${nom}Debut`];
    const fin = resultat[`${nom}Fin`];
    const present = `${nom}Debut` in resultat || `${nom}Fin` in resultat;
    delete resultat[`${nom}Debut`];
    delete resultat[`${nom}Fin`];
    if (present || nom === "fenetre") resultat[nom] = debut || fin ? { debut, fin } : null;
  }
  return resultat;
}

// Mesures du dernier appel, pour l'évaluation : le temps passé à attendre à
// cause des limites d'appels (erreurs 429 et reprises) est compté à part du
// temps de réponse de Gemini.
export interface MesureAppel {
  depuisCache: boolean;
  essais: number; // requêtes HTTP envoyées (1 si aucune reprise)
  attenteMs: number; // temps passé à attendre entre deux essais
  modele: string; // modèle qui a répondu
}

export class AnalyseurGemini implements AnalyseurIA {
  dernierAppel: MesureAppel;
  // Nombre d'appels où le modèle de secours a répondu à la place du principal.
  appelsSecours = 0;

  // modeleSecours : même clé, autre modèle, utilisé seulement si le principal
  // reste indisponible. L'évaluation le désactive pour ne mesurer qu'un modèle.
  constructor(
    private readonly cle: string,
    private readonly modele: string,
    private readonly urlApi: string,
    private readonly modeleSecours: string | null = null,
  ) {
    this.dernierAppel = { depuisCache: false, essais: 0, attenteMs: 0, modele };
  }

  get nom(): string {
    const secours = this.appelsSecours > 0 ? `; secours ${this.modeleSecours} : ${this.appelsSecours} appel(s)` : "";
    return `gemini (${this.modele}${secours})`;
  }

  async analyserCourriel(courriel: CourrielRecu, contexte: ContexteAnalyse): Promise<unknown> {
    const { systeme, message } = promptAnalyse(courriel, contexte);
    return regrouperFenetre(await this.appeler(systeme, message, SCHEMA_ANALYSE));
  }

  async interpreterReponse(courriel: CourrielRecu, contexte: ContexteReponse): Promise<unknown> {
    const { systeme, message } = promptReponse(courriel, contexte);
    return regrouperFenetre(await this.appeler(systeme, message, SCHEMA_REPONSE));
  }

  // Les réponses déjà obtenues sont gardées dans cache-ia/ : relancer la démo
  // ou l'évaluation ne refait pas les mêmes appels (le niveau gratuit permet
  // peu de requêtes par jour). Une réponse ne dépend que du modèle, du prompt
  // et du schéma, donc tout changement de prompt donne une nouvelle clé.
  private async appeler(systeme: string, message: string, schema: object): Promise<unknown> {
    const corps = JSON.stringify({
      systemInstruction: { parts: [{ text: systeme }] },
      contents: [{ role: "user", parts: [{ text: message }] }],
      generationConfig: { temperature: 0, responseMimeType: "application/json", responseSchema: schema },
    });
    try {
      return await this.appelerModele(this.modele, corps);
    } catch (e) {
      const secours = this.modeleSecours;
      if (!secours || secours === this.modele || !(e instanceof ErreurIndisponible || e instanceof ErreurQuota)) throw e;
      console.warn(`Gemini ${this.modele} indisponible (${e.message}) : modèle de secours ${secours}.`);
      const attenteAvant = this.dernierAppel.attenteMs;
      const essaisAvant = this.dernierAppel.essais;
      const reponse = await this.appelerModele(secours, corps);
      this.dernierAppel.attenteMs += attenteAvant;
      this.dernierAppel.essais += essaisAvant;
      this.appelsSecours++;
      return reponse;
    }
  }

  // La clé du cache contient le modèle : une réponse du modèle de secours ne
  // remplace jamais celle du modèle principal.
  private async appelerModele(modele: string, corps: string): Promise<unknown> {
    const cle = createHash("sha256").update(`${modele}\n${corps}`).digest("hex").slice(0, 32);
    const fichier = join(DOSSIER_CACHE, `${cle}.json`);
    if (config.cacheIA && existsSync(fichier)) {
      this.dernierAppel = { depuisCache: true, essais: 0, attenteMs: 0, modele };
      return JSON.parse(readFileSync(fichier, "utf8")).reponse;
    }
    this.dernierAppel = { depuisCache: false, essais: 0, attenteMs: 0, modele };
    const reponse = await this.appelerApi(modele, corps);
    if (config.cacheIA) {
      mkdirSync(DOSSIER_CACHE, { recursive: true });
      writeFileSync(fichier, JSON.stringify({ modele, date: new Date().toISOString(), reponse }, null, 2));
    }
    return reponse;
  }

  private async appelerApi(modele: string, corps: string): Promise<unknown> {
    for (let essai = 1; ; essai++) {
      this.dernierAppel.essais = essai;
      let reponse: Response;
      try {
        reponse = await fetch(`${this.urlApi}/models/${modele}:generateContent`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": this.cle },
          body: corps,
          signal: AbortSignal.timeout(DELAI_EXPIRATION_MS),
        });
      } catch (e) {
        const expire = e instanceof Error && e.name === "TimeoutError";
        if (expire) throw new ErreurIndisponible(`Gemini n'a pas répondu en ${DELAI_EXPIRATION_MS / 1000} secondes.`);
        throw new ErreurIA("Impossible de joindre l'API Gemini : vérifier la connexion Internet ou un pare-feu.");
      }

      if (!reponse.ok) {
        const detail = await reponse.text();
        let message = detail.slice(0, 300);
        try {
          message = JSON.parse(detail)?.error?.message ?? message;
        } catch {
          // réponse non JSON
        }
        // L'API indique le délai à respecter (« retryDelay »: "37s").
        const secondes = Number(detail.match(/"retryDelay":\s*"(\d+(?:\.\d+)?)s"/)?.[1]);
        if (reponse.status === 429 && Number.isFinite(secondes) && secondes * 1000 > ATTENTE_MAX_MS) {
          // Quota quotidien épuisé : attendre ne sert à rien.
          const limite = message.match(/limit:\s*(\d+)/)?.[1];
          const heures = Math.floor(secondes / 3600);
          const minutes = Math.ceil((secondes % 3600) / 60);
          throw new ErreurQuota(
            `Quota gratuit de Gemini épuisé${limite ? ` (${limite} requêtes par jour pour ${modele})` : ""}. ` +
              `Réessayer dans environ ${heures ? `${heures} h ` : ""}${minutes} min, ou choisir un autre modèle (GEMINI_MODELE dans .env).`,
          );
        }
        // Surcharge du modèle principal avec un secours disponible : 3 essais
        // suffisent (environ 6 s), le secours prend ensuite le relais.
        const surcharge = reponse.status === 500 || reponse.status === 503;
        const essaisMax = surcharge && modele === this.modele && this.modeleSecours ? 3 : ESSAIS_MAX;
        if (CODES_A_REESSAYER.has(reponse.status) && essai < essaisMax) {
          // Limite par minute : on attend le délai demandé, puis on réessaie.
          const delai = Number.isFinite(secondes) ? secondes * 1000 + 500 : 2000 * 2 ** (essai - 1);
          const pause = Math.min(delai, ATTENTE_MAX_MS);
          await attendre(pause);
          this.dernierAppel.attenteMs += pause;
          continue;
        }
        const texteErreur = `Gemini a refusé la requête (code ${reponse.status}) : ${message}`;
        if (reponse.status === 500 || reponse.status === 503) throw new ErreurIndisponible(texteErreur);
        throw new ErreurIA(texteErreur);
      }

      const json = (await reponse.json()) as {
        candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
      };
      // Les modèles qui « réfléchissent » peuvent renvoyer des parties de réflexion : on les ignore.
      const texte =
        json.candidates?.[0]?.content?.parts
          ?.filter((p) => !p.thought)
          .map((p) => p.text ?? "")
          .join("") ?? "";
      if (!texte) {
        throw new ErreurIA(`Réponse vide de Gemini (raison : ${json.candidates?.[0]?.finishReason ?? "inconnue"}).`);
      }
      try {
        return JSON.parse(texte);
      } catch {
        throw new ErreurIA(`Gemini n'a pas retourné du JSON valide : ${texte.slice(0, 200)}`);
      }
    }
  }
}
