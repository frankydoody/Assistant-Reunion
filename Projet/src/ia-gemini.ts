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

// Gemini retourne la fenêtre en deux champs à plat; on la regroupe pour la validation.
function regrouperFenetre(brut: unknown): unknown {
  if (typeof brut !== "object" || brut === null) return brut;
  const { fenetreDebut, fenetreFin, ...reste } = brut as Record<string, unknown>;
  const fenetre = fenetreDebut || fenetreFin ? { debut: fenetreDebut, fin: fenetreFin } : null;
  return { ...reste, fenetre };
}

export class AnalyseurGemini implements AnalyseurIA {
  readonly nom: string;
  dernierAppelDepuisCache = false;

  constructor(
    private readonly cle: string,
    private readonly modele: string,
    private readonly urlApi: string,
  ) {
    this.nom = `gemini (${modele})`;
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
    const cle = createHash("sha256").update(`${this.modele}\n${corps}`).digest("hex").slice(0, 32);
    const fichier = join(DOSSIER_CACHE, `${cle}.json`);
    if (config.cacheIA && existsSync(fichier)) {
      this.dernierAppelDepuisCache = true;
      return JSON.parse(readFileSync(fichier, "utf8")).reponse;
    }
    this.dernierAppelDepuisCache = false;
    const reponse = await this.appelerApi(corps);
    if (config.cacheIA) {
      mkdirSync(DOSSIER_CACHE, { recursive: true });
      writeFileSync(fichier, JSON.stringify({ modele: this.modele, date: new Date().toISOString(), reponse }, null, 2));
    }
    return reponse;
  }

  private async appelerApi(corps: string): Promise<unknown> {
    for (let essai = 1; ; essai++) {
      let reponse: Response;
      try {
        reponse = await fetch(`${this.urlApi}/models/${this.modele}:generateContent`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": this.cle },
          body: corps,
          signal: AbortSignal.timeout(DELAI_EXPIRATION_MS),
        });
      } catch (e) {
        const expire = e instanceof Error && e.name === "TimeoutError";
        throw new ErreurIA(
          expire
            ? `Gemini n'a pas répondu en ${DELAI_EXPIRATION_MS / 1000} secondes.`
            : "Impossible de joindre l'API Gemini : vérifier la connexion Internet ou un pare-feu.",
        );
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
            `Quota gratuit de Gemini épuisé${limite ? ` (${limite} requêtes par jour pour ${this.modele})` : ""}. ` +
              `Réessayer dans environ ${heures ? `${heures} h ` : ""}${minutes} min, ou choisir un autre modèle (GEMINI_MODELE dans .env).`,
          );
        }
        if (CODES_A_REESSAYER.has(reponse.status) && essai < ESSAIS_MAX) {
          // Limite par minute : on attend le délai demandé, puis on réessaie.
          const delai = Number.isFinite(secondes) ? secondes * 1000 + 500 : 2000 * 2 ** (essai - 1);
          await attendre(Math.min(delai, ATTENTE_MAX_MS));
          continue;
        }
        throw new ErreurIA(`Gemini a refusé la requête (code ${reponse.status}) : ${message}`);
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
