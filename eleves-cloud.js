// DigiSchool : élèves enregistrés dans Supabase (table students)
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
  document.querySelector('[data-v="Élèves"]').prepend(bandeau);
  const dire = (texte) => { bandeau.textContent = texte; };

  const cle = (e) => JSON.stringify([e.nom, e.classe, e.tel || '']);
  const ligne = (e) => ({ establishment_id: ecole, numero: e.id, nom: e.nom, classe: e.classe, tel: e.tel || null });
  const verifier = (r) => { if (r.error) throw r.error; return r; };
  const table = () => db.from('students');

  async function lire() {
    const tout = [];
    for (let debut = 0; ; debut += 1000) {
      const { data } = verifier(await table().select('numero,nom,classe,tel')
        .eq('establishment_id', ecole).order('numero').range(debut, debut + 999));
      tout.push(...data);
      if (data.length < 1000) return tout;
    }
  }

  function retirer(id) {
    const i = eleves.findIndex((e) => e.id === id);
    if (i >= 0) eleves.splice(i, 1);
    for (let j = pays.length - 1; j >= 0; j--) if (pays[j].id === id) pays.splice(j, 1);
  }

  // Compare trois états : dernière synchro (base), cet appareil, Supabase
  async function comparer() {
    const { data: { session } } = await db.auth.getSession();
    if (!session) throw new Error('session expirée, déconnectez-vous puis reconnectez-vous');

    const distant = new Map((await lire()).map((r) => [r.numero, r]));
    const base = prefs.sync || (prefs.sync = {});
    let change = false;
    let libre = Math.max(0, ...distant.keys(), ...eleves.map((e) => e.id));

    for (const e of [...eleves]) {
      const r = distant.get(e.id);
      const avant = base[e.id];
      if (avant === undefined) {
        if (r && cle(r) === cle(e)) { base[e.id] = cle(e); continue; }
        if (r) { // numéro déjà pris sur un autre appareil
          const ancien = e.id;
          e.id = ++libre;
          pays.forEach((p) => { if (p.id === ancien) p.id = e.id; });
          change = true;
        }
        verifier(await table().insert(ligne(e)));
        base[e.id] = cle(e);
        distant.set(e.id, ligne(e));
      } else if (!r) { // supprimé sur un autre appareil
        retirer(e.id);
        delete base[e.id];
        change = true;
      } else if (cle(e) !== avant) { // modifié ici
        const res = verifier(await table().update(ligne(e))
          .eq('establishment_id', ecole).eq('numero', e.id).select('numero'));
        if (!res.data.length) throw new Error('modification refusée pour ce compte');
        base[e.id] = cle(e);
      } else if (cle(r) !== avant) { // modifié ailleurs
        Object.assign(e, { nom: r.nom, classe: r.classe, tel: r.tel || '' });
        base[e.id] = cle(r);
        change = true;
      }
    }

    for (const [numero, r] of distant) {
      if (eleves.some((e) => e.id === numero)) continue;
      if (base[numero] !== undefined) { // supprimé ici
        const res = verifier(await table().delete()
          .eq('establishment_id', ecole).eq('numero', numero).select('numero'));
        if (!res.data.length) throw new Error('suppression refusée pour ce compte');
        delete base[numero];
      } else { // ajouté ailleurs
        eleves.push({ id: numero, nom: r.nom, classe: r.classe, tel: r.tel || '', notes: [] });
        base[numero] = cle(r);
        change = true;
      }
    }

    for (const numero of Object.keys(base)) {
      const n = Number(numero);
      if (!distant.has(n) && !eleves.some((e) => e.id === n)) delete base[numero];
    }
    return change;
  }

  let occupe = false, encore = false, attente;
  async function synchroniser(demarrage) {
    if (occupe) { encore = true; return; }
    occupe = true;
    try {
      const change = await comparer();
      save();
      dire('Élèves synchronisés.');
      if (change && demarrage) { location.reload(); return; }
      if (change) render();
    } catch (err) {
      save();
      dire('Élèves non synchronisés : ' + err.message);
    }
    occupe = false;
    if (encore) { encore = false; synchroniser(); }
  }

  const base = render;
  render = () => {
    base();
    clearTimeout(attente);
    attente = setTimeout(synchroniser, 400);
  };
  addEventListener('focus', () => synchroniser());
  addEventListener('online', () => synchroniser());
  dire('Synchronisation des élèves…');
  synchroniser(true);
})();
