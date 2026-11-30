// Premier écran : connecter son compte courriel (le configurer s'il ne l'est
// pas, ou le modifier), ou essayer la démo.

import { useState } from "react";
import { api } from "../api";
import { Logo } from "../composants/communs";
import { ConfigurationCompte } from "../composants/ConfigurationCompte";
import { useInstallation } from "../installation";
import type { Session } from "../types";

const NOMS_FOURNISSEURS = { gmail: "Gmail", outlook: "Outlook.com", microsoft365: "Microsoft 365", autre: "IMAP et SMTP" };

export function Connexion(props: { session: Session; surConnexion: () => Promise<void> }) {
  const [occupe, setOccupe] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [edition, setEdition] = useState(false);
  const installation = useInstallation();
  const compte = props.session.compte;

  async function connecter(id: "demo" | "courriel") {
    setOccupe(id);
    setMessage(null);
    try {
      if (id === "demo") await api.demarrerDemo();
      else await api.connecterBoite();
      await props.surConnexion();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setOccupe(null);
    }
  }

  return (
    <div className="connexion">
      <div className="connexion-carte">
        <div className="connexion-marque">
          <Logo taille={56} />
          <div>
            <h1>Assistant de planification de réunions</h1>
            <p className="secondaire">Il lit vos courriels, repère les demandes de réunion, trouve un moment libre pour l'équipe et envoie les invitations. Vous gardez toujours le dernier mot.</p>
          </div>
        </div>

        <h2 className="connexion-titre">Votre compte courriel</h2>
        {compte && !edition ? (
          <div className="compte-actuel">
            <div>
              <strong>{compte.adresse}</strong>
              <div className="secondaire petit">
                {NOMS_FOURNISSEURS[compte.fournisseur]} · {compte.nom}
                {compte.source === "env" ? " · configuré dans Projet/.env" : ""}
              </div>
            </div>
            <div className="rangee-boutons">
              <button
                className="bouton bouton-principal"
                onClick={() => void connecter("courriel")}
                disabled={occupe !== null || !props.session.iaReelle}
              >
                {occupe === "courriel" ? "Connexion et lecture de la boîte…" : "Se connecter à ma boîte"}
              </button>
              <button className="bouton bouton-secondaire" onClick={() => setEdition(true)} disabled={occupe !== null}>
                Modifier le compte
              </button>
            </div>
            {props.session.envoiAutomatique && (
              <p className="message-erreur">
                Envoi automatique activé : à la connexion, les propositions seront confirmées et les invitations envoyées sans vous
                demander. Le désactiver dans Paramètres, section « Automatisation ».
              </p>
            )}
            {!props.session.iaReelle && (
              <p className="aide">La boîte réelle exige Gemini : ajouter GEMINI_API_KEY dans Projet/.env, puis redémarrer.</p>
            )}
          </div>
        ) : (
          <ConfigurationCompte
            compte={compte}
            surEnregistre={() => {
              setEdition(false);
              void props.surConnexion();
            }}
            surAnnuler={compte ? () => setEdition(false) : undefined}
          />
        )}
        <p className="aide">
          <strong>Aucune invitation n'est envoyée sans votre accord.</strong> Avant chaque envoi, l'application affiche les destinataires et
          attend votre confirmation. Les automatisations (confirmer et envoyer seul, replanifier seul…) sont désactivées par défaut et se
          règlent dans Paramètres.
        </p>

        <div className="separateur"><span>ou</span></div>

        <button className="bouton bouton-principal bouton-large" onClick={() => void connecter("demo")} disabled={occupe !== null}>
          {occupe === "demo" ? "Préparation de la démo…" : "Essayer la démo, sans compte"}
        </button>
        <p className="aide centre">
          La démo utilise une PME fictive de 5 employés : 30 courriels et leurs calendriers. Aucune donnée réelle, aucun courriel envoyé.
          {props.session.iaReelle ? " Les courriels sont lus par Gemini." : " L'IA est simulée (aucune clé Gemini configurée)."}
        </p>

        {message && <p className="message-erreur" role="alert">{message}</p>}

        {!installation.installee && (
          <div className="installation">
            {installation.possible ? (
              <button className="bouton bouton-secondaire" onClick={() => void installation.installer()}>
                Installer l'application sur cet ordinateur
              </button>
            ) : (
              <p className="aide centre">Pour l'installer comme logiciel : dans Chrome ou Edge, menu ⋮, puis « Installer l'application ».</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
