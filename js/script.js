/* ============================================================
   SCRIPT.JS : comportements communs, sans librairie externe.
   ============================================================ */
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const root = document.documentElement;
/* Tablette et téléphone : même condition que dans theme.css et style.css.
   Rien au survol, pas de curseur, et seule la boucle du showreel se lance toute seule. */
const compactScreen = matchMedia("(max-width: 1024px), (hover: none)");
const compact = compactScreen.matches;
const hasMouse = !compact && matchMedia("(hover: hover) and (pointer: fine)").matches;
// Fenêtre agrandie ou réduite au-delà de la limite : la page se recharge au même endroit
let settling;
compactScreen.addEventListener("change", () => {
  clearTimeout(settling);                        // changement passager (impression, capture d'écran) : on ne fait rien
  settling = setTimeout(() => { if (compactScreen.matches !== compact && !matchMedia("print").matches) location.reload(); }, 300);
});
const saveData = Boolean(navigator.connection?.saveData);     // le visiteur limite ses données
/* Page préparée en arrière-plan (survol d'un lien) : les animations attendent qu'elle soit affichée */
const displayed = document.prerendering ? new Promise((resolve) => document.addEventListener("prerenderingchange", resolve, { once: true })) : Promise.resolve();

/* --- Titres ajustés à la largeur de leurs colonnes ----------- */
function fitTitles() {
  $$("[data-fit]").forEach((title) => {
    title.style.fontSize = "";
    if (getComputedStyle(title).whiteSpace !== "nowrap") return;   // mobile : retour à la ligne
    const box = title.dataset.fit ? title.closest(".section") : title.parentElement;
    const style = getComputedStyle(box);
    const width = box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const size = parseFloat(getComputedStyle(title).fontSize);
    // data-fit="texte" : prend la taille qu'aurait ce texte, sans l'afficher
    let sample = title;
    if (title.dataset.fit) {
      sample = title.cloneNode(false);
      sample.removeAttribute("data-reveal");
      sample.textContent = title.dataset.fit;
      sample.style.cssText = "position: absolute; visibility: hidden";
      title.after(sample);
    }
    const range = document.createRange();
    range.selectNodeContents(sample);
    // 0.02em : blanc autour de la première et de la dernière lettre
    title.style.fontSize = `${(size * width) / (range.getBoundingClientRect().width - size * 0.02)}px`;
    if (sample !== title) sample.remove();
  });
}

/* --- Image fixe d'une vidéo, tant que la vidéo n'est pas chargée */
const posters = new WeakMap();
function posterOf(video) {
  if (!video.poster) return null;
  if (!posters.has(video)) { const image = new Image(); image.src = video.poster; posters.set(video, image); }
  const image = posters.get(video);
  return image.complete && image.naturalWidth ? image : null;
}

/* --- Vidéos : une seule tourne, si elle couvre 30 % de l'écran  */
let updateVideos = () => {};
function initVideos() {
  const videos = $$(compact ? ".hero__media video" : "video[data-src]");   // tablette, téléphone : le showreel seulement
  const areas = new Map();                       // surface visible de chaque vidéo
  const ambient = new Set(videos.filter((video) => "ambient" in video.dataset));   // petites boucles des études de cas
  const share = parseFloat(getComputedStyle(root).getPropertyValue("--video-play")) || 0.3;
  let hovered = null;
  let current = null;

  // Bouton « Pause background videos » : n'apparaît qu'au clavier
  const switcher = $("[data-still]");
  let stopped = false;
  const mark = () => switcher?.setAttribute("aria-pressed", stopped);
  try { stopped = sessionStorage.getItem("still") === "true"; } catch { /* stockage bloqué */ }
  mark();
  if (!videos.length) switcher?.remove();
  switcher?.addEventListener("click", () => {
    stopped = !stopped;
    try { sessionStorage.setItem("still", stopped); } catch { /* idem */ }
    mark();
    updateVideos();
  });

  const start = (video) => {
    if (!video.src) video.src = video.dataset.src;
    if (!reducedMotion.matches) video.play().catch(() => {});
  };
  updateVideos = () => {
    const paused = stopped || Boolean($(".player")?.open || $(".header.is-open"));  // arrêt demandé, ou le lecteur est ouvert : la page se met en pause
    let best = null;
    const minimum = innerWidth * innerHeight * share;
    areas.forEach((area, video) => {
      // Sur téléphone, une vidéo 16:9 entière couvre moins de 30 % : on la lance si on la voit presque toute
      const enough = area >= minimum || (compact && area >= video.offsetWidth * video.offsetHeight * 0.8);
      if (!ambient.has(video) && enough && area > (areas.get(best) || 0)) best = video;
    });
    if (hovered) best = hovered;
    if (paused) best = null;
    if (current && current !== best) current.pause();
    if (best && (current !== best || best.paused)) start(best);
    current = best;
    ambient.forEach((video) => { if (areas.get(video) > 0 && !paused) start(video); else video.pause(); });
  };

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(({ target, isIntersecting, intersectionRect: { width, height } }) => {
      areas.set(target, isIntersecting ? Math.round(width) * Math.round(height) : 0);
      // Sortie de l'écran : elle montre de nouveau son image fixe, et repartira du début
      if (!isIntersecting && target.currentTime > 0) { target.pause(); if (target.poster) target.load(); else target.currentTime = 0; }
    });
    updateVideos();
  }, { threshold: Array.from({ length: 21 }, (_, index) => index / 20) });
  videos.forEach((video) => observer.observe(video));

  // Un écran à l'avance : le début de la vidéo est déjà là quand elle arrive à l'écran
  if (!compact && !saveData && !reducedMotion.matches) {
    const near = new IntersectionObserver((entries) => entries.forEach(({ target, isIntersecting }) => {
      if (!isIntersecting) return;
      near.unobserve(target);
      if (target.src) return;
      target.preload = "metadata";
      target.src = target.dataset.src;
    }), { rootMargin: "100% 0px" });
    const watch = () => videos.forEach((video) => near.observe(video));
    if (document.readyState === "complete") watch(); else addEventListener("load", watch, { once: true });   // la page d'abord
  }

  // Page Work : la vidéo survolée passe en priorité
  if (hasMouse) {
    $$(".work").forEach((work) => {
      work.addEventListener("pointerenter", () => { hovered = $("video", work); updateVideos(); });
      work.addEventListener("pointerleave", () => { hovered = null; updateVideos(); });
    });
  }
}

/* --- Dernière vidéo : se range sur la grille au scroll -------
   Le mouvement rattrape le scroll en douceur, et ne touche que transform et opacity. */
function initLastVideo() {
  const last = $(".project--last");
  if (!last || compact || reducedMotion.matches) return;
  const link = $(".project__link", last);
  const shadow = $(".project__shadow", last);
  const toc = $(".toc__inner");
  const styles = getComputedStyle(root);
  const distance = parseFloat(styles.getPropertyValue("--last-shrink")) || 0.5;
  const speed = parseFloat(styles.getPropertyValue("--last-follow")) || 8;
  let margin = 0;
  let progress = 0;
  let before = 0;
  let running = false;

  function frame(now) {
    const target = Math.min(Math.max(-last.getBoundingClientRect().top / (innerHeight * distance), 0), 1);
    progress += (target - progress) * (1 - Math.exp((-speed * Math.min(Math.max(now - before, 0), 50)) / 1000));
    before = now;
    if (Math.abs(target - progress) < 0.001) progress = target;
    link.style.transform = `scale(${1 - (progress * 2 * margin) / last.offsetWidth})`;
    shadow.style.opacity = progress;
    toc.style.transform = `translate(${-progress * margin}px, var(--toc-shift))`;
    running = progress !== target;
    if (running) requestAnimationFrame(frame);
  }
  function start() {
    if (running) return;
    running = true;
    before = performance.now();
    requestAnimationFrame(frame);
  }
  function measure() {
    margin = parseFloat(getComputedStyle($(".hero")).paddingLeft);
    start();
  }
  // Ne travaille que lorsque la dernière vidéo est proche de l'écran
  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) { addEventListener("scroll", start, { passive: true }); start(); }
    else { removeEventListener("scroll", start); start(); }
  }).observe(last);
  addEventListener("resize", measure);
  measure();
}

/* --- Couleur du menu : crème ou bleu nuit selon l'image ou la vidéo derrière --- */
function initTone() {
  const items = $$("[data-tone]:not(video, img)");
  const videos = $$("video[data-src], img[data-tone]");
  if (!videos.length) return;
  // Une seule petite copie de chaque vidéo suffit pour tous les textes posés dessus
  const width = 32;
  const height = 18;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const linear = Float32Array.from({ length: 256 }, (_, value) => ((value / 255 + 0.055) / 1.055) ** 2.4);

  /* Lecture des vidéos dans un processus à part (Worker) : le défilement n'est jamais bloqué.
     Navigateur trop ancien : lecture normale, plus bas. */
  let worker = null;
  let answer = null;
  if ("VideoFrame" in window && "OffscreenCanvas" in window) {
    try {
      const code = `const c = new OffscreenCanvas(${width}, ${height}).getContext("2d", { willReadFrequently: true });
        onmessage = ({ data }) => {
          let pixels = null;
          try { c.drawImage(data, 0, 0, ${width}, ${height}); pixels = c.getImageData(0, 0, ${width}, ${height}).data; } catch {}
          data.close();
          postMessage(pixels);
        };`;
      worker = new Worker(URL.createObjectURL(new Blob([code], { type: "text/javascript" })));
      worker.onmessage = ({ data }) => answer?.(data);
      worker.onerror = () => { worker = null; answer?.(null); };
    } catch { worker = null; }
  }
  const read = (video) => new Promise((resolve) => {
    const frame = new VideoFrame(video);
    answer = resolve;
    worker.postMessage(frame, [frame]);
  });

  const stills = new WeakMap();                  // une image fixe n'est lue qu'une fois
  async function copy(video) {
    if (stills.has(video)) return stills.get(video);
    const still = video.tagName === "IMG";
    if (still ? !video.complete || !video.naturalWidth : video.readyState < 2 && !posterOf(video)) return null;
    try {
      if (!still && video.readyState < 2) return copy(posterOf(video));   // pas encore chargée : on lit son image fixe
      if (!still && worker) return await read(video);
      const image = await createImageBitmap(video, { resizeWidth: width, resizeHeight: height, resizeQuality: "low" });
      context.drawImage(image, 0, 0, width, height);
      image.close();
      const pixels = context.getImageData(0, 0, width, height).data;
      if (still) stills.set(video, pixels);
      return pixels;
    } catch { return null; /* fichier ouvert sans serveur : on garde data-tone */ }
  }
  function luminance({ video, image, pixels }, zone) {
    const sourceWidth = video.videoWidth || video.naturalWidth || 16;
    const sourceHeight = video.videoHeight || video.naturalHeight || 9;
    const scale = Math.max(image.width / sourceWidth, image.height / sourceHeight);
    const left = image.left + (image.width - sourceWidth * scale) / 2;
    const top = image.top + (image.height - sourceHeight * scale) / 2;
    const column = (x) => Math.min(Math.max(Math.floor(((x - left) / (sourceWidth * scale)) * width), 0), width - 1);
    const row = (y) => Math.min(Math.max(Math.floor(((y - top) / (sourceHeight * scale)) * height), 0), height - 1);
    let total = 0;
    let count = 0;
    for (let y = row(zone.top); y <= row(zone.bottom); y++) {
      for (let x = column(zone.left); x <= column(zone.right); x++) {
        const i = (y * width + x) * 4;
        total += 0.2126 * linear[pixels[i]] + 0.7152 * linear[pixels[i + 1]] + 0.0722 * linear[pixels[i + 2]];
        count++;
      }
    }
    return total / count;
  }

  let busy = false;
  async function update() {
    if (busy || document.hidden || $(".player")?.open) return;
    busy = true;
    const visible = [];
    videos.forEach((video) => {
      const image = video.getBoundingClientRect();
      if (image.bottom > 0 && image.top < innerHeight) visible.push({ video, image });
    });
    const zones = [];
    items.forEach((item) => {
      const zone = item.getBoundingClientRect();
      if (!zone.width || zone.bottom < 0 || zone.top > innerHeight) return;
      const middle = zone.top + zone.height / 2;
      const center = zone.left + zone.width / 2;
      zones.push({ item, zone, behind: visible.find(({ image }) => image.top <= middle && image.bottom > middle && image.left <= center && image.right > center) });
    });
    for (const entry of new Set(zones.map(({ behind }) => behind))) {
      if (entry) entry.pixels = await copy(entry.video);
    }
    zones.forEach(({ item, zone, behind }) => {
      let tone = "dark";
      if (behind) {
        // 0.19 : seuil où crème et bleu nuit ont le même contraste
        if (behind.pixels) tone = luminance(behind, zone) < (item.dataset.tone === "light" ? 0.22 : 0.16) ? "light" : "dark";
        else tone = behind.video.dataset.tone || "light";
      }
      if (item.dataset.tone !== tone) item.dataset.tone = tone;
    });
    busy = false;
  }
  setInterval(update, 150);
  update();
  displayed.then(update);
}

/* --- Lignes de la grille : élastiques sous la souris ---------- */
function initLines() {
  if (!hasMouse || reducedMotion.matches) return;
  const styles = getComputedStyle(root);
  const setting = (name, fallback) => parseFloat(styles.getPropertyValue(name)) || fallback;
  const reach = setting("--line-reach", 70);
  const spread = setting("--line-spread", 220);
  const tension = setting("--line-tension", 260);
  const damping = setting("--line-bounce", 9);
  // Une ligne traverse toute la page : chaque section n'en montre qu'un morceau.
  // La courbe continue donc derrière les vidéos et d'une section à l'autre.
  const lines = new Map();                       // position horizontale → ligne
  const grids = new Map();                       // section → son dessin
  const active = new Set();                      // seules les lignes en mouvement sont recalculées
  const mouse = { x: 0, y: 0, section: null, moved: false };
  let lastX = null;
  let running = false;
  let before = 0;

  function draw(line, tops) {
    const { x, y, offset, parts } = line;
    parts.forEach((part, section) => {
      const middle = y - (tops?.get(section) ?? 0);
      const start = middle - spread;
      const end = middle + spread;
      if (!offset || !tops || end < 0 || start > part.height) {
        if (part.bent !== false) part.path.setAttribute("d", `M${x} 0V${part.height}`);
        part.bent = false;
        return;
      }
      const top = (start + middle) / 2;
      const bottom = (middle + end) / 2;
      const peak = (x + offset).toFixed(2);
      part.bent = true;                          // ce qui dépasse de la section est coupé par le dessin
      part.path.setAttribute("d", `M${x} ${Math.min(start, 0)}V${start}C${x} ${top} ${peak} ${top} ${peak} ${middle}C${peak} ${bottom} ${x} ${bottom} ${x} ${end}V${Math.max(end, part.height)}`);
    });
  }
  function build(section) {
    let svg = grids.get(section);
    if (!svg) {
      svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("class", "lines");
      svg.setAttribute("aria-hidden", "true");
      grids.set(section, svg);
      section.prepend(svg);
      section.classList.add("has-lines");
    }
    const style = getComputedStyle(section);
    const columns = section.matches(".contact") ? 1 : parseInt(style.getPropertyValue("--grid-columns"), 10);   // Contact : seulement les deux bords
    const margin = parseFloat(style.getPropertyValue("--grid-margin")) * parseFloat(styles.fontSize);
    const width = section.clientWidth - margin * 2;
    const height = section.clientHeight;
    const text = section.querySelector(".legal__row > div")?.getBoundingClientRect();   // Legal et Privacy : pas de ligne au milieu du texte
    svg.replaceChildren();
    lines.forEach((line) => line.parts.delete(section));
    for (let index = 0; index <= columns; index++) {
      // Centrée entre deux colonnes, calée sur les pixels de l'écran. Les deux bords restent à l'intérieur.
      const snap = (value) => Math.round(value * devicePixelRatio) / devicePixelRatio;
      const left = snap(snap(margin + (index * width) / columns) - 0.5);
      const x = Math.min(Math.max(left, margin), margin + width - 1) + 0.5;
      if (text && x > text.left + 1 && x < text.right) continue;
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      svg.append(path);
      if (!lines.has(x)) lines.set(x, { x, y: 0, offset: 0, speed: 0, target: 0, held: false, parts: new Map() });
      const line = lines.get(x);
      line.parts.set(section, { path, height });
      draw(line);
    }
    lines.forEach((line, x) => { if (!line.parts.size) { lines.delete(x); active.delete(line); } });
    if (active.size) wake();
  }

  function release(line) { line.held = false; line.target = 0; }

  function frame(now) {
    // 1. La souris attrape les lignes qu'elle traverse, et les lâche si elle va trop loin
    if (mouse.moved) {
      mouse.moved = false;
      const x = mouse.section ? mouse.x : null;
      const y = mouse.y + scrollY;
      lines.forEach((line) => {
        if (x === null || !line.parts.has(mouse.section)) return line.held && release(line);
        const crossed = lastX !== null && lastX !== x && (lastX - line.x) * (x - line.x) <= 0;
        if (crossed && !line.held) { line.held = true; if (Math.abs(line.offset) < 1) line.y = y; active.add(line); }
        if (!line.held) return;
        if (Math.abs(x - line.x) > reach) return release(line);
        line.target = x - line.x;
        line.y += (y - line.y) * 0.35;
      });
      lastX = x;
    }
    // 2. Ressort amorti, par petits pas réguliers quelle que soit la vitesse de l'écran
    const elapsed = Math.min(Math.max(now - before, 0), 40) / 1000;
    before = now;
    const steps = Math.max(Math.ceil(elapsed / 0.004), 1);
    const dt = elapsed / steps;
    const tops = new Map();                      // positions lues une seule fois, avant de dessiner
    if (active.size) grids.forEach((_, section) => tops.set(section, section.getBoundingClientRect().top + scrollY));
    active.forEach((line) => {
      const strength = line.held ? tension * 5 : tension;
      const drag = line.held ? 45 : damping;
      for (let i = 0; i < steps; i++) {
        line.speed += ((line.target - line.offset) * strength - line.speed * drag) * dt;
        line.offset += line.speed * dt;
      }
      if (!line.held && Math.abs(line.offset) < 0.15 && Math.abs(line.speed) < 4) {
        line.offset = line.speed = 0;
        active.delete(line);
      }
      draw(line, tops);
    });
    running = mouse.moved || [...active].some((line) => !line.held || Math.abs(line.target - line.offset) > 0.1 || Math.abs(line.speed) > 1);
    if (running) requestAnimationFrame(frame);
  }
  function wake() {
    if (running) return;
    running = true;
    before = performance.now();
    requestAnimationFrame(frame);
  }

  const observer = new ResizeObserver((entries) => entries.forEach(({ target }) => build(target)));
  $$(".section").forEach((section) => observer.observe(section));
  addEventListener("pointermove", (event) => {
    mouse.x = event.clientX;
    mouse.y = event.clientY;
    // Au-dessus d'une vidéo, les lignes sont cachées : on ne les touche pas
    mouse.section = event.target.closest?.("[data-cursor]") ? null : event.target.closest?.(".section") || null;
    mouse.moved = true;
    wake();
  }, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => { mouse.section = null; mouse.moved = true; wake(); });
}

/* --- Projets : barre active du sommaire ---------------------- */
function initProjects() {
  const links = $$(".toc__item");
  if (!links.length || compact) return;
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(({ target, isIntersecting }) => {
      if (!isIntersecting) return;
      links.forEach((link) => {
        const current = link.getAttribute("href") === `#${target.id}`;
        link.classList.toggle("is-current", current);
        if (current) link.setAttribute("aria-current", "true");
        else link.removeAttribute("aria-current");
      });
    });
  }, { rootMargin: "-50% 0px" });               // le projet au milieu de l'écran
  $$(".project, .work").forEach((project) => observer.observe(project));
}

/* --- Boutons : chaque lettre est doublée pour rouler au survol */
function rollText(button) {
  if (compact) return;                           // pas de survol : le texte reste simple
  const label = button.firstElementChild;
  if (!label || label.children.length || label.classList.contains("icon")) return;
  const text = label.textContent.trim();
  const line = () => {
    const element = document.createElement("span");
    element.className = "roll__line";
    element.setAttribute("aria-hidden", "true");
    [...text].forEach((letter, index) => {
      const span = document.createElement("span");
      span.textContent = letter === " " ? "\u00a0" : letter;
      span.style.setProperty("--i", index);
      element.append(span);
    });
    return element;
  };
  const name = document.createElement("span");   // lu par les lecteurs d'écran
  name.className = "sr-only";
  name.textContent = text;
  label.classList.add("roll");
  label.replaceChildren(name, line(), line());
}

/* --- Fait suivre un élément à la souris, avec du retard ------ */
function follow(element, speed, adjust) {
  const mouse = { x: -100, y: -100 };           // hors écran avant le premier mouvement
  const position = { x: 0, y: 0 };
  let last = 0;
  let running = false;
  function frame(now) {
    const ease = reducedMotion.matches ? 1 : 1 - Math.exp((-speed * Math.min(Math.max(now - last, 0), 50)) / 1000);
    last = now;
    position.x += (mouse.x - position.x) * ease;
    position.y += (mouse.y - position.y) * ease;
    element.style.transform = `translate3d(${position.x}px, ${position.y}px, 0)`;
    running = Math.abs(mouse.x - position.x) + Math.abs(mouse.y - position.y) > 0.1;
    if (running) requestAnimationFrame(frame);
  }
  addEventListener("pointermove", (event) => {
    mouse.x = event.clientX;
    mouse.y = event.clientY;
    adjust?.(mouse);
    if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); }
  }, { passive: true });
  return { mouse, jump() { Object.assign(position, mouse); element.style.transform = `translate3d(${mouse.x}px, ${mouse.y}px, 0)`; } };
}

/* --- Curseur carré ------------------------------------------- */
function initCursor() {
  if (!hasMouse || !$("[data-cursor]")) return;
  const cursor = document.createElement("div");
  cursor.className = "cursor";
  cursor.setAttribute("aria-hidden", "true");
  cursor.innerHTML = '<div class="cursor__box"><span class="icon"></span></div>';
  document.body.append(cursor);
  const icon = $(".icon", cursor);
  const { mouse } = follow(cursor, parseFloat(getComputedStyle(root).getPropertyValue("--cursor-follow")) || 6);
  let current = null;
  function check(element) {
    let target = element?.closest?.("[data-cursor]") || null;
    if (target?.closest(".works:not(.is-full)")) target = null;   // grille de Work : la bande avec le nom suffit
    if (target === current) return;
    const swap = Boolean(current);               // déjà visible : on passe d'une vidéo à une autre
    current = target;
    cursor.classList.toggle("is-visible", Boolean(target));
    if (!target) return;
    icon.className = `icon icon--cursor-${target.dataset.cursor}`;
    if (!swap) return;                           // première apparition : seulement le carré qui grandit
    void icon.offsetWidth;                       // relance l'animation de l'icône
    icon.classList.add("is-new");
  }
  addEventListener("pointermove", (event) => check(event.target), { passive: true });
  let waiting = false;                           // au scroll : une seule vérification par image
  addEventListener("scroll", () => {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(() => { waiting = false; check(document.elementFromPoint(mouse.x, mouse.y)); });
  }, { passive: true });
}

/* --- Sommaire : aperçu vidéo au survol ----------------------- */
function initPreview() {
  const items = $$(".toc__item");
  if (!hasMouse || !items.length) return;
  const preview = document.createElement("div");
  preview.className = "preview";
  preview.setAttribute("aria-hidden", "true");
  preview.innerHTML = '<div class="preview__box"><video muted loop playsinline></video></div>';
  document.body.append(preview);
  const box = $(".preview__box", preview);
  const video = $("video", preview);
  const { mouse, jump } = follow(preview, 25);
  items.forEach((item) => {
    const source = $(`${item.getAttribute("href")} video`);
    item.addEventListener("pointerenter", (event) => {
      mouse.x = event.clientX;
      mouse.y = event.clientY;
      if (!preview.classList.contains("is-visible")) jump();
      box.style.backgroundImage = `url("${source.poster}")`;
      video.src = source.dataset.src;
      preview.classList.add("is-visible");
      if (!reducedMotion.matches) video.play().catch(() => {});
    });
    item.addEventListener("pointerleave", () => {
      preview.classList.remove("is-visible");
      video.pause();
    });
  });
}

/* --- Lecteur vidéo ------------------------------------------- */
function initPlayer() {
  const triggers = $$("[data-play]");
  const player = $(".player");
  if (!triggers.length || !player) return;
  const video = $("video", player);
  const frame = $(".player__frame", player);
  const still = $(".player__still", player);
  const background = $(".player__bg", player);
  const time = $(".player__time", player);
  const bar = $(".player__seek", player);
  const seek = $("input", bar);
  const done = $(".player__done", bar);
  const dot = $(".player__dot", bar);
  const pause = $("[data-pause]", player);
  const sound = $("[data-sound]", player);
  const hero = $(".hero");
  const media = $("button.hero__media, button.case__media");   // la vidéo de la page
  const styles = getComputedStyle(root);
  const timing = { duration: parseFloat(styles.getPropertyValue("--reel-open")) || 900, easing: styles.getPropertyValue("--ease-reel").trim() || "ease-in-out", fill: "both" };
  video.muted = true;                            // sans son au départ ; le choix du visiteur est gardé ensuite
  let idleTimer;
  let isReel = false;
  let endAt = 0;                                 // data-end : fin de l'image, le son continue après (0 = pas de réglage)
  let tail = false;                              // la fin du son joue, le lecteur est déjà fermé
  const visible = () => Math.min(endAt || Infinity, video.duration || 0);
  let moving = false;
  let scrubbing = false;                         // la souris tient la barre
  let position = 0;                              // temps affiché sur la barre, en secondes
  const setText = (element, text) => { if (element.textContent !== text) element.textContent = text; };

  const format = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

  function wake() {
    player.classList.remove("is-idle");
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { if (!video.paused && !bar.matches(".is-hover")) player.classList.add("is-idle"); }, 2000);
  }
  function refresh() {
    if (!scrubbing) {
      pause.setAttribute("aria-label", video.paused ? "Play" : "Pause");
      pause.title = video.paused ? "Play (Space)" : "Pause (Space)";
      player.classList.toggle("is-paused", video.paused);
    }
    sound.title = video.muted ? "Turn sound on" : "Turn sound off";
    sound.setAttribute("aria-label", sound.title);
    player.classList.toggle("is-muted", video.muted);
  }

  /* Barre de lecture : redessinée à chaque image de l'écran. Le navigateur ne donne le
     temps de la vidéo que par à-coups : on avance donc en continu, en se recalant dessus. */
  let last = 0;
  let width = 0;
  function progress(now) {
    if (!player.open) return;
    if (endAt && video.currentTime >= endAt && !video.paused && !scrubbing && !moving) finish();
    const total = visible();
    const actual = video.currentTime;
    const elapsed = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (!scrubbing) {
      const next = position + elapsed * video.playbackRate;
      const live = !video.paused && !video.seeking && video.readyState > 2 && Math.abs(next - actual) < 0.25;
      position = live ? Math.max(position, next + (actual - next) * 0.08) : actual;
    }
    position = Math.min(position, total);
    const ratio = total ? position / total : 0;
    done.style.transform = `scaleX(${ratio})`;
    dot.style.transform = `translate3d(${ratio * width}px, 0, 0)`;
    setText(time, `${format(position)} / ${format(total)}`);
    if (!scrubbing) seek.value = ratio * 100;
    if (seek.dataset.second !== String(Math.floor(position))) {
      seek.dataset.second = Math.floor(position);
      seek.setAttribute("aria-valuetext", `${format(position)} of ${format(total)}`);
    }
    requestAnimationFrame(progress);
  }
  new ResizeObserver(() => { width = bar.clientWidth; }).observe(bar);

  /* Déplacement : une seule recherche à la fois, sinon la vidéo s'étouffe */
  function seekTo(target, seconds) {
    target.wanted = seconds;
    if (target.seeking || !target.duration) return;
    target.currentTime = seconds;
  }
  const follows = (target) => target.addEventListener("seeked", () => {
    if (target.wanted != null && Math.abs(target.wanted - target.currentTime) > 0.05) target.currentTime = target.wanted;
    else target.wanted = null;
  });
  follows(video);
  let resume = false;
  seek.addEventListener("input", () => {
    if (!video.duration) return;
    if (!scrubbing) { scrubbing = true; resume = !video.paused; video.pause(); }
    position = Math.min((seek.value / 100) * visible(), visible() - 0.05);
    seekTo(video, position);
  });
  seek.addEventListener("change", () => {
    if (!scrubbing) return;
    scrubbing = false;
    video.currentTime = position;
    video.wanted = null;
    if (resume) video.play().catch(() => {});
    refresh();
  });

  /* Miniature au survol : planche de petites images (320 × 180, une toutes les 0,5 s, 10 par ligne).
     Le nombre après # est la durée de la vidéo d'origine : si la vidéo a changé depuis,
     la planche est ignorée et l'image est lue dans la vidéo elle-même. */
  const thumb = $(".player__thumb", bar);
  const image = $(".player__image", bar);
  let sheet = null;
  let small = null;
  let shown = null;                              // bouton qui a ouvert le lecteur
  function prepareThumbs(source) {
    sheet = small = null;
    shown = source;
    image.replaceChildren();
    image.style.backgroundImage = "";
    const [file, length] = (source.dataset.thumbs || "").split("#");
    const ready = () => {
      if (shown !== source) return;
      // Durée affichée sur le bouton : corrigée si la vidéo a changé
      $$(`[data-video="${source.dataset.video}"] [data-duration]`).forEach((label) => setText(label, format(visible())));
      if (file && Math.abs(length - video.duration) < 0.1) {
        const picture = new Image();
        picture.onload = () => {
          sheet = Math.round(picture.naturalHeight / 180);
          image.style.backgroundImage = `url("${file}")`;
          image.style.backgroundSize = `1000% ${sheet * 100}%`;
        };
        picture.src = file;
        return;
      }
      small = document.createElement("video");
      small.muted = true;
      small.playsInline = true;
      small.preload = "auto";
      small.src = source.dataset.video;
      small.addEventListener("loadedmetadata", () => { if (small?.wanted) small.currentTime = small.wanted; });
      follows(small);
      image.append(small);
    };
    if (video.readyState) ready(); else video.addEventListener("loadedmetadata", ready, { once: true });
  }
  function hover(event) {
    if (!video.duration || moving) return;
    const box = bar.getBoundingClientRect();
    const x = Math.min(Math.max(event.clientX - box.left, 0), box.width);
    const at = (x / box.width) * visible();
    const size = thumb.offsetWidth;
    // Centrée sur la souris, sans dépasser le bord droit de l'écran
    const left = Math.min(Math.max(x - size / 2, 16 - box.left), innerWidth - 16 - size - box.left);
    thumb.style.transform = `translate3d(${left}px, 0, 0)`;
    setText($("span", thumb), format(at));
    if (sheet) {
      const index = Math.min(Math.round(at * 2), Math.ceil(visible() * 2) - 1);
      image.style.backgroundPosition = `${((index % 10) / 9) * 100}% ${sheet > 1 ? (Math.floor(index / 10) / (sheet - 1)) * 100 : 0}%`;
    } else if (small) seekTo(small, at);
    bar.classList.add("is-hover");
  }
  const leave = () => { bar.classList.remove("is-hover"); wake(); };
  ["pointerenter", "pointermove", "pointerdown"].forEach((name) => bar.addEventListener(name, hover));
  bar.addEventListener("pointerleave", () => { if (!scrubbing) leave(); });
  seek.addEventListener("pointercancel", leave);
  seek.addEventListener("pointerup", (event) => { if (event.pointerType !== "mouse" || !bar.matches(":hover")) leave(); });

  /* Au doigt : on peut toucher ou tirer n'importe où sur la ligne. Le champ natif ne le permet pas sur iPhone,
     où il faut attraper son point exact. */
  if (compact) {
    let finger = null;
    const drag = (event) => {
      const box = bar.getBoundingClientRect();
      seek.value = Math.min(Math.max((event.clientX - box.left) / box.width, 0), 1) * 100;
      seek.dispatchEvent(new Event("input"));
    };
    const drop = (event) => {
      if (event.pointerId !== finger) return;
      finger = null;
      seek.dispatchEvent(new Event("change"));
      leave();
    };
    bar.addEventListener("pointerdown", (event) => {
      if (finger !== null || moving || !video.duration) return;
      event.preventDefault();
      finger = event.pointerId;
      bar.setPointerCapture(finger);
      drag(event);
    });
    bar.addEventListener("pointermove", (event) => { if (event.pointerId === finger) drag(event); });
    ["pointerup", "pointercancel"].forEach((name) => bar.addEventListener(name, drop));
  }

  /* Position de départ : la vidéo de la page, ou null si elle est cachée */
  function origin() {
    const from = media?.getBoundingClientRect();
    if (!from?.width || from.bottom <= 0 || from.top >= innerHeight) return null;
    const to = { left: frame.offsetLeft, top: frame.offsetTop, width: frame.offsetWidth };
    return `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})`;
  }
  /* Le menu reste devant la vidéo et sort par le haut en même temps qu'elle s'ouvre */
  const header = $(".header");
  let slide = null;
  function slideHeader(away, delay) {
    slide?.cancel();
    if (away && header.showPopover) {            // affiché après le lecteur, donc au-dessus de lui
      header.popover = "manual";
      header.showPopover();
    }
    const current = header.animate({ transform: away ? ["none", "translateY(-100%)"] : ["translateY(-100%)", "none"] }, {
      delay: delay || 0,
      duration: reducedMotion.matches ? 0 : parseFloat(styles.getPropertyValue("--nav-slide")) || 700,
      easing: timing.easing,
      fill: "both",
    });
    slide = current;
    if (!away) current.finished.then(() => { current.cancel(); slide = null; header.removeAttribute("popover"); }).catch(() => {});
  }

  /* À l'ouverture, l'image copiée ne s'efface qu'une fois la vidéo prête : jamais d'écran vide */
  async function uncover(duration) {
    const ready = video.readyState >= 2 ? null : new Promise((resolve) => video.addEventListener("loadeddata", resolve, { once: true }));
    await Promise.all([ready, new Promise((resolve) => setTimeout(resolve, duration * 0.15))]);
    if (!player.open || player.dataset.closing) return;
    await still.animate({ opacity: [1, 0] }, { duration: duration * 0.45 }).finished;
    if (!player.dataset.closing) still.width = 0;
  }
  /* open = true : agrandit. open = false : revient dans la page */
  async function move(open) {
    const start = origin();
    const page = media && $("video", media);
    const options = { ...timing, duration: reducedMotion.matches ? 0 : timing.duration };
    const way = (from, to) => (open ? [from, to] : [to, from]);   // même départ rapide dans les deux sens
    moving = true;
    if (open) delete player.dataset.closing; else player.dataset.closing = "";
    player.classList.add("is-moving");
    // Copie l'image visible dans la page, pour passer d'une vidéo à l'autre sans coupure
    if (start && page) {
      const source = page.readyState >= 2 ? page : posterOf(page);
      still.width = page.videoWidth || source?.naturalWidth || 1920;
      still.height = page.videoHeight || source?.naturalHeight || 1080;
      if (source) still.getContext("2d").drawImage(source, 0, 0, still.width, still.height);
    }
    const animations = [
      background.animate({ opacity: way(0, 1) }, options),
      frame.animate({ transform: way(start || "translateY(100dvh)", "none") }, options),
    ];
    if (!open) animations.push(still.animate({ opacity: start ? [0, 1, 1] : [0, 0, 0], offset: [0, 0.4, 1] }, { ...options, easing: "linear" }));
    else if (start) uncover(options.duration);
    slideHeader(open, open ? 0 : 100);
    if (start) media.style.visibility = "hidden";
    await Promise.all(animations.map((animation) => animation.finished));
    if (!open) player.close();
    media?.style.removeProperty("visibility");
    animations.forEach((animation) => animation.cancel());
    if (!open) still.width = 0;                  // retire l'image copiée
    player.classList.remove("is-moving");
    moving = false;
  }

  /* Dès le survol du bouton, le début du film est demandé : il démarre sans attente au clic */
  function warm(source) {
    if (moving || player.open || tail || saveData || video.getAttribute("src") === source.dataset.video) return;
    video.preload = "metadata";
    video.src = source.dataset.video;
  }
  function open(source) {
    if (moving || player.open) return;
    if (tail) unload();
    isReel = source.dataset.play === "reel";
    endAt = parseFloat(source.dataset.end) || 0;
    if (video.getAttribute("src") !== source.dataset.video) video.src = source.dataset.video;
    video.preload = "auto";
    player.setAttribute("aria-label", source.dataset.title || "Video");
    prepareThumbs(source);
    player.classList.add("is-moving");
    player.showModal();
    position = 0;
    last = performance.now();
    requestAnimationFrame(progress);
    root.style.overflow = "hidden";
    // Son activé avant, mais bloqué par le navigateur : on lance sans
    video.play().catch(() => { video.muted = true; video.play().catch(() => {}); });
    refresh();
    move(true).then(() => { updateVideos(); wake(); });
  }
  function close() {
    if (!moving) move(false);
  }
  function unload() {
    tail = false;
    video.pause();
    video.removeAttribute("src");
    video.load();
  }
  function stop() {
    clearTimeout(idleTimer);
    scrubbing = false;
    video.wanted = null;
    bar.classList.remove("is-hover");
    image.replaceChildren();
    small = null;
    if (!tail) unload();
    root.style.overflow = "";
    updateVideos();
    player.classList.remove("is-idle");
  }
  /* Fin du reel : le film se termine sur le fond beige. Il s'efface en fondu,
     puis le bouton arrive d'en bas et les textes montent l'un après l'autre. */
  async function finish() {
    if (moving) return;
    if (!isReel || !hero) return close();
    moving = true;
    tail = !video.ended && !video.paused;        // la musique se termine pendant que le bouton arrive
    const title = $(".title-track .title-giant");
    hero.classList.add("is-ended");
    title?.classList.add("is-revealed");         // animé ici, pas par initReveal
    scrollTo({ top: 0, behavior: "instant" });
    player.classList.add("is-moving");
    const time = (name, fallback) => (reducedMotion.matches ? 0 : parseFloat(styles.getPropertyValue(name)) || fallback);
    const fade = time("--reel-fade", 600);
    const duration = time("--reel-end", 1100);
    const cta = $(".hero__end .btn", hero);
    cta.classList.add("is-still");               // la souris est peut-être déjà dessus : la flèche attend qu'elle bouge
    const options = (delay) => ({ duration, delay: fade * 0.6 + duration * delay, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "both" });
    // Un texte monte derrière un bord invisible, placé juste sous sa ligne
    const rise = (element, delay) => element?.animate({ transform: ["translateY(110%)", "none"], clipPath: ["inset(-2rem -2rem 110%)", "inset(-2rem -2rem 0%)"] }, options(delay));
    const entrances = [
      cta.animate({ transform: ["translateY(100svh)", "none"] }, options(0)),
      ...[...cta.children].map((part) => rise(part, 0.25)),
      rise($(".hero__end p", hero), 0.35),
      rise($(".hero__replay", hero), 0.4),
      rise(title, 0.45),
    ].filter(Boolean);
    slideHeader(false, fade * 0.6);
    // Le flou et la vidéo s'effacent séparément : sinon le flou disparaît d'un coup
    const fades = [background, frame].map((element) => element.animate({ opacity: [1, 0] }, { duration: fade, easing: "ease-in-out", fill: "forwards" }));
    await Promise.all(fades.map((animation) => animation.finished));
    player.close();
    fades.forEach((animation) => animation.cancel());
    player.classList.remove("is-moving");
    moving = false;
    cta.focus({ preventScroll: true });
    await Promise.all(entrances.map((animation) => animation.finished));
    entrances.forEach((animation) => animation.cancel());
    addEventListener("pointermove", () => cta.classList.remove("is-still"), { once: true, passive: true });
  }
  const toggle = () => { if (video.paused) video.play().catch(() => {}); else video.pause(); wake(); };   // les commandes s'affichent à chaque pause

  triggers.forEach((trigger) => {
    trigger.addEventListener("click", () => open(trigger));
    (compact ? ["focus"] : ["pointerenter", "focus"]).forEach((name) => trigger.addEventListener(name, () => warm(trigger), { passive: true }));
  });
  $("[data-close]", player).addEventListener("click", close);
  player.addEventListener("cancel", (event) => { event.preventDefault(); close(); });
  pause.addEventListener("click", toggle);
  // Toucher l'écran, vidéo ou fond autour : pause et commandes affichées. Toucher encore : lecture
  player.addEventListener("click", (event) => { if (!moving && !event.target.closest("button, .player__bar")) toggle(); });
  sound.addEventListener("click", () => { video.muted = !video.muted; });
  ["play", "pause", "volumechange"].forEach((name) => video.addEventListener(name, refresh));
  video.addEventListener("ended", () => { if (!tail) finish(); else if (player.open) tail = false; else unload(); });
  player.addEventListener("close", stop);
  player.addEventListener("pointermove", wake);
  player.addEventListener("keydown", (event) => {
    wake();
    if (event.key === "Escape" || event.key === "Backspace") { event.preventDefault(); close(); }
    if (event.key === " ") { event.preventDefault(); if (!event.repeat && !moving) toggle(); }   // Entrée active le bouton sélectionné
  });

  /* Scroller ferme la vidéo (molette, trackpad, doigt, flèches) */
  let scrolled = 0;
  let lastWheel = 0;
  let ignore = false;                            // élan d'un scroll commencé avant l'ouverture
  player.addEventListener("wheel", (event) => {
    if (event.ctrlKey) return;                   // zoom au trackpad
    event.preventDefault();
    if (event.timeStamp - lastWheel > 200) { scrolled = 0; ignore = false; }
    lastWheel = event.timeStamp;
    if (moving) ignore = true;
    if (ignore || scrubbing) return;
    scrolled += event.deltaY * (event.deltaMode ? 30 : 1);
    if (Math.abs(scrolled) > 30) close();
  }, { passive: false });
  let touchY = null;
  player.addEventListener("touchstart", (event) => { touchY = event.touches.length === 1 && !event.target.closest(".player__bar") ? event.touches[0].clientY : null; }, { passive: true });
  player.addEventListener("touchmove", (event) => {
    const distance = touchY === null ? 0 : touchY - event.touches[0].clientY;
    if (Math.abs(distance) < 50) return;
    touchY = null;
    close();
  }, { passive: true });
  player.addEventListener("keydown", (event) => {
    if (["ArrowDown", "ArrowUp", "PageDown", "PageUp"].includes(event.key) && event.target !== seek) { event.preventDefault(); close(); }
  });
  player.addEventListener("keyup", (event) => { if (event.key === " ") event.preventDefault(); });   // sinon Firefox clique le bouton

  // L'écran de fin redevient le hero normal une fois sorti de la vue
  if (hero) {
    new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting || !hero.classList.contains("is-ended") || scrollY < hero.offsetHeight) return;
      const next = hero.nextElementSibling;        // la suite de la page ne doit pas bouger
      const before = next.getBoundingClientRect().top;
      hero.classList.remove("is-ended");
      scrollBy({ top: next.getBoundingClientRect().top - before, behavior: "instant" });
    }).observe(hero);
  }
}

/* --- Intro : la page se construit à la première visite --------
   Lignes, puis accroche, puis showreel et son bouton. Environ 1,2 s, sans rien bloquer. */
let introDelay = 0;                              // retard de l'accroche, utilisé par initReveal
async function playIntro() {
  try { sessionStorage.setItem("intro", "seen"); } catch { /* navigation privée : l'intro peut se rejouer */ }
  if (!root.classList.contains("is-intro")) {
    // On arrive par une vidéo : les textes montent une fois l'ancienne page effacée
    if (root.dataset.transition === "media") { introDelay = 160; setTimeout(() => { introDelay = 0; }, 400); }
    return;
  }
  const media = $(".hero__media");
  const button = $(".hero__intro .btn");
  const styles = getComputedStyle(root);
  const time = (name, fallback) => parseFloat(styles.getPropertyValue(name)) || fallback;
  const out = styles.getPropertyValue("--ease-out").trim() || "ease-out";
  // L'image du showreel doit être prête avant de monter (0,8 s au plus), et les lignes dessinées
  const poster = new Image();
  poster.src = $("video", media).poster;
  await Promise.race([poster.decode().catch(() => {}), new Promise((resolve) => setTimeout(resolve, 800))]);
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

  const animations = [];
  const add = (element, keyframes, options) => animations.push(element.animate(keyframes, { fill: "backwards", easing: out, ...options }));
  const reel = time("--intro-reel", 350);
  const rise = time("--intro-rise", 1000);
  $$(".section").forEach((section) => {
    if (section.getBoundingClientRect().top > innerHeight) return;
    const draw = { duration: time("--intro-lines", 900), easing: "cubic-bezier(0.65, 0, 0.35, 1)" };
    const paths = $$(".lines path", section);
    paths.forEach((path, index) => {
      path.setAttribute("pathLength", 1);
      add(path, { strokeDasharray: ["1 1", "1 1"], strokeDashoffset: [1, 0] }, { ...draw, delay: index * 60 });
    });
    if (!paths.length) add(section, { clipPath: ["inset(0 0 100% 0)", "inset(0 0 0% 0)"] }, { ...draw, pseudoElement: "::before" });
  });
  add($(".header"), { transform: ["translateY(-100%)", "none"] }, { duration: 700 });
  add(media, { transform: [`translateY(${Math.max(innerHeight - media.getBoundingClientRect().top, 0)}px)`, "none"] }, { duration: rise, delay: reel });
  add(button, { clipPath: ["inset(100% 0 0 0)", "inset(0 0 0 0)"] }, { duration: 500, delay: reel + rise * 0.4 });
  $(".hero").style.zIndex = 3;                   // le showreel monte devant le titre suivant (téléphone, grand écran)
  introDelay = time("--intro-title", 200);
  root.classList.remove("is-intro");
  // Un clic pendant l'intro la termine aussitôt : le site répond tout de suite
  const skip = () => animations.forEach((animation) => animation.finish());
  addEventListener("pointerdown", skip, { capture: true, once: true });
  Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
    introDelay = 0;
    $(".hero").style.removeProperty("z-index");
    removeEventListener("pointerdown", skip, { capture: true });
    $$(".lines path").forEach((path) => path.removeAttribute("pathLength"));
  });
}

/* --- Textes : montent mot par mot en entrant dans l'écran -----
   Le texte n'est découpé que pendant l'animation, puis remis comme avant :
   rien à recalculer si la fenêtre change de taille. */
function initReveal() {
  const targets = $$("[data-reveal]");
  const show = (element) => element.classList.add("is-revealed");
  if (!root.classList.contains("reveal-on") || !("IntersectionObserver" in window)) return targets.forEach(show);
  const styles = getComputedStyle(root);
  const time = (name, fallback) => parseFloat(styles.getPropertyValue(name)) || fallback;
  const duration = time("--reveal-duration", 850);
  const stagger = time("--reveal-stagger", 30);
  const spread = time("--reveal-spread", 600);
  const easing = styles.getPropertyValue("--ease-reveal").trim() || "ease-out";

  function slideUp(element) {
    // 1. Chaque mot dans son masque, sans toucher aux liens ni aux boutons autour
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) => (node.data.trim() && !node.parentElement.closest("[aria-hidden]") ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
    });
    const texts = [];
    while (walker.nextNode()) texts.push(walker.currentNode);
    const words = [];
    const pieces = texts.map((text) => {
      const nodes = text.data.split(/(\s+)/).filter(Boolean).map((part) => {
        if (!part.trim()) return document.createTextNode(part);
        const mask = document.createElement("span");
        const word = document.createElement("span");
        mask.className = "word";
        word.textContent = part;
        mask.append(word);
        words.push(word);
        return mask;
      });
      text.replaceWith(...nodes);
      return { text, nodes };
    });
    // 2. Animation confiée au navigateur (transform seul)
    const gap = Math.min(stagger, spread / Math.max(words.length, 1));
    const animations = words.map((word, index) => word.animate(
      { transform: ["translateY(115%)", "none"] },
      { duration, delay: introDelay + index * gap, easing, fill: "backwards" },
    ));
    show(element);
    // 3. Texte d'origine remis en place
    Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      pieces.forEach(({ text, nodes }) => {
        nodes[0].before(text);
        nodes.forEach((node) => node.remove());
      });
    });
  }

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(({ target, isIntersecting, boundingClientRect: box }) => {
      const above = box.top < 0;                 // déjà dépassé (page rechargée plus bas, lien direct…)
      if (!isIntersecting && !(above && box.height)) return;
      observer.unobserve(target);
      if (target.classList.contains("is-revealed")) return;
      if (above) show(target);
      else slideUp(target);
    });
  }, { rootMargin: "0px 0px -24px" });
  // Au clavier, un lien encore caché s'affiche dès qu'on l'atteint
  document.addEventListener("focusin", (event) => {
    const target = event.target.closest?.("[data-reveal]");
    if (target) show(target);
  });
  // On attend la police (1 s au plus) pour que les mots aient leur vraie largeur
  displayed
    .then(() => Promise.race([document.fonts?.ready, new Promise((resolve) => setTimeout(resolve, 1000))]))
    .then(() => { fitTitles(); return playIntro(); })
    .catch(() => root.classList.remove("is-intro"))
    .then(() => {
      // Retour en arrière ou rechargement : les textes à l'écran sont déjà en place
      if ("restored" in root.dataset) targets.filter((target) => target.getBoundingClientRect().top < innerHeight).forEach(show);
      targets.forEach((target) => observer.observe(target));
    });
  root.dataset.revealReady = "";
}

/* --- Page Work : grille ↔ plein écran -------------------------
   Chaque vidéo part de sa place et va directement à la nouvelle (transform et découpe seulement). */
function initViews() {
  const works = $(".works");
  const tabs = $$("[data-view]");
  if (!works || !tabs.length || compact) return;
  const styles = getComputedStyle(root);
  const duration = parseFloat(styles.getPropertyValue("--view-duration")) || 700;
  const easing = styles.getPropertyValue("--ease-out").trim() || "ease-out";
  const items = $$(".work", works).map((work) => ({ work, media: $(".work__media", work), video: $("video", work), caption: $(".work__caption", work) }));
  let running = [];

  function mark(view) {
    tabs.forEach((tab) => {
      const on = tab.dataset.view === view;
      tab.classList.toggle("was-active", !on && tab.classList.contains("is-active"));
      tab.classList.toggle("is-active", on);
      tab.setAttribute("aria-pressed", on);
    });
  }
  const measure = () => items.map(({ media, video }) => ({ box: media.getBoundingClientRect(), picture: video.getBoundingClientRect() }));
  const onScreen = ({ box }) => box.bottom > 0 && box.top < innerHeight;

  /* keep : numéro du projet à garder à l'écran */
  function show(view, keep = -1) {
    const full = view === "fullscreen";
    if (works.classList.contains("is-full") === full) return;
    const before = measure();
    running.forEach((animation) => animation.cancel());
    works.classList.toggle("is-full", full);
    mark(view);
    history.replaceState(history.state, "", full ? "#fullscreen" : location.pathname + location.search);   // gardé si on recharge ou si on revient
    if (items[keep]) {
      const { top, height } = items[keep].media.getBoundingClientRect();
      scrollTo({ top: scrollY + top - (innerHeight - height) / 2, behavior: "instant" });
    }
    if (reducedMotion.matches) return;
    const after = measure();
    works.classList.add("is-moving");
    running = items.flatMap(({ work, media, caption }, index) => {
      const from = before[index];
      const to = after[index];
      if (!onScreen(from) && !onScreen(to)) return [];
      work.style.zIndex = items.length - index;  // la première reste devant pendant le mouvement
      const scale = from.picture.width / to.picture.width;
      const x = from.box.left + from.box.width / 2 - to.box.left - to.box.width / 2;
      const y = from.box.top + from.box.height / 2 - to.box.top - to.box.height / 2;
      const cutX = (to.box.width - from.box.width / scale) / 2;
      const cutY = (to.box.height - from.box.height / scale) / 2;
      const cut = `${cutY}px ${cutX}px`;
      // L'ombre suit exactement le contour visible de la vidéo, étape par étape
      const shadow = Array.from({ length: 13 }, (_, step) => {
        const rest = 1 - step / 12;
        const zoom = 1 + (scale - 1) * rest;
        return { transform: `translate(${x * rest}px, ${y * rest}px) scale(${zoom * (1 - (2 * cutX * rest) / to.box.width)}, ${zoom * (1 - (2 * cutY * rest) / to.box.height)})` };
      });
      return [
        work.animate(shadow, { duration, easing, pseudoElement: "::before" }),
        media.animate({ transform: [`translate(${x}px, ${y}px) scale(${scale})`, "none"], clipPath: [`inset(${cut})`, "inset(0px 0px)"] }, { duration, easing }),
        caption.animate({ opacity: [0, 1], transform: ["translateY(1.5rem)", "none"] }, { duration: duration * 0.7, delay: duration * 0.25, easing, fill: "backwards" }),
      ];
    });
    const mine = running;
    Promise.allSettled(mine.map((animation) => animation.finished)).then(() => {
      if (mine !== running) return;
      works.classList.remove("is-moving");
      items.forEach(({ work }) => work.style.removeProperty("z-index"));
    });
  }
  if (works.classList.contains("is-full")) mark("fullscreen");
  tabs.forEach((tab) => tab.addEventListener("click", () => show(tab.dataset.view)));

  // Sommaire du plein écran : l'adresse garde #fullscreen, et le retour en grille reste sur le projet en cours
  const links = $$(".toc__item", works);
  links.forEach((link, index) => link.addEventListener("click", (event) => {
    event.preventDefault();
    items[index].work.scrollIntoView();
  }));
  $("[data-switch]", works)?.addEventListener("click", () => {
    show("grid", links.findIndex((link) => link.classList.contains("is-current")));
    tabs[0].focus({ preventScroll: true });
  });
}

/* --- Photo qui suit la souris au survol du texte About ------- */
/* Le fond et la photo de l'About suivent la largeur réelle des lignes, pas celle des deux colonnes */
function hugText(box) {
  const hug = () => {
    box.style.width = "";
    const range = document.createRange();
    range.selectNodeContents(box);
    // les lignes de texte seulement : les blocs, eux, prennent toute la largeur
    const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    const left = box.getBoundingClientRect().left;
    let width = 0;
    while (walker.nextNode()) {
      range.selectNodeContents(walker.currentNode);
      for (const line of range.getClientRects()) width = Math.max(width, line.right - left);
    }
    box.style.width = `${Math.ceil(width) + 1}px`;
  };
  hug();
  document.fonts?.ready.then(hug);
  addEventListener("resize", hug);
}
function initPhoto() {
  const text = $("[data-photo]");
  if (!text) return;
  hugText(text);
  if (!hasMouse) return;
  const photo = document.createElement("div");
  photo.className = "photo";
  photo.setAttribute("aria-hidden", "true");
  photo.innerHTML = '<div class="photo__box"></div>';
  const box = photo.firstElementChild;
  if (text.dataset.photo) {
    const image = document.createElement("img");
    image.alt = "";
    image.src = text.dataset.photo;
    box.append(image);
  } else box.textContent = "Photo";              // emplacement en attendant la vraie image
  document.body.append(photo);
  // La photo reste toujours sous le texte (ou au-dessus s'il manque de place), jamais devant
  const avoid = (mouse) => {
    if (!photo.classList.contains("is-visible")) return;
    const { top, bottom } = text.getBoundingClientRect();
    mouse.y = photo.classList.contains("is-above") ? Math.min(mouse.y, top + 40) : Math.max(mouse.y, bottom - 40);
  };
  const { mouse, jump } = follow(photo, parseFloat(getComputedStyle(root).getPropertyValue("--cursor-follow")) || 6, avoid);
  text.addEventListener("pointerenter", (event) => {
    mouse.x = event.clientX;
    mouse.y = event.clientY;
    const appears = !photo.classList.contains("is-visible");
    // Pas assez de place en dessous : la photo passe au-dessus de la souris
    photo.classList.toggle("is-above", event.clientY + box.offsetHeight + 56 > innerHeight);
    photo.classList.add("is-visible");
    avoid(mouse);
    if (appears) jump();
  });
  text.addEventListener("pointerleave", () => photo.classList.remove("is-visible"));
}

/* --- Menu du téléphone : descend sur toute la page ------------ */
function initMenu() {
  const header = $(".header");
  const burger = $(".burger");
  if (!burger) return;
  const phone = matchMedia("(max-width: 560px)");
  const behind = $$("main, .footer, .skip");
  const isOpen = () => header.classList.contains("is-open");
  function toggle(open) {
    if (open === isOpen()) return;
    header.classList.toggle("is-open", open);
    burger.setAttribute("aria-expanded", open);
    behind.forEach((element) => { element.inert = open; });
    root.style.overflow = open ? "hidden" : "";
    updateVideos();
  }
  burger.addEventListener("click", () => toggle(!isOpen()));
  $$(".nav .link").forEach((link) => link.addEventListener("click", () => {
    // About, sur l'accueil : le menu remonte et la page descend jusqu'au texte. Ailleurs, la nouvelle page le remplace.
    if (link.pathname === location.pathname) toggle(false);
  }));
  addEventListener("keydown", (event) => { if (event.key === "Escape" && isOpen()) { toggle(false); burger.focus(); } });
  addEventListener("pagehide", () => toggle(false));   // fermé si on revient en arrière
  phone.addEventListener("change", () => toggle(false));
}

/* --- E-mail copié en un clic : petite bulle avec une coche ---- */
function initCopy() {
  const buttons = $$("[data-copy]");
  if (!buttons.length) return;
  const status = document.createElement("p");    // annonce pour les lecteurs d'écran
  status.className = "sr-only";
  status.setAttribute("role", "status");
  document.body.append(status);
  buttons.forEach((button) => {
    const popup = document.createElement("span");
    popup.className = "copied";
    popup.setAttribute("aria-hidden", "true");
    popup.innerHTML = '<svg viewBox="0 0 16 16"><path pathLength="1" d="M2.5 8.5 6.5 12.5 13.5 4"/></svg>Copied';
    button.append(popup);
    let timer;
    button.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(button.dataset.copy);
      } catch {
        location.href = `mailto:${button.dataset.copy}`;
        return;
      }
      clearTimeout(timer);
      popup.classList.remove("is-visible");
      status.textContent = "";
      void popup.offsetWidth;                    // un nouveau clic relance l'animation
      popup.classList.add("is-visible");
      status.textContent = "Email copied";
      timer = setTimeout(() => popup.classList.remove("is-visible"), 1800);
    });
  });
}

$$("[data-year]").forEach((year) => { year.textContent = new Date().getFullYear(); });
$$(".btn").forEach(rollText);
fitTitles();
document.fonts?.ready.then(fitTitles);
addEventListener("resize", fitTitles);
initVideos();
initLastVideo();
initTone();
initProjects();
initLines();
initCursor();
initPreview();
initPlayer();
initMenu();
initCopy();
initPhoto();
initViews();
initReveal();
