// Test de bout en bout de la boîte réelle et de l'accord d'envoi, avec un
// compte jetable Ethereal (service de test de Nodemailer : vrais serveurs IMAP
// et SMTP, aucun courriel livré à l'extérieur). Démarre un serveur de test sur
// un autre port, avec un dossier de données temporaire; Gemini lit la demande.
// Commande : npm run tester-boite-reelle   (Internet et clé Gemini nécessaires)

import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import nodemailer from "nodemailer";
import { RACINE_PROJET } from "./config";

let ok = 0;
let ko = 0;
const verifier = (nom: string, cond: boolean, detail = "") => {
  if (cond) ok++;
  else ko++;
  console.log(`${cond ? "OK " : "KO "} ${nom}${detail ? "  " + detail : ""}`);
};
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

const compte = await nodemailer.createTestAccount();
const dossier = mkdtempSync(join(tmpdir(), "tester-boite-reelle-"));
const PORT = 3193;
const serveur = spawn(process.execPath, ["--import", "tsx", "src/serveur.ts"], {
  cwd: RACINE_PROJET,
  env: { ...process.env, PORT: String(PORT), DONNEES_LOCALES: dossier, OUVRIR_NAVIGATEUR: "non", CACHE_IA: "non", COURRIEL_ADRESSE: "", COURRIEL_MOT_DE_PASSE: "" },
  stdio: ["ignore", "pipe", "pipe"],
});
let journal = "";
serveur.stdout.on("data", (d) => (journal += d));
serveur.stderr.on("data", (d) => (journal += d));
const api = async (methode: string, chemin: string, corps?: unknown) => {
  const r = await fetch(`http://localhost:${PORT}/api${chemin}`, {
    method: methode,
    headers: corps ? { "Content-Type": "application/json" } : undefined,
    body: corps ? JSON.stringify(corps) : undefined,
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { statut: r.status, json: (await r.json().catch(() => ({}))) as any };
};
const formulaire = (motDePasse: string, nom = "Camille Test") => ({
  fournisseur: "autre",
  adresse: compte.user,
  nom,
  motDePasse,
  imapHote: compte.imap.host,
  imapPort: compte.imap.port,
  smtpHote: compte.smtp.host,
  smtpPort: compte.smtp.port,
});

try {
  for (let i = 0; i < 40 && !journal.includes("Assistant de planification"); i++) await pause(500);
  let r = await api("GET", "/session");
  verifier("aucun compte au départ", r.json.compte === null);
  r = await api("POST", "/session/courriel");
  verifier("connexion refusée sans compte", r.statut === 400);
  r = await api("POST", "/compte", formulaire("mauvais"));
  verifier("mauvais mot de passe refusé, rien enregistré", r.statut === 502 && !existsSync(join(dossier, "compte.json")));
  r = await api("POST", "/compte", formulaire(compte.pass));
  verifier("compte testé (sans envoi) et enregistré", r.statut === 200 && r.json.compte?.adresse === compte.user.toLowerCase(), r.json.erreur ?? "");
  verifier("mot de passe jamais renvoyé à l'interface", !JSON.stringify(r.json).includes(compte.pass));
  r = await api("POST", "/compte", formulaire("", "Camille Modifiée"));
  verifier("modification sans retaper le mot de passe", r.statut === 200 && r.json.compte?.nom === "Camille Modifiée", r.json.erreur ?? "");
  r = await api("POST", "/session/courriel");
  verifier("connexion à la boîte", r.statut === 200, r.json.erreur ?? "");
  r = await api("POST", "/equipe", { courriel: "mathieu.test@example.com", nom: "Mathieu Test", role: "Technicien" });
  verifier("membre ajouté", r.statut === 200 && r.json.some((u: { courriel: string }) => u.courriel === "mathieu.test@example.com"));
  await api("POST", "/equipe", { courriel: "sarah.test@example.com", nom: "Sarah Test", role: "Finances" });

  const smtp = nodemailer.createTransport({ host: compte.smtp.host, port: compte.smtp.port, secure: compte.smtp.secure, auth: { user: compte.user, pass: compte.pass } });
  await smtp.sendMail({
    from: "Sarah Test <sarah.test@example.com>",
    to: compte.user,
    subject: "Budget",
    text: "Bonjour,\n\nPeux-tu nous trouver 30 minutes avec Mathieu lundi après-midi pour le budget?\n\nSarah",
  });
  await pause(3000);
  await api("POST", "/courriels/traiter");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let etat: any;
  for (let i = 0; i < 60; i++) {
    await pause(1000);
    etat = (await api("GET", "/etat")).json;
    if (!etat.progression.enCours && etat.reunions.length) break;
  }
  const reunion = etat.reunions[0];
  verifier("demande lue et analysée par Gemini", reunion?.statut === "a_confirmer", reunion ? reunion.sujet : JSON.stringify(etat.progression));
  verifier("options par défaut : seule la lecture est automatique", etat.options.confirmationAuto === false && etat.options.lectureAuto === true);

  r = await api("POST", `/reunions/${reunion.id}/confirmer`, { modeSuivi: "manuel" });
  const accord = r.json.accordEnvoi;
  verifier("confirmer sans accord : refusé (428) avec les 2 destinataires", r.statut === 428 && accord?.destinataires?.length === 2);
  r = await api("POST", `/reunions/${reunion.id}/confirmer`, { modeSuivi: "manuel", accordEnvoi: true });
  verifier("accord sans la bonne clé : refusé", r.statut === 428);
  verifier("aucun courriel envoyé sans accord", (await api("GET", "/envois")).json.length === 0);
  r = await api("POST", `/reunions/${reunion.id}/confirmer`, { modeSuivi: "manuel", accordEnvoi: accord.cle });
  verifier("confirmer avec l'accord : invitation envoyée", r.statut === 200 && r.json.statut === "en_attente_reponses", r.json.erreur ?? "");
  verifier("1 invitation envoyée", (await api("GET", "/envois")).json.length === 1);
  r = await api("POST", `/reunions/${reunion.id}/mode`, { modeSuivi: "automatique" });
  verifier("passer en suivi automatique : accord demandé", r.statut === 428 && r.json.accordEnvoi?.suiviAutomatique === true);
  r = await api("POST", `/reunions/${reunion.id}/creneau`, { debut: reunion.creneau.debut.slice(0, 11) + "15:30" });
  verifier("déplacer sans accord : refusé (428)", r.statut === 428);
  r = await api("PUT", "/options", { confirmationAuto: true });
  verifier("activer l'envoi automatique : accord demandé", r.statut === 428 && r.json.accordEnvoi?.cle === "options:confirmationAuto");
  r = await api("PUT", "/options", { joindreCalendrier: false, intervalleS: 30 });
  verifier("options enregistrées sur le disque", r.statut === 200 && JSON.parse(readFileSync(join(dossier, "options.json"), "utf8")).joindreCalendrier === false);
  verifier("option inconnue refusée", (await api("PUT", "/options", { inconnue: true })).statut === 400);
  verifier("le propriétaire ne peut pas être retiré de l'équipe", (await api("DELETE", "/equipe/" + encodeURIComponent(compte.user.toLowerCase()))).statut === 409);
  const autreSite = await fetch(`http://localhost:${PORT}/api/session/demo`, { method: "POST", headers: { Origin: "https://site-externe.example" } });
  verifier("action venue d'un autre site : refusée", autreSite.status === 403);
  await api("POST", "/session/deconnexion");
  r = await api("DELETE", "/compte");
  verifier("compte retiré de l'ordinateur", r.statut === 200 && r.json.compte === null && !existsSync(join(dossier, "compte.json")));
} finally {
  try {
    if (process.platform === "win32") execFileSync("taskkill", ["/PID", String(serveur.pid), "/T", "/F"], { stdio: "ignore" });
    else serveur.kill();
  } catch {
    serveur.kill();
  }
  console.log(`\n${ok} OK, ${ko} KO`);
  if (ko > 0) process.exitCode = 1;
}
