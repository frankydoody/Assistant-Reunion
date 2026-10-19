// Diagnostic de la connexion à Gemini : npm run tester-gemini
// Vérifie la clé et le modèle de Projet/.env avec un seul petit appel, puis
// explique le problème en clair s'il y en a un.

import { config } from "./config";

const cle = config.cleGemini;
console.log(`Modèle configuré : ${config.modeleGemini}`);
if (!cle) {
  console.log("Aucune clé : GEMINI_API_KEY est vide dans Projet/.env (ou le fichier .env n'existe pas).");
  process.exit(1);
}
console.log(`Clé : ${cle.slice(0, 4)}…${cle.slice(-4)} (${cle.length} caractères)`);
if (!cle.startsWith("AIza")) {
  console.log("Attention : une clé d'API Gemini créée dans Google AI Studio commence habituellement par « AIza ».");
}

async function appeler(chemin: string, corps?: unknown) {
  const r = await fetch(`${config.urlApiGemini}${chemin}`, {
    method: corps ? "POST" : "GET",
    headers: { "Content-Type": "application/json", "x-goog-api-key": cle! },
    body: corps ? JSON.stringify(corps) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
  const texte = await r.text();
  let message = texte.slice(0, 300);
  try {
    message = JSON.parse(texte)?.error?.message ?? message;
  } catch {
    // réponse non JSON
  }
  return { statut: r.status, texte, message };
}

function expliquer(statut: number, message: string): string {
  if (statut === 400 && /API key/i.test(message)) return "La clé est refusée : elle est invalide ou mal copiée. Recréez-la dans Google AI Studio et collez-la sans espace.";
  if (statut === 401 || statut === 403) return "La clé n'a pas accès à l'API Gemini (clé invalide, projet sans l'API activée, ou région non permise).";
  if (statut === 404) return "Le modèle n'existe pas ou n'est pas offert à cette clé : changez GEMINI_MODELE dans .env (voir la liste ci-dessous).";
  if (statut === 429) return "Limite du niveau gratuit atteinte : attendez une minute et réessayez.";
  return "Erreur inattendue de l'API.";
}

try {
  const modeles = await appeler("/models?pageSize=200");
  if (modeles.statut !== 200) {
    console.log(`\nÉchec (${modeles.statut}) : ${modeles.message}`);
    console.log(expliquer(modeles.statut, modeles.message));
    process.exit(1);
  }
  const flash = (JSON.parse(modeles.texte).models ?? [])
    .filter((m: { name: string; supportedGenerationMethods?: string[] }) => m.supportedGenerationMethods?.includes("generateContent"))
    .map((m: { name: string }) => m.name.replace("models/", ""))
    .filter((n: string) => n.includes("flash"));
  console.log(`\nClé acceptée. Modèles Flash offerts : ${flash.join(", ") || "aucun"}`);

  const debut = performance.now();
  const essai = await appeler(`/models/${config.modeleGemini}:generateContent`, {
    contents: [{ role: "user", parts: [{ text: "Réponds seulement : OK" }] }],
  });
  if (essai.statut !== 200) {
    console.log(`\nÉchec de l'appel au modèle ${config.modeleGemini} (${essai.statut}) : ${essai.message}`);
    console.log(expliquer(essai.statut, essai.message));
    process.exit(1);
  }
  console.log(`Appel au modèle ${config.modeleGemini} réussi en ${Math.round(performance.now() - debut)} ms. Gemini est prêt.`);
} catch (e) {
  console.log(`\nImpossible de joindre l'API Gemini : ${e instanceof Error ? e.message : String(e)}`);
  console.log("Vérifiez la connexion Internet (ou un pare-feu).");
  process.exit(1);
}
