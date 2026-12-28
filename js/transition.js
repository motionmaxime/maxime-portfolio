/* TRANSITIONS ENTRE LES PAGES (View Transitions, fonction native du navigateur)
   - Clic sur une vidéo : elle glisse jusqu'à sa place dans l'étude de cas, et l'inverse au retour.
   - Menu ouvert sur téléphone : il remonte comme un rideau et découvre la nouvelle page.
   - Ailleurs : la nouvelle page pousse l'ancienne vers le haut (vers le bas quand on revient).
   Chargé dans le <head> : doit être prêt avant le premier affichage. Navigateur trop ancien : page normale.
   Vitesse et courbe : css/theme.css. Mouvements : css/style.css, partie TRANSITIONS. */
(function () {
  const root = document.documentElement;
  const slug = (url) => (new URL(url, location.href).pathname.split("/").pop() || "index").replace(".html", "");
  const here = slug(location.href);
  const visible = (element) => {
    const box = element?.getBoundingClientRect();
    return box?.width && box.bottom > 60 && box.top < innerHeight - 60 ? element : null;
  };
  // La vidéo (ou l'image) du projet « name » dans cette page
  const find = (name) => visible(document.querySelector(
    here === name ? "button.case__media video" : `.project[id="${name}"] video, .work[id="${name}"] video, .next a.case__media[href$="/${name}.html"] img`));
  const clean = () => {
    delete root.dataset.transition;
    delete root.dataset.leaving;
    document.querySelectorAll("video, .case__media img").forEach((element) => element.style.removeProperty("view-transition-name"));
  };
  const save = (value) => { try { sessionStorage.setItem("transition", value); } catch { /* stockage bloqué : simple glissement */ } };

  /* Position de lecture : mémorisée pour chaque étape de l'historique, et remise AVANT la transition.
     Sans ça, le navigateur montre d'abord le haut de la page, puis descend. */
  const steps = window.navigation;
  let step = steps?.currentEntry?.key;
  steps?.addEventListener("currententrychange", () => { step = steps.currentEntry?.key; });
  addEventListener("pagehide", () => {
    try { if (step) sessionStorage.setItem(`scroll-${step}`, scrollY); } catch { /* idem */ }
  });
  function restore() {
    if (!["traverse", "reload"].includes(steps?.activation?.navigationType)) {
      // Lien vers un endroit précis (index.html#about) : la page arrive directement dessus
      const target = location.hash && document.getElementById(location.hash.slice(1));
      if (target) scrollTo({ top: target.getBoundingClientRect().top + scrollY, behavior: "instant" });
      return;
    }
    let position = null;
    try { position = sessionStorage.getItem(`scroll-${step}`); } catch { /* idem */ }
    if (position === null) return;
    scrollTo({ top: Number(position), behavior: "instant" });
    root.dataset.restored = "";                  // les textes déjà lus ne remontent pas une deuxième fois
  }

  // On quitte la page : la vidéo commune est repérée et mémorisée
  addEventListener("pageswap", (event) => {
    save("");
    if (!event.viewTransition || !event.activation) return;
    root.dataset.leaving = "";
    if (document.querySelector(".header.is-open")) return save('"menu"');   // téléphone : menu ouvert
    const next = slug(event.activation.entry.url);
    const name = find(next) ? next : here;
    const media = find(name);
    if (!media) return;
    media.style.viewTransitionName = "media";
    save(JSON.stringify({ name, time: media.currentTime || 0 }));
  });

  // On arrive sur la page : même vidéo si elle est visible, sinon glissement
  let first = true;
  addEventListener("pagereveal", (event) => {
    clean();
    const fresh = first;
    if (first) { step = steps?.currentEntry?.key; restore(); }   // page gardée en mémoire : elle est déjà au bon endroit
    first = false;
    if (!event.viewTransition) return;
    let shared = null;
    try { shared = JSON.parse(sessionStorage.getItem("transition") || "null"); } catch { /* idem */ }
    const media = shared?.name && find(shared.name);
    const { from, entry } = window.navigation?.activation || {};
    const back = event.viewTransition && from && entry && from.index > entry.index;
    root.dataset.transition = media ? "media" : shared === "menu" ? "menu" : back ? "back" : "forward";
    if (media) {
      media.style.viewTransitionName = "media";
      // La vidéo reprend là où elle en était
      if (fresh && shared.time && media.dataset.src) {
        const resume = () => { media.currentTime = shared.time; };
        if (!media.src) media.src = media.dataset.src;
        if (media.readyState) resume(); else media.addEventListener("loadedmetadata", resume, { once: true });
      }
    }
    event.viewTransition.finished.finally(clean);
  });
})();
