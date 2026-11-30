// Connecteur « boîte réelle » : lit une vraie boîte de réception par IMAP et
// envoie les invitations par SMTP, avec une invitation de calendrier (.ics)
// que Gmail, Outlook ou Apple Calendar ajoutent au calendrier du participant.
//
// Les calendriers de l'équipe ne sont pas lus chez un fournisseur (il faudrait
// OAuth) : l'équipe, ses préférences et ses occupations connues sont dans
// donnees-locales/equipe.json, et les réunions créées par l'assistant dans
// donnees-locales/etat.json. Ces deux fichiers ne sont jamais envoyés sur GitHub.

import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ImapFlow } from "imapflow";
import { simpleParser, type ParsedMail } from "mailparser";
import nodemailer, { type Transporter } from "nodemailer";
import { enregistrerCompte, jetonAccesMicrosoft, lireCompte, type Compte } from "./compte";
import { configCourriel, DOSSIER_LOCAL } from "./config";
import type { Connecteur } from "./connecteur";
import type { Creneau } from "./creneaux";
import { ErreurMetier } from "./erreurs";
import type { CourrielEnvoye, Reunion } from "./modele";
import type { OptionsAutomatisation } from "./options";
import type { Calendriers, CourrielRecu, Evenement, Preferences, Utilisateur } from "./types";

export { DOSSIER_LOCAL };
const FICHIER_EQUIPE = join(DOSSIER_LOCAL, "equipe.json");
const FICHIER_ETAT = join(DOSSIER_LOCAL, "etat.json");
const DOMAINE_IDS = "assistant-reunions.local";
const TAILLE_MAX_CORPS = 6000;

const PREFERENCES_PAR_DEFAUT: Preferences = {
  reunionsSurHeureDiner: false,
  reunionsHorsBureau: false,
  plageRechercheJours: 14,
};

export interface EtatAssistant {
  reunions: Reunion[];
  prochainGroupe: number;
}

interface EtatLocal {
  version: 1;
  adresse: string;
  depuis: string; // ISO : les courriels reçus avant ce moment sont ignorés
  courriels: Record<string, CourrielRecu>; // par identifiant (C + UID IMAP)
  ignores: number[]; // UID lus mais ignorés (ses propres envois, trop anciens, illisibles)
  traites: string[];
  envois: CourrielEnvoye[];
  evenements: Evenement[]; // événements créés par l'assistant
  assistant: EtatAssistant | null;
}

interface FichierEquipe {
  entreprise: string;
  heuresBureau: { debut: string; fin: string };
  heureDiner: { debut: string; fin: string };
  heuresEtendues: { debut: string; fin: string };
  utilisateurs: Utilisateur[];
  evenements?: Evenement[]; // occupations connues, saisies à la main
}

// ---------------------------------------------------------------------------
// Dates : l'assistant travaille en heure locale (AAAA-MM-JJTHH:MM).

function partiesLocales(d: Date, fuseau: string): Record<string, string> {
  const format = new Intl.DateTimeFormat("en-CA", {
    timeZone: fuseau,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  return Object.fromEntries(format.formatToParts(d).map((p) => [p.type, p.value]));
}

export function versLocal(d: Date, fuseau: string): string {
  const p = partiesLocales(d, fuseau);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

function enMillisecondesUtc(local: string): number {
  const [jour, heure] = local.split("T");
  const [a, m, j] = jour.split("-").map(Number);
  const [h, mi] = heure.split(":").map(Number);
  return Date.UTC(a, m - 1, j, h, mi);
}

// Heure locale du fuseau -> instant réel (gère l'heure avancée).
export function versInstant(local: string, fuseau: string): Date {
  const voulu = enMillisecondesUtc(local);
  let instant = voulu;
  for (let i = 0; i < 3; i++) {
    const ecart = enMillisecondesUtc(versLocal(new Date(instant), fuseau)) - voulu;
    if (ecart === 0) break;
    instant -= ecart;
  }
  return new Date(instant);
}

function formatIcs(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

// ---------------------------------------------------------------------------
// Invitation de calendrier (RFC 5545)

function texteIcs(texte: string): string {
  return texte.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r\n|\r|\n/g, "\\n");
}

// Lignes de 75 octets au plus : les suivantes commencent par une espace.
function plier(ligne: string): string {
  const morceaux: string[] = [];
  let courant = "";
  for (const car of ligne) {
    if (Buffer.byteLength(courant + car, "utf8") > (morceaux.length === 0 ? 75 : 74)) {
      morceaux.push(courant);
      courant = "";
    }
    courant += car;
  }
  morceaux.push(courant);
  return morceaux.join("\r\n ");
}

export function composerIcs(params: {
  reunionId: string;
  jeton: string; // partie aléatoire de l'UID, la même pour toutes les versions de la réunion
  version: number;
  sujet: string;
  creneau: { debut: string; fin: string };
  fuseau: string;
  organisateur: { nom: string; courriel: string };
  participants: { nom: string; courriel: string }[];
}): string {
  const lignes = [
    "BEGIN:VCALENDAR",
    "PRODID:-//Assistant de planification de reunions//FR",
    "VERSION:2.0",
    "CALSCALE:GREGORIAN",
    "METHOD:REQUEST",
    "BEGIN:VEVENT",
    `UID:${params.reunionId}.${params.jeton}@${DOMAINE_IDS}`,
    `SEQUENCE:${params.version - 1}`,
    `DTSTAMP:${formatIcs(new Date())}`,
    `DTSTART:${formatIcs(versInstant(params.creneau.debut, params.fuseau))}`,
    `DTEND:${formatIcs(versInstant(params.creneau.fin, params.fuseau))}`,
    `SUMMARY:${texteIcs(params.sujet)}`,
    `ORGANIZER;CN="${params.organisateur.nom.replace(/"/g, "'")}":mailto:${params.organisateur.courriel}`,
    ...params.participants.map(
      (p) =>
        `ATTENDEE;CN="${p.nom.replace(/"/g, "'")}";ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:${p.courriel}`,
    ),
    "STATUS:CONFIRMED",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lignes.map(plier).join("\r\n") + "\r\n";
}

// Réponse envoyée par le calendrier du participant (boutons Oui / Non).
// version : null si le calendrier n'indique pas SEQUENCE (dernière invitation envoyée).
export function lireReponseIcs(
  ics: string,
): { reunionId: string; jeton: string; version: number | null; statut: string | null } | null {
  const texte = ics.replace(/\r?\n[ \t]/g, "");
  if (!/^METHOD:REPLY/im.test(texte)) return null;
  const uid = texte.match(new RegExp(`^UID:(R-[A-Za-z0-9-]+)\\.([0-9a-f]{24})@${DOMAINE_IDS.replace(/\./g, "\\.")}\\s*$`, "im"));
  if (!uid) return null;
  const sequence = texte.match(/^SEQUENCE:(\d+)/im)?.[1];
  const attendee = texte.match(/^ATTENDEE[^\r\n]*/im)?.[0] ?? "";
  const statut = attendee.match(/PARTSTAT=([A-Z-]+)/i)?.[1]?.toUpperCase() ?? null;
  return { reunionId: uid[1], jeton: uid[2], version: sequence === undefined ? null : Number(sequence) + 1, statut };
}

const STATUTS_ICS: Record<string, string> = {
  ACCEPTED: "J'accepte l'invitation.",
  DECLINED: "Je refuse l'invitation : je ne pourrai pas être présent.",
  TENTATIVE: "Je ne suis pas certain de pouvoir être présent.",
};

// Retire la citation du message d'origine (« Le ... a écrit : » et lignes « > »),
// pour que l'IA ne lise que la réponse du participant.
export function retirerCitation(texte: string): string {
  const lignes = texte.replace(/\r\n/g, "\n").split("\n");
  let fin = lignes.length;
  for (let i = 0; i < lignes.length; i++) {
    const finAttribution = /(a\s+écrit|wrote)\s*:\s*$/;
    if (
      (/^\s*(Le|On)\s/.test(lignes[i]) && (finAttribution.test(lignes[i]) || finAttribution.test(lignes[i + 1] ?? ""))) ||
      /^\s*-{2,}\s*(Original Message|Message d'origine)/i.test(lignes[i]) ||
      /^\s*(De|From)\s*:\s.+/.test(lignes[i]) && /^\s*(Envoyé|Sent|Date|À|To)\s*:/.test(lignes[i + 1] ?? "")
    ) {
      fin = i;
      break;
    }
  }
  return lignes
    .slice(0, fin)
    .filter((l) => !l.trimStart().startsWith(">"))
    .join("\n")
    .trim();
}

function adresses(champ: ParsedMail["to"]): string[] {
  const liste = Array.isArray(champ) ? champ : champ ? [champ] : [];
  return liste.flatMap((a) => a.value.map((v) => v.address?.toLowerCase() ?? "")).filter(Boolean);
}

// ---------------------------------------------------------------------------

export class ConnecteurCourriel implements Connecteur {
  readonly nom: string;
  private readonly adresse: string;
  private readonly etat: EtatLocal;
  private synchro: Promise<void> = Promise.resolve();

  // options : lues à chaque envoi (joindre ou non l'invitation de calendrier).
  constructor(
    private readonly compte: Compte,
    private readonly options: () => Pick<OptionsAutomatisation, "joindreCalendrier"> = () => ({ joindreCalendrier: true }),
  ) {
    this.adresse = compte.adresse.toLowerCase();
    this.nom = `boîte réelle (${this.adresse}, ${compte.fournisseur})`;
    mkdirSync(DOSSIER_LOCAL, { recursive: true });
    if (!existsSync(FICHIER_EQUIPE)) this.creerEquipe();
    this.etat = this.lireEtat();
  }

  // Vérifie la connexion IMAP et SMTP, sans rien envoyer.
  async verifier(): Promise<void> {
    const client = await this.client();
    try {
      await client.connect();
      await client.logout();
    } catch (e) {
      throw this.erreurConnexion(e, "IMAP");
    }
    try {
      await (await this.transport()).verify();
    } catch (e) {
      throw this.erreurConnexion(e, "SMTP");
    }
  }

  // Mot de passe, ou jeton OAuth de Microsoft (renouvelé au besoin).
  private async authentification(): Promise<{ pass: string } | { accessToken: string }> {
    if (this.compte.microsoft) {
      const ms = this.compte.microsoft;
      const ancien = ms.refreshToken;
      const jeton = await jetonAccesMicrosoft(ms, (refresh) => {
        ms.refreshToken = refresh;
        // N'enregistrer que si ce compte est bien celui enregistré (pas un compte
        // en cours de vérification, ni un ancien compte remplacé entre-temps).
        const enregistre = lireCompte();
        if (enregistre?.source === "ecran" && enregistre.adresse === this.adresse && enregistre.microsoft?.refreshToken === ancien) {
          const { source: _source, ...compte } = enregistre;
          enregistrerCompte({ ...compte, microsoft: { ...enregistre.microsoft, refreshToken: refresh } });
        }
      });
      return { accessToken: jeton };
    }
    return { pass: this.compte.motDePasse ?? "" };
  }

  private async transport(): Promise<Transporter> {
    const auth = await this.authentification();
    return nodemailer.createTransport({
      host: this.compte.smtpHote,
      port: this.compte.smtpPort,
      secure: this.compte.smtpPort === 465,
      requireTLS: true, // port 587 : STARTTLS obligatoire, jamais d'authentification en clair
      auth: "accessToken" in auth ? { type: "OAuth2", user: this.adresse, accessToken: auth.accessToken } : { user: this.adresse, pass: auth.pass },
    });
  }

  // Équipe : ajout et retrait de membres depuis l'interface.
  async ajouterMembre(membre: { courriel: string; nom: string; role: string }): Promise<void> {
    const courriel = membre.courriel.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(courriel)) throw new ErreurMetier("Adresse courriel invalide.");
    const brut = JSON.parse(readFileSync(FICHIER_EQUIPE, "utf8")) as FichierEquipe;
    brut.utilisateurs ??= [];
    if (brut.utilisateurs.some((u) => String(u.courriel).trim().toLowerCase() === courriel) || courriel === this.adresse) {
      throw new ErreurMetier("Cette personne fait déjà partie de l'équipe.", 409);
    }
    brut.utilisateurs.push({ courriel, nom: membre.nom.trim() || courriel, role: membre.role.trim(), preferences: { ...PREFERENCES_PAR_DEFAUT } });
    writeFileSync(FICHIER_EQUIPE, JSON.stringify(brut, null, 2) + "\n", "utf8");
  }

  async retirerMembre(courriel: string): Promise<void> {
    if (courriel === this.adresse) throw new ErreurMetier("Le propriétaire de la boîte ne peut pas être retiré.", 409);
    const brut = JSON.parse(readFileSync(FICHIER_EQUIPE, "utf8")) as FichierEquipe;
    const avant = (brut.utilisateurs ?? []).length;
    brut.utilisateurs = (brut.utilisateurs ?? []).filter((u) => String(u.courriel).trim().toLowerCase() !== courriel);
    if (brut.utilisateurs.length === avant) throw new ErreurMetier(`Personne inconnue : ${courriel}`, 404);
    writeFileSync(FICHIER_EQUIPE, JSON.stringify(brut, null, 2) + "\n", "utf8");
  }

  etatAssistant(): EtatAssistant | null {
    return this.etat.assistant;
  }

  sauvegarderAssistant(etat: EtatAssistant): void {
    this.etat.assistant = etat;
    this.ecrireEtat();
  }

  proprietaire(): string {
    return this.adresse;
  }

  async nouveauxCourriels(): Promise<CourrielRecu[]> {
    await this.synchroniser();
    const traites = new Set(this.etat.traites);
    return Object.values(this.etat.courriels)
      .filter((c) => !traites.has(c.id))
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((c) => structuredClone(c));
  }

  async courriels(): Promise<{ courriel: CourrielRecu; traite: boolean }[]> {
    // La page Boîte de réception ne force pas de connexion : la vérification
    // automatique (ou le bouton « Lire les nouveaux courriels ») met la liste à jour.
    const traites = new Set(this.etat.traites);
    return Object.values(this.etat.courriels)
      .map((c) => ({ courriel: structuredClone(c), traite: traites.has(c.id) }))
      .sort((a, b) => b.courriel.date.localeCompare(a.courriel.date));
  }

  // Pas d'écriture ici : le serveur écrit l'état complet (courriels traités et
  // réunions) en une seule fois après chaque courriel, pour qu'ils restent cohérents.
  async marquerTraite(id: string): Promise<void> {
    if (!this.etat.traites.includes(id)) this.etat.traites.push(id);
  }

  async envoyer(courriel: CourrielEnvoye): Promise<void> {
    const cal = await this.lireCalendriers();
    const nomDe = (a: string) => cal.utilisateurs.find((u) => u.courriel === a)?.nom ?? a;
    // Jetons aléatoires (impossibles à deviner) : celui du calendrier reste le
    // même pour toutes les versions d'une réunion (le calendrier met l'événement à jour).
    const messageId = `<${courriel.id}.${randomBytes(12).toString("hex")}@${DOMAINE_IDS}>`;
    const jetonCalendrier =
      this.etat.envois.find((e) => e.reunionId === courriel.reunionId && e.jetonCalendrier)?.jetonCalendrier ??
      randomBytes(12).toString("hex");
    const ics =
      courriel.creneau && courriel.sujet && this.options().joindreCalendrier
        ? composerIcs({
            reunionId: courriel.reunionId,
            jeton: jetonCalendrier,
            version: courriel.version,
            sujet: courriel.sujet,
            creneau: courriel.creneau,
            fuseau: configCourriel.fuseau,
            organisateur: { nom: nomDe(this.adresse), courriel: this.adresse },
            participants: courriel.a.map((a) => ({ nom: nomDe(a), courriel: a })),
          })
        : null;
    try {
      await (await this.transport()).sendMail({
        from: { name: nomDe(this.adresse), address: this.adresse },
        to: courriel.a,
        subject: courriel.objet,
        text: courriel.corps,
        messageId,
        ...(ics ? { icalEvent: { method: "REQUEST", filename: "invitation.ics", content: ics } } : {}),
      });
    } catch (e) {
      throw this.erreurConnexion(e, "SMTP");
    }
    this.etat.envois.push({ ...structuredClone(courriel), messageId, jetonCalendrier });
    this.ecrireEtat();
  }

  async envois(): Promise<CourrielEnvoye[]> {
    return structuredClone(this.etat.envois);
  }

  async lireCalendriers(): Promise<Calendriers> {
    const equipe = this.lireEquipe();
    return {
      entreprise: equipe.entreprise,
      heuresBureau: equipe.heuresBureau,
      heureDiner: equipe.heureDiner,
      heuresEtendues: equipe.heuresEtendues,
      utilisateurs: equipe.utilisateurs,
      evenements: [...(equipe.evenements ?? []), ...structuredClone(this.etat.evenements)],
    };
  }

  async creerEvenements(reunionId: string, titre: string, participants: string[], creneau: Creneau): Promise<void> {
    for (const proprietaire of participants) {
      this.etat.evenements.push({ proprietaire, titre, debut: creneau.debut, fin: creneau.fin, reunionId });
    }
    this.ecrireEtat();
  }

  async deplacerEvenements(reunionId: string, creneau: Creneau): Promise<void> {
    for (const e of this.etat.evenements) {
      if (e.reunionId === reunionId) {
        e.debut = creneau.debut;
        e.fin = creneau.fin;
      }
    }
    this.ecrireEtat();
  }

  async enregistrerPreferences(courriel: string, preferences: Preferences): Promise<void> {
    const brut = JSON.parse(readFileSync(FICHIER_EQUIPE, "utf8")) as FichierEquipe;
    brut.utilisateurs ??= [];
    let u = brut.utilisateurs.find((x) => String(x.courriel ?? "").trim().toLowerCase() === courriel);
    if (!u && courriel === this.adresse) {
      u = { courriel, nom: this.adresse, role: "Propriétaire de la boîte", preferences: { ...PREFERENCES_PAR_DEFAUT } };
      brut.utilisateurs.unshift(u);
    }
    if (!u) throw new ErreurMetier(`Utilisateur inconnu : ${courriel}`, 404);
    u.preferences = { ...preferences };
    writeFileSync(FICHIER_EQUIPE, JSON.stringify(brut, null, 2) + "\n", "utf8");
  }

  // -------------------------------------------------------------------------

  private async client(): Promise<ImapFlow> {
    return new ImapFlow({
      host: this.compte.imapHote,
      port: this.compte.imapPort,
      secure: this.compte.imapPort === 993,
      doSTARTTLS: this.compte.imapPort === 993 ? undefined : true, // autre port : STARTTLS obligatoire
      auth: { user: this.adresse, ...(await this.authentification()) },
      logger: false,
    });
  }

  private erreurConnexion(e: unknown, service: "IMAP" | "SMTP"): ErreurMetier {
    const err = e as { authenticationFailed?: boolean; code?: string; responseCode?: number; message?: string };
    if (err?.authenticationFailed || err?.code === "EAUTH" || err?.responseCode === 535) {
      return new ErreurMetier(
        this.compte.microsoft
          ? `Connexion ${service} refusée par Microsoft : vérifier que l'application a les permissions IMAP.AccessAsUser.All et SMTP.Send` +
              (service === "SMTP" ? ", et que l'envoi SMTP authentifié est permis pour cette boîte (Microsoft 365 : réglage de l'administrateur)." : ".")
          : `Connexion ${service} refusée : vérifier l'adresse et le mot de passe (Gmail : un mot de passe d'application de 16 lettres, pas le mot de passe du compte).`,
        502,
      );
    }
    if (["ENOTFOUND", "ECONNREFUSED", "ETIMEDOUT", "ECONNRESET", "EAI_AGAIN"].includes(err?.code ?? "")) {
      return new ErreurMetier(`Serveur ${service} injoignable (${err.code}) : vérifier la connexion Internet et le nom du serveur ${service}.`, 502);
    }
    return new ErreurMetier(`Erreur ${service} : ${err?.message ?? String(e)}`, 502);
  }

  // Télécharge les courriels reçus depuis la première connexion qui ne sont
  // pas encore connus. Une synchronisation à la fois.
  private synchroniser(): Promise<void> {
    const suivante = this.synchro.then(() => this.telecharger());
    this.synchro = suivante.catch(() => undefined);
    return suivante;
  }

  private async telecharger(): Promise<void> {
    const client = await this.client();
    try {
      await client.connect();
    } catch (e) {
      throw this.erreurConnexion(e, "IMAP");
    }
    try {
      const verrou = await client.getMailboxLock("INBOX", { readOnly: true });
      try {
        const depuis = new Date(this.etat.depuis);
        const uids = (await client.search({ since: depuis }, { uid: true })) || [];
        const ignores = new Set(this.etat.ignores);
        const manquants = uids.filter((uid) => !this.etat.courriels[`C${uid}`] && !ignores.has(uid));
        if (manquants.length > 0) {
          for await (const m of client.fetch(manquants, { uid: true, source: true, internalDate: true }, { uid: true })) {
            const recu = m.internalDate instanceof Date ? m.internalDate : new Date(m.internalDate ?? Date.now());
            let courriel: CourrielRecu | null = null;
            if (recu >= depuis && m.source) {
              try {
                courriel = await this.lireMessage(`C${m.uid}`, m.source, recu);
              } catch (e) {
                console.warn(`Courriel ${m.uid} illisible, ignoré : ${(e as Error).message}`);
              }
            }
            if (courriel) this.etat.courriels[courriel.id] = courriel;
            else this.etat.ignores.push(m.uid);
          }
          this.ecrireEtat();
        }
      } finally {
        verrou.release();
      }
    } finally {
      await client.logout().catch(() => undefined);
    }
  }

  private async lireMessage(id: string, source: Buffer, recu: Date): Promise<CourrielRecu | null> {
    const mail = await simpleParser(source);
    const de = adresses(mail.from)[0] ?? "";
    // Ses propres envois (copie dans la boîte) ne sont pas des demandes.
    if (!de || de === this.adresse || mail.messageId?.includes(`@${DOMAINE_IDS}`)) return null;

    // Réponse à une invitation : l'en-tête In-Reply-To (sinon la référence la plus
    // récente) doit citer exactement l'identifiant, avec sa partie aléatoire,
    // d'un courriel envoyé par l'assistant.
    const cites = [
      ...(mail.inReplyTo ? [mail.inReplyTo] : []),
      ...(Array.isArray(mail.references) ? mail.references : mail.references ? [mail.references] : []).reverse(),
    ].map((x) => x.trim());
    let enReponseA = cites.map((m) => this.etat.envois.find((e) => e.messageId === m)).find(Boolean)?.id;
    let corps = retirerCitation(mail.text ?? "");

    // Réponse par les boutons du calendrier : le fichier .ics indique la réunion et la réponse.
    for (const piece of mail.attachments ?? []) {
      if (!/calendar|ics/i.test(piece.contentType) && !/\.ics$/i.test(piece.filename ?? "")) continue;
      const reponse = lireReponseIcs(piece.content.toString("utf8"));
      if (!reponse) continue;
      // Le jeton de l'UID doit être celui de l'invitation envoyée pour cette réunion.
      const envoisReunion = this.etat.envois.filter((e) => e.reunionId === reponse.reunionId && e.jetonCalendrier === reponse.jeton);
      if (envoisReunion.length === 0) continue;
      const version = reponse.version ?? envoisReunion.at(-1)!.version;
      enReponseA ??= envoisReunion.find((e) => e.version === version)?.id;
      const phrase = reponse.statut ? STATUTS_ICS[reponse.statut] : undefined;
      if (phrase) corps = corps ? `${corps}\n\n${phrase}` : phrase;
      break;
    }

    return {
      id,
      de,
      a: adresses(mail.to),
      date: versLocal(mail.date ?? recu, configCourriel.fuseau),
      objet: mail.subject ?? "(sans objet)",
      corps: corps.slice(0, TAILLE_MAX_CORPS) || "(message vide)",
      ...(enReponseA ? { enReponseA } : {}),
    };
  }

  private creerEquipe(): void {
    const nom = this.compte.nom || this.adresse.split("@")[0];
    const equipe: FichierEquipe & { _aide: string } = {
      _aide:
        "Ajouter ici les membres de l'équipe (adresse courriel réelle, nom, rôle). Seules ces personnes peuvent être invitées. « evenements » : occupations connues (debut et fin au format AAAA-MM-JJTHH:MM).",
      entreprise: process.env.COURRIEL_ENTREPRISE?.trim() || "Mon entreprise",
      heuresBureau: { debut: "09:00", fin: "17:00" },
      heureDiner: { debut: "12:00", fin: "13:00" },
      heuresEtendues: { debut: "07:00", fin: "20:00" },
      utilisateurs: [
        { courriel: this.adresse, nom, role: "Propriétaire de la boîte", preferences: { ...PREFERENCES_PAR_DEFAUT } },
      ],
      evenements: [],
    };
    writeFileSync(FICHIER_EQUIPE, JSON.stringify(equipe, null, 2) + "\n", "utf8");
  }

  private lireEquipe(): FichierEquipe {
    let brut: FichierEquipe;
    try {
      brut = JSON.parse(readFileSync(FICHIER_EQUIPE, "utf8")) as FichierEquipe;
    } catch (e) {
      throw new ErreurMetier(`Fichier donnees-locales/equipe.json illisible : ${(e as Error).message}`, 500);
    }
    const utilisateurs = (brut.utilisateurs ?? []).map((u) => ({
      courriel: String(u.courriel ?? "").trim().toLowerCase(),
      nom: String(u.nom ?? u.courriel ?? "").trim(),
      role: String(u.role ?? "").trim(),
      preferences: { ...PREFERENCES_PAR_DEFAUT, ...(u.preferences ?? {}) },
    }));
    if (!utilisateurs.some((u) => u.courriel === this.adresse)) {
      utilisateurs.unshift({ courriel: this.adresse, nom: this.adresse, role: "Propriétaire de la boîte", preferences: { ...PREFERENCES_PAR_DEFAUT } });
    }
    return {
      entreprise: brut.entreprise || "Mon entreprise",
      heuresBureau: brut.heuresBureau ?? { debut: "09:00", fin: "17:00" },
      heureDiner: brut.heureDiner ?? { debut: "12:00", fin: "13:00" },
      heuresEtendues: brut.heuresEtendues ?? { debut: "07:00", fin: "20:00" },
      utilisateurs,
      evenements: (brut.evenements ?? []).map((e) => ({ ...e, proprietaire: String(e.proprietaire).trim().toLowerCase() })),
    };
  }

  private lireEtat(): EtatLocal {
    if (existsSync(FICHIER_ETAT)) {
      let etat: EtatLocal;
      try {
        etat = JSON.parse(readFileSync(FICHIER_ETAT, "utf8")) as EtatLocal;
      } catch (e) {
        throw new ErreurMetier(
          `Fichier donnees-locales/etat.json illisible (${(e as Error).message}) : le renommer ou le supprimer pour repartir à zéro.`,
          500,
        );
      }
      // Une autre boîte que celle de l'état enregistré : on repart à zéro.
      if (etat.adresse === this.adresse) return { ...etat, ignores: etat.ignores ?? [] };
      renameSync(FICHIER_ETAT, join(DOSSIER_LOCAL, `etat-${etat.adresse.replace(/[^a-z0-9]/gi, "_")}.json`));
    }
    const depuis = new Date(Date.now() - configCourriel.joursHistorique * 24 * 3600 * 1000);
    return {
      version: 1,
      adresse: this.adresse,
      depuis: depuis.toISOString(),
      courriels: {},
      ignores: [],
      traites: [],
      envois: [],
      evenements: [],
      assistant: null,
    };
  }

  // Écriture atomique : un arrêt brutal ne laisse pas un fichier à moitié écrit.
  private ecrireEtat(): void {
    const temporaire = `${FICHIER_ETAT}.tmp`;
    writeFileSync(temporaire, JSON.stringify(this.etat, null, 2), "utf8");
    renameSync(temporaire, FICHIER_ETAT);
  }
}
