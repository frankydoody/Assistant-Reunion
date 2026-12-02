// Appels à l'API du serveur.

import type {
  Calendriers,
  CourrielBoite,
  CourrielEnvoye,
  DemandeAccord,
  Etat,
  EtatConnexionMicrosoft,
  ModeSuivi,
  OptionsAutomatisation,
  Preferences,
  ReponseDemo,
  ResumeCompte,
  Reunion,
  Session,
  Utilisateur,
} from "./types";

export class ErreurApi extends Error {
  // accord : présent quand l'action enverrait un vrai courriel (code 428).
  constructor(message: string, readonly statut: number, readonly accord: DemandeAccord | null = null) {
    super(message);
  }
}

// Boîte réelle : accord donné pour l'envoi de la prochaine action. La clé
// désigne la réunion, sa version et ses destinataires; elle n'est jointe qu'à
// une seule requête (puis oubliée), et le serveur la compare.
let accordEnvoi: string | null = null;
export async function avecAccordEnvoi<T>(cle: string, action: () => Promise<T>): Promise<T> {
  accordEnvoi = cle;
  try {
    return await action();
  } finally {
    accordEnvoi = null;
  }
}

async function requete<T>(methode: string, chemin: string, corps?: unknown): Promise<T> {
  let reponse: Response;
  const accord = methode === "POST" || methode === "PUT" ? accordEnvoi : null;
  if (accord) accordEnvoi = null; // une seule requête porte l'accord
  try {
    reponse = await fetch(`/api${chemin}`, {
      method: methode,
      headers: corps === undefined && !accord ? undefined : { "Content-Type": "application/json" },
      body: corps === undefined && !accord ? undefined : JSON.stringify(accord ? { ...(corps as object), accordEnvoi: accord } : corps),
    });
  } catch {
    throw new ErreurApi("Le serveur ne répond pas. Vérifiez qu'il est démarré (npm run demarrer).", 0);
  }
  const donnees = await reponse.json().catch(() => ({}));
  if (!reponse.ok) throw new ErreurApi(donnees.erreur ?? `Erreur ${reponse.status}`, reponse.status, donnees.accordEnvoi ?? null);
  return donnees as T;
}

const id = (x: string) => encodeURIComponent(x);

export const api = {
  session: () => requete<Session>("GET", "/session"),
  demarrerDemo: () => requete("POST", "/session/demo"),
  connecterBoite: () => requete("POST", "/session/courriel"),

  compte: () =>
    requete<{ compte: ResumeCompte | null; clientIdMicrosoft: string | null; microsoft: EtatConnexionMicrosoft | null }>("GET", "/compte"),
  enregistrerCompte: (formulaire: Record<string, unknown>) => requete<{ compte: ResumeCompte }>("POST", "/compte", formulaire),
  supprimerCompte: () => requete<{ compte: ResumeCompte | null }>("DELETE", "/compte"),
  connexionMicrosoft: (clientId: string, methode: "navigateur" | "code", adresse: string) =>
    requete<EtatConnexionMicrosoft>("POST", "/compte/microsoft", { clientId, methode, adresse }),
  etatMicrosoft: () => requete<EtatConnexionMicrosoft | null>("GET", "/compte/microsoft"),
  annulerMicrosoft: () => requete("DELETE", "/compte/microsoft"),

  options: (modifs: Partial<OptionsAutomatisation>) => requete<OptionsAutomatisation>("PUT", "/options", modifs),
  ajouterMembre: (m: { courriel: string; nom: string; role: string }) => requete<Utilisateur[]>("POST", "/equipe", m),
  retirerMembre: (courriel: string) => requete<Utilisateur[]>("DELETE", `/equipe/${id(courriel)}`),
  deconnecter: () => requete("POST", "/session/deconnexion"),

  etat: () => requete<Etat>("GET", "/etat"),
  lireCourriels: () => requete("POST", "/courriels/traiter"),
  courriels: () => requete<CourrielBoite[]>("GET", "/courriels"),
  envois: () => requete<CourrielEnvoye[]>("GET", "/envois"),
  calendriers: () => requete<Calendriers>("GET", "/calendriers"),

  prioritaire: (r: string) => requete<Reunion>("POST", `/reunions/${id(r)}/prioritaire`),
  confirmer: (r: string, modeSuivi: ModeSuivi, debut?: string) =>
    requete<Reunion>("POST", `/reunions/${id(r)}/confirmer`, { modeSuivi, debut }),
  ignorer: (r: string) => requete<Reunion>("POST", `/reunions/${id(r)}/ignorer`),
  changerMode: (r: string, modeSuivi: ModeSuivi) => requete<Reunion>("POST", `/reunions/${id(r)}/mode`, { modeSuivi }),
  choisirCreneau: (r: string, debut: string) => requete<Reunion>("POST", `/reunions/${id(r)}/creneau`, { debut }),
  preferences: (courriel: string, p: Partial<Preferences>) =>
    requete<Preferences>("PUT", `/utilisateurs/${id(courriel)}/preferences`, p),

  reponsesDemo: () => requete<ReponseDemo[]>("GET", "/demo/reponses"),
  envoyerReponseDemo: (r: string) => requete<{ reunion: Reunion }>("POST", `/demo/reponses/${id(r)}`),
  reinitialiserDemo: () => requete("POST", "/demo/reinitialiser"),
};
