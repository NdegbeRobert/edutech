// DigiSchool : paiements enregistrés dans Supabase (table payments)
(() => {
  const ecole = sessionStorage.getItem('edutogo-session');
  if (!ecole || !/^[0-9a-f-]{36}$/i.test(ecole)) return;

  const db = window.supabase.createClient(
    'https://tarsguayditwxlribobb.supabase.co',
    'sb_publishable_KCSEDdkaO-Lkg4teEwk1iQ_4wbIAh_1',
    { auth: { storageKey: 'digischool-auth' } }
  );

  const bandeau = document.createElement('p');
  bandeau.setAttribute('role', 'status');
  bandeau.style.cssText = 'font-size:.85rem;color:var(--mut);margin-bottom:12px';
  document.querySelector('[data-v="Paiements"]').prepend(bandeau);
  const dire = (texte) => { bandeau.textContent = texte; };

  const table = () => db.from('payments');
  const verifier = (r) => { if (r.error) throw r.error; return r; };

  async function lire() {
    const tout = [];
    for (let debut = 0; ; debut += 1000) {
      const { data } = verifier(await table().select('id,eleve_numero,montant,mode,paye_le,annee_archive')
        .eq('establishment_id', ecole).order('paye_le').order('id').range(debut, debut + 999));
      tout.push(...data);
      if (data.length < 1000) return tout;
    }
  }

  async function envoyer(p) {
    const r = await table().insert({
      id: p.uid, establishment_id: ecole, eleve_numero: p.id,
      montant: p.montant, mode: p.mode, paye_le: p.date || new Date().toISOString()
    });
    // 23505 : déjà envoyé. 23503 : élève pas encore en ligne, on réessaiera.
    if (r.error && r.error.code === '23503') return false;
    if (r.error && r.error.code !== '23505') throw r.error;
    return true;
  }

  const oter = (p) => { const i = pays.indexOf(p); if (i >= 0) pays.splice(i, 1); };

  async function comparer() {
    const { data: { session } } = await db.auth.getSession();
    if (!session) throw new Error('session expirée, déconnectez-vous puis reconnectez-vous');

    const distant = new Map((await lire()).map((r) => [r.id, r]));
    const base = prefs.syncPay || (prefs.syncPay = {});
    let change = false, attente = 0;

    for (const p of [...pays]) {
      const r = p.uid && distant.get(p.uid);
      if (r) {
        if (r.annee_archive) { oter(p); delete base[p.uid]; change = true; }
        else base[p.uid] = 1;
      } else if (p.uid && base[p.uid]) { // supprimé sur un autre appareil
        oter(p); delete base[p.uid]; change = true;
      } else if (prefs.sync && prefs.sync[p.id] !== undefined) { // nouveau, élève déjà en ligne
        p.uid = p.uid || crypto.randomUUID();
        save();
        if (await envoyer(p)) base[p.uid] = 1; else attente++;
      } else attente++;
    }

    for (const [uid, r] of distant) {
      if (r.annee_archive || pays.some((p) => p.uid === uid)) continue;
      if (base[uid]) { // retiré ici : supprimé ou archivé
        const archive = eleves.flatMap((e) => e.archives || [])
          .find((a) => (a.pays || []).some((p) => p.uid === uid));
        const res = verifier(await (archive
          ? table().update({ annee_archive: archive.annee })
          : table().delete()
        ).eq('establishment_id', ecole).eq('id', uid).select('id'));
        if (!res.data.length) throw new Error('action refusée pour ce compte');
        delete base[uid];
      } else if (find(r.eleve_numero)) { // ajouté ailleurs
        pays.push({ uid, id: r.eleve_numero, montant: r.montant, mode: r.mode, date: r.paye_le });
        base[uid] = 1;
        change = true;
      }
    }

    for (const uid of Object.keys(base)) {
      if (!distant.has(uid) && !pays.some((p) => p.uid === uid)) delete base[uid];
    }
    if (change) pays.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
    return { change, attente };
  }

  let occupe = false, encore = false, minuterie;
  async function synchroniser(demarrage) {
    if (occupe) { encore = true; return; }
    occupe = true;
    try {
      const { change, attente } = await comparer();
      save();
      dire(attente ? attente + ' paiement(s) en attente d’envoi.' : 'Paiements synchronisés.');
      if (change && demarrage) { location.reload(); return; }
      if (change) render();
      else if (attente) minuterie = setTimeout(synchroniser, 5000);
    } catch (err) {
      save();
      dire('Paiements non synchronisés : ' + err.message);
    }
    occupe = false;
    if (encore) { encore = false; synchroniser(); }
  }

  const base = render;
  render = () => {
    base();
    clearTimeout(minuterie);
    minuterie = setTimeout(synchroniser, 1200);
  };
  addEventListener('focus', () => synchroniser());
  addEventListener('online', () => synchroniser());
  dire('Synchronisation des paiements…');
  setTimeout(() => synchroniser(true), 1500);
})();
