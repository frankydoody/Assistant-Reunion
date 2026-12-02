// Compte courriel de la boîte réelle : configuré depuis l'écran d'accueil et
// gardé dans donnees-locales/compte.json (jamais envoyé sur GitHub), ou, à
// défaut, lu dans Projet/.env (variables COURRIEL_*).
//
// Gmail et « autre » : IMAP et SMTP avec un mot de passe (Gmail : mot de passe
// d'application). Outlook.com et Microsoft 365 : Microsoft n'accepte plus les
// mots de passe pour IMAP et SMTP; la connexion se fait par OAuth sur la page
// de Microsoft (retour automatique vers l'application, ou code d'appareil en
// solution de rechange), avec un identifiant d'application inscrit dans Microsoft Entra.

import { createHash, randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { configCourriel, DOSSIER_LOCAL } from "./config";
import { ErreurMetier } from "./erreurs";

export type Fournisseur = "gmail" | "outlook" | "microsoft365" | "autre";

export interface Compte {
  fournisseur: Fournisseur;
  adresse: string;
  nom: string;
  motDePasse: string | null; // Gmail et autre
  imapHote: string;
  imapPort: number;
  smtpHote: string;
  smtpPort: number;
  microsoft: { clientId: string; refreshToken: string } | null; // Outlook et Microsoft 365
}

export const SERVEURS: Record<Exclude<Fournisseur, "autre">, Pick<Compte, "imapHote" | "imapPort" | "smtpHote" | "smtpPort">> = {
  gmail: { imapHote: "imap.gmail.com", imapPort: 993, smtpHote: "smtp.gmail.com", smtpPort: 465 },
  outlook: { imapHote: "outlook.office365.com", imapPort: 993, smtpHote: "smtp-mail.outlook.com", smtpPort: 587 },
  microsoft365: { imapHote: "outlook.office365.com", imapPort: 993, smtpHote: "smtp.office365.com", smtpPort: 587 },
};

const FICHIER_COMPTE = join(DOSSIER_LOCAL, "compte.json");
const ADRESSE_VALIDE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Compte configuré : d'abord compte.json, sinon Projet/.env. null : aucun.
export function lireCompte(): (Compte & { source: "ecran" | "env" }) | null {
  if (existsSync(FICHIER_COMPTE)) {
    try {
      return { ...(JSON.parse(readFileSync(FICHIER_COMPTE, "utf8")) as Compte), source: "ecran" };
    } catch (e) {
      throw new ErreurMetier(`Fichier donnees-locales/compte.json illisible : ${(e as Error).message}`, 500);
    }
  }
  const c = configCourriel;
  if (!c.adresse || !c.motDePasse || !c.imapHote || !c.smtpHote) return null;
  return {
    fournisseur: c.adresse.endsWith("@gmail.com") ? "gmail" : "autre",
    adresse: c.adresse,
    nom: process.env.COURRIEL_NOM?.trim() || c.adresse.split("@")[0],
    motDePasse: c.motDePasse,
    imapHote: c.imapHote,
    imapPort: c.imapPort,
    smtpHote: c.smtpHote,
    smtpPort: c.smtpPort,
    microsoft: null,
    source: "env",
  };
}

// Fichier lisible par son propriétaire seulement (mot de passe ou jeton Microsoft).
// Sous Windows, ces modes ont peu d'effet : le dossier de l'utilisateur protège le fichier.
export function enregistrerCompte(compte: Compte): void {
  mkdirSync(DOSSIER_LOCAL, { recursive: true, mode: 0o700 });
  writeFileSync(FICHIER_COMPTE, JSON.stringify(compte, null, 2) + "\n", { encoding: "utf8", mode: 0o600 });
  chmodSync(FICHIER_COMPTE, 0o600); // le mode ne s'applique qu'à la création
}

// Retire le compte enregistré depuis l'écran (le .env, s'il en définit un, reste).
export function supprimerCompte(): void {
  rmSync(FICHIER_COMPTE, { force: true });
}

// Résumé sans secret, pour l'interface.
export function resumeCompte(c: (Compte & { source?: string }) | null) {
  if (!c) return null;
  return {
    fournisseur: c.fournisseur,
    adresse: c.adresse,
    nom: c.nom,
    source: c.source ?? "ecran",
    imapHote: c.imapHote,
    imapPort: c.imapPort,
    smtpHote: c.smtpHote,
    smtpPort: c.smtpPort,
    motDePasseEnregistre: Boolean(c.motDePasse),
    microsoftConnecte: Boolean(c.microsoft?.refreshToken),
  };
}

// Construit un compte à partir du formulaire. Un mot de passe laissé vide garde
// celui déjà enregistré pour la même adresse.
export function compteDepuisFormulaire(brut: unknown, existant: Compte | null): Compte {
  if (typeof brut !== "object" || brut === null) throw new ErreurMetier("Formulaire invalide.");
  const f = brut as Record<string, unknown>;
  const fournisseur = f.fournisseur as Fournisseur;
  if (!["gmail", "outlook", "microsoft365", "autre"].includes(fournisseur)) throw new ErreurMetier("Fournisseur inconnu.");
  const texte = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const port = (v: unknown, defaut: number) => {
    const n = v === undefined || v === "" ? defaut : Number(v);
    if (!Number.isInteger(n) || n < 1 || n > 65535) throw new ErreurMetier("Port invalide.");
    return n;
  };

  let adresse = texte(f.adresse).toLowerCase();
  const memeCompte = existant && existant.adresse === adresse && existant.fournisseur === fournisseur ? existant : null;

  if (fournisseur === "outlook" || fournisseur === "microsoft365") {
    const connexion = connexionMicrosoft?.etat === "reussie" ? connexionMicrosoft : null;
    const jeton = connexion?.refreshToken ?? memeCompte?.microsoft?.refreshToken;
    const clientId = connexion?.clientId ?? memeCompte?.microsoft?.clientId;
    if (!jeton || !clientId) throw new ErreurMetier("Se connecter d'abord avec Microsoft (bouton « Se connecter avec Microsoft »).");
    // Le jeton vaut pour le compte choisi chez Microsoft : l'adresse doit être la sienne.
    if (connexion?.adresse) {
      if (adresse && adresse !== connexion.adresse) {
        throw new ErreurMetier(
          `Vous êtes connecté chez Microsoft avec ${connexion.adresse}, mais l'adresse entrée est ${adresse}. Corriger l'adresse ou se reconnecter avec le bon compte.`,
        );
      }
      adresse = connexion.adresse;
    }
    if (!ADRESSE_VALIDE.test(adresse)) throw new ErreurMetier("Adresse courriel invalide.");
    return {
      fournisseur,
      adresse,
      nom: texte(f.nom) || adresse.split("@")[0],
      motDePasse: null,
      ...SERVEURS[fournisseur],
      microsoft: { clientId, refreshToken: jeton },
    };
  }

  if (!ADRESSE_VALIDE.test(adresse)) throw new ErreurMetier("Adresse courriel invalide.");
  const motDePasse = texte(f.motDePasse).replace(/\s+/g, "") || memeCompte?.motDePasse || "";
  if (!motDePasse) throw new ErreurMetier(fournisseur === "gmail" ? "Entrer le mot de passe d'application (16 lettres)." : "Entrer le mot de passe.");
  const serveurs =
    fournisseur === "gmail"
      ? SERVEURS.gmail
      : {
          imapHote: texte(f.imapHote),
          imapPort: port(f.imapPort, 993),
          smtpHote: texte(f.smtpHote),
          smtpPort: port(f.smtpPort, 465),
        };
  if (!serveurs.imapHote || !serveurs.smtpHote) throw new ErreurMetier("Indiquer les serveurs IMAP et SMTP.");
  return { fournisseur, adresse, nom: texte(f.nom) || adresse.split("@")[0], motDePasse, ...serveurs, microsoft: null };
}

// ---------------------------------------------------------------------------
// Microsoft : connexion OAuth par le navigateur (code d'autorisation avec PKCE,
// RFC 7636) ou par code d'appareil (RFC 8628)

const URL_CONNEXION = (process.env.MICROSOFT_URL_CONNEXION?.trim() || "https://login.microsoftonline.com").replace(/\/$/, "");
// « common » : comptes personnels (Outlook.com) et comptes d'organisation (Microsoft 365).
const LOCATAIRE = process.env.MICROSOFT_LOCATAIRE?.trim() || "common";
const PORTEE = "offline_access openid email profile https://outlook.office.com/IMAP.AccessAsUser.All https://outlook.office.com/SMTP.Send";

// Identifiant de l'application « Assistant réunions » inscrite une fois dans
// Microsoft Entra (client public, sans secret, pour les deux méthodes) : ce
// n'est pas un secret, il est donc fourni avec le projet pour que l'utilisateur
// n'ait qu'à se connecter. MICROSOFT_CLIENT_ID (.env) le remplace au besoin.
const CLIENT_ID_MICROSOFT_PROJET = "";

export function clientIdMicrosoftParDefaut(): string | null {
  return process.env.MICROSOFT_CLIENT_ID?.trim() || CLIENT_ID_MICROSOFT_PROJET || null;
}

// Deux méthodes : « navigateur » (code d'autorisation avec PKCE, RFC 7636 :
// la page de Microsoft revient à l'application par http://localhost) et
// « code » (code d'appareil, solution de rechange si l'onglet est bloqué).
interface ConnexionMicrosoft {
  methode: "navigateur" | "code";
  etat: "en_attente" | "reussie" | "echec";
  clientId: string;
  codeUtilisateur: string;
  adresseVerification: string;
  expireLe: number;
  refreshToken?: string;
  adresse?: string;
  erreur?: string;
  // méthode « navigateur »
  jetonEtat?: string;
  verificateur?: string;
  redirection?: string;
}
let connexionMicrosoft: ConnexionMicrosoft | null = null;

async function appelerMicrosoft(chemin: string, params: Record<string, string>): Promise<Record<string, unknown>> {
  let reponse: Response;
  try {
    reponse = await fetch(`${URL_CONNEXION}/${LOCATAIRE}/oauth2/v2.0/${chemin}`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(params),
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new ErreurMetier("Impossible de joindre le service de connexion de Microsoft : vérifier la connexion Internet.", 502);
  }
  return (await reponse.json().catch(() => ({}))) as Record<string, unknown>;
}

function messageMicrosoft(r: Record<string, unknown>): string {
  const description = String(r.error_description ?? r.error ?? "erreur inconnue").split(/\r?\n/)[0];
  if (/AADSTS7000218|AADSTS70002/.test(description)) {
    return `${description} Dans Microsoft Entra, activer « Autoriser les flux clients publics » pour l'application.`;
  }
  if (/AADSTS50011/.test(description)) {
    return `${description} Dans Microsoft Entra, ajouter la plateforme « Applications mobiles et de bureau » avec l'URI de redirection http://localhost/api/compte/microsoft/retour.`;
  }
  if (/AADSTS700016|unauthorized_client/.test(description)) {
    return `${description} Vérifier l'identifiant d'application et que l'application accepte les comptes personnels et professionnels.`;
  }
  return description;
}

function adresseDuJeton(idToken: unknown): string | undefined {
  if (typeof idToken !== "string") return undefined;
  try {
    const charge = JSON.parse(Buffer.from(idToken.split(".")[1], "base64url").toString("utf8")) as Record<string, unknown>;
    const adresse = String(charge.email ?? charge.preferred_username ?? "").toLowerCase();
    return adresse.includes("@") ? adresse : undefined;
  } catch {
    return undefined;
  }
}

export async function demarrerConnexionMicrosoft(clientId: string) {
  verifierClientId(clientId);
  const r = await appelerMicrosoft("devicecode", { client_id: clientId, scope: PORTEE });
  if (!r.device_code) throw new ErreurMetier(`Microsoft a refusé la demande : ${messageMicrosoft(r)}`, 502);
  const connexion: ConnexionMicrosoft = {
    methode: "code",
    etat: "en_attente",
    clientId,
    codeUtilisateur: String(r.user_code),
    adresseVerification: String(r.verification_uri ?? "https://microsoft.com/devicelogin"),
    expireLe: Date.now() + Number(r.expires_in ?? 900) * 1000,
  };
  connexionMicrosoft = connexion;
  void attendreConnexion(connexion, String(r.device_code), Number(r.interval ?? 5));
  return etatConnexionMicrosoft();
}

async function attendreConnexion(connexion: ConnexionMicrosoft, codeAppareil: string, intervalle: number): Promise<void> {
  let attente = intervalle;
  while (connexionMicrosoft === connexion && connexion.etat === "en_attente") {
    await new Promise((r) => setTimeout(r, attente * 1000));
    if (connexionMicrosoft !== connexion) return; // nouvelle tentative lancée
    if (Date.now() > connexion.expireLe) {
      Object.assign(connexion, { etat: "echec", erreur: "Le code a expiré : recommencer la connexion." });
      return;
    }
    try {
      const r = await appelerMicrosoft("token", {
        grant_type: "urn:ietf:params:oauth:grant-type:device_code",
        client_id: connexion.clientId,
        device_code: codeAppareil,
      });
      if (r.refresh_token) {
        Object.assign(connexion, { etat: "reussie", refreshToken: String(r.refresh_token), adresse: adresseDuJeton(r.id_token) });
        if (r.access_token) memoriserJeton(String(r.refresh_token), String(r.access_token), Number(r.expires_in ?? 3600));
        return;
      }
      if (r.error === "authorization_pending") continue;
      if (r.error === "slow_down") {
        attente += 5;
        continue;
      }
      Object.assign(connexion, { etat: "echec", erreur: messageMicrosoft(r) });
    } catch (e) {
      Object.assign(connexion, { etat: "echec", erreur: (e as Error).message });
    }
  }
}

function verifierClientId(clientId: string): void {
  if (!/^[0-9a-f-]{36}$/i.test(clientId)) throw new ErreurMetier("Identifiant d'application invalide (format attendu : 00000000-0000-0000-0000-000000000000).");
}

// Méthode « navigateur » : retourne l'adresse de la page de connexion de
// Microsoft. Après la connexion, Microsoft redirige vers `redirection`
// (route /api/compte/microsoft/retour), qui appelle terminerConnexionMicrosoft.
export function demarrerConnexionNavigateur(clientId: string, redirection: string, adresse?: string) {
  verifierClientId(clientId);
  const verificateur = randomBytes(32).toString("base64url");
  const jetonEtat = randomBytes(16).toString("hex");
  const parametres = new URLSearchParams({
    client_id: clientId,
    response_type: "code",
    redirect_uri: redirection,
    response_mode: "query",
    scope: PORTEE,
    state: jetonEtat,
    code_challenge: createHash("sha256").update(verificateur).digest("base64url"),
    code_challenge_method: "S256",
    prompt: "select_account",
  });
  // Adresse déjà entrée : proposée d'avance sur la page de Microsoft.
  if (adresse && ADRESSE_VALIDE.test(adresse)) parametres.set("login_hint", adresse.trim().toLowerCase());
  connexionMicrosoft = {
    methode: "navigateur",
    etat: "en_attente",
    clientId,
    codeUtilisateur: "",
    adresseVerification: `${URL_CONNEXION}/${LOCATAIRE}/oauth2/v2.0/authorize?${parametres}`,
    expireLe: Date.now() + 15 * 60_000,
    jetonEtat,
    verificateur,
    redirection,
  };
  return etatConnexionMicrosoft();
}

// Retour de la page de Microsoft. Le jeton « state » doit correspondre à la
// connexion en cours (sinon la réponse est ignorée : elle ne vient pas d'ici).
export async function terminerConnexionMicrosoft(q: Record<string, unknown>): Promise<{ reussie: boolean; message: string }> {
  const connexion = connexionMicrosoft;
  if (!connexion || connexion.methode !== "navigateur" || connexion.etat !== "en_attente" || !connexion.jetonEtat || q.state !== connexion.jetonEtat) {
    return { reussie: false, message: "Cette connexion n'est plus attendue. Recommencer depuis l'assistant." };
  }
  // Jeton « state » à usage unique, consommé avant l'échange : un second retour
  // identique (onglet rechargé) est ignoré. Une connexion annulée ou remplacée
  // pendant l'échange n'est plus modifiée.
  connexion.jetonEtat = undefined;
  const active = () => connexionMicrosoft === connexion;
  const echouer = (erreur: string) => {
    if (active()) Object.assign(connexion, { etat: "echec", erreur });
    return { reussie: false, message: erreur };
  };
  if (Date.now() > connexion.expireLe) return echouer("La connexion a expiré : recommencer.");
  if (typeof q.error === "string") return echouer(messageMicrosoft({ error: q.error, error_description: q.error_description }));
  if (typeof q.code !== "string" || !q.code) return echouer("Réponse de Microsoft incomplète : recommencer.");
  try {
    const r = await appelerMicrosoft("token", {
      grant_type: "authorization_code",
      client_id: connexion.clientId,
      code: q.code,
      redirect_uri: connexion.redirection!,
      code_verifier: connexion.verificateur!,
      scope: PORTEE,
    });
    if (!r.refresh_token) return echouer(messageMicrosoft(r));
    if (!active()) return { reussie: false, message: "Connexion annulée ou recommencée entre-temps : recommencer depuis l'assistant." };
    Object.assign(connexion, { etat: "reussie", refreshToken: String(r.refresh_token), adresse: adresseDuJeton(r.id_token) });
    if (r.access_token) memoriserJeton(String(r.refresh_token), String(r.access_token), Number(r.expires_in ?? 3600));
    return { reussie: true, message: `Connecté à Microsoft${connexion.adresse ? ` : ${connexion.adresse}` : ""}.` };
  } catch (e) {
    return echouer((e as Error).message);
  }
}

export function etatConnexionMicrosoft() {
  if (!connexionMicrosoft) return null;
  if (connexionMicrosoft.etat === "en_attente" && Date.now() > connexionMicrosoft.expireLe) {
    Object.assign(connexionMicrosoft, { etat: "echec", erreur: "La connexion a expiré : recommencer." });
  }
  const { methode, etat, codeUtilisateur, adresseVerification, adresse, erreur } = connexionMicrosoft;
  return { methode, etat, codeUtilisateur, adresseVerification, adresse: adresse ?? null, erreur: erreur ?? null };
}

export function annulerConnexionMicrosoft(): void {
  connexionMicrosoft = null;
}

// Jetons d'accès (valides environ une heure), gardés en mémoire.
const jetons = new Map<string, { jeton: string; expireLe: number }>();
function memoriserJeton(refreshToken: string, jeton: string, secondes: number): void {
  jetons.set(refreshToken, { jeton, expireLe: Date.now() + (secondes - 120) * 1000 });
}

// Jeton d'accès valide pour IMAP et SMTP. surNouveauRefresh : Microsoft peut
// remplacer le jeton de renouvellement, qu'il faut alors enregistrer.
export async function jetonAccesMicrosoft(
  ms: { clientId: string; refreshToken: string },
  surNouveauRefresh: (refreshToken: string) => void,
): Promise<string> {
  const connu = jetons.get(ms.refreshToken);
  if (connu && connu.expireLe > Date.now()) return connu.jeton;
  const r = await appelerMicrosoft("token", {
    grant_type: "refresh_token",
    client_id: ms.clientId,
    refresh_token: ms.refreshToken,
    scope: PORTEE,
  });
  if (!r.access_token) {
    throw new ErreurMetier(`Connexion Microsoft expirée ou révoquée (${messageMicrosoft(r)}) : modifier le compte et se reconnecter.`, 502);
  }
  const refresh = String(r.refresh_token ?? ms.refreshToken);
  if (refresh !== ms.refreshToken) surNouveauRefresh(refresh);
  memoriserJeton(refresh, String(r.access_token), Number(r.expires_in ?? 3600));
  return String(r.access_token);
}
