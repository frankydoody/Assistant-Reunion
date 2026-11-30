// Évaluation de l'IA sur les données fictives : npm run evaluer-ia
//
// Mesure, pour l'analyseur configuré (Gemini si une clé est présente) :
// - la détection des demandes de réunion sur les 30 courriels;
// - l'extraction des champs sur les 20 demandes (sujet, participants, durée, dates);
// - l'interprétation des réponses de participants (type, et moments où le
//   participant n'est pas disponible);
// - le temps par appel, en séparant le temps de réponse de Gemini du temps
//   passé à attendre à cause des limites d'appels (erreurs 429 et reprises).
// Les résultats détaillés sont enregistrés dans resultats/.
//
// Avec l'IA simulée, tout doit donner 100 % : cela vérifie seulement que la
// mesure elle-même fonctionne.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { config, RACINE_PROJET } from "./config";
import { trouverCreneau, type Creneau } from "./creneaux";
import { chargerBoiteReception, chargerCalendriers, chargerReponses } from "./donnees";
import { ErreurQuota } from "./erreurs";
import { creerAnalyseur } from "./ia";
import type { AnalyseurGemini } from "./ia-gemini";
import { VERSION_PROMPTS } from "./prompts";
import type { Courriel, Fenetre } from "./types";
import { validerAnalyse, validerInterpretation } from "./validation";

const calendriers = chargerCalendriers();
const boite = chargerBoiteReception();
const reponses = chargerReponses();
// Sans modèle de secours : un appel en échec compte comme une erreur du modèle évalué.
const analyseur = creerAnalyseur({ sansSecours: true });
const estGemini = analyseur.nom.startsWith("gemini");
const contexte = {
  entreprise: calendriers.entreprise,
  utilisateurs: calendriers.utilisateurs,
  proprietaire: boite.proprietaire,
  heuresBureau: calendriers.heuresBureau,
};
const plage = calendriers.utilisateurs.find((u) => u.courriel === boite.proprietaire)!.preferences.plageRechercheJours;
const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));
// Mesure du dernier appel (l'IA simulée ne fait aucune attente).
const mesure = () =>
  estGemini ? (analyseur as AnalyseurGemini).dernierAppel : { depuisCache: false, essais: 1, attenteMs: 0, modele: "simulee" };
let appelsCache = 0;
// Appels réellement envoyés à l'IA : temps total, attente imposée, réponse.
const appels: { id: string; totalMs: number; attenteMs: number; reponseMs: number; essais: number }[] = [];
function noterTemps(id: string, totalMs: number, erreur: string | null): { cache: boolean; attenteMs: number; essais: number } {
  const m = mesure();
  if (m.depuisCache) appelsCache++;
  else if (!erreur) appels.push({ id, totalMs, attenteMs: m.attenteMs, reponseMs: totalMs - m.attenteMs, essais: m.essais });
  return { cache: m.depuisCache, attenteMs: m.attenteMs, essais: m.essais };
}
let quota: string | null = null;

// Mots significatifs d'un sujet, sans accents ni petits mots.
const MOTS_VIDES = new Set(["avec", "pour", "dans", "sans", "entre", "chez", "cette", "notre", "votre", "leur", "plus", "nouveau", "nouvelle"]);
function mots(texte: string): string[] {
  return texte
    .normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((m) => m.length >= 4 && !MOTS_VIDES.has(m));
}

// Le sujet est correct si au moins la moitié des mots significatifs attendus s'y trouvent.
function sujetCorrect(attendu: string, obtenu: string | null): boolean {
  if (!obtenu) return false;
  const attendus = mots(attendu);
  const trouves = new Set(mots(obtenu));
  return attendus.filter((m) => trouves.has(m)).length >= Math.ceil(attendus.length / 2);
}

// Les dates sont correctes si elles mènent au même créneau que les dates
// attendues (même participants, même durée). Une différence sans effet sur
// la planification, comme 9 h au lieu de l'heure de réception, n'est pas
// comptée comme une erreur.
function creneauPour(c: Courriel, fenetre: Fenetre | null): Creneau | null {
  return trouverCreneau(calendriers, {
    id: c.id,
    participants: c.attendu.participants ?? [],
    dureeMinutes: c.attendu.dureeMinutes ?? null,
    fenetre,
    plusTot: c.date,
    plageRechercheJours: plage,
  });
}
function fenetreCorrecte(c: Courriel, obtenue: Fenetre | null): boolean {
  return creneauPour(c, c.attendu.fenetre ?? null)?.debut === creneauPour(c, obtenue)?.debut;
}

// Texte du temps d'un appel : « 5120 ms » ou « 38200 ms, dont 33000 ms d'attente ».
function duree(ms: number, attenteMs: number, cache: boolean): string {
  if (cache) return "cache";
  return attenteMs > 0 ? `${ms} ms, dont ${attenteMs} ms d'attente` : `${ms} ms`;
}

// Moment à éviter correct : aucun des deux, ou les mêmes journées de début et
// de fin. Les heures ne sont pas comparées : c'est suffisant pour les données
// actuelles (journées entières seulement), mais trop indulgent pour une
// demi-journée.
function indisponibleCorrect(attendu: Fenetre | null | undefined, obtenu: Fenetre | null | undefined): boolean {
  if (!attendu || !obtenu) return !attendu && !obtenu;
  return attendu.debut.slice(0, 10) === obtenu.debut.slice(0, 10) && attendu.fin.slice(0, 10) === obtenu.fin.slice(0, 10);
}

const memesParticipants = (a: string[], b: string[]) => a.length === b.length && a.every((p) => b.includes(p));

console.log(`IA évaluée : ${analyseur.nom}   (prompts ${VERSION_PROMPTS})`);
if (!estGemini) console.log("Attention : IA simulée. Les résultats vérifient la mesure, pas la qualité de Gemini.\n");

const detailsCourriels = [];
let detectionsCorrectes = 0;
const champs = { sujet: 0, participants: 0, duree: 0, dates: 0 };
const demandes = boite.courriels.filter((c) => c.attendu.estReunion).length;

for (const c of boite.courriels) {
  const debut = performance.now();
  let analyse = null;
  let erreur: string | null = null;
  let avertissements: string[] = [];
  try {
    ({ analyse, avertissements } = validerAnalyse(await analyseur.analyserCourriel(c, contexte), c, contexte));
  } catch (e) {
    erreur = e instanceof Error ? e.message : String(e);
    if (e instanceof ErreurQuota) quota = erreur;
  }
  const ms = Math.round(performance.now() - debut);
  const { cache, attenteMs, essais } = noterTemps(c.id, ms, erreur);

  const detection = analyse !== null && analyse.estReunion === c.attendu.estReunion;
  if (detection) detectionsCorrectes++;
  const resultat = { sujet: false, participants: false, duree: false, dates: false };
  if (c.attendu.estReunion && analyse?.estReunion) {
    resultat.sujet = sujetCorrect(c.attendu.sujet ?? "", analyse.sujet);
    resultat.participants = memesParticipants(c.attendu.participants ?? [], analyse.participants);
    resultat.duree = (c.attendu.dureeMinutes ?? null) === analyse.dureeMinutes;
    resultat.dates = fenetreCorrecte(c, analyse.fenetre);
    for (const k of Object.keys(champs) as (keyof typeof champs)[]) if (resultat[k]) champs[k]++;
  }
  const marques = c.attendu.estReunion ? Object.entries(resultat).filter(([, ok]) => !ok).map(([k]) => k) : [];
  console.log(
    `${c.id}  ${detection ? "ok " : "ERR"}  ${erreur ? `erreur : ${erreur}` : marques.length ? `champs incorrects : ${marques.join(", ")}` : ""}  (${duree(ms, attenteMs, cache)})`,
  );
  detailsCourriels.push({ id: c.id, attendu: c.attendu, obtenu: analyse, avertissements, erreur, ms, attenteMs, essais, cache, detection, champs: resultat });
  if (quota) break;
  if (estGemini && !cache) await attendre(config.delaiEntreAppelsMs);
}

console.log("");
const detailsReponses = [];
if (quota) console.log(`Évaluation interrompue : ${quota}\nLes réponses déjà obtenues sont gardées : relancer plus tard reprendra où elle s'est arrêtée.\n`);
let reponsesCorrectes = 0;
let indisponiblesCorrects = 0;
// Les cas sans période à éviter sont les plus nombreux : on compte aussi à part
// les périodes attendues bien trouvées et les périodes inventées.
const indisponiblesAttendus = reponses.filter((r) => r.attendu.indisponible).length;
let indisponiblesTrouves = 0;
let indisponiblesInventes = 0;
for (const test of quota ? [] : reponses) {
  const demande = boite.courriels.find((c) => c.id === test.demande)!;
  const creneau = test.creneauPrevu ?? creneauPour(demande, demande.attendu.fenetre ?? null) ?? { debut: test.date, fin: test.date };
  const courriel = { id: test.id, de: test.de, a: [boite.proprietaire], date: test.date, objet: `Re: Invitation : ${demande.attendu.sujet}`, corps: test.corps };
  const debut = performance.now();
  let obtenu = null;
  let erreur: string | null = null;
  try {
    obtenu = validerInterpretation(await analyseur.interpreterReponse(courriel, { sujet: demande.attendu.sujet ?? "", creneau }), courriel);
  } catch (e) {
    erreur = e instanceof Error ? e.message : String(e);
    if (e instanceof ErreurQuota) quota = erreur;
  }
  const ms = Math.round(performance.now() - debut);
  const { cache, attenteMs, essais } = noterTemps(test.id, ms, erreur);
  const correct = obtenu?.type === test.attendu.type;
  if (correct) reponsesCorrectes++;
  const indisponible = obtenu !== null && indisponibleCorrect(test.attendu.indisponible, obtenu.indisponible);
  if (indisponible) indisponiblesCorrects++;
  if (obtenu && test.attendu.indisponible && indisponible) indisponiblesTrouves++;
  if (obtenu && !test.attendu.indisponible && obtenu.indisponible) indisponiblesInventes++;
  console.log(
    `${test.id}  ${correct ? "ok " : "ERR"}  attendu : ${test.attendu.type}, obtenu : ${obtenu?.type ?? erreur}${obtenu && !indisponible ? "  (moment à éviter incorrect)" : ""}  (${duree(ms, attenteMs, cache)})`,
  );
  detailsReponses.push({ id: test.id, attendu: test.attendu, obtenu, erreur, ms, attenteMs, essais, cache, correct, indisponibleCorrect: indisponible });
  if (quota) break;
  if (estGemini && !cache) await attendre(config.delaiEntreAppelsMs);
}

const pct = (n: number, d: number) => `${((100 * n) / d).toFixed(1)} %`;
const totalChamps = champs.sujet + champs.participants + champs.duree + champs.dates;
const moy = (v: number[]) => (v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : 0);
const max = (v: number[]) => (v.length ? Math.max(...v) : 0);
const totaux = appels.map((a) => a.totalMs);
const reponsesMs = appels.map((a) => a.reponseMs);
const avecAttente = appels.filter((a) => a.attenteMs > 0);
const moyenne = moy(totaux);
const resume = {
  detection: pct(detectionsCorrectes, boite.courriels.length),
  champs: pct(totalChamps, demandes * 4),
  champsDetail: Object.fromEntries(Object.entries(champs).map(([k, v]) => [k, pct(v, demandes)])),
  reponses: pct(reponsesCorrectes, reponses.length),
  indisponibles: pct(indisponiblesCorrects, reponses.length),
  indisponiblesTrouves: `${indisponiblesTrouves}/${indisponiblesAttendus}`,
  indisponiblesInventes: `${indisponiblesInventes}/${reponses.length - indisponiblesAttendus}`,
  // Temps total : ce que l'utilisateur attend, y compris les pauses imposées par les limites d'appels.
  tempsMoyenMs: moyenne,
  tempsMaxMs: max(totaux),
  // Temps sans les pauses entre deux essais. Il inclut encore la durée des
  // requêtes refusées (aller-retour d'une erreur 429 ou 503).
  tempsReponseMoyenMs: moy(reponsesMs),
  tempsReponseMaxMs: max(reponsesMs),
  appelsMesures: appels.length,
  appelsAvecAttente: avecAttente.map((a) => ({ id: a.id, totalMs: a.totalMs, attenteMs: a.attenteMs, essais: a.essais })),
  appelsAuDessusDe30s: appels.filter((a) => a.totalMs > 30_000).length,
  appelsAuDessusDe30sSansAttente: appels.filter((a) => a.reponseMs > 30_000).length,
  appelsDepuisCache: appelsCache,
  complete: quota === null,
};

console.log(`
Détection des demandes      : ${detectionsCorrectes}/${boite.courriels.length}  (${resume.detection}, cible 90 %)
Champs extraits correctement : ${totalChamps}/${demandes * 4}  (${resume.champs}, cible 85 %)
   sujet ${resume.champsDetail.sujet}, participants ${resume.champsDetail.participants}, durée ${resume.champsDetail.duree}, dates ${resume.champsDetail.dates}
Réponses interprétées        : ${reponsesCorrectes}/${reponses.length}  (${resume.reponses}, cible 90 %)
Moments à éviter             : ${indisponiblesCorrects}/${reponses.length}  (${resume.indisponibles}); trouvés ${resume.indisponiblesTrouves}, inventés ${resume.indisponiblesInventes}
Temps total par appel        : moyenne ${moyenne} ms, maximum ${resume.tempsMaxMs} ms  (cible : moins de 30 s; ${resume.appelsAuDessusDe30s} au-dessus)
Temps sans les pauses        : moyenne ${resume.tempsReponseMoyenMs} ms, maximum ${resume.tempsReponseMaxMs} ms  (${resume.appelsAuDessusDe30sSansAttente} au-dessus de 30 s)
Attentes (limites d'appels)  : ${avecAttente.length} appel(s) sur ${appels.length} ont attendu${avecAttente.length ? ` (${avecAttente.map((a) => `${a.id} : ${a.attenteMs} ms`).join(", ")})` : ""}; ${appelsCache} appel(s) repris du cache${quota ? "\nATTENTION : évaluation incomplète (quota épuisé); ne pas utiliser ces chiffres dans le rapport." : ""}`);

const horodatage = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const dossier = join(RACINE_PROJET, "resultats");
mkdirSync(dossier, { recursive: true });
const fichier = join(dossier, `evaluation-${estGemini ? "gemini" : "simulee"}-${horodatage}.json`);
writeFileSync(
  fichier,
  JSON.stringify({ date: new Date().toISOString(), ia: analyseur.nom, prompts: VERSION_PROMPTS, resume, courriels: detailsCourriels, reponses: detailsReponses }, null, 2),
);
console.log(`\nRésultats détaillés : resultats/${fichier.split(/[\\/]/).pop()}`);
