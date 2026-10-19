// Lecture de la boîte de réception : bouton et progression.

import { api } from "../api";
import { useApp } from "../contexte";

function resumer(d: { reunionsDetectees: string[]; courrielsSansRapport: number; reponsesTraitees: number }): string {
  const pluriel = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`;
  const parties = [
    d.reunionsDetectees.length ? pluriel(d.reunionsDetectees.length, "demande de réunion", "demandes de réunion") : "",
    d.courrielsSansRapport ? pluriel(d.courrielsSansRapport, "courriel sans rapport", "courriels sans rapport") : "",
    d.reponsesTraitees ? pluriel(d.reponsesTraitees, "réponse de participant", "réponses de participants") : "",
  ].filter(Boolean);
  return parties.length ? parties.join(", ") : "aucun courriel lu avec succès";
}

function ErreursLecture({ erreurs }: { erreurs: { courriel: string; message: string }[] }) {
  const causes = [...new Set(erreurs.map((e) => e.message))];
  return (
    <div className="erreurs-lecture" role="alert">
      <strong>
        {erreurs.length === 1 ? "1 courriel n'a pas pu être lu" : `${erreurs.length} courriels n'ont pas pu être lus`}; ils seront repris à la prochaine lecture.
      </strong>
      <p>Cause{causes.length > 1 ? "s" : ""} :</p>
      <ul>
        {causes.slice(0, 3).map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <p className="petit">Pour tester la clé Gemini : <code>npm run tester-gemini</code> dans le dossier Projet.</p>
    </div>
  );
}

export function BarreLecture() {
  const { etat, agir, occupe, session } = useApp();
  if (!etat) return null;
  const p = etat.progression;
  const pourcentage = p.total ? Math.round((100 * p.traites) / p.total) : 0;

  if (p.enCours) {
    return (
      <div className="barre-lecture" aria-live="polite">
        <div className="barre-lecture-texte">
          <span className="pulsation" aria-hidden="true" />
          {session.iaReelle ? "Gemini lit" : "L'assistant lit"} vos courriels : {p.traites} sur {p.total}
        </div>
        <div className="progression" role="progressbar" aria-valuemin={0} aria-valuemax={p.total} aria-valuenow={p.traites}>
          <div style={{ width: `${pourcentage}%` }} />
        </div>
      </div>
    );
  }

  const dernier = p.dernierResultat;
  return (
    <div className="barre-lecture">
      <div className="barre-lecture-texte">
        {dernier ? `Dernière lecture : ${resumer(dernier)}.` : "La boîte de réception n'a pas encore été lue."}
      </div>
      <button className="bouton bouton-secondaire" disabled={occupe !== null} onClick={() => void agir("lecture", () => api.lireCourriels())}>
        {p.erreurs.length ? "Réessayer" : "Lire les nouveaux courriels"}
      </button>
      {p.erreurs.length > 0 && <ErreursLecture erreurs={p.erreurs} />}
    </div>
  );
}
