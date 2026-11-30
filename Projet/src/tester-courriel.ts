// Vérifie la boîte réelle sans rien envoyer : connexion IMAP et SMTP,
// courriels visibles et équipe configurée.
// Commande : npm run tester-courriel

import { lireCompte } from "./compte";
import { configCourriel } from "./config";
import { ConnecteurCourriel, DOSSIER_LOCAL } from "./connecteur-courriel";

const compte = lireCompte();
if (!compte) {
  console.log("Aucun compte courriel configuré.");
  console.log("Le configurer depuis l'écran d'accueil (« Configurer mon compte »), ou dans Projet/.env (voir le README, section « Boîte réelle »).");
  process.exit(1);
}

console.log(`Compte        : ${compte.adresse} (${compte.fournisseur}; configuré ${compte.source === "ecran" ? "depuis l'écran" : "dans .env"})`);
console.log(`IMAP          : ${compte.imapHote}:${compte.imapPort}`);
console.log(`SMTP          : ${compte.smtpHote}:${compte.smtpPort}`);
console.log(`Connexion     : ${compte.microsoft ? "Microsoft (OAuth)" : "mot de passe"}`);
console.log(`Fuseau        : ${configCourriel.fuseau}`);
console.log(`Données       : ${DOSSIER_LOCAL}`);

try {
  const connecteur = new ConnecteurCourriel(compte);
  await connecteur.verifier();
  console.log("Connexion IMAP et SMTP : OK (aucun courriel envoyé)");
  const nouveaux = await connecteur.nouveauxCourriels();
  console.log(`Courriels à lire        : ${nouveaux.length} (reçus depuis la première connexion, pas encore traités)`);
  for (const c of nouveaux.slice(0, 5)) console.log(`  - ${c.date}  ${c.de}  « ${c.objet} »${c.enReponseA ? "  (réponse à une invitation)" : ""}`);
  const cal = await connecteur.lireCalendriers();
  console.log(`Équipe (${cal.utilisateurs.length}) :`);
  for (const u of cal.utilisateurs) console.log(`  - ${u.nom} <${u.courriel}>${u.role ? `, ${u.role}` : ""}`);
  if (cal.utilisateurs.length < 2) {
    console.log("Attention : ajouter au moins un autre membre (Paramètres, « Équipe »), sinon personne ne peut être invité.");
  }
  console.log("Boîte réelle prête.");
} catch (e) {
  console.log(`Échec : ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
}
