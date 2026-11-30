// Configuration du compte courriel de la boîte réelle : Gmail, Outlook.com,
// Microsoft 365 ou autre fournisseur. La connexion est testée (sans rien
// envoyer) avant d'enregistrer le compte sur cet ordinateur.

import { useEffect, useState } from "react";
import { api } from "../api";
import type { EtatConnexionMicrosoft, FournisseurCourriel, ResumeCompte } from "../types";

const FOURNISSEURS: { id: FournisseurCourriel; libelle: string }[] = [
  { id: "gmail", libelle: "Gmail" },
  { id: "outlook", libelle: "Outlook.com (personnel)" },
  { id: "microsoft365", libelle: "Microsoft 365 (entreprise)" },
  { id: "autre", libelle: "Autre" },
];

const microsoft = (f: FournisseurCourriel) => f === "outlook" || f === "microsoft365";

export function ConfigurationCompte(props: {
  compte: ResumeCompte | null;
  surEnregistre: () => void;
  surAnnuler?: () => void;
}) {
  const c = props.compte;
  const [fournisseur, setFournisseur] = useState<FournisseurCourriel>(c?.fournisseur ?? "gmail");
  const [adresse, setAdresse] = useState(c?.adresse ?? "");
  const [nom, setNom] = useState(c?.nom ?? "");
  const [motDePasse, setMotDePasse] = useState("");
  const [imapHote, setImapHote] = useState(c?.fournisseur === "autre" ? c.imapHote : "");
  const [imapPort, setImapPort] = useState(String(c?.fournisseur === "autre" ? c.imapPort : 993));
  const [smtpHote, setSmtpHote] = useState(c?.fournisseur === "autre" ? c.smtpHote : "");
  const [smtpPort, setSmtpPort] = useState(String(c?.fournisseur === "autre" ? c.smtpPort : 465));
  const [clientId, setClientId] = useState("");
  const [clientIdFourni, setClientIdFourni] = useState(false);
  const [ms, setMs] = useState<EtatConnexionMicrosoft | null>(null);
  const [occupe, setOccupe] = useState<string | null>(null);
  const [message, setMessage] = useState<{ texte: string; erreur: boolean } | null>(null);
  const [confirmerSuppression, setConfirmerSuppression] = useState(false);

  // Identifiant d'application Microsoft fourni par la configuration (.env).
  useEffect(() => {
    api
      .compte()
      .then((r) => {
        if (r.clientIdMicrosoft) {
          setClientId(r.clientIdMicrosoft);
          setClientIdFourni(true);
        }
        if (r.microsoft) setMs(r.microsoft);
      })
      .catch(() => undefined);
  }, []);

  // Pendant la connexion Microsoft, suivre l'état (l'utilisateur entre le code sur le site de Microsoft).
  useEffect(() => {
    if (ms?.etat !== "en_attente") return;
    const minuterie = setInterval(() => {
      api
        .etatMicrosoft()
        .then((e) => {
          setMs(e);
          if (e?.etat === "reussie" && e.adresse) setAdresse((a) => a || e.adresse!);
        })
        .catch(() => undefined);
    }, 3000);
    return () => clearInterval(minuterie);
  }, [ms?.etat]);

  const memeCompteMicrosoft = c?.microsoftConnecte && c.fournisseur === fournisseur;
  const motDePasseGarde = c?.motDePasseEnregistre && c.fournisseur === fournisseur && c.adresse === adresse.trim().toLowerCase();

  async function executer(cle: string, action: () => Promise<void>) {
    setOccupe(cle);
    setMessage(null);
    try {
      await action();
    } catch (e) {
      setMessage({ texte: e instanceof Error ? e.message : String(e), erreur: true });
    } finally {
      setOccupe(null);
    }
  }

  const enregistrer = () =>
    executer("enregistrer", async () => {
      await api.enregistrerCompte({ fournisseur, adresse, nom, motDePasse, imapHote, imapPort, smtpHote, smtpPort });
      setMessage({ texte: "Connexion vérifiée et compte enregistré. Aucun courriel n'a été envoyé.", erreur: false });
      props.surEnregistre();
    });

  const supprimer = () =>
    executer("supprimer", async () => {
      await api.supprimerCompte();
      props.surEnregistre();
    });

  const connecterMicrosoft = () =>
    executer("microsoft", async () => {
      setMs(await api.connexionMicrosoft(clientId));
    });

  return (
    <div className="carte">
      <h2>{c ? "Modifier le compte courriel" : "Configurer mon compte courriel"}</h2>
      <p className="secondaire">
        L'assistant lira cette boîte et pourra envoyer les invitations depuis elle. La connexion est testée sans rien envoyer.
        Conseil : utiliser un compte créé pour les essais, car le texte des courriels reçus est analysé par Gemini.
      </p>

      <div className="segments" role="group" aria-label="Fournisseur">
        {FOURNISSEURS.map((f) => (
          <button
            key={f.id}
            type="button"
            className={fournisseur === f.id ? "segment actif" : "segment"}
            aria-pressed={fournisseur === f.id}
            onClick={() => {
              setFournisseur(f.id);
              setMessage(null);
            }}
          >
            {f.libelle}
          </button>
        ))}
      </div>

      <div className="formulaire">
        {fournisseur === "gmail" && (
          <div className="aide">
            Gmail demande un <strong>mot de passe d'application</strong> (le mot de passe du compte ne fonctionne pas) :
            <ol className="etapes">
              <li>Compte Google, Sécurité : activer la validation en deux étapes.</li>
              <li>
                Ouvrir{" "}
                <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer">
                  myaccount.google.com/apppasswords
                </a>
                , créer un mot de passe (nom : « Assistant réunions »), puis copier les 16 lettres ci-dessous.
              </li>
            </ol>
          </div>
        )}
        {microsoft(fournisseur) && (
          <div className="aide">
            Microsoft n'accepte plus de mot de passe pour lire et envoyer des courriels depuis une autre application : la connexion se
            fait sur le site de Microsoft. Il faut l'<strong>identifiant d'une application</strong> inscrite dans Microsoft Entra (voir le
            README, section « Boîte réelle »).
            {fournisseur === "microsoft365" &&
              " Pour un compte d'entreprise, l'administrateur doit permettre l'envoi SMTP authentifié pour la boîte et peut devoir approuver l'application."}
          </div>
        )}

        {microsoft(fournisseur) && (
          <>
            <label>
              <span className="etiquette">Identifiant d'application (Microsoft Entra)</span>
              <input
                type="text"
                value={clientId}
                placeholder="00000000-0000-0000-0000-000000000000"
                onChange={(e) => {
                  setClientId(e.target.value);
                  setClientIdFourni(false);
                }}
              />
              {clientIdFourni && <span className="aide">Fourni par la configuration de l'application.</span>}
            </label>
            {ms?.etat === "en_attente" ? (
              <div className="compte-actuel" aria-live="polite">
                <span>
                  1. Ouvrir{" "}
                  <a href={ms.adresseVerification} target="_blank" rel="noreferrer">
                    {ms.adresseVerification}
                  </a>
                </span>
                <span>
                  2. Entrer ce code : <span className="code-microsoft">{ms.codeUtilisateur}</span>
                </span>
                <span className="secondaire">3. Se connecter avec le compte à utiliser, puis accepter. En attente de Microsoft…</span>
                <button
                  type="button"
                  className="bouton bouton-discret"
                  onClick={() => void api.annulerMicrosoft().then(() => setMs(null))}
                >
                  Annuler
                </button>
              </div>
            ) : (
              <div className="rangee-boutons">
                <button
                  type="button"
                  className="bouton bouton-secondaire"
                  disabled={occupe !== null || !clientId.trim()}
                  onClick={() => void connecterMicrosoft()}
                >
                  {ms?.etat === "reussie" || memeCompteMicrosoft ? "Se reconnecter avec Microsoft" : "Se connecter avec Microsoft"}
                </button>
                {ms?.etat === "reussie" && <span className="aide">Connecté à Microsoft{ms.adresse ? ` : ${ms.adresse}` : ""}.</span>}
                {ms?.etat !== "reussie" && memeCompteMicrosoft && <span className="aide">Connexion Microsoft déjà enregistrée.</span>}
                {ms?.etat === "echec" && <span className="texte-erreur">{ms.erreur}</span>}
              </div>
            )}
          </>
        )}

        <label>
          <span className="etiquette">Adresse courriel</span>
          <input type="email" value={adresse} autoComplete="username" onChange={(e) => setAdresse(e.target.value)} placeholder="mon.test@gmail.com" />
        </label>
        <label>
          <span className="etiquette">Nom affiché (organisateur des invitations)</span>
          <input type="text" value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Camille Tremblay" />
        </label>

        {!microsoft(fournisseur) && (
          <label>
            <span className="etiquette">{fournisseur === "gmail" ? "Mot de passe d'application (16 lettres)" : "Mot de passe"}</span>
            <input
              type="password"
              value={motDePasse}
              autoComplete="new-password"
              onChange={(e) => setMotDePasse(e.target.value)}
              placeholder={motDePasseGarde ? "Laisser vide pour garder le mot de passe enregistré" : ""}
            />
          </label>
        )}

        {fournisseur === "autre" && (
          <>
            <div className="deux-colonnes">
              <label>
                <span className="etiquette">Serveur IMAP (lecture)</span>
                <input type="text" value={imapHote} onChange={(e) => setImapHote(e.target.value)} placeholder="imap.exemple.com" />
              </label>
              <label>
                <span className="etiquette">Port</span>
                <input type="number" value={imapPort} onChange={(e) => setImapPort(e.target.value)} />
              </label>
            </div>
            <div className="deux-colonnes">
              <label>
                <span className="etiquette">Serveur SMTP (envoi)</span>
                <input type="text" value={smtpHote} onChange={(e) => setSmtpHote(e.target.value)} placeholder="smtp.exemple.com" />
              </label>
              <label>
                <span className="etiquette">Port</span>
                <input type="number" value={smtpPort} onChange={(e) => setSmtpPort(e.target.value)} />
              </label>
            </div>
            <span className="aide">Ports usuels : IMAP 993; SMTP 465 (connexion chiffrée) ou 587 (STARTTLS).</span>
          </>
        )}

        {c?.source === "env" && (
          <p className="aide">Le compte actuel vient du fichier Projet/.env. L'enregistrer ici le remplace sur cet ordinateur.</p>
        )}

        <div className="rangee-boutons">
          <button
            type="button"
            className="bouton bouton-principal"
            disabled={occupe !== null || (microsoft(fournisseur) && ms?.etat !== "reussie" && !memeCompteMicrosoft)}
            onClick={() => void enregistrer()}
          >
            {occupe === "enregistrer" ? "Test de la connexion…" : "Tester et enregistrer"}
          </button>
          {props.surAnnuler && (
            <button type="button" className="bouton bouton-discret" onClick={props.surAnnuler} disabled={occupe !== null}>
              Annuler
            </button>
          )}
          {c?.source === "ecran" &&
            (confirmerSuppression ? (
              <span className="confirmation-ecart">
                Retirer ce compte de cet ordinateur ?
                <button type="button" className="bouton bouton-danger" onClick={() => void supprimer()}>
                  Oui, retirer
                </button>
                <button type="button" className="bouton bouton-discret" onClick={() => setConfirmerSuppression(false)}>
                  Non
                </button>
              </span>
            ) : (
              <button type="button" className="bouton bouton-discret" onClick={() => setConfirmerSuppression(true)} disabled={occupe !== null}>
                Retirer le compte
              </button>
            ))}
        </div>
        {message && (
          <p className={message.erreur ? "message-erreur" : "aide"} role={message.erreur ? "alert" : "status"}>
            {message.texte}
          </p>
        )}
      </div>
    </div>
  );
}
