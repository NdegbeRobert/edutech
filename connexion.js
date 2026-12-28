// Connexion du directeur par e-mail et mot de passe
(() => {
  const form = document.getElementById('fLogin');
  const code = form.querySelector('input[aria-label="Code établissement"]');
  const tel = form.querySelector('input[aria-label="Numéro de téléphone"]');
  const mdp = form.querySelector('input[aria-label="Code PIN"]');
  const email = form.querySelector('input[type="email"]');
  const info = form.querySelector('small');
  const bouton = form.querySelector('button:not([type="button"])');
  const bascule = form.querySelector('button.modif');
  const db = window.supabase.createClient(
    'https://tarsguayditwxlribobb.supabase.co',
    'sb_publishable_KCSEDdkaO-Lkg4teEwk1iQ_4wbIAh_1',
    { auth: { storageKey: 'digischool-auth' } }
  );

  // Le mode connexion est celui où l'ancien champ "code" est demandé
  let connexion = false;
  function adapter() {
    connexion = !code.hidden;
    mdp.hidden = !connexion;
    mdp.required = connexion;
    if (!connexion) return;
    code.hidden = true; code.required = false;
    tel.hidden = true; tel.required = false;
    email.hidden = false; email.required = true;
    mdp.placeholder = 'Mot de passe';
    mdp.setAttribute('aria-label', 'Mot de passe');
    mdp.removeAttribute('inputmode');
    info.textContent = 'Connectez-vous avec votre e-mail et votre mot de passe.';
    info.style.color = '';
  }
  bascule.addEventListener('click', adapter);
  adapter();

  // Intercepte l'envoi avant l'ancien système, seulement en mode connexion
  document.addEventListener('submit', async (ev) => {
    if (ev.target !== form || !connexion) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    bouton.disabled = true;
    info.style.color = '';
    info.textContent = 'Connexion…';
    try {
      const { data, error } = await db.auth.signInWithPassword({
        email: email.value.trim().toLowerCase(),
        password: mdp.value
      });
      if (error) throw new Error('E-mail ou mot de passe incorrect.');

      const profil = await db.from('profiles')
        .select('establishment_id').eq('id', data.user.id).maybeSingle();
      if (profil.error) throw profil.error;
      const id = profil.data?.establishment_id;
      if (!id) throw new Error('Aucun établissement lié à ce compte.');

      const etab = await db.from('establishments')
        .select('name').eq('id', id).maybeSingle();
      const nom = etab.data?.name || '';

      // Données locales séparées pour chaque établissement
      if (!localStorage.getItem('edutogo:' + id)) {
        localStorage.setItem('edutogo:' + id, JSON.stringify({
          v: 2, eleves: [], pays: [],
          prefs: { color: 'bleu', theme: '', ecole: nom, frais: {} }
        }));
      }
      sessionStorage.setItem('edutogo-session', id);
      location.reload();
    } catch (e) {
      await db.auth.signOut({ scope: 'local' });
      info.style.color = '#ff8093';
      info.textContent = e.message;
    } finally {
      bouton.disabled = false;
    }
  }, true);

  // Après "Se déconnecter", on ferme aussi la session Supabase
  if (!sessionStorage.getItem('edutogo-session')) {
    db.auth.signOut({ scope: 'local' });
  }
})();
