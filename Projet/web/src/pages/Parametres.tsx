// Configuration de l'assistant pour chaque utilisateur, et informations.

import { useState } from "react";
import { api } from "../api";
import { EnTete } from "../composants/communs";
import { Personne } from "../composants/communs";
import { useApp } from "../contexte";
import { useInstallation } from "../installation";
import type { OptionsAutomatisation, Preferences } from "../types";

export function Parametres() {
  const { etat, session, agir, occupe, deconnecter } = useApp();
  const installation = useInstallation();
  if (!etat) return null;

  const modifier = (courriel: string, p: Partial<Preferences>) =>
    void agir(`pref-${courriel}`, () => api.preferences(courriel, p), "Préférence enregistrée.");

  return (
    <>
      <EnTete titre="Paramètres" sousTitre="Chaque personne a sa propre configuration de l'assistant." />

      <section className="carte">
        <h2>Configuration par utilisateur</h2>
        <p className="secondaire">Un créneau doit respecter les préférences de tous les participants. Les changements s'appliquent aux prochaines propositions.</p>
        <div className="tableau-conteneur">
          <table className="tableau">
            <thead>
              <tr>
                <th>Personne</th>
                <th>Réunions sur l'heure du dîner</th>
                <th>Réunions hors des heures de bureau</th>
                <th>Chercher un créneau sur</th>
              </tr>
            </thead>
            <tbody>
              {etat.utilisateurs.map((u) => (
                <tr key={u.courriel}>
                  <td>
                    <Personne courriel={u.courriel} />
                    <div className="secondaire petit">{u.role}</div>
                  </td>
                  <td>
                    <label className="interrupteur">
                      <input
                        type="checkbox"
                        checked={u.preferences.reunionsSurHeureDiner}
                        disabled={occupe !== null}
                        onChange={(e) => modifier(u.courriel, { reunionsSurHeureDiner: e.target.checked })}
                      />
                      <span>{u.preferences.reunionsSurHeureDiner ? "Acceptées" : "Refusées"}</span>
                    </label>
                  </td>
                  <td>
                    <label className="interrupteur">
                      <input
                        type="checkbox"
                        checked={u.preferences.reunionsHorsBureau}
                        disabled={occupe !== null}
                        onChange={(e) => modifier(u.courriel, { reunionsHorsBureau: e.target.checked })}
                      />
                      <span>{u.preferences.reunionsHorsBureau ? "Acceptées" : "Refusées"}</span>
                    </label>
                  </td>
                  <td>
                    <label className="champ-jours">
                      <input
                        type="number"
                        min={1}
                        max={60}
                        defaultValue={u.preferences.plageRechercheJours}
                        aria-label={`Plage de recherche de ${u.nom}, en jours`}
                        disabled={occupe !== null}
                        onBlur={(e) => {
                          const v = Number(e.target.value);
                          if (v !== u.preferences.plageRechercheJours) modifier(u.courriel, { plageRechercheJours: v });
                        }}
                      />
                      jours
                    </label>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <Automatisation />
      {session.mode === "courriel" && <Equipe />}

      <section className="carte">
        <h2>Assistant</h2>
        <dl className="definitions">
          <dt>Intelligence artificielle</dt>
          <dd>{session.ia}</dd>
          <dt>Connexion</dt>
          <dd>
            {session.mode === "demo"
              ? "Mode démo : entreprise fictive, aucune donnée réelle"
              : `Boîte réelle : ${session.utilisateur?.courriel ?? ""}. Pour modifier le compte : se déconnecter, puis « Modifier le compte » sur l'écran d'accueil. Les occupations connues de l'équipe se saisissent dans Projet/donnees-locales/equipe.json.`}
          </dd>
          <dt>Application</dt>
          <dd>
            {installation.installee
              ? "Installée sur cet ordinateur."
              : installation.possible
                ? <button className="bouton bouton-secondaire" onClick={() => void installation.installer()}>Installer l'application</button>
                : "Pour l'installer : dans Chrome ou Edge, menu ⋮, puis « Installer l'application »."}
          </dd>
        </dl>
        <div className="rangee-boutons">
          {session.mode === "demo" && (
            <button className="bouton bouton-secondaire" disabled={occupe !== null} onClick={() => void agir("reinit", () => api.reinitialiserDemo(), "Démo remise à zéro : relecture de la boîte.")}>
              Recommencer la démo
            </button>
          )}
          <button className="bouton bouton-discret" onClick={() => void deconnecter()}>
            Se déconnecter
          </button>
        </div>
      </section>
    </>
  );
}

// Chaque opération peut être automatisée. Par défaut, seule la lecture de la
// boîte l'est : aucune invitation ne part sans l'accord de l'utilisateur.
function Automatisation() {
  const { etat, session, agir, occupe } = useApp();
  if (!etat) return null;
  const o = etat.options;
  const reel = session.mode === "courriel";
  const modifier = (modifs: Partial<OptionsAutomatisation>, texte: string) => void agir("options", () => api.options(modifs), texte);

  const option = (cle: "lectureAuto" | "prioriteAuto" | "dateSuggereeAuto" | "confirmationAuto" | "joindreCalendrier", titre: string, aide: string, attention?: string) => (
    <label className="option" key={cle}>
      <input
        type="checkbox"
        checked={o[cle]}
        disabled={occupe !== null}
        onChange={(e) => modifier({ [cle]: e.target.checked }, `${titre} : ${e.target.checked ? "activé" : "désactivé"}.`)}
      />
      <span>
        <strong>{titre}</strong>
        <span className="secondaire petit"> — {aide}</span>
        {attention && <span className="texte-erreur petit"> {attention}</span>}
      </span>
    </label>
  );

  return (
    <section className="carte">
      <h2>Automatisation</h2>
      <p className="secondaire">
        Choisissez les opérations que l'assistant fait seul. Désactivées, elles attendent votre décision dans « À traiter ».
        {reel
          ? " Boîte réelle : sans automatisation, chaque envoi demande votre accord et affiche les destinataires."
          : " Mode démo : aucun courriel réel n'est envoyé."}
      </p>
      <div className="options-liste">
        {option("lectureAuto", "Lire la boîte automatiquement", `vérifie les nouveaux courriels toutes les ${o.intervalleS} secondes (boîte réelle); n'envoie rien.`)}
        {option("prioriteAuto", "Régler seul les créneaux en double", "la demande reçue en premier garde son créneau; les autres sont replacées.")}
        {option("dateSuggereeAuto", "Retenir la date suggérée quand il n'y a aucune place", "la suggestion devient une proposition à confirmer.")}
        {option(
          "confirmationAuto",
          "Confirmer et envoyer les invitations sans attendre",
          "chaque proposition sans conflit est confirmée et l'invitation est envoyée aussitôt.",
          reel ? "Attention : de vrais courriels partiront sans confirmation (votre accord est demandé à l'activation)." : undefined,
        )}
        {option("joindreCalendrier", "Joindre l'invitation de calendrier (.ics)", "la réunion peut s'ajouter à l'agenda des participants.")}
        <div className="option">
          <span />
          <span>
            <strong>Suivi des réponses proposé par défaut</strong>
            <span className="secondaire petit"> — automatique : l'assistant replanifie seul après un refus (deux fois au plus) et envoie la mise à jour.</span>
            <span className="segments" role="group" aria-label="Suivi par défaut" style={{ marginTop: "0.4rem", display: "inline-flex", width: "auto" }}>
              {(["manuel", "automatique"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  className={o.suiviParDefaut === m ? "segment actif" : "segment"}
                  aria-pressed={o.suiviParDefaut === m}
                  disabled={occupe !== null}
                  onClick={() => modifier({ suiviParDefaut: m }, `Suivi par défaut : ${m}.`)}
                >
                  {m === "manuel" ? "Manuel" : "Automatique"}
                </button>
              ))}
            </span>
          </span>
        </div>
        {reel && (
          <label className="champ-jours">
            Vérifier la boîte toutes les
            <input
              type="number"
              min={15}
              max={3600}
              defaultValue={o.intervalleS}
              aria-label="Intervalle de vérification, en secondes"
              disabled={occupe !== null}
              onBlur={(e) => {
                const v = Number(e.target.value);
                if (v !== o.intervalleS) modifier({ intervalleS: v }, `Vérification toutes les ${v} secondes.`);
              }}
            />
            secondes
          </label>
        )}
      </div>
    </section>
  );
}

// Boîte réelle : les personnes qui peuvent être invitées.
function Equipe() {
  const { etat, agir, occupe } = useApp();
  const [courriel, setCourriel] = useState("");
  const [nom, setNom] = useState("");
  const [role, setRole] = useState("");
  if (!etat) return null;
  const ajouter = async () => {
    const ok = await agir("equipe", () => api.ajouterMembre({ courriel, nom, role }), "Membre ajouté à l'équipe.");
    if (ok) {
      setCourriel("");
      setNom("");
      setRole("");
    }
  };
  return (
    <section className="carte">
      <h2>Équipe</h2>
      <p className="secondaire">
        Seules ces personnes peuvent être invitées : l'IA ne retient que les adresses de cette liste. Les invitations leur sont réellement
        envoyées (après votre accord) : utiliser des adresses de test que vous consultez.
      </p>
      <ul className="liste-reponses">
        {etat.utilisateurs.map((u) => (
          <li key={u.courriel}>
            <Personne courriel={u.courriel} details={<span className="secondaire petit">{u.courriel}{u.role ? ` · ${u.role}` : ""}</span>} />
            {u.courriel !== etat.proprietaire && (
              <button
                className="bouton bouton-discret"
                disabled={occupe !== null}
                onClick={() => void agir("equipe", () => api.retirerMembre(u.courriel), "Membre retiré de l'équipe.")}
              >
                Retirer
              </button>
            )}
          </li>
        ))}
      </ul>
      <div className="formulaire">
        <div className="deux-colonnes" style={{ gridTemplateColumns: "1fr 1fr" }}>
          <label>
            <span className="etiquette">Adresse courriel</span>
            <input type="email" value={courriel} onChange={(e) => setCourriel(e.target.value)} placeholder="sarah.test@exemple.com" />
          </label>
          <label>
            <span className="etiquette">Nom</span>
            <input type="text" value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Sarah Bouchard" />
          </label>
        </div>
        <label>
          <span className="etiquette">Rôle (facultatif)</span>
          <input type="text" value={role} onChange={(e) => setRole(e.target.value)} placeholder="Finances" />
        </label>
        <div className="rangee-boutons">
          <button className="bouton bouton-secondaire" disabled={occupe !== null || !courriel.trim()} onClick={() => void ajouter()}>
            Ajouter à l'équipe
          </button>
        </div>
      </div>
    </section>
  );
}
