// Ne lance ni Ollama ni le laboratoire. Le site et la base restent disponibles.
const base = process.env.RESET_LAB_URL || 'http://127.0.0.1:8787';
const ollama = process.env.RESET_OLLAMA_URL || 'http://127.0.0.1:11434';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function api(path, body) {
  const response = await fetch(base + path, {
    ...(body === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    const error = Error(`Laboratoire HTTP ${response.status} : ${await response.text()}`);
    error.status = response.status;
    throw error;
  }
  return response.json();
}
async function main() {
  let state;
  try {
    state = await api('/api/state');
  } catch {
    throw Error('Le site ne répond pas. Aucun programme lancé ou interrompu.');
  }
  if (state.app !== 'reset-laboratoire')
    throw Error('Ce serveur ne correspond pas au laboratoire RESET.');
  const model = state.engine.model;
  let legacyInterval = null;
  let legacy = false;
  try {
    try {
      await api('/api/finish', {});
    } catch (error) {
      if (error.status !== 404) throw error;
      // Compatibilité avec une session déjà lancée avant cette mise à jour.
      // Attendre un creux commun sans redémarrer le serveur ni couper une tâche.
      legacy = true;
      legacyInterval = state.engine.interval;
      if (state.engine.running) await api('/api/settings', { interval: 60000 });
      console.log(
        'Session ancienne : attente d’une pause commune. De nouveaux objets peuvent encore démarrer pendant cette attente.',
      );
    }
    console.log(
      'Les objets en cours vont se terminer (conception et relecture). Gardez cette fenêtre ouverte.',
    );
    console.log('La progression est enregistrée ; le site restera ouvert après l’arrêt du modèle.');
    while (true) {
      state = await api('/api/state');
      if (!legacy && state.engine.running)
        throw Error(
          'La recherche a été relancée depuis le site. Arrêt différé annulé ; modèle conservé.',
        );
      if (!state.engine.busy) break;
      await sleep(500);
    }
    if (legacy) await api('/api/pause', {});
    // Une dernière vérification évite de décharger un modèle volontairement relancé.
    state = await api('/api/state');
    if (state.engine.busy || state.engine.running)
      throw Error('Recherche active : modèle conservé.');
    const response = await fetch(ollama + '/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, keep_alive: 0, stream: false }),
      signal: AbortSignal.timeout(30000),
    }).catch((error) => {
      if (error.cause?.code === 'ECONNREFUSED') return null;
      throw error;
    });
    if (response && !response.ok)
      throw Error(
        `Déchargement Ollama refusé : HTTP ${response.status}. Les chercheurs sont en pause.`,
      );
    if (response) await response.json();
    console.log(
      'Terminé : chercheurs en pause, modèle déchargé ou Ollama déjà fermé. Vous pouvez jouer.',
    );
  } finally {
    if (legacyInterval !== null) {
      try {
        await api('/api/settings', { interval: legacyInterval });
      } catch {
        console.error('Cadence non restaurée automatiquement : vérifiez le réglage dans le site.');
      }
    }
  }
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
