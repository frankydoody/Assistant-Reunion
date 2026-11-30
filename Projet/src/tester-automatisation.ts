// Tests sans réseau : connexion Microsoft (faux serveur local), options
// d'automatisation (démo, IA simulée) et envoi en échec.
// Commande : npm run tester-automatisation

import { mkdtempSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

let ok = 0;
let ko = 0;
const verifier = (nom: string, cond: boolean, detail = "") => {
  if (cond) ok++;
  else ko++;
  console.log(`${cond ? "OK " : "KO "} ${nom}${detail ? "  " + detail : ""}`);
};

// --- Faux serveur de connexion Microsoft --------------------------------------
let appelsJeton = 0;
const charge = Buffer.from(JSON.stringify({ preferred_username: "Prof.Test@Outlook.com" })).toString("base64url");
const faux = createServer((req, res) => {
  let corps = "";
  req.on("data", (d) => (corps += d));
  req.on("end", () => {
    const p = new URLSearchParams(corps);
    res.setHeader("Content-Type", "application/json");
    if (req.url?.endsWith("/devicecode")) {
      verifier("portée IMAP et SMTP demandée", (p.get("scope") ?? "").includes("IMAP.AccessAsUser.All") && (p.get("scope") ?? "").includes("SMTP.Send"));
      res.end(JSON.stringify({ device_code: "DC", user_code: "ABCD-1234", verification_uri: "https://microsoft.com/devicelogin", expires_in: 900, interval: 1 }));
    } else if (p.get("grant_type")?.endsWith("device_code")) {
      appelsJeton++;
      res.end(JSON.stringify(appelsJeton < 3 ? { error: "authorization_pending" } : { refresh_token: "R1", access_token: "A1", expires_in: 3600, id_token: `x.${charge}.y` }));
    } else if (p.get("grant_type") === "refresh_token") {
      res.end(JSON.stringify({ access_token: "A2", refresh_token: "R2", expires_in: 3600 }));
    } else {
      res.statusCode = 400;
      res.end(JSON.stringify({ error: "invalid_request" }));
    }
  });
});
await new Promise<void>((r) => faux.listen(0, r));
const port = (faux.address() as { port: number }).port;
process.env.MICROSOFT_URL_CONNEXION = `http://localhost:${port}`;
process.env.DONNEES_LOCALES = mkdtempSync(join(tmpdir(), "tester-automatisation-"));

const compte = await import("./compte");
const debut = await compte.demarrerConnexionMicrosoft("11111111-2222-3333-4444-555555555555");
verifier("code affiché à l'utilisateur", debut?.codeUtilisateur === "ABCD-1234" && debut.etat === "en_attente");
for (let i = 0; i < 15 && compte.etatConnexionMicrosoft()?.etat === "en_attente"; i++) await new Promise((r) => setTimeout(r, 500));
const fin = compte.etatConnexionMicrosoft();
verifier("connexion réussie après attente", fin?.etat === "reussie");
verifier("adresse tirée du jeton d'identité", fin?.adresse === "prof.test@outlook.com");
const c = compte.compteDepuisFormulaire({ fournisseur: "outlook", adresse: "", nom: "Prof" }, null);
verifier("compte Outlook construit", c.adresse === "prof.test@outlook.com" && c.imapHote === "outlook.office365.com" && c.smtpPort === 587 && c.microsoft?.refreshToken === "R1");
let nouveauRefresh = "";
verifier("jeton d'accès de la connexion réutilisé", (await compte.jetonAccesMicrosoft(c.microsoft!, (r) => (nouveauRefresh = r))) === "A1");
verifier(
  "jeton renouvelé et nouveau jeton de renouvellement transmis",
  (await compte.jetonAccesMicrosoft({ clientId: "x", refreshToken: "AUTRE" }, (r) => (nouveauRefresh = r))) === "A2" && nouveauRefresh === "R2",
);
let erreur = "";
try {
  compte.compteDepuisFormulaire({ fournisseur: "gmail", adresse: "a@gmail.com", motDePasse: "" }, null);
} catch (e) {
  erreur = (e as Error).message;
}
verifier("Gmail sans mot de passe refusé", erreur.includes("mot de passe d'application"));
compte.enregistrerCompte(c);
const resume = JSON.stringify(compte.resumeCompte(compte.lireCompte()));
verifier("compte enregistré et relu; résumé sans secret", resume.includes('"microsoftConnecte":true') && !resume.includes("R1"));
faux.close();

// --- Automatisations en démo ----------------------------------------------------
const { Assistant } = await import("./assistant");
const { ConnecteurFictif } = await import("./connecteur-fictif");
const { chargerBoiteReception, chargerCalendriers } = await import("./donnees");
const { creerAnalyseurSimule } = await import("./ia");
const { modifierOptions, OPTIONS_PAR_DEFAUT } = await import("./options");
type Options = typeof OPTIONS_PAR_DEFAUT;

async function scenario(o: Options, envoiEnPanne = false) {
  const conn = new ConnecteurFictif(chargerCalendriers(), chargerBoiteReception());
  if (envoiEnPanne) conn.envoyer = async () => Promise.reject(new Error("Serveur SMTP injoignable"));
  const a = new Assistant(conn, creerAnalyseurSimule());
  await a.traiterNouveauxCourriels();
  await a.executer(() => a.appliquerAutomatisations(o));
  const statuts: Record<string, number> = {};
  for (const r of a.listerReunions()) statuts[r.statut] = (statuts[r.statut] ?? 0) + 1;
  return { statuts, envois: (await conn.envois()).length, a, conn };
}
const parDefaut = await scenario(OPTIONS_PAR_DEFAUT);
verifier("options par défaut : rien envoyé", parDefaut.envois === 0, JSON.stringify(parDefaut.statuts));
const priorite = await scenario(modifierOptions(OPTIONS_PAR_DEFAUT, { prioriteAuto: true }));
verifier("créneaux en double seulement : plus de conflit, rien envoyé", !priorite.statuts.conflit && priorite.envois === 0, JSON.stringify(priorite.statuts));
const tout = await scenario(modifierOptions(OPTIONS_PAR_DEFAUT, { prioriteAuto: true, dateSuggereeAuto: true, confirmationAuto: true, suiviParDefaut: "automatique" }));
verifier(
  "tout automatique : 20 réunions confirmées, 20 invitations",
  (tout.statuts.en_attente_reponses ?? 0) + (tout.statuts.planifiee ?? 0) === 20 && tout.envois === 20,
  JSON.stringify(tout.statuts),
);
verifier("suivi automatique par défaut appliqué", tout.a.listerReunions().every((r) => r.modeSuivi === "automatique"));
verifier("historique : opérations automatiques notées", tout.a.listerReunions().some((r) => r.historique.some((h) => h.evenement.includes("automatiques"))));
let invalide = "";
try {
  modifierOptions(OPTIONS_PAR_DEFAUT, { intervalleS: 5 });
} catch (e) {
  invalide = (e as Error).message;
}
verifier("option invalide refusée", invalide.includes("intervalleS"));

// --- Envoi en échec : la réunion reste à confirmer --------------------------------
const panne = await scenario(modifierOptions(OPTIONS_PAR_DEFAUT, { prioriteAuto: true, confirmationAuto: true }), true);
verifier("envoi en panne : aucune réunion faussement confirmée", !panne.statuts.en_attente_reponses && (panne.statuts.a_confirmer ?? 0) === 19, JSON.stringify(panne.statuts));
const r0 = panne.a.listerReunions().find((r) => r.statut === "a_confirmer")!;
verifier("envoi en panne : version et calendriers inchangés", r0.version === 0 && !(await panne.conn.lireCalendriers()).evenements.some((e) => e.reunionId === r0.id));
panne.conn.envoyer = ConnecteurFictif.prototype.envoyer.bind(panne.conn);
await panne.a.confirmer(r0.id, "manuel");
verifier("après la panne : la confirmation réussit", panne.a.obtenir(r0.id).statut === "en_attente_reponses" && (await panne.conn.envois()).length === 1);

console.log(`\n${ok} OK, ${ko} KO`);
if (ko > 0) process.exit(1);
