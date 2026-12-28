/* ============================================================
   CONTACT.JS : le message qui prend forme.
   Pour changer une question, une réponse ou les budgets :
   modifie seulement STEPS.   options : [texte du bouton, texte dans la phrase]
   label : nom de l'étape dans le menu « 1/4 »
   free : réponse libre, écrite par le visiteur (le texte en gris avant d'écrire)
   ============================================================ */
const STEPS = {
  start: { key: "why", label: "Reason", question: "What brings you here?", options: [["I need a video", "project", "I need a video", "I need"], ["I’m hiring", "hiring", "I’m hiring"]] },

  project: [
    { key: "video", label: "Video", question: "What do you need?", options: [["Launch video", "a launch video"], ["Feature video", "a feature video"], ["Ad", "an ad"], ["Something else"]],
      free: "something else" },
    // À AJUSTER : tes vraies fourchettes
    { key: "budget", label: "Budget", question: "What’s your budget?", options: [["Under €1k", "under €1k"], ["€1k to €3k", "€1k to €3k"], ["€3k and up", "€3k and up"], ["Another amount"]],
      free: "another amount" },
    { key: "contact", label: "Contact", question: "Who should I reply to?" },
  ],

  hiring: [
    { key: "role", label: "Role", question: "What kind of role?", options: [["Freelance", "a freelance motion designer"], ["Internship", "a motion design intern"], ["Full-time", "a full-time motion designer"], ["Another role"]],
      free: "another role" },
    { key: "company", label: "Company", question: "Where would I be working?", placeholder: "your company", error: "Add the company name" },
    { key: "contact", label: "Contact", question: "Who should I reply to?" },
  ],
};

const EMAIL = "motion.maxime@gmail.com";
const form = document.querySelector("#contact-form");
const page = form.closest(".contact");
const sentence = document.querySelector("#sentence");
const question = document.querySelector("#question");
const notice = document.querySelector("#status");
const note = document.querySelector("#note");
const options = document.querySelector("#options");
const back = document.querySelector("#back");
const count = document.querySelector("#count");
const menu = document.querySelector("#steps");
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

const answers = {};
let step = 0;
let busy = false;
let preview = null;                              // bout de phrase en corail, change au survol

const path = (why = answers.why) => [STEPS.start, ...(STEPS[why] || STEPS.project)];
const said = (key) => (key === "why" ? STEPS.start.options.find(([, value]) => value === answers.why)?.at(-1) : answers[key]);
const custom = ({ key, options: list, free: own }) => Boolean(own && answers[key] && !list.some(([, value]) => value === answers[key]));
const done = ({ key }) => (key === "contact" ? answers.name && answers.email : answers[key]);

/* Rafraîchir la page garde les réponses. Elles restent dans cet onglet, et s'effacent à sa fermeture ou après l'envoi. */
function save() {
  try { sessionStorage.setItem("brief", JSON.stringify({ step, answers })); } catch { /* stockage bloqué : tant pis */ }
}
function restore() {
  try {
    const saved = JSON.parse(sessionStorage.getItem("brief"));
    if (!saved || !Object.hasOwn(STEPS, saved.answers.why)) return;
    Object.assign(answers, saved.answers);
    note.value = answers.note || "";
    const missing = path().findIndex((item) => !done(item));
    step = Math.min(saved.step, missing === -1 ? path().length - 1 : missing);
  } catch { /* rien à reprendre */ }
}

/* Modèle de la phrase : du texte et des { key } à compléter */
function template() {
  const start = [{ key: "why" }];
  if (answers.why === "project") return [...start, " ", { key: "video" }, ". Budget: ", { key: "budget" }, ". I’m ", { key: "contact" }];
  if (answers.why === "hiring") return [...start, " ", { key: "role" }, " at ", { key: "company" }, ". I’m ", { key: "contact" }];
  return start;
}
const asText = () => `${template().map((part) => (typeof part === "string" ? part : part.key === "contact" ? `${answers.name} (${answers.email})` : said(part.key))).join("")}.`;

/* Champ dans la phrase : son trait a toujours la largeur exacte du texte */
const ruler = document.createElement("span");
ruler.className = "ruler";
ruler.setAttribute("aria-hidden", "true");
function input(name, placeholder, type, autocomplete) {
  const box = document.createElement("span");
  box.className = "field";
  const field = document.createElement("input");
  Object.assign(field, { type, name, placeholder, maxLength: { name: 80, email: 254 }[name] || 120, value: answers[name] || "", autocomplete, required: true });
  field.setAttribute("aria-label", placeholder);
  field.setAttribute("aria-describedby", "question");
  field.fit = () => {
    ruler.textContent = field.value || placeholder;
    sentence.append(ruler);
    box.dataset.text = field.value || placeholder;
    box.classList.toggle("is-empty", !field.value);
    // Plus long que la ligne (e-mail sur téléphone) : le texte rétrécit pour rester entier
    const width = Math.ceil(ruler.getBoundingClientRect().width) + 3;
    const ratio = Math.max(Math.min(sentence.clientWidth / width, 1), 0.45);
    box.style.fontSize = ratio < 1 ? `${ratio}em` : "";
    field.style.width = `${Math.ceil(width * ratio)}px`;
    ruler.remove();
  };
  field.addEventListener("input", () => { answers[name] = field.value.trim(); save(); field.fit(); clearError(field); });
  box.append(field);
  return box;
}
/* Réponse libre : elle s'écrit dans la phrase et passe à la ligne comme du texte */
function writing(current) {
  const box = document.createElement("span");
  const field = document.createElement("span");
  box.className = "field field--free";
  field.className = "written";
  field.contentEditable = "true";
  field.name = current.key;
  field.dataset.placeholder = current.free;
  field.setAttribute("role", "textbox");
  field.setAttribute("aria-label", `${current.question} ${current.free}`);
  Object.defineProperty(field, "value", { get: () => field.textContent.replace(/\s+/g, " ").trim().replace(/\.+$/, "") });
  if (custom(current)) field.textContent = answers[current.key];
  const toEnd = () => getSelection().selectAllChildren(field) || getSelection().collapseToEnd();
  field.addEventListener("focus", () => { if (field.textContent) toEnd(); });
  field.addEventListener("keydown", (event) => { if (event.key === "Enter" && !event.isComposing) { event.preventDefault(); form.requestSubmit(); } });
  field.addEventListener("paste", (event) => {        // colle le texte seul, sans sa mise en forme
    event.preventDefault();
    document.execCommand("insertText", false, event.clipboardData.getData("text/plain").replace(/\s+/g, " "));
  });
  field.addEventListener("input", () => {
    if (!field.value) field.textContent = "";
    if (field.textContent.length > 140) { field.textContent = field.textContent.slice(0, 140); toEnd(); }
    answers[current.key] = field.value;
    save();
    clearError(field);
    ready(field);
  });
  box.append(field);
  return box;
}
/* Le bouton devient « Next » dès que quelque chose est écrit */
function ready(field) {
  const label = field.value ? "Next" : path()[step].options.at(-1)[0];
  const choice = options.lastElementChild;
  if (choice.dataset.label !== label) relabel(choice, label);
  choice.dataset.label = label;
}
const fields = () => [...sentence.querySelectorAll("input, .written")];
document.fonts?.ready.then(() => fields().forEach((field) => field.fit?.()));

/* Erreur : bulle sous le champ, qui tremble */
function showError(field, message) {
  const box = field.parentElement;
  clearError(field);
  const tip = document.createElement("span");
  tip.className = "tip";
  tip.id = "tip";
  tip.setAttribute("role", "alert");
  tip.textContent = message;
  box.append(tip);
  const over = tip.getBoundingClientRect().right - page.clientWidth + 16;   // ne sort pas de l'écran
  if (over > 0) tip.style.marginLeft = `${-over}px`;
  field.setAttribute("aria-invalid", "true");
  field.setAttribute("aria-describedby", "question tip");
  if (!calm) box.animate({ transform: [0, -10, 9, -7, 5, -3, 0].map((x) => `translateX(${x}px)`) }, { duration: 420, easing: "ease-out" });
  field.focus();
}
function clearError(field) {
  field.parentElement.querySelector(".tip")?.remove();
  field.removeAttribute("aria-invalid");
  field.setAttribute("aria-describedby", "question");
}

function drawSentence(current) {
  sentence.textContent = "";
  preview = null;
  for (const part of template()) {
    if (typeof part === "string") { sentence.append(part); continue; }
    if (current && part.key === current.key) {
      if (current.key === "contact") sentence.append(input("name", "your name", "text", "name"), ", ", input("email", "you@company.com", "email", "email"));
      else if (current.options) {
        preview = document.createElement("span");
        preview.className = "preview-text";
        sentence.append(preview);
      } else sentence.append(input(current.key, current.placeholder, "text", current.key === "company" ? "organization" : "off"));
      fields().forEach((field) => field.fit?.());
      return;                                 // la suite apparaît au fur et à mesure
    }
    if (part.key === "contact") { sentence.append(answers.name); continue; }
    const word = document.createElement("span");  // cliquer sur une réponse permet de la changer
    word.setAttribute("role", "button");
    word.tabIndex = 0;
    word.className = "answer";
    word.textContent = said(part.key);
    word.setAttribute("aria-label", `Change: ${said(part.key)}`);
    const change = () => { if (!busy) go(path().findIndex((item) => item.key === part.key)); };
    word.addEventListener("click", change);
    word.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); change(); } });
    sentence.append(word);
  }
  sentence.append(".");
}

/* Au survol : le bout de phrase se remplace, mot par mot, vers le haut */
function say(text, animate = true) {
  if (!preview || preview.dataset.text === text) return;
  preview.dataset.text = text;
  preview.textContent = "";
  const current = path()[step];
  if (text === current.free) {                    // réponse libre : on écrit tout de suite, dans la phrase
    preview.append(writing(current));
    return;
  }
  rise(preview, text, animate);
}
/* Les mots montent l'un après l'autre */
function rise(box, text, animate = true) {
  text.split(" ").forEach((part, index) => {
    if (index) box.append(" ");
    const mask = document.createElement("span");
    const word = document.createElement("span");
    mask.className = "word";
    word.textContent = part;
    mask.append(word);
    box.append(mask);
    if (animate && !calm) word.animate({ transform: ["translateY(115%)", "none"] }, { duration: 420, delay: index * 25, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "backwards" });
  });
}
const phrase = ({ free: own }, [, value, text = value]) => text || own;
function button(label) {
  const element = document.createElement("button");
  element.className = "btn";
  element.innerHTML = '<span></span>';
  element.firstElementChild.textContent = label;
  rollText(element);
  return element;
}
/* Corail : la réponse affichée dans la phrase */
const mark = (choice) => [...options.children].forEach((item) => item.classList.toggle("is-active", item === choice));
const setCount = (why) => { count.firstElementChild.textContent = `${step + 1}/${path(why).length}`; count.setAttribute("aria-label", `Step ${count.textContent}, choose another step`); };

function draw(focus = true) {
  const steps = path();
  const current = steps[step];
  const before = sentence.getBoundingClientRect().top;
  failed = false;
  save();
  drawSentence(current);
  question.textContent = current.question;
  notice.textContent = "";
  back.disabled = step === 0;
  form.toggleAttribute("data-last", current.key === "contact");
  count.disabled = !answers.why;
  count.hidden = false;
  closeMenu();
  setCount();
  options.textContent = "";
  note.hidden = current.key !== "contact";
  note.placeholder = answers.why === "hiring" ? "Job post link or details (optional)" : "Add details, links, deadline… (optional)";

  // Autant de colonnes que de réponses ; une seule réponse prend toute la largeur
  const columns = Math.min(current.options?.length || (note.hidden ? 1 : 2), innerWidth <= 820 ? 2 : 4);
  page.style.setProperty("--grid-columns", columns);

  if (current.options) {
    current.options.forEach((option) => {
      const [label, value] = option;
      const text = phrase(current, option);
      const choice = button(label);
      choice.type = "button";
      if (value ? answers[current.key] === value : custom(current)) choice.setAttribute("aria-current", "true");
      const show = () => { mark(choice); say(text); if (current.key === "why") setCount(value); };
      const write = () => fields()[0].focus({ preventScroll: true });
      choice.pick = () => { show(); if (value) choice.focus({ preventScroll: true }); else write(); };   // flèches du clavier
      // pointermove : il faut vraiment bouger la souris. Une réponse en cours d'écriture n'est jamais effacée au survol.
      choice.addEventListener("pointermove", (event) => {
        if (busy || event.pointerType !== "mouse" || fields()[0]?.value) return;
        if (!choice.classList.contains("is-active")) show();
        else if (value || fields()[0] === document.activeElement) return;
        if (!value) write();
        else if (page.contains(document.activeElement) || document.activeElement === document.body) choice.focus({ preventScroll: true });
      });
      choice.addEventListener("focus", () => { if (!busy && !fields()[0]?.value && choice.matches(":focus-visible")) show(); });
      choice.addEventListener("click", () => {
        if (busy) return;
        const seen = preview.dataset.text === text;
        show();
        if (!value) {                               // réponse libre : écrire, puis envoyer
          write();
          if (seen) form.requestSubmit();           // champ déjà affiché mais vide : message d'erreur. Au doigt, le premier appui ouvre le champ.
          return;
        }
        busy = true;
        answers[current.key] = value;
        setTimeout(() => { busy = false; go(step + 1); }, calm || seen ? 0 : 450);   // au doigt : le temps de voir sa réponse
      });
      options.append(choice);
    });
    const chosen = current.options.find(([, value]) => value && value === answers[current.key]) || (custom(current) && current.options.at(-1)) || current.options[0];
    say(phrase(current, chosen), focus);
    mark(options.children[current.options.indexOf(chosen)]);
    if (fields()[0]) ready(fields()[0]);
  } else {
    options.append(button(current.key === "contact" ? "Send brief" : "Next"));
    if (!note.hidden) { mark(options.firstElementChild); options.prepend(note); }   // d'abord les précisions, puis l'envoi
  }

  // D'une étape à l'autre, la phrase glisse vers sa nouvelle place au lieu de sauter
  const shift = before - sentence.getBoundingClientRect().top;
  if (focus && shift && !calm) sentence.animate({ transform: [`translateY(${shift}px)`, "none"] }, { duration: 500, easing: "cubic-bezier(0.16, 1, 0.3, 1)" });
  if (!focus) return;
  const target = fields().find((field) => !field.value) || fields()[0] || options.querySelector(".is-active") || options.firstElementChild;
  target.focus({ preventScroll: true });
}

function go(index) {
  step = index;
  draw();
}

/* Le menu sort du bord droit de la grille et y retourne. Sans fond pendant le trajet : la ligne de la grille reste visible. */
const EASE = "cubic-bezier(0.16, 1, 0.3, 1)";
const SLIDE = [{ transform: "translateX(100%)", clipPath: "inset(0 100% 0 0)", backgroundColor: "transparent" }, { transform: "none", clipPath: "inset(0)", backgroundColor: "transparent" }];
/* Tablette et téléphone : le même menu, dans une fenêtre au centre avec une croix */
let modal = null;
if (compact) {
  modal = document.createElement("dialog");
  modal.className = "contact__steps contact__modal";
  modal.setAttribute("aria-labelledby", "steps-title");
  modal.innerHTML = '<header><h2 id="steps-title">Your answers</h2><button class="btn btn--icon" type="button" aria-label="Close"><span class="icon icon--close"></span></button></header>';
  modal.append(menu);
  menu.hidden = false;
  document.body.append(modal);
  count.setAttribute("aria-haspopup", "dialog");
  modal.querySelector(".btn").addEventListener("click", () => closeMenu());
  modal.addEventListener("click", (event) => { if (event.target === modal) closeMenu(); });   // à côté de la fenêtre
  modal.addEventListener("cancel", (event) => { event.preventDefault(); closeMenu(); });
}
function moveModal(open) {
  const way = (from, to) => (open ? [from, to] : [to, from]);
  const options = { duration: calm ? 0 : open ? 600 : 300, easing: EASE, fill: "both" };
  modal.getAnimations({ subtree: true }).forEach((animation) => animation.cancel());
  modal.animate({ opacity: way(0, 1) }, { ...options, pseudoElement: "::backdrop" });
  return modal.animate({ opacity: way(0, 1), transform: way("translateY(2rem)", "none") }, options);
}
const isOpen = () => count.getAttribute("aria-expanded") === "true";
/* Menu des étapes : on peut revenir sur tout ce qui est déjà rempli */
function openMenu() {
  const steps = path();
  const last = steps.findIndex((item) => !done(item));       // première étape encore vide
  menu.textContent = "";
  steps.forEach((item, index) => {
    const row = document.createElement("li");
    const link = document.createElement("button");
    link.type = "button";
    link.innerHTML = "<span><i></i></span><span><i></i></span><span><i></i></span>";
    const text = item.key === "contact" ? answers.name : item.key === "why" ? STEPS.start.options.find(([, value]) => value === answers.why)?.[0] : answers[item.key];
    [index + 1, item.label, text || ""].forEach((value, i) => { link.children[i].firstElementChild.textContent = value; });
    link.disabled = last !== -1 && index > last;
    if (index === step) link.setAttribute("aria-current", "step");
    link.addEventListener("click", () => closeMenu(() => { if (!busy && index !== step) go(index); }));
    row.append(link);
    menu.append(row);
  });
  menu.getAnimations().forEach((animation) => animation.cancel());
  menu.hidden = false;
  count.setAttribute("aria-expanded", "true");
  if (modal) { if (!modal.open) modal.showModal(); moveModal(true); document.documentElement.style.overflow = "hidden"; }
  if (!calm) {
    if (!modal) menu.animate(SLIDE, { duration: 600, easing: EASE });
    menu.querySelectorAll("li").forEach((row, index) => row.querySelectorAll("i").forEach((text) => {
      text.animate({ transform: ["translateY(115%)", "none"] }, { duration: 600, delay: 120 + index * 50, easing: EASE, fill: "backwards" });
    }));
  }
  menu.querySelector("[aria-current]").focus({ preventScroll: true });
}
function closeMenu(then) {                         // then : à faire une fois le menu fermé
  if (!isOpen()) return;
  count.setAttribute("aria-expanded", "false");
  if (modal) {
    moveModal(false).onfinish = () => { modal.close(); document.documentElement.style.overflow = ""; then?.(); };
    return;
  }
  then?.();
  if (calm) { menu.hidden = true; return; }
  menu.animate(SLIDE.toReversed(), { duration: 350, easing: EASE, fill: "forwards" }).onfinish = () => { menu.hidden = true; };
}
count.addEventListener("click", () => (isOpen() ? closeMenu() : openMenu()));
document.addEventListener("pointerdown", (event) => { if (!event.target.closest(".contact__steps")) closeMenu(); });
document.addEventListener("keydown", (event) => { if (event.key === "Escape" && isOpen()) { closeMenu(); count.focus(); } });

/* Clavier : ← → change de réponse, ↓ ou Entrée valide, ↑ ou Retour arrière revient à la question d'avant.
   Dans un champ déjà rempli, les touches gardent leur rôle habituel. */
document.addEventListener("keydown", (event) => {
  const { key, target } = event;
  if (busy || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || document.querySelector(".contact__steps").hidden) return;
  const field = target.closest("input, textarea, .written");
  if (target !== document.body && !field && !options.contains(target)) return;
  if (field && (field === note || field.value)) return;
  const list = path()[step].options ? [...options.children] : [];
  const active = list.findIndex((choice) => choice.classList.contains("is-active"));
  const move = { ArrowLeft: -1, ArrowRight: 1 }[key];
  if (move && list.length) list[(active + move + list.length) % list.length].pick();
  else if ((key === "Backspace" || (key === "ArrowUp" && !target.matches("input"))) && step > 0) go(step - 1);   // dans un champ, ↑ ↓ ouvrent les suggestions du navigateur
  else if ((key === "ArrowDown" || (key === "Enter" && target === document.body)) && list.length && !field) list[active].click();
  else return;
  event.preventDefault();
});

note.addEventListener("input", () => { answers.note = note.value; save(); });

/* Écrans de fin : une phrase, une explication, un ou deux boutons.
   Pour les voir sans rien envoyer : contact.html?preview=sent et contact.html?preview=error */
function screen(start, end, text, buttons) {
  sentence.textContent = `${start} `;
  const accent = document.createElement("span");
  accent.className = "preview-text";
  sentence.append(accent);
  rise(accent, end);
  question.textContent = text;
  notice.textContent = "";
  note.hidden = true;
  count.hidden = true;
  options.replaceChildren(note, ...buttons);
  page.style.setProperty("--grid-columns", buttons.length);
  mark(buttons.at(-1));
  sentence.tabIndex = -1;                        // les lecteurs d'écran lisent la phrase
  sentence.focus({ preventScroll: true });
}

function finish() {
  try { sessionStorage.removeItem("brief"); } catch { /* rien à effacer */ }
  const more = document.createElement("a");
  more.className = "btn";
  more.href = "./work.html";
  more.innerHTML = "<span>See my work</span>";
  rollText(more);
  screen(`Thanks ${answers.name},`, "your brief is on its way.", `I’ll reply to ${answers.email} within one working day.`, [more]);
  document.querySelector(".contact__steps").hidden = true;
}

let failed = false;
function fail(reason) {
  failed = true;
  const email = document.createElement("a");
  email.className = "btn";
  email.href = `mailto:${EMAIL}?subject=${encodeURIComponent(answers.why === "hiring" ? "Job offer" : "New project")}&body=${encodeURIComponent([`Hi Maxime, ${asText()}`, answers.note].filter(Boolean).join("\n\n"))}`;
  email.innerHTML = "<span>Send it by email</span>";
  rollText(email);
  const again = button("Try again");
  again.type = "button";
  again.addEventListener("click", () => { if (!busy) send(again); });
  screen("Your brief", "didn’t go through.", {
    limit: "Too many tries. Wait ten minutes, or send it by email.",
    offline: "You seem to be offline. Your answers are saved.",
  }[reason] || "Your answers are saved. Try again, or send it by email.", [email, again]);
}

function relabel(element, label) {
  const fresh = button(label);
  element.replaceChildren(...fresh.childNodes);
}

async function send(next) {
  busy = true;
  relabel(next, "Sending…");
  const data = { note: answers.note || "", website: form.elements.website.value };
  for (const { key } of path()) if (key !== "contact") data[key] = answers[key];
  Object.assign(data, { name: answers.name, email: answers.email });
  let reason = "";
  try {
    const response = await fetch(form.dataset.endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data), signal: AbortSignal.timeout?.(15000) });
    if (!response.ok) reason = response.status === 429 ? "limit" : "error";
  } catch { reason = navigator.onLine ? "error" : "offline"; }
  busy = false;
  if (reason) fail(reason);
  else finish();
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (busy) return;
  const current = path()[step];
  if (!current || !fields().length) return;
  for (const field of fields()) {
    const value = field.value.trim();
    if (!value) return showError(field, field.name === "name" ? "Add your name" : field.name === "email" ? "Add your email" : current.error || "Add a few words");
    if (field.type === "email" && !/^\S+@\S+\.\S+$/.test(value)) return showError(field, "Check your email address");
    answers[field.name] = value;
  }
  if (current.key !== "contact") return go(step + 1);
  answers.note = note.value.trim();
  send(options.querySelector(".btn"));
});
back.addEventListener("click", () => {
  if (busy) return;
  if (failed) draw();                            // écran d'erreur : retour au nom et à l'e-mail
  else go(step - 1);
});


let width = innerWidth;
addEventListener("resize", () => {              // nouvelle largeur : tailles recalculées
  if (innerWidth === width) return;
  width = innerWidth;
  const current = path()[step];
  fields().forEach((field) => field.fit?.());
  if (fields().length || current?.options) { page.style.setProperty("--grid-columns", Math.min(current.options?.length || (note.hidden ? 1 : 2), width <= 820 ? 2 : 4)); }
});

restore();
const demo = new URLSearchParams(location.search).get("preview");
if (demo === "sent" || demo === "error") {
  Object.assign(answers, { why: "project", video: "a launch video", budget: "€3k and up", name: "Jane", email: "jane@acme.com" });
  step = path().length - 1;
  demo === "sent" ? finish() : fail();
} else if (document.prerendering) {                     // page préparée en arrière-plan : le curseur se place à l'affichage
  draw(false);
  document.addEventListener("prerenderingchange", () => { if (step > 0) draw(); }, { once: true });
} else draw(step > 0);
