// Erreur prévue par les règles de l'assistant (requête invalide, action
// impossible dans l'état actuel). Le serveur la renvoie avec son code HTTP.
export class ErreurMetier extends Error {
  // details : données renvoyées avec l'erreur (par exemple les destinataires
  // d'un courriel qui attend l'accord de l'utilisateur).
  constructor(message: string, readonly statut = 400, readonly details?: Record<string, unknown>) {
    super(message);
    this.name = "ErreurMetier";
  }
}

// Le quota de Gemini est épuisé pour longtemps (par exemple le quota quotidien
// du niveau gratuit) : inutile d'essayer les courriels suivants.
export class ErreurQuota extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ErreurQuota";
  }
}

// La réponse de l'IA est inutilisable (format invalide, champ manquant).
export class ErreurIA extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ErreurIA";
  }
}
