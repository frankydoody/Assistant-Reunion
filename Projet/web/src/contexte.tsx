// État partagé du tableau de bord : session, réunions, notifications et
// exécution des actions (avec gestion des erreurs).

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, avecAccordEnvoi, ErreurApi } from "./api";
import { annuaire } from "./format";
import type { DemandeAccord, Etat, Session } from "./types";

interface Notification {
  id: number;
  texte: string;
  ton: "succes" | "erreur" | "info";
}

interface Contexte {
  session: Session;
  etat: Etat | null;
  versionDonnees: number; // augmente après chaque changement : les écrans rechargent leurs données
  rafraichir: () => Promise<void>;
  agir: (cle: string, action: () => Promise<unknown>, succes?: string) => Promise<boolean>;
  occupe: string | null;
  notifier: (texte: string, ton?: Notification["ton"]) => void;
  personnes: ReturnType<typeof annuaire>;
  deconnecter: () => Promise<void>;
}

const ContexteApp = createContext<Contexte | null>(null);

export function useApp(): Contexte {
  const c = useContext(ContexteApp);
  if (!c) throw new Error("useApp hors du fournisseur");
  return c;
}

export function FournisseurApp(props: { session: Session; surDeconnexion: () => void; children: ReactNode }) {
  const [etat, setEtat] = useState<Etat | null>(null);
  const [versionDonnees, setVersionDonnees] = useState(0);
  const [occupe, setOccupe] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const prochainId = useRef(1);
  const derniereSignature = useRef("");
  // Boîte réelle : action en attente de l'accord de l'utilisateur pour un envoi.
  const [demandeAccord, setDemandeAccord] = useState<
    (DemandeAccord & { cleAction: string; action: () => Promise<unknown>; succes?: string }) | null
  >(null);
  const { surDeconnexion } = props;

  const notifier = useCallback((texte: string, ton: Notification["ton"] = "info") => {
    const id = prochainId.current++;
    setNotifications((n) => [...n.slice(-1), { id, texte, ton }]);
    setTimeout(() => setNotifications((n) => n.filter((x) => x.id !== id)), ton === "erreur" ? 7000 : 3000);
  }, []);

  const rafraichir = useCallback(async () => {
    try {
      const nouvel = await api.etat();
      // Les écrans ne rechargent leurs données que si quelque chose a changé.
      const signature = JSON.stringify(nouvel);
      if (signature === derniereSignature.current) return;
      derniereSignature.current = signature;
      setEtat(nouvel);
      setVersionDonnees((v) => v + 1);
    } catch (e) {
      if (e instanceof ErreurApi && e.statut === 401) surDeconnexion();
      else notifier(e instanceof Error ? e.message : String(e), "erreur");
    }
  }, [notifier, surDeconnexion]);

  const agir = useCallback(
    async (cle: string, action: () => Promise<unknown>, succes?: string) => {
      setOccupe(cle);
      try {
        await action();
        if (succes) notifier(succes, "succes");
        return true;
      } catch (e) {
        if (e instanceof ErreurApi && e.statut === 428 && e.accord) {
          // Rien n'est envoyé : on demande d'abord l'accord, avec les destinataires.
          setDemandeAccord({ ...e.accord, cleAction: cle, action, succes });
          return false;
        }
        if (e instanceof ErreurApi && e.statut === 401) surDeconnexion();
        notifier(e instanceof Error ? e.message : String(e), "erreur");
        return false;
      } finally {
        setOccupe(null);
        await rafraichir();
      }
    },
    [notifier, rafraichir, surDeconnexion],
  );

  // Chargement initial, puis suivi de la lecture de la boîte.
  const enCours = etat?.progression.enCours ?? false;
  useEffect(() => {
    void rafraichir();
  }, [rafraichir]);
  useEffect(() => {
    if (!enCours) return;
    const minuterie = setInterval(() => void rafraichir(), 1200);
    return () => clearInterval(minuterie);
  }, [enCours, rafraichir]);
  // Boîte réelle : le serveur lit la boîte régulièrement; le tableau de bord
  // se met à jour de lui-même (nouvelles demandes, réponses des participants).
  const modeReel = props.session.mode === "courriel";
  useEffect(() => {
    if (!modeReel) return;
    const minuterie = setInterval(() => void rafraichir(), 15000);
    return () => clearInterval(minuterie);
  }, [modeReel, rafraichir]);

  const accepterEnvoi = useCallback(() => {
    if (!demandeAccord) return;
    // cle : clé de l'accord donnée par le serveur; cleAction : action en cours dans l'interface.
    const { cle, cleAction, action, succes } = demandeAccord;
    setDemandeAccord(null);
    void agir(cleAction, () => avecAccordEnvoi(cle, action), succes);
  }, [demandeAccord, agir]);
  const refuserEnvoi = useCallback(() => {
    setDemandeAccord(null);
    notifier("Annulé : aucun courriel n'a été envoyé.", "info");
  }, [notifier]);

  const deconnecter = useCallback(async () => {
    await api.deconnecter().catch(() => undefined);
    surDeconnexion();
  }, [surDeconnexion]);

  const valeur = useMemo<Contexte>(
    () => ({
      session: props.session,
      etat,
      versionDonnees,
      rafraichir,
      agir,
      occupe,
      notifier,
      personnes: annuaire(etat?.utilisateurs ?? []),
      deconnecter,
    }),
    [props.session, etat, versionDonnees, rafraichir, agir, occupe, notifier, deconnecter],
  );

  return (
    <ContexteApp.Provider value={valeur}>
      {props.children}
      {demandeAccord && <FenetreAccord demande={demandeAccord} accepter={accepterEnvoi} refuser={refuserEnvoi} />}
      <div className="notifications" role="status" aria-live="polite">
        {notifications.map((n) => (
          <div key={n.id} className={`notification notification-${n.ton}`}>
            {n.texte}
          </div>
        ))}
      </div>
    </ContexteApp.Provider>
  );
}

// Confirmation d'un envoi réel : destinataires, invitation de calendrier, et
// rappel que rien ne part sans cet accord. Le focus va d'abord sur « Annuler »
// (action sans risque); Échap annule.
function FenetreAccord(props: { demande: DemandeAccord; accepter: () => void; refuser: () => void }) {
  const annuler = useRef<HTMLButtonElement>(null);
  const refuser = useRef(props.refuser);
  refuser.current = props.refuser;
  useEffect(() => {
    annuler.current?.focus();
    const touche = (e: KeyboardEvent) => {
      if (e.key === "Escape") refuser.current();
    };
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  }, []);
  const { demande } = props;
  return (
    <div className="voile">
      <div className="fenetre" role="dialog" aria-modal="true" aria-labelledby="titre-accord">
        <h2 id="titre-accord">Envoyer un vrai courriel ?</h2>
        <p>
          {demande.message ??
            `« ${demande.sujet} » : l'invitation sera envoyée depuis votre boîte à ${
              demande.destinataires.length === 0 ? "aucun destinataire" : `${demande.destinataires.length} personne(s)`
            } :`}
        </p>
        <ul className="liste-destinataires">
          {demande.destinataires.map((d) => (
            <li key={d.courriel}>
              <strong>{d.nom}</strong> &lt;{d.courriel}&gt;
            </li>
          ))}
        </ul>
        <p className="aide">
          {demande.calendrier
            ? "Le courriel contient une invitation de calendrier : la réunion peut s'ajouter à l'agenda des destinataires."
            : "Aucune invitation de calendrier n'est jointe (option désactivée dans Paramètres)."}
        </p>
        {demande.suiviAutomatique && (
          <p className="aide">
            <strong>Suivi automatique :</strong> après un refus, l'assistant replanifiera seul et enverra la mise à jour, deux fois au plus,
            sans redemander.
          </p>
        )}
        <p className="aide">Rien n'est envoyé sans cet accord.</p>
        <div className="rangee-boutons">
          <button className="bouton bouton-principal" onClick={props.accepter}>
            Oui, envoyer
          </button>
          <button ref={annuler} className="bouton bouton-discret" onClick={props.refuser}>
            Annuler
          </button>
        </div>
      </div>
    </div>
  );
}
