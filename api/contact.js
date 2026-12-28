/* ============================================================
   API/CONTACT.JS : reçoit le formulaire, le vérifie et l'envoie par e-mail.
   Tourne sur Vercel, jamais dans le navigateur du visiteur.
   Réglages (Vercel > Settings > Environment Variables) :
     RESEND_API_KEY   obligatoire, clé créée sur resend.com. Ne jamais l'écrire dans un fichier du site.
     CONTACT_TO       optionnel, adresse qui reçoit les demandes
     CONTACT_FROM     optionnel, expéditeur, une fois ton domaine vérifié chez Resend
   ============================================================ */
const { createHash } = require("node:crypto");

const TO = process.env.CONTACT_TO || "motion.maxime@gmail.com";
const FROM = process.env.CONTACT_FROM || "Portfolio <onboarding@resend.dev>";

// Champs acceptés pour chaque demande : [nom, libellé dans l'e-mail, longueur maximale]. Tout le reste est refusé.
const PERSON = [["name", "Nom", 80], ["email", "E-mail", 254]];
const FIELDS = {
  project: [["video", "Vidéo", 160], ["budget", "Budget", 160], ...PERSON],
  hiring: [["role", "Poste", 160], ["company", "Entreprise", 120], ...PERSON],
};
const NOTE_MAX = 1000;
const EMAIL = /^[^\s@<>(),;:"\\[\]]+@[^\s@<>(),;:"\\[\]]+\.[a-z0-9-]{2,}$/i;

/* 5 envois par adresse IP toutes les 10 minutes.
   Compteur gardé en mémoire : il freine un robot simple. La règle du pare-feu Vercel fait le reste. */
const LIMIT = 5;
const WINDOW = 10 * 60 * 1000;
const hits = new Map();
function tooMany(ip) {
  const now = Date.now();
  if (hits.size > 5000) hits.clear();
  const recent = (hits.get(ip) || []).filter((time) => now - time < WINDOW);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > LIMIT;
}

const oneLine = (value) => value.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, " ").replace(/\s+/g, " ").trim();
const manyLines = (value) => value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
const escape = (value) => value.replace(/[&<>"']/g, (sign) => `&#${sign.charCodeAt(0)};`);

/* Renvoie les réponses propres, ou null si quelque chose ne va pas */
function check(body) {
  if (!body || typeof body !== "object" || Array.isArray(body) || !Object.hasOwn(FIELDS, body.why)) return null;
  const answers = { why: body.why };
  for (const [key, , max] of FIELDS[body.why]) {
    if (typeof body[key] !== "string") return null;
    answers[key] = oneLine(body[key]);
    if (!answers[key] || answers[key].length > max) return null;
  }
  if (!EMAIL.test(answers.email)) return null;
  if (body.note !== undefined && typeof body.note !== "string") return null;
  answers.note = manyLines(body.note || "");
  return answers.note.length > NOTE_MAX ? null : answers;
}

/* L'e-mail : un tableau, dans les couleurs du site */
function compose(answers) {
  const project = answers.why === "project";
  // « a launch video » devient « Launch video »
  answers = { ...answers };
  for (const key of ["video", "role", "budget"]) if (answers[key]) answers[key] = answers[key].replace(/^an? /i, "").replace(/^./, (letter) => letter.toUpperCase());
  const title = project ? "Nouveau projet" : "Proposition de poste";
  const subject = `${title} : ${project ? `${answers.video}, ${answers.budget}` : `${answers.role}, ${answers.company}`} (${answers.name})`;
  const rows = FIELDS[answers.why].map(([key, label]) => [label, answers[key], key]);
  if (answers.note) rows.push(["Détails", answers.note, "note"]);
  const text = [title, "", ...rows.map(([label, value]) => `${label} : ${value}`), "", `Réponds à cet e-mail pour écrire à ${answers.name}.`].join("\n");

  const font = "font-family:'Hanken Grotesk',Helvetica,Arial,sans-serif;";
  const line = "border-top:1px solid #d9ccc5;";
  const cell = (key, value) => (key === "email" ? `<a href="mailto:${escape(value)}" style="color:#13182b;text-decoration:underline;text-decoration-color:#f27557;">${escape(value)}</a>` : escape(value).replace(/\n/g, "<br>"));
  const html = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"><title>${escape(subject)}</title></head>
<body style="margin:0;padding:0;background:#fff3ec;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#fff3ec"><tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;border:1px solid #d9ccc5;${font}color:#13182b;">
<tr><td style="padding:28px 24px;font-size:30px;line-height:1.15;letter-spacing:-0.03em;">${title}</td></tr>
<tr><td><table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;${font}font-size:16px;line-height:1.5;">
${rows.map(([label, value, key]) => `<tr><th scope="row" align="left" valign="top" width="112" style="${line}padding:14px 12px 14px 24px;font-weight:400;color:#6f6763;">${label}</th><td valign="top" style="${line}padding:14px 24px 14px 0;word-break:break-word;">${cell(key, value)}</td></tr>`).join("\n")}
</table></td></tr>
<tr><td bgcolor="#f27557"><a href="mailto:${escape(answers.email)}?subject=${encodeURIComponent(project ? "Your video project" : "Your job offer")}" style="display:block;padding:18px 24px;${font}font-size:18px;color:#13182b;text-decoration:none;">Répondre à ${escape(answers.name)}</a></td></tr>
</table></td></tr></table></body></html>`;
  return { subject, text, html };
}

module.exports = async function handler(request, response) {
  const reply = (status, error) => response.status(status).json(error ? { ok: false, error } : { ok: true });
  response.setHeader("Cache-Control", "no-store");

  if (request.method !== "POST") { response.setHeader("Allow", "POST"); return reply(405, "method"); }
  // Seulement depuis ce site, en JSON, et de petite taille
  let origin = "";
  try { origin = new URL(request.headers.origin).host; } catch { /* absent ou invalide */ }
  if (!origin || origin !== (request.headers["x-forwarded-host"] || request.headers.host)) return reply(403, "origin");
  if (!String(request.headers["content-type"]).startsWith("application/json")) return reply(415, "type");
  if (Number(request.headers["content-length"] || 0) > 10000) return reply(413, "size");

  const ip = String(request.headers["x-real-ip"] || request.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
  if (tooMany(ip)) { response.setHeader("Retry-After", "600"); return reply(429, "limit"); }

  let body;
  try { body = request.body; } catch { return reply(400, "json"); }
  // Champ piège rempli, donc un robot : on lui répond que tout va bien, et rien n'est envoyé
  if (body?.website) return reply(200);
  const answers = check(body);
  if (!answers) return reply(400, "invalid");
  if (!process.env.RESEND_API_KEY) { console.error("contact: RESEND_API_KEY manquante"); return reply(503, "setup"); }

  try {
    const sent = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        // Même message envoyé deux fois (« Try again ») : un seul e-mail reçu
        "Idempotency-Key": createHash("sha256").update(JSON.stringify(answers)).digest("hex"),
      },
      body: JSON.stringify({ from: FROM, to: [TO], reply_to: answers.email, ...compose(answers) }),
    });
    if (!sent.ok) { console.error("contact: Resend a répondu", sent.status); return reply(502, "send"); }
    return reply(200);
  } catch (error) {
    console.error("contact: envoi impossible", error.name);   // jamais les données du visiteur
    return reply(502, "send");
  }
};
