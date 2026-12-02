// Serveur de l'application : sert le tableau de bord (dossier public/) et l'API REST.
// Démarrage : npm run demarrer  (http://localhost:3100)

import express, { type NextFunction, type Request, type Response } from "express";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { Assistant } from "./assistant";
import {
  annulerConnexionMicrosoft,
  clientIdMicrosoftParDefaut,
  compteDepuisFormulaire,
  demarrerConnexionMicrosoft,
  demarrerConnexionNavigateur,
  terminerConnexionMicrosoft,
  enregistrerCompte,
  etatConnexionMicrosoft,
  lireCompte,
  resumeCompte,
  supprimerCompte,
} from "./compte";
import { config, DOSSIER_LOCAL, RACINE_PROJET } from "./config";
import type { Connecteur } from "./connecteur";
import { ConnecteurCourriel } from "./connecteur-courriel";
import { ConnecteurFictif } from "./connecteur-fictif";
import { chargerBoiteReception, chargerCalendriers, chargerReponses } from "./donnees";
import { ErreurMetier } from "./erreurs";
import { creerAnalyseur } from "./ia";
import { enregistrerOptions, lireOptions, modifierOptions, OPTIONS_PAR_DEFAUT, type OptionsAutomatisation } from "./options";
import { courrielDeReponse } from "./simulation";

// --- Session -------------------------------------------------------------
// Une seule session à la fois (application locale, un utilisateur). Le mode
// démo travaille sur l'entreprise fictive; le mode « boîte réelle » sur un vrai
// compte courriel (Gmail, Outlook, Microsoft 365 ou autre), configuré depuis
// l'écran d'accueil.

let session: { mode: "demo" | "courriel" } | null = null;
let connecteur: Connecteur;
let fictif: ConnecteurFictif | null = null; // mode démo
let reel: ConnecteurCourriel | null = null; // mode boîte réelle
let assistant: Assistant;
let options: OptionsAutomatisation = { ...OPTIONS_PAR_DEFAUT };
let verification: NodeJS.Timeout | null = null;
let connexionEnCours = false;

function iaReelle(): boolean {
  return assistant.nomIA.startsWith("gemini");
}

function nouvelAssistant(): void {
  arreterVerification();
  fictif = new ConnecteurFictif(chargerCalendriers(), chargerBoiteReception());
  reel = null;
  connecteur = fictif;
  options = { ...OPTIONS_PAR_DEFAUT }; // la démo repart toujours des options par défaut
  assistant = new Assistant(connecteur, creerAnalyseur());
}
nouvelAssistant();

function fermerBoiteReelle(): void {
  if (session?.mode === "courriel") session = null;
  arreterVerification();
}

// Mode boîte réelle : l'état (réunions, courriels lus, invitations) est gardé
// sur le disque après chaque changement.
function sauvegarder(): void {
  if (!reel) return;
  try {
    reel.sauvegarderAssistant(assistant.exporterEtat());
  } catch (e) {
    console.error("Sauvegarde de l'état :", e);
  }
}

// Mode boîte réelle : vérifie la boîte régulièrement (réponses des participants).
function demarrerVerification(): void {
  arreterVerification();
  if (session?.mode !== "courriel" || !options.lectureAuto) return;
  verification = setInterval(() => {
    if (session?.mode === "courriel") lancerLecture();
  }, options.intervalleS * 1000);
  verification.unref();
}
function arreterVerification(): void {
  if (verification) clearInterval(verification);
  verification = null;
}

// Opérations automatisées choisies par l'utilisateur (Paramètres). Une erreur
// n'empêche pas l'action ou la lecture qui les a déclenchées.
async function automatiser(): Promise<void> {
  if (!session) return; // après une déconnexion, plus rien n'est fait seul
  try {
    await assistant.appliquerAutomatisations(options);
  } catch (e) {
    console.error("Automatisations :", e);
  }
}

// Lance la lecture de la boîte en arrière-plan; le tableau de bord suit la progression.
function lancerLecture(): void {
  if (assistant.progression.enCours) return;
  assistant
    .traiterNouveauxCourriels()
    .then((r) => {
      for (const message of new Set(r.erreurs.map((e) => e.message))) {
        const n = r.erreurs.filter((e) => e.message === message).length;
        console.error(`Lecture de la boîte : ${n} courriel(s) en erreur. ${message}`);
      }
      return assistant.executer(automatiser);
    })
    .catch((e) => console.error("Lecture de la boîte :", e))
    .finally(sauvegarder);
}

// --- Application Express ---------------------------------------------------

const app = express();
// Application locale : seules les requêtes de cet ordinateur sont acceptées (en
// mode boîte réelle, l'API donne accès à une vraie boîte), et une action ne peut
// pas venir d'une page d'un autre site (protection contre la falsification de requêtes).
const LOCALES = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
function origineLocale(origine: string): boolean {
  try {
    return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(origine).hostname);
  } catch {
    return false;
  }
}
app.use((req, res, next) => {
  // Host vérifié aussi : une page d'un autre site ne peut pas lire l'API en
  // faisant pointer son propre nom de domaine vers cet ordinateur.
  if (!LOCALES.has(req.socket.remoteAddress ?? "") || !origineLocale(`http://${req.headers.host ?? ""}`)) {
    res.status(403).json({ erreur: "Accès réservé à cet ordinateur." });
    return;
  }
  const origine = req.headers.origin;
  if (req.method !== "GET" && origine && !origineLocale(origine)) {
    res.status(403).json({ erreur: "Requête refusée : elle ne vient pas de l'application." });
    return;
  }
  next();
});
app.use(express.json());
app.use(express.static(join(RACINE_PROJET, "public")));

type Gestionnaire = (req: Request) => Promise<unknown>;
const route = (gestionnaire: Gestionnaire) => (req: Request, res: Response, next: NextFunction) => {
  gestionnaire(req).then((donnees) => res.json(donnees)).catch(next);
};
// Action qui modifie l'état : exécutée une à la fois, suivie des opérations
// automatisées, puis de la sauvegarde (boîte réelle).
const action = (gestionnaire: Gestionnaire) =>
  route((req) =>
    assistant.executer(async () => {
      try {
        const resultat = await gestionnaire(req);
        await automatiser();
        return resultat;
      } finally {
        sauvegarder();
      }
    }),
  );

function exigerSession(): void {
  if (!session) throw new ErreurMetier("Aucun service connecté.", 401);
}
function exigerDemo(): void {
  if (session?.mode !== "demo") throw new ErreurMetier("Action offerte seulement en mode démo.", 403);
}
function exigerBoiteReelle(): ConnecteurCourriel {
  if (session?.mode !== "courriel" || !reel) throw new ErreurMetier("Action offerte seulement avec une boîte réelle.", 403);
  return reel;
}

// Boîte réelle : une action qui envoie un vrai courriel exige l'accord explicite
// de l'utilisateur (accordEnvoi). Sans lui, la réponse indique les destinataires
// et l'interface demande la confirmation.
// L'accord porte sur cette réunion, à cette version, pour ces destinataires :
// si elle change entre la question et la réponse, l'accord est redemandé.
async function exigerAccordEnvoi(req: Request, reunionId: string, suiviAutomatique: boolean): Promise<void> {
  if (session?.mode !== "courriel") return;
  const r = assistant.obtenir(reunionId);
  const proprietaire = connecteur.proprietaire();
  const adresses = r.participants.filter((p) => p !== proprietaire);
  const cle = `${r.id}:v${r.version}:${[...adresses].sort().join(",")}`;
  if (req.body?.accordEnvoi === cle) return;
  const cal = await connecteur.lireCalendriers();
  const destinataires = adresses.map((p) => ({ courriel: p, nom: cal.utilisateurs.find((u) => u.courriel === p)?.nom ?? p }));
  throw new ErreurMetier("Cette action envoie un vrai courriel : votre accord est nécessaire.", 428, {
    accordEnvoi: { cle, sujet: r.sujet, destinataires, calendrier: options.joindreCalendrier, suiviAutomatique, message: null },
  });
}

app.get("/api/sante", route(async () => ({ ok: true, ia: assistant.nomIA })));

app.get(
  "/api/session",
  route(async () => {
    const cal = await connecteur.lireCalendriers();
    return {
      connecte: session !== null,
      mode: session?.mode ?? null,
      utilisateur: session ? cal.utilisateurs.find((u) => u.courriel === connecteur.proprietaire()) ?? null : null,
      entreprise: session ? cal.entreprise : null,
      ia: assistant.nomIA,
      iaReelle: iaReelle(),
      compte: resumeCompte(lireCompte()),
      // Boîte réelle : automatisations qui enverront seules à la connexion.
      envoiAutomatique: lireOptions(DOSSIER_LOCAL).confirmationAuto,
    };
  }),
);

app.post(
  "/api/session/demo",
  route(async () => {
    if (assistant.progression.enCours) throw new ErreurMetier("Une lecture est en cours; réessayer dans un instant.", 409);
    nouvelAssistant();
    session = { mode: "demo" };
    lancerLecture();
    return { ok: true };
  }),
);

app.post(
  "/api/session/deconnexion",
  route(async () => {
    session = null;
    arreterVerification();
    return { ok: true };
  }),
);

// Mode boîte réelle : vérifie la connexion, recharge l'état enregistré, puis lit la boîte.
app.post(
  "/api/session/courriel",
  route(async () => {
    if (assistant.progression.enCours) throw new ErreurMetier("Une lecture est en cours; réessayer dans un instant.", 409);
    const compte = lireCompte();
    if (!compte) throw new ErreurMetier("Aucun compte courriel configuré : cliquer « Configurer mon compte ».", 400);
    const ia = creerAnalyseur();
    if (!ia.nom.startsWith("gemini")) {
      throw new ErreurMetier("Le mode boîte réelle exige Gemini (GEMINI_API_KEY dans Projet/.env) : l'IA simulée ne connaît que les courriels fictifs.", 400);
    }
    if (connexionEnCours) throw new ErreurMetier("Connexion à la boîte déjà en cours.", 409);
    connexionEnCours = true;
    let c: ConnecteurCourriel;
    try {
      c = new ConnecteurCourriel(compte, () => options);
      await c.verifier();
    } finally {
      connexionEnCours = false;
    }
    arreterVerification();
    fictif = null;
    reel = c;
    connecteur = c;
    options = lireOptions(DOSSIER_LOCAL);
    // L'état est écrit après chaque courriel lu, et après chaque action.
    assistant = new Assistant(c, ia, sauvegarder);
    const etat = c.etatAssistant();
    if (etat) assistant.importerEtat(etat);
    session = { mode: "courriel" };
    lancerLecture();
    demarrerVerification();
    return { ok: true };
  }),
);

// --- Compte courriel (écran d'accueil, sans session) -------------------------

app.get(
  "/api/compte",
  route(async () => ({
    compte: resumeCompte(lireCompte()),
    clientIdMicrosoft: clientIdMicrosoftParDefaut(),
    microsoft: etatConnexionMicrosoft(),
  })),
);

// Teste la connexion IMAP et SMTP (sans rien envoyer), puis enregistre le compte.
app.post(
  "/api/compte",
  route(async (req) => {
    if (connexionEnCours) throw new ErreurMetier("Connexion à la boîte déjà en cours.", 409);
    const existant = lireCompte();
    const compte = compteDepuisFormulaire(req.body, existant);
    connexionEnCours = true;
    try {
      await new ConnecteurCourriel(compte).verifier();
    } finally {
      connexionEnCours = false;
    }
    fermerBoiteReelle(); // un compte modifié se reconnecte depuis l'écran d'accueil
    enregistrerCompte(compte);
    annulerConnexionMicrosoft();
    return { compte: resumeCompte({ ...compte, source: "ecran" }) };
  }),
);

app.delete(
  "/api/compte",
  route(async () => {
    fermerBoiteReelle();
    supprimerCompte();
    annulerConnexionMicrosoft();
    return { compte: resumeCompte(lireCompte()) };
  }),
);

// Connexion Microsoft. methode « navigateur » (par défaut) : la page de
// Microsoft revient sur /api/compte/microsoft/retour; « code » : code d'appareil.
app.post(
  "/api/compte/microsoft",
  route(async (req) => {
    const clientId = String(req.body?.clientId ?? "").trim() || clientIdMicrosoftParDefaut();
    if (!clientId) throw new ErreurMetier("Indiquer l'identifiant d'application Microsoft (Entra).");
    if (req.body?.methode === "code") return demarrerConnexionMicrosoft(clientId);
    // Microsoft ignore le port des adresses localhost, mais pas le chemin.
    const adresse = typeof req.body?.adresse === "string" ? req.body.adresse : undefined;
    return demarrerConnexionNavigateur(clientId, `http://localhost:${config.port}/api/compte/microsoft/retour`, adresse);
  }),
);
app.get("/api/compte/microsoft/retour", (req, res, next) => {
  terminerConnexionMicrosoft(req.query as Record<string, unknown>)
    .then(({ reussie, message }) => {
      const texte = message.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
      res.type("html").send(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Assistant réunions</title>
<meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;max-width:32rem;margin:4rem auto;padding:0 1rem;line-height:1.5">
<h1 style="font-size:1.3rem">${reussie ? "Connexion réussie" : "Connexion non terminée"}</h1>
<p>${texte}</p>
<p>${reussie ? "Fermer cet onglet et revenir à l'assistant, puis cliquer sur « Tester et enregistrer »." : "Fermer cet onglet et recommencer depuis l'assistant."}</p>
</body></html>`);
    })
    .catch(next);
});
app.get("/api/compte/microsoft", route(async () => etatConnexionMicrosoft()));
app.delete(
  "/api/compte/microsoft",
  route(async () => {
    annulerConnexionMicrosoft();
    return { ok: true };
  }),
);

// Toutes les routes suivantes exigent une session.
app.use("/api", (_req, _res, next) => {
  try {
    exigerSession();
    next();
  } catch (e) {
    next(e);
  }
});

app.get(
  "/api/etat",
  route(async () => ({
    ia: assistant.nomIA,
    proprietaire: connecteur.proprietaire(),
    utilisateurs: (await connecteur.lireCalendriers()).utilisateurs,
    reunions: assistant.listerReunions(),
    progression: assistant.progression,
    options,
  })),
);

app.put(
  "/api/options",
  action(async (req) => {
    const { accordEnvoi, ...modifs } = (req.body ?? {}) as Record<string, unknown>;
    if (reel && modifs.confirmationAuto === true && !options.confirmationAuto && accordEnvoi !== "options:confirmationAuto") {
      const proprietaire = connecteur.proprietaire();
      const enAttente = assistant.listerReunions().filter((r) => r.statut === "a_confirmer");
      const cal = await connecteur.lireCalendriers();
      const adresses = [...new Set(enAttente.flatMap((r) => r.participants).filter((p) => p !== proprietaire))];
      throw new ErreurMetier("Activer l'envoi automatique demande votre accord.", 428, {
        accordEnvoi: {
          cle: "options:confirmationAuto",
          sujet: "Confirmation et envoi automatiques",
          destinataires: adresses.map((p) => ({ courriel: p, nom: cal.utilisateurs.find((u) => u.courriel === p)?.nom ?? p })),
          calendrier: options.joindreCalendrier,
          suiviAutomatique: options.suiviParDefaut === "automatique",
          message:
            `Les ${enAttente.length} proposition(s) en attente seront confirmées et les invitations envoyées maintenant, ` +
            "puis chaque nouvelle demande sans conflit, sans vous demander. Les destinataires actuels sont :",
        },
      });
    }
    options = modifierOptions(options, modifs);
    if (reel) enregistrerOptions(DOSSIER_LOCAL, options);
    demarrerVerification();
    return options;
  }),
);

app.post(
  "/api/courriels/traiter",
  route(async () => {
    lancerLecture();
    return assistant.progression;
  }),
);

app.get(
  "/api/courriels",
  route(async () => {
    const parSource = new Map(assistant.listerReunions().map((r) => [r.courrielSource, r.id]));
    const envois = await connecteur.envois();
    return (await connecteur.courriels()).map(({ courriel, traite }) => ({
      ...courriel,
      traite,
      reunionId: courriel.enReponseA
        ? envois.find((e) => e.id === courriel.enReponseA)?.reunionId ?? null
        : parSource.get(courriel.id) ?? null,
    }));
  }),
);

app.get("/api/reunions/:id", route(async (req) => assistant.obtenir(req.params.id)));
app.post("/api/reunions/:id/prioritaire", action(async (req) => assistant.choisirPrioritaire(req.params.id)));
app.post(
  "/api/reunions/:id/confirmer",
  action(async (req) => {
    // Erreurs évidentes signalées avant de demander l'accord.
    const r = assistant.obtenir(req.params.id);
    if (r.statut === "date_a_confirmer" && !req.body?.debut) {
      throw new ErreurMetier("Aucune place trouvée : indiquer la date à confirmer (champ debut).", 400);
    }
    if (r.statut !== "a_confirmer" && r.statut !== "date_a_confirmer") {
      throw new ErreurMetier(`Impossible de confirmer une réunion au statut « ${r.statut} ».`, 409);
    }
    await exigerAccordEnvoi(req, req.params.id, req.body?.modeSuivi === "automatique");
    return assistant.confirmer(req.params.id, req.body?.modeSuivi, req.body?.debut);
  }),
);
app.post("/api/reunions/:id/ignorer", action(async (req) => assistant.ignorer(req.params.id)));
app.post(
  "/api/reunions/:id/mode",
  action(async (req) => {
    // Passer en automatique autorise l'assistant à envoyer seul des mises à
    // jour (et, pendant une décision, à replanifier tout de suite) : accord demandé.
    if (req.body?.modeSuivi === "automatique") {
      await exigerAccordEnvoi(req, req.params.id, true);
    }
    return assistant.changerMode(req.params.id, req.body?.modeSuivi);
  }),
);
app.post(
  "/api/reunions/:id/creneau",
  action(async (req) => {
    if (typeof req.body?.debut !== "string") throw new ErreurMetier("Indiquer le nouveau moment (champ debut).", 400);
    await exigerAccordEnvoi(req, req.params.id, false);
    return assistant.choisirCreneau(req.params.id, req.body?.debut);
  }),
);

app.put(
  "/api/utilisateurs/:courriel/preferences",
  action(async (req) => assistant.modifierPreferences(req.params.courriel, req.body ?? {})),
);

// Boîte réelle : membres de l'équipe (les seules personnes qui peuvent être invitées).
app.post(
  "/api/equipe",
  action(async (req) => {
    await exigerBoiteReelle().ajouterMembre({
      courriel: String(req.body?.courriel ?? ""),
      nom: String(req.body?.nom ?? ""),
      role: String(req.body?.role ?? ""),
    });
    return (await connecteur.lireCalendriers()).utilisateurs;
  }),
);
app.delete(
  "/api/equipe/:courriel",
  action(async (req) => {
    await exigerBoiteReelle().retirerMembre(req.params.courriel.toLowerCase());
    return (await connecteur.lireCalendriers()).utilisateurs;
  }),
);

app.get("/api/calendriers", route(async () => connecteur.lireCalendriers()));
app.get("/api/envois", route(async () => connecteur.envois()));

// --- Mode démo : réponses fictives des participants -------------------------

app.get(
  "/api/demo/reponses",
  route(async () => {
    exigerDemo();
    const recus = new Set((await connecteur.courriels()).map((c) => c.courriel.id));
    return chargerReponses().map((r) => {
      const reunion = assistant.listerReunions().find((x) => x.id === `R-${r.demande}`) ?? null;
      return {
        id: r.id,
        demande: r.demande,
        de: r.de,
        corps: r.corps,
        reunionId: reunion?.id ?? null,
        disponible: reunion !== null && reunion.version > 0 && !recus.has(`${r.id}@v${reunion.version}`),
        dejaEnvoyee: [...recus].some((id) => id.startsWith(`${r.id}@`)),
      };
    });
  }),
);

// Dépose dans la boîte la réponse fictive d'un participant, puis la traite.
app.post(
  "/api/demo/reponses/:id",
  route(async (req) => {
    exigerDemo();
    const test = chargerReponses().find((r) => r.id === req.params.id);
    if (!test) throw new ErreurMetier(`Réponse fictive inconnue : ${req.params.id}`, 404);
    const reunion = assistant.obtenir(`R-${test.demande}`);
    fictif!.recevoir(courrielDeReponse(test, reunion, connecteur.proprietaire()));
    const traitement = await assistant.traiterNouveauxCourriels();
    await assistant.executer(automatiser);
    return { traitement, reunion };
  }),
);

app.post(
  "/api/demo/reinitialiser",
  route(async () => {
    exigerDemo();
    if (assistant.progression.enCours) throw new ErreurMetier("Une lecture est en cours; réessayer dans un instant.", 409);
    nouvelAssistant();
    lancerLecture();
    return { ok: true };
  }),
);

app.use("/api", (_req: Request, res: Response) => res.status(404).json({ erreur: "Route inconnue." }));

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const statut =
    err instanceof ErreurMetier ? err.statut : (err as { status?: number })?.status === 400 ? 400 : 500;
  if (statut === 500) console.error(err);
  const corpsInvalide = (err as { type?: string })?.type === "entity.parse.failed";
  const message =
    statut === 500
      ? "Erreur interne du serveur."
      : corpsInvalide
        ? "Le corps de la requête n'est pas du JSON valide."
        : err instanceof Error
          ? err.message
          : String(err);
  res.status(statut).json({ erreur: message, ...(err instanceof ErreurMetier && err.details ? err.details : {}) });
});

function ouvrirNavigateur(url: string): void {
  const commande =
    process.platform === "win32"
      ? ["cmd", ["/c", "start", "", url]]
      : process.platform === "darwin"
        ? ["open", [url]]
        : ["xdg-open", [url]];
  try {
    spawn(commande[0] as string, commande[1] as string[], { detached: true, stdio: "ignore" }).on("error", () => {}).unref();
  } catch {
    // Pas de navigateur disponible : l'adresse est affichée dans la console.
  }
}

app.listen(config.port, () => {
  const url = `http://localhost:${config.port}`;
  console.log(`Assistant de planification : ${url}`);
  console.log(`IA : ${assistant.nomIA}`);
  let compte: ReturnType<typeof lireCompte> = null;
  try {
    compte = lireCompte();
  } catch (e) {
    console.error((e as Error).message);
  }
  console.log(
    compte
      ? `Boîte réelle : ${compte.adresse} (${compte.fournisseur}; à connecter depuis l'écran d'accueil)`
      : "Boîte réelle : aucun compte configuré (bouton « Configurer mon compte » sur l'écran d'accueil)",
  );
  if (!existsSync(join(RACINE_PROJET, "public", "index.html"))) {
    console.log("Tableau de bord absent : lancer « npm run construire » (ou « npm run demarrer »).");
  }
  if (process.env.OUVRIR_NAVIGATEUR !== "non") ouvrirNavigateur(url);
});
