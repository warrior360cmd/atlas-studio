// Kaldevo free tools. Everything runs in the visitor's browser: nothing typed or dropped here is sent to Kaldevo.
// Saved watches live in this browser's localStorage only; they are never sent anywhere.
// Only the Ciblari tool calls an outside service: the French State's public company register API.
(() => {
  const DOC = typeof document !== "undefined";
  const FR = !DOC || document.documentElement.lang !== "en";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = (s, r = document) => r.querySelector(s);
  const fold = (s) => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const tr = (fr, en) => (FR ? fr : en);
  const row = (ok, text) => `<li class="t-${ok === null ? "info" : ok ? "ok" : "bad"}"><span class="t-ic" aria-hidden="true">${ok === null ? "i" : ok ? "✓" : "!"}</span><span>${text}</span></li>`;
  const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  // ---------- Duofiche: French/English listing checker ----------
  const GLOSS = [["faïence", "earthenware"], ["grès", "stoneware"], ["porcelaine", "porcelain"], ["terre cuite", "terracotta"], ["lin", "linen"],
    ["laine", "wool"], ["mérinos", "merino"], ["coton", "cotton"], ["soie", "silk"], ["cachemire", "cashmere"], ["cuir pleine fleur", "full-grain"],
    ["acier inoxydable", "stainless steel"], ["inox", "stainless"], ["laiton", "brass"], ["cuivre", "copper"], ["chêne", "oak"], ["noyer", "walnut"],
    ["hêtre", "beech"], ["bois massif", "solid wood"], ["lave-vaisselle", "dishwasher"], ["fait main", "handmade|hand-made|hand made"], ["émaillé", "glaze"]];
  const HYPE = /\b(best|perfect|amazing|premium|luxury|luxurious|exceptional|stunning|ultimate|unique|world-class|incredible)\b/gi;
  const nums = (s) => (String(s).replace(/(\d)[\s  ](?=\d{3}\b)/g, "$1").match(/\d+(?:[.,]\d+)?/g) || []).map((n) => n.replace(",", "."));
  const units = (s) => new Set((fold(s).match(/\d\s?(cm|mm|ml|cl|kg|°c|%|m|l|g|w|v|gsm)\b/g) || []).map((u) => u.replace(/^\d\s?/, "").replace(/^gsm$/, "g")));
  function checkPair(fr, en) {
    const out = []; let pass = 0, total = 0;
    const t = (ok, text) => { total++; if (ok) pass++; out.push(row(ok, text)); };
    const a = nums(fr).sort(), b = nums(en).sort();
    const missing = a.filter((x) => { const i = b.indexOf(x); if (i < 0) return true; b.splice(i, 1); return false; });
    t(!missing.length && !b.length, missing.length || b.length
      ? tr(`Chiffres différents : ${esc(missing.join(", ") || "—")} absent(s) en anglais${b.length ? `, ${esc(b.join(", "))} en trop` : ""}.`, `Numbers differ: ${esc(missing.join(", ") || "—")} missing in English${b.length ? `, ${esc(b.join(", "))} extra` : ""}.`)
      : tr(`Les ${a.length} chiffres sont identiques dans les deux langues.`, `All ${a.length} numbers match in both languages.`));
    const uf = units(fr), ue = units(en), lostU = [...uf].filter((u) => !ue.has(u));
    t(!lostU.length, lostU.length ? tr(`Unité(s) absente(s) en anglais : ${esc(lostU.join(", "))}.`, `Unit(s) missing in English: ${esc(lostU.join(", "))}.`) : tr("Unités conservées.", "Units kept."));
    const ff = fold(fr), fe = fold(en), gl = GLOSS.filter(([f, e]) => new RegExp(`(^|[^a-z])${fold(f)}([^a-z]|$)`).test(ff) && !new RegExp(`\\b(${e})`).test(fe));
    t(!gl.length, gl.length ? tr(`Terme de métier à vérifier : ${gl.map(([f, e]) => `« ${esc(f)} » → <em>${esc(e.split("|")[0])}</em>`).join(", ")}.`, `Trade term to check: ${gl.map(([f, e]) => `“${esc(f)}” → <em>${esc(e.split("|")[0])}</em>`).join(", ")}.`) : tr("Termes de métier cohérents avec le glossaire.", "Trade terms consistent with the glossary."));
    const hype = [...new Set((en.match(HYPE) || []).map((w) => w.toLowerCase()))].filter((w) => !new RegExp(`\\b${w}\\b`, "i").test(fr));
    t(!hype.length, hype.length ? tr(`Mot(s) promotionnel(s) ajouté(s) en anglais : ${esc(hype.join(", "))}.`, `Promotional word(s) added in English: ${esc(hype.join(", "))}.`) : tr("Aucun superlatif ajouté.", "No superlative added."));
    const comma = en.match(/\b\d+,\d{1,2}\b/g);
    t(!comma, comma ? tr(`Virgule décimale française dans le texte anglais : ${esc(comma.join(", "))} (écrire 9.5).`, `French decimal comma in English text: ${esc(comma.join(", "))} (write 9.5).`) : tr("Séparateur décimal correct en anglais.", "Correct decimal separator in English."));
    const ratio = fr.trim() ? en.trim().length / fr.trim().length : 1;
    t(ratio > 0.6, ratio > 0.6 ? tr("Longueur cohérente avec le texte français.", "Length consistent with the French text.") : tr("Texte anglais nettement plus court : traduction peut-être incomplète.", "English text much shorter: translation may be incomplete."));
    return { out, pass, total };
  }
  function csvParse(text) {
    const rows = []; let r = [], f = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true; else if (c === "," || c === ";") { r.push(f); f = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; r.push(f); rows.push(r); r = []; f = ""; }
      else f += c;
    }
    if (f || r.length) { r.push(f); rows.push(r); }
    return rows.filter((x) => x.some((v) => v.trim()));
  }
  function localoom(root) {
    const fr = $("[name=fr]", root), en = $("[name=en]", root), res = $(".t-res", root), score = $(".t-score", root);
    const run = () => {
      const { out, pass, total } = checkPair(fr.value, en.value);
      res.innerHTML = `<ul class="t-list">${out.join("")}</ul>`;
      score.innerHTML = `<strong class="num">${pass}/${total}</strong> ${tr("contrôles réussis", "checks passed")}`;
      score.dataset.level = pass === total ? "ok" : pass >= total - 2 ? "mid" : "bad";
    };
    fr.addEventListener("input", debounce(run)); en.addEventListener("input", debounce(run)); run();
    $("[name=csv]", root)?.addEventListener("change", async (ev) => {
      const file = ev.target.files[0], box = $(".t-csv", root); if (!file) return;
      if (file.size > 5e6) { box.innerHTML = `<p>${tr("Fichier trop lourd (5 Mo max ici).", "File too large (5 MB max here).")}</p>`; return; }
      const rows = csvParse(await file.text()); const head = rows.shift() || [];
      let iF = head.findIndex((h) => /(^|[^a-z])fr|french|fran/i.test(h)), iE = head.findIndex((h) => /(^|[^a-z])en|english|angl/i.test(h));
      if (iF < 0 || iE < 0 || iF === iE) { iF = 1; iE = 2; }
      const iS = Math.max(0, head.findIndex((h) => /sku|ref|handle|id/i.test(h)));
      const bad = []; let ok = 0;
      rows.slice(0, 2000).forEach((r) => { const c = checkPair(r[iF] || "", r[iE] || ""); if (c.pass === c.total) ok++; else bad.push([r[iS] || "?", c.total - c.pass, c.out.filter((x) => x.includes("t-bad")).map((x) => x.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()).join(" · ")]); });
      box.innerHTML = `<p><strong class="num">${ok}/${ok + bad.length}</strong> ${tr("lignes sans écart", "rows with no issue")} — ${tr("colonnes", "columns")} « ${esc(head[iF] ?? iF)} » / « ${esc(head[iE] ?? iE)} ». ${tr("Le fichier n'a pas quitté votre navigateur.", "The file never left your browser.")}</p>`
        + (bad.length ? `<div class="t-scroll"><table class="t-table"><thead><tr><th>${tr("Référence", "Reference")}</th><th>${tr("Écarts", "Issues")}</th><th>${tr("Détail", "Detail")}</th></tr></thead><tbody>${bad.slice(0, 200).map(([s, n, d]) => `<tr><td class="mono">${esc(s)}</td><td class="num">${n}</td><td>${esc(d)}</td></tr>`).join("")}</tbody></table></div>` : "");
    });
  }

  // ---------- Ciblari: official company card (French State register, live) ----------
  const TRANCHE = { "00": "0", "01": "1–2", "02": "3–5", "03": "6–9", "11": "10–19", "12": "20–49", "21": "50–99", "22": "100–199", "31": "200–249", "32": "250–499", "41": "500–999", "42": "1 000–1 999", "51": "2 000–4 999", "52": "5 000–9 999", "53": "10 000+" };
  const eur = (v) => new Intl.NumberFormat(FR ? "fr-FR" : "en-GB", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(v);
  function card(c) {
    const today = new Date().toLocaleDateString(FR ? "fr-FR" : "en-GB");
    const age = c.date_creation ? Math.floor((Date.now() - new Date(c.date_creation)) / 3.15576e10) : null;
    const fin = c.finances ? Object.entries(c.finances).sort((a, b) => b[0] - a[0])[0] : null;
    const dir = (c.dirigeants || []).slice(0, 4).map((d) => esc([d.prenoms, d.nom, d.denomination].filter(Boolean).join(" ")) + (d.qualite ? ` <span class="t-mute">(${esc(d.qualite)})</span>` : "")).join("<br>");
    const src = `https://annuaire-entreprises.data.gouv.fr/entreprise/${encodeURIComponent(c.siren)}`;
    const sig = [];
    if (age !== null) sig.push(tr(`Créée il y a ${age} an${age > 1 ? "s" : ""} (${esc(c.date_creation)})`, `Founded ${age} year${age > 1 ? "s" : ""} ago (${esc(c.date_creation)})`));
    if (c.nombre_etablissements_ouverts > 1) sig.push(tr(`${c.nombre_etablissements_ouverts} établissements ouverts`, `${c.nombre_etablissements_ouverts} open sites`));
    if (fin) sig.push(tr(`Comptes ${esc(fin[0])} publiés`, `${esc(fin[0])} accounts published`));
    return `<article class="t-card">
<header><h3>${esc(c.nom_complet)}</h3><p class="mono">SIREN ${esc(c.siren)}</p></header>
${c.opposition_diffusion_commerciale ? `<p class="t-warn">${tr("Cette entreprise s'oppose à la prospection commerciale (statut Insee). Ne la démarchez pas.", "This company has opted out of commercial prospecting (Insee status). Do not contact it.")}</p>` : ""}
<dl class="facts">
<dt>${tr("État", "Status")}</dt><dd>${c.etat_administratif === "A" ? tr("Active", "Active") : tr("Fermée", "Closed")}</dd>
<dt>${tr("Activité (NAF)", "Activity (NAF)")}</dt><dd class="mono">${esc(c.activite_principale || "—")}</dd>
<dt>${tr("Catégorie", "Category")}</dt><dd>${esc(c.categorie_entreprise || "—")}</dd>
<dt>${tr("Effectif", "Headcount")}</dt><dd>${TRANCHE[c.tranche_effectif_salarie] ? esc(TRANCHE[c.tranche_effectif_salarie]) + tr(" salariés", " employees") + (c.annee_tranche_effectif_salarie ? ` (${esc(c.annee_tranche_effectif_salarie)})` : "") : tr("Non diffusé", "Not published")}</dd>
<dt>${tr("Siège", "Head office")}</dt><dd>${esc(c.siege?.adresse || "—")}</dd>
${fin ? `<dt>${tr("Chiffre d'affaires", "Revenue")} ${esc(fin[0])}</dt><dd class="num">${fin[1].ca != null ? eur(fin[1].ca) : "—"}${fin[1].resultat_net != null ? ` · ${tr("résultat", "net income")} ${eur(fin[1].resultat_net)}` : ""}</dd>` : ""}
${dir ? `<dt>${tr("Dirigeants", "Officers")}</dt><dd>${dir}</dd>` : ""}
</dl>
${sig.length ? `<p class="t-sig"><strong>${tr("Signaux publics", "Public signals")}</strong> ${sig.join(" · ")}</p>` : ""}
<p class="t-src">${tr("Source", "Source")} : <a href="${src}" rel="noopener" target="_blank">Annuaire des Entreprises (data.gouv.fr)</a> — ${tr("consulté le", "retrieved")} ${today}.</p>
</article>`;
  }
  function batch(root) {  // up to 20 names or SIRENs, one per line: registry status + prospecting opt-out, CSV export
    const f = $(".t-batch", root); if (!f) return;
    const out = $(".t-bres", root);
    f.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const lines = f.list.value.split(/\n/).map((x) => x.trim()).filter((x) => x.length >= 3).slice(0, 20);
      if (!lines.length) return; const rows = [];
      for (const [i, q] of lines.entries()) {
        out.innerHTML = `<p>${tr("Vérification", "Checking")} ${i + 1}/${lines.length}…</p>`;
        try {
          const r = await fetch(`https://recherche-entreprises.api.gouv.fr/search?q=${encodeURIComponent(q)}&per_page=1`); const c = (await r.json()).results?.[0];
          rows.push(c ? [q, c.nom_complet, c.siren, c.etat_administratif === "A" ? tr("active", "active") : tr("fermée", "closed"), c.opposition_diffusion_commerciale ? tr("OUI — ne pas démarcher", "YES — do not contact") : tr("non", "no"), c.siege?.libelle_commune || ""] : [q, tr("introuvable", "not found"), "", "", "", ""]);
        } catch { rows.push([q, tr("erreur registre", "register error"), "", "", "", ""]); }
        await new Promise((r) => setTimeout(r, 180));
      }
      const head = [tr("Recherche", "Query"), tr("Entreprise trouvée", "Company found"), "SIREN", tr("État", "Status"), tr("Opposition prospection", "Prospecting opt-out"), tr("Commune", "Town")];
      const opp = rows.filter((x) => /^(OUI|YES)/.test(x[4])).length;
      out.innerHTML = `<p><strong class="num">${opp}</strong> ${tr("entreprise(s) à ne pas démarcher sur", "company(ies) not to contact out of")} ${rows.length}. ${tr("Vérifiez que l'entreprise trouvée est bien celle visée.", "Check the company found is the one you meant.")}</p>
<p class="cta"><button class="btn ghost" type="button" data-bcsv>${tr("Exporter en CSV", "Export as CSV")}</button></p>
<div class="t-scroll"><table class="t-table"><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((x) => `<tr${/^(OUI|YES)/.test(x[4]) ? ' class="t-optout"' : ""}>${x.map((v) => `<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
      $("[data-bcsv]", out).addEventListener("click", () => csvDownload("verification-registre.csv", [head, ...rows]));
    });
  }
  function signaldesk(root) {
    batch(root);
    const form = $("form", root), list = $(".t-res", root), st = $(".t-status", root);
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault(); const q = form.q.value.trim(); if (q.length < 3) { st.textContent = tr("Saisissez au moins 3 caractères.", "Type at least 3 characters."); return; }
      st.textContent = tr("Recherche dans le registre officiel…", "Searching the official register…"); list.innerHTML = "";
      try {
        const r = await fetch(`https://recherche-entreprises.api.gouv.fr/search?q=${encodeURIComponent(q)}&per_page=5`);
        if (!r.ok) throw new Error(String(r.status));
        const d = await r.json();
        st.textContent = d.total_results ? tr(`${d.total_results} résultat(s) — les ${Math.min(5, d.total_results)} premier${Math.min(5, d.total_results) > 1 ? "s" : ""} :`, `${d.total_results} result(s) — first ${Math.min(5, d.total_results)}:`) : tr("Aucune entreprise trouvée.", "No company found.");
        list.innerHTML = (d.results || []).map((c, i) => `<details class="t-hit"${i === 0 ? " open" : ""}><summary><strong>${esc(c.nom_complet)}</strong> <span class="t-mute">${esc(c.siege?.libelle_commune || "")} · ${esc(c.siren)}</span></summary>${card(c)}</details>`).join("");
      } catch { st.innerHTML = tr("Registre momentanément indisponible. <a href=\"https://annuaire-entreprises.data.gouv.fr\" rel=\"noopener\" target=\"_blank\">Vérifiez sur le registre officiel</a>.", "Register temporarily unavailable. <a href=\"https://annuaire-entreprises.data.gouv.fr\" rel=\"noopener\" target=\"_blank\">Check the official register</a>."); }
    });
  }

  // ---------- Rouagia: payback calculator + automation readiness ----------
  function flowpatch(root) {
    const f = $("form", root), res = $(".t-res", root);
    const run = () => {
      const n = +f.n.value || 0, m = +f.m.value || 0, c = +f.c.value || 0, e = +f.e.value || 0;
      const hours = (n * m / 60) * 47, cost = hours * c * (1 + e / 100);
      const yes = [...f.querySelectorAll("input[type=checkbox]")].filter((x) => x.checked).length;
      const pay = cost > 0 ? (350 + 2000) / (cost / 12) : Infinity;
      const verdict = yes >= 4 ? tr("Bonne candidate : règles claires, données accessibles.", "Good candidate: clear rules, reachable data.")
        : yes >= 2 ? tr("Possible, mais commencez par le diagnostic pour lever les inconnues.", "Possible, but start with the diagnostic to clear the unknowns.")
        : tr("Pas encore prête : écrivez d'abord les règles et identifiez les données.", "Not ready yet: write the rules down and locate the data first.");
      res.innerHTML = `<div class="t-kpis"><div><span class="num">${Math.round(hours)} h</span><small>${tr("par an sur cette tâche", "per year on this task")}</small></div>
<div><span class="num">${Math.round(cost).toLocaleString(FR ? "fr-FR" : "en-US")} €</span><small>${tr("coût annuel estimé, reprises comprises", "estimated yearly cost, rework included")}</small></div>
<div><span class="num">${isFinite(pay) ? (pay < 1 ? "< 1" : Math.ceil(pay)) : "—"} ${tr("mois", "months")}</span><small>${tr("pour rembourser diagnostic + réalisation (dès 2 350 €)", "to pay back diagnostic + build (from €2,350)")}</small></div></div>
<p class="t-verdict" data-level="${yes >= 4 ? "ok" : yes >= 2 ? "mid" : "bad"}"><strong>${yes}/5</strong> — ${verdict}</p>
<p class="t-mute">${tr("Hypothèses : 47 semaines travaillées par an ; coût horaire chargé saisi en euros ; estimation indicative, pas une promesse de gain.", "Assumptions: 47 working weeks a year; loaded hourly cost entered in euros; an indicative estimate, not a promised saving.")}</p>`;
    };
    f.addEventListener("input", run); f.addEventListener("submit", (ev) => ev.preventDefault()); run();
  }

  // ---------- Candiluma: CV vs job offer analysis ----------
  const STOP = new Set(("a au aux avec ce ces dans de des du elle en et eux il je la le les leur lui ma mais me même mes moi mon ne nos notre nous on ou par pas pour qu que qui sa se ses son sur ta te tes toi ton tu un une vos votre vous " +
    "c d j l m n s t y ete etre avoir fait faire plus tres tout tous toute toutes ainsi afin chez entre sans sous dont cette cet " +
    "the and or of to in for with on at by from as is are be will an our your you we this that these those it its their they them who what which " +
    "poste profil mission missions candidat candidate job role team equipe entreprise company cdi cdd temps plein full time years ans experience").split(" "));
  const RISKY = /(?<!\p{L})(fluent|bilingual|native|expert|guru|ninja|rockstar|passionate|dynamic|motivated|hard-working|team player|perfectionist|dynamique|motivée?|passionnée?|rigoureuse?|rigoureux|autonome|bilingue|courant)(?!\p{L})/giu;
  const PERSO = [[/\b(né|née|born)\b|\b\d{1,2}\/\d{1,2}\/(19|20)\d{2}\b/i, tr("date de naissance", "date of birth")], [/\b\d{2}\s?ans\b|\bage\s?:?\s?\d{2}\b/i, tr("âge", "age")],
    [/\b(marié|mariée|célibataire|married|single|divorcé)/i, tr("situation familiale", "marital status")], [/\bnationalit/i, tr("nationalité", "nationality")], [/\bphoto\b/i, "photo"]];
  const stem = (w) => {
    if (w.length <= 4) return w;
    // Avoid truncating words like 'micro-services', 'recherchons', 'kubernetes', 'anglais'
    if (w.includes("-")) return w;
    // Remove plural 's' only for words ending in vowel + s, not consonant + s
    return w.replace(/([aeiouy])s$/i, "$1").replace(/([^aeiouy])es$/i, "$1");
  };
  const lang = (s) => { const w = fold(s).split(/\W+/); const fr = w.filter((x) => ["le", "la", "les", "des", "et", "de", "du", "vous", "pour", "avec"].includes(x)).length;
    const en = w.filter((x) => ["the", "and", "you", "with", "for", "will", "our", "your", "of", "to"].includes(x)).length; return fr > en ? "fr" : en > fr ? "en" : ""; };
  const words = (s) => fold(s).replace(/[^a-z0-9+#.\-\s]/g, " ").split(/\s+/).map((w) => w.replace(/^[.\-]+|[.\-]+$/g, "")).filter((w) => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w)).map(stem);
  function careerlift(root) {
    const cv = $("[name=cv]", root), job = $("[name=job]", root), res = $(".t-res", root), score = $(".t-score", root);
    const run = () => {
      const jw = words(job.value), cw = new Set(words(cv.value)), freq = {};
      jw.forEach((w) => (freq[w] = (freq[w] || 0) + 1));
      const top = Object.entries(freq).sort((a, b) => b[1] - a[1] || b[0].length - a[0].length).slice(0, 20).map(([w]) => w);
      const miss = top.filter((w) => !cw.has(w)), cov = top.length ? Math.round(((top.length - miss.length) / top.length) * 100) : 0;
      const lines = cv.value.split(/\n/).filter((l) => l.trim().length > 15), quant = lines.filter((l) => /\d/.test(l)).length;
      const risky = [...new Set((cv.value.match(RISKY) || []).map((w) => w.toLowerCase()))];
      const perso = PERSO.filter(([re]) => re.test(cv.value)).map(([, l]) => l);
      const n = (cv.value.match(/\S+/g) || []).length;
      if (top.length) {
        score.innerHTML = `<strong class="num">${cov} %</strong> ${tr("des mots-clés de l'offre présents dans le CV", "of the job's keywords found in the CV")} <span class="t-done" aria-hidden="true">✓</span>`;
      } else {
        score.innerHTML = `<span class="num">—</span> ${tr("Collez l'offre visée pour voir la couverture", "Paste the target job to see coverage")}`;
        score.dataset.level = "mid";
      }
      if (top.length) {
        score.dataset.level = cov >= 70 ? "ok" : cov >= 45 ? "mid" : "bad";
      }
      const lc = lang(cv.value), lj = lang(job.value), mixed = lc && lj && lc !== lj;
      res.innerHTML = `<ul class="t-list">
${mixed ? row(null, tr("Le CV et l'offre ne sont pas dans la même langue : comparez l'offre avec la version de votre CV écrite dans sa langue.", "The CV and the job are not in the same language: compare the job with the version of your CV written in its language.")) : ""}
${row(miss.length < 6, miss.length ? tr(`Mots de l'offre absents du CV : ${miss.map(esc).join(", ")}. Ajoutez-les seulement s'ils décrivent une expérience réelle.`, `Job words missing from the CV: ${miss.map(esc).join(", ")}. Add them only if they describe real experience.`) : tr("Les mots importants de l'offre sont couverts.", "The job's key words are covered."))}
${row(quant >= lines.length * 0.3, tr(`${quant} ligne(s) sur ${lines.length} contiennent un chiffre (volume, délai, budget). Chiffrez ce qui est réel et vérifiable.`, `${quant} of ${lines.length} line(s) contain a number (volume, time, budget). Quantify what is real and verifiable.`))}
${row(!risky.length, risky.length ? tr(`Mots à justifier ou retirer : ${risky.map(esc).join(", ")} — un recruteur les vérifiera en entretien.`, `Words to back up or remove: ${risky.map(esc).join(", ")} — a recruiter will test them in interview.`) : tr("Pas d'adjectif creux ni de niveau non prouvé.", "No empty adjectives or unproven levels."))}
${row(!perso.length, perso.length ? tr(`Pour le Royaume-Uni et les États-Unis, retirez : ${perso.map(esc).join(", ")}.`, `For the UK and the US, remove: ${perso.map(esc).join(", ")}.`) : tr("Aucune information personnelle à retirer pour un CV anglophone.", "No personal details to remove for an English-language CV."))}
${row(n >= 250 && n <= 900, tr(`${n} mots : ${n < 250 ? "un peu court, détaillez vos réalisations" : n > 900 ? "long, resserrez sur ce qui sert l'offre" : "longueur adaptée"}.`, `${n} words: ${n < 250 ? "a little short, detail your achievements" : n > 900 ? "long, focus on what serves the job" : "suitable length"}.`))}
</ul>`;
    };
    cv.addEventListener("input", debounce(run, 350)); job.addEventListener("input", debounce(run, 350)); run();
  }

  // ---------- Saved watches (this browser only) and calendar reminders ----------
  const store = {
    get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  };
  const ymd = (d) => { const x = new Date(d); return `${x.getFullYear()}${String(x.getMonth() + 1).padStart(2, "0")}${String(x.getDate()).padStart(2, "0")}`; };
  const icsEsc = (s) => String(s ?? "").replace(/[\;,]/g, (c) => "\\" + c).replace(/\r?\n/g, "\\n").slice(0, 900);
  // All-day event on the deadline, with reminders 7 days and 2 days before. Returns the .ics text.
  function icsText(title, date, url, note) {
    const d = new Date(date), next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
    const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
    const alarm = (n) => ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsEsc(title)}`, `TRIGGER:-P${n}D`, "END:VALARM"];
    return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Kaldevo//Outils gratuits//FR", "CALSCALE:GREGORIAN", "BEGIN:VEVENT",
      `UID:${stamp}-${Math.random().toString(36).slice(2)}@kaldevo`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${ymd(d)}`, `DTEND;VALUE=DATE:${ymd(next)}`,
      `SUMMARY:${icsEsc(title)}`, `DESCRIPTION:${icsEsc([note, url].filter(Boolean).join("\n"))}`, ...(url ? [`URL:${url}`] : []),
      ...alarm(7), ...alarm(2), "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  }
  function icsDownload(name, title, date, url, note) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([icsText(title, date, url, note)], { type: "text/calendar;charset=utf-8" }));
    a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  const calBtn = (i) => `<button class="t-link" type="button" data-ics="${i}">${tr("+ Ajouter au calendrier", "+ Add to calendar")}</button>`;
  const NEW = `<span class="t-new">${tr("Nouveau", "New")}</span>`;
  async function copyLink(btn) {
    try { await navigator.clipboard.writeText(location.href); btn.textContent = tr("Lien copié", "Link copied"); }
    catch { btn.textContent = tr("Copiez l'adresse de la page", "Copy the page address"); }
  }

  // ---------- Achaleo: public tenders (BOAMP open data, live) ----------
  const BOAMP = "https://boamp-datadila.opendatasoft.com/api/explore/v2.1/catalog/datasets/boamp/records";
  const qstr = (s) => String(s).replace(/["\\]/g, " ").trim();
  function csvDownload(name, rows) {
    const c = rows.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";")).join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + c], { type: "text/csv;charset=utf-8" }));
    a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  const WK = "kaldevo.achaleo.watches";  // [{q, dep, mode, seen:[idweb], at}]
  function soumissio(root) {
    const form = $("form", root), list = $(".t-res", root), st = $(".t-status", root);
    const panel = document.createElement("div"); panel.className = "t-watch"; form.after(panel);
    let last = [];
    const keyOf = (w) => `${w.q.toLowerCase()}|${w.dep}|${w.mode}`;
    const drawPanel = () => {
      const ws = store.get(WK, []);
      panel.innerHTML = ws.length ? `<p class="t-wh">${tr("Vos veilles enregistrées dans ce navigateur", "Your watches saved in this browser")}</p><ul class="t-chips">${ws.map((w, i) =>
        `<li><button type="button" class="t-chip" data-run="${i}">${esc(w.q)}${w.dep ? ` · ${esc(w.dep)}` : ""}${w.mode === "won" ? ` · ${tr("gagnants", "winners")}` : ""}</button><button type="button" class="t-x" data-del="${i}" aria-label="${tr("Supprimer la veille", "Delete watch")} ${esc(w.q)}">×</button></li>`).join("")}</ul>` : "";
    };
    panel.addEventListener("click", (ev) => {
      const ws = store.get(WK, []), run = ev.target.closest("[data-run]"), del = ev.target.closest("[data-del]");
      if (run) { const w = ws[+run.dataset.run]; form.q.value = w.q; form.dep.value = w.dep; form.mode.value = w.mode; form.requestSubmit(); }
      if (del) { ws.splice(+del.dataset.del, 1); store.set(WK, ws); drawPanel(); }
    });
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const q = qstr(form.q.value), dep = form.dep.value.trim().toUpperCase(), mode = form.mode.value;
      if (q.length < 3) { st.textContent = tr("Saisissez au moins 3 caractères.", "Type at least 3 characters."); return; }
      if (dep && !/^(\d{1,3}|2A|2B)$/.test(dep)) { st.textContent = tr("Département : un numéro comme 69, 2A ou 974.", "Département: a number like 69, 2A or 974."); return; }
      const where = [`search(objet, "${q}")`]; if (dep) where.push(`code_departement="${dep.replace(/^0(?=\d$)/, "")}"`);
      if (mode === "open") where.push("datelimitereponse>now()"); else where.push("titulaire is not null", "dateparution>=now(months=-12)");
      const p = new URLSearchParams({ limit: mode === "open" ? "50" : "100", where: where.join(" and "), order_by: mode === "open" ? "datelimitereponse asc" : "dateparution desc" });
      st.textContent = tr("Recherche dans le BOAMP…", "Searching BOAMP…"); list.innerHTML = "";
      try {
        const r = await fetch(`${BOAMP}?${p}`); if (!r.ok) throw new Error(String(r.status));
        const d = await r.json(); last = d.results || [];
        const today = new Date().toLocaleDateString(FR ? "fr-FR" : "en-GB");
        try { history.replaceState(null, "", `?${new URLSearchParams({ q, ...(dep ? { dep } : {}), mode })}${location.hash}`); } catch { /* sandboxed preview */ }
        if (!last.length) { st.textContent = tr("Aucune annonce trouvée. Essayez un mot plus général.", "No notice found. Try a broader word."); return; }
        const ws = store.get(WK, []), wi = ws.findIndex((w) => keyOf(w) === keyOf({ q, dep, mode })), watch = ws[wi];
        const seen = new Set(watch ? watch.seen : []), fresh = (x) => watch && !seen.has(x.idweb);
        const nNew = watch ? last.filter(fresh).length : 0, since = watch ? new Date(watch.at).toLocaleDateString(FR ? "fr-FR" : "en-GB") : "";
        if (watch) { ws[wi] = { ...watch, seen: [...new Set([...last.map((x) => x.idweb), ...watch.seen])].slice(0, 400), at: Date.now() }; store.set(WK, ws); }
        const csvBtn = `<p class="cta t-acts"><button class="btn ghost" type="button" data-csv>${tr("Exporter en CSV", "Export as CSV")}</button>`
          + (watch ? "" : `<button class="btn ghost" type="button" data-save>${tr("Suivre cette recherche", "Watch this search")}</button>`)
          + `<button class="btn ghost" type="button" data-copy>${tr("Copier le lien", "Copy link")}</button></p>`
          + (watch ? `<p class="t-note">${nNew ? tr(`${nNew} nouvelle(s) annonce(s) depuis votre dernière visite du ${since}.`, `${nNew} new notice(s) since your last visit on ${since}.`) : tr(`Rien de nouveau depuis votre dernière visite du ${since}.`, `Nothing new since your last visit on ${since}.`)}</p>` : "");
        if (mode === "open") {
          st.textContent = tr(`${d.total_count} appel(s) d'offres ouvert(s) — source BOAMP, consulté le ${today}.`, `${d.total_count} open tender(s) — source BOAMP, retrieved ${today}.`);
          list.innerHTML = csvBtn + `<ul class="t-tenders">${last.map((x, i) => {
            const days = Math.ceil((new Date(x.datelimitereponse) - Date.now()) / 864e5);
            const lvl = days <= 7 ? "bad" : days <= 14 ? "mid" : "ok";
            return `<li><span class="t-due" data-level="${lvl}"><strong class="num">J-${days}</strong><small>${esc(new Date(x.datelimitereponse).toLocaleDateString(FR ? "fr-FR" : "en-GB"))}</small></span>
<span class="t-tbody">${fresh(x) ? NEW : ""}<a href="${esc(x.url_avis)}" rel="noopener" target="_blank">${esc(x.objet)}</a><small>${esc(x.nomacheteur)} · ${tr("dép.", "dept")} ${esc((x.code_departement || []).join(", "))} · ${esc(x.procedure_libelle || x.type_procedure || "")} · ${esc((x.type_marche || []).join(", "))}</small>${days >= 0 ? calBtn(i) : ""}</span></li>`; }).join("")}</ul>`;
        } else {
          const count = {}; last.forEach((x) => [...new Set(x.titulaire || [])].forEach((t) => { const k = t.trim().toUpperCase(); if (k) count[k] = (count[k] || 0) + 1; }));
          const top = Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 12);
          st.textContent = tr(`${d.total_count} marché(s) attribué(s) sur 12 mois — analyse des ${last.length} plus récents, source BOAMP, consulté le ${today}.`, `${d.total_count} awarded contract(s) over 12 months — the latest ${last.length} analysed, source BOAMP, retrieved ${today}.`);
          list.innerHTML = csvBtn + `<h3 class="t-h3">${tr("Qui remporte ces marchés", "Who wins these contracts")}</h3><ol class="t-rank">${top.map(([n, c]) => `<li><span>${esc(n)}</span><strong class="num">${c}</strong></li>`).join("")}</ol>
<h3 class="t-h3">${tr("Derniers résultats", "Latest awards")}</h3><ul class="t-tenders">${last.slice(0, 15).map((x) => `<li><span class="t-tbody">${fresh(x) ? NEW : ""}<a href="${esc(x.url_avis)}" rel="noopener" target="_blank">${esc(x.objet)}</a><small>${esc(x.nomacheteur)} · ${esc(x.dateparution)} · ${tr("titulaire(s)", "winner(s)")} : ${esc([...new Set(x.titulaire || [])].join(", "))}</small></span></li>`).join("")}</ul>`;
        }
        $("[data-copy]", list).addEventListener("click", (e) => copyLink(e.currentTarget));
        $("[data-save]", list)?.addEventListener("click", (e) => {
          const all = store.get(WK, []).filter((w) => keyOf(w) !== keyOf({ q, dep, mode }));
          const ok = store.set(WK, [{ q, dep, mode, seen: last.map((x) => x.idweb), at: Date.now() }, ...all].slice(0, 8));
          e.currentTarget.textContent = ok ? tr("Veille enregistrée dans ce navigateur", "Watch saved in this browser") : tr("Enregistrement impossible dans ce navigateur", "This browser blocks saving");
          e.currentTarget.disabled = true; drawPanel();
        });
        $("[data-csv]", list).addEventListener("click", () => csvDownload(`boamp-${mode}-${q.slice(0, 20).replace(/\W+/g, "-")}.csv`,
          [["idweb", "objet", "acheteur", "departements", "parution", "date_limite", "procedure", "titulaires", "lien"],
           ...last.map((x) => [x.idweb, x.objet, x.nomacheteur, (x.code_departement || []).join(" "), x.dateparution, x.datelimitereponse || "", x.procedure_libelle || "", [...new Set(x.titulaire || [])].join(" | "), x.url_avis])]));
      } catch { st.textContent = tr("BOAMP momentanément indisponible. Réessayez dans un instant.", "BOAMP temporarily unavailable. Please retry in a moment."); }
    });
    list.addEventListener("click", (e) => {
      const b = e.target.closest("[data-ics]"); if (!b) return; const x = last[+b.dataset.ics];
      icsDownload(`date-limite-${x.idweb}.ics`, tr(`Date limite : ${x.objet}`, `Deadline: ${x.objet}`).slice(0, 180), x.datelimitereponse, x.url_avis, `${x.nomacheteur} — BOAMP ${x.idweb}`);
    });
    drawPanel();
    const u = new URLSearchParams(location.search);  // shared link: ?q=nettoyage&dep=38&mode=open
    if (u.get("q")) { form.q.value = u.get("q").slice(0, 80); form.dep.value = (u.get("dep") || "").slice(0, 3); if (u.get("mode") === "won") form.mode.value = "won"; form.requestSubmit(); }
  }

  // ---------- Creanzo: client credit risk (BODACC open data + company register, live) ----------
  const BODACC = "https://bodacc-datadila.opendatasoft.com/api/explore/v2.1/catalog/datasets/annonces-commerciales/records";
  const jparse = (v) => { if (!v) return {}; if (typeof v === "object") return v; try { return JSON.parse(v); } catch { return {}; } };
  const addMonths = (iso, n) => { const [y, m, d] = iso.split("-").map(Number); return new Date(Date.UTC(y, m - 1 + n, d)); };
  const dfmt = (dt) => new Date(dt).toLocaleDateString(FR ? "fr-FR" : "en-GB", { timeZone: "UTC" });
  // Written rules, no AI: the newest official notice wins. Returns {level: bad|mid|ok, why, deadline?, days?, url?}
  const U = (u) => (/^https:\/\/www\.bodacc\.fr\//.test(u || "") ? u : "");  // only official links reach href
  function riskOf(recs, now = Date.now(), closed = false) {
    const by = (f) => recs.filter((r) => r.familleavis === f).sort((a, b) => (a.dateparution < b.dateparution ? 1 : -1));
    const col = by("collective")[0], rad = by("radiation")[0], dpc = by("dpc")[0];
    const age = (r) => (now - Date.parse(r.dateparution)) / 864e5;
    if (rad && (!col || rad.dateparution >= col.dateparution)) return { level: "bad", why: tr(`Radiée du registre (BODACC du ${dfmt(rad.dateparution)})`, `Deregistered (BODACC ${dfmt(rad.dateparution)})`), url: U(rad.url_complete) };
    if (col && age(col) < 3 * 365) {
      const j = jparse(col.jugement), nat = j.nature || j.famille || col.familleavis_lib || "";
      const out = { level: /sauvegarde/i.test(nat) && !/liquidation|redressement/i.test(nat) ? "mid" : "bad", why: nat, url: U(col.url_complete), detail: String(j.complementJugement || "").slice(0, 260), court: col.tribunal };
      if (/ouverture/i.test(`${j.famille} ${nat}`)) { const dl = addMonths(col.dateparution, 2); out.deadline = dl; out.days = Math.ceil((dl - now) / 864e5); }
      return out;
    }
    if (closed) return { level: "bad", why: tr("Fermée au registre des entreprises", "Closed in the company register") };
    if (col) return { level: "mid", why: tr(`Procédure collective ancienne (${col.dateparution.slice(0, 4)})`, `Older insolvency proceeding (${col.dateparution.slice(0, 4)})`), url: U(col.url_complete) };
    if (dpc && age(dpc) > 2 * 365) return { level: "mid", why: tr(`Aucuns comptes publiés depuis le ${dfmt(dpc.dateparution)}`, `No accounts published since ${dfmt(dpc.dateparution)}`), url: U(dpc.url_complete) };
    const cl = dpc && jparse(dpc.depot).dateCloture;
    return { level: "ok", why: dpc ? tr(`Aucune procédure · comptes${cl ? ` clos le ${dfmt(cl)}` : ""} publiés`, `No proceeding · accounts${cl ? ` closed ${dfmt(cl)}` : ""} published`) : tr("Aucune procédure publiée au BODACC", "No proceeding published in BODACC") };
  }
  const LV = { bad: tr("Rouge", "Red"), mid: tr("Orange", "Amber"), ok: tr("Vert", "Green") };
  const CK = "kaldevo.creanzo.watch";  // {list, at, state: {siren_or_input: {level, why}}}
  function solvaro(root) {
    const form = $("form", root), list = $(".t-res", root), st = $(".t-status", root), mine = $(".t-mine", root), depL = $(".t-dep", root);
    const panel = document.createElement("div"); panel.className = "t-watch"; form.after(panel);
    let cur = [];
    const drawPanel = () => {
      const w = store.get(CK, null), n = w ? w.list.split("\n").filter((x) => x.trim().length >= 3).length : 0;
      panel.innerHTML = w ? `<p class="t-wh">${tr(`Liste de ${n} client(s) suivie dans ce navigateur — dernière vérification le ${dfmt(w.at)}.`, `${n} client(s) watched in this browser — last checked ${dfmt(w.at)}.`)}</p>`
        + `<p class="t-acts"><button type="button" class="t-chip" data-recheck>${tr("Revérifier maintenant", "Check again now")}</button><button type="button" class="t-chip" data-forget>${tr("Oublier cette liste", "Forget this list")}</button></p>` : "";
    };
    panel.addEventListener("click", (e) => {
      if (e.target.closest("[data-recheck]")) { const w = store.get(CK, null); if (w) { form.mode.value = "mine"; form.dispatchEvent(new Event("change")); form.list.value = w.list; form.requestSubmit(); } }
      if (e.target.closest("[data-forget]")) { try { localStorage.removeItem(CK); } catch { /* blocked storage */ } drawPanel(); }
    });
    list.addEventListener("click", (e) => {
      const b = e.target.closest("[data-ics]"); if (!b) return; const x = cur[+b.dataset.ics];
      icsDownload(`creance-${x.siren || "client"}.ics`, tr(`Déclarer la créance : ${x.name}`, `File claim: ${x.name}`), x.deadline, x.url,
        tr("Délai de deux mois après la publication du jugement d'ouverture au BODACC. Vérifiez sur l'annonce officielle.", "Two months after the opening judgment is published in BODACC. Check the official notice."));
    });
    form.addEventListener("change", () => { const d = form.mode.value === "dep"; mine.hidden = d; depL.hidden = !d; });
    const bod = async (where, limit) => {
      const p = new URLSearchParams({ where, limit: String(limit), order_by: "dateparution desc", select: "dateparution,familleavis,familleavis_lib,jugement,tribunal,commercant,registre,ville,depot,url_complete" });
      const r = await fetch(`${BODACC}?${p}`); if (!r.ok) throw new Error(String(r.status)); return (await r.json()).results || [];
    };
    const csvBtn = `<p class="cta"><button class="btn ghost" type="button" data-csv>${tr("Exporter en CSV", "Export as CSV")}</button></p>`;
    const cal = (x, i) => (x.deadline && x.days >= 0 ? calBtn(i) : "");
    const dl = (x) => x.deadline ? `<small class="t-dl" data-level="${x.days < 0 ? "ok" : x.days <= 15 ? "bad" : "mid"}">${x.days < 0 ? tr(`Délai de déclaration de créance dépassé le ${dfmt(x.deadline)}`, `Claim deadline passed on ${dfmt(x.deadline)}`) : tr(`Déclarer votre créance avant le ${dfmt(x.deadline)} — J-${x.days}`, `File your claim by ${dfmt(x.deadline)} — D-${x.days}`)}</small>` : "";
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault(); list.innerHTML = ""; const today = dfmt(Date.now());
      try {
        if (form.mode.value === "dep") {
          const dep = form.dep.value.trim().toUpperCase();
          if (!/^(\d{2,3}|2A|2B)$/.test(dep)) { st.textContent = tr("Département : un numéro comme 69, 2A ou 974.", "Département: a number like 69, 2A or 974."); return; }
          st.textContent = tr("Recherche dans le BODACC…", "Searching BODACC…");
          const since = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
          const rows = await bod(`familleavis="collective" and numerodepartement="${dep}" and dateparution>=date'${since}'`, 60);
          // Sole traders are people: their names are masked even though BODACC is public.
          const items = rows.map((r) => {
            const x = riskOf([r]); const ei = !r.registre || /\(EI\)|EIRL|entrepreneur individuel/i.test(r.commercant || "");
            return { ...x, name: ei ? tr("Entrepreneur individuel (nom masqué)", "Sole trader (name hidden)") : r.commercant, siren: ei ? "" : String((r.registre || [""])[0]).replace(/\s/g, ""), city: r.ville, date: r.dateparution };
          });
          const nb = items.length >= 60 ? tr("Les 60 derniers", "The latest 60") : String(items.length);
          st.textContent = tr(`${nb} jugement(s) publié(s) en 30 jours dans le ${dep} — source BODACC, consulté le ${today}.`, `${nb} judgment(s) published in 30 days in ${dep} — source BODACC, retrieved ${today}.`);
          if (!items.length) return;
          cur = items;
          list.innerHTML = csvBtn + `<ul class="t-tenders">${items.map((x, i) => `<li><span class="t-due" data-level="${x.level}"><strong>${esc(dfmt(x.date))}</strong></span><span class="t-tbody"><a href="${esc(x.url)}" rel="noopener" target="_blank">${esc(x.name)}</a><small>${esc(x.city || "")}${x.siren ? ` · SIREN ${esc(x.siren)}` : ""} · ${esc(x.why)}</small>${dl(x)}${cal(x, i)}</span></li>`).join("")}</ul>`;
          $("[data-csv]", list).addEventListener("click", () => csvDownload(`bodacc-${dep}.csv`, [["date", "entreprise", "siren", "ville", "jugement", "date_limite_creance", "lien"], ...items.map((x) => [x.date, x.name, x.siren, x.city, x.why, x.deadline ? x.deadline.toISOString().slice(0, 10) : "", x.url])]));
          return;
        }
        const lines = form.list.value.split(/\n/).map((x) => x.trim()).filter((x) => x.length >= 3).slice(0, 20);
        if (!lines.length) { st.textContent = tr("Collez au moins un nom ou un SIREN.", "Paste at least one name or SIREN."); return; }
        const out = [];
        for (const [i, q] of lines.entries()) {
          st.textContent = tr(`Vérification ${i + 1}/${lines.length}…`, `Checking ${i + 1}/${lines.length}…`);
          try {
            const r = await fetch(`https://recherche-entreprises.api.gouv.fr/search?q=${encodeURIComponent(q)}&per_page=1`); const c = (await r.json()).results?.[0];
            if (!c) { out.push({ q, name: tr("Introuvable au registre", "Not found in the register"), level: "mid", why: tr("Vérifiez le nom ou donnez le SIREN", "Check the name or give the SIREN") }); continue; }
            const x = riskOf(await bod(`registre="${c.siren}"`, 40), Date.now(), c.etat_administratif !== "A");
            out.push({ q, name: c.nom_complet, siren: c.siren, city: c.siege?.libelle_commune || "", ...x });
          } catch { out.push({ q, name: q, level: "mid", why: tr("Source momentanément indisponible", "Source temporarily unavailable") }); }
          await new Promise((r) => setTimeout(r, 160));
        }
        const n = (l) => out.filter((x) => x.level === l).length;
        st.textContent = tr(`${out.length} client(s) : ${n("bad")} rouge, ${n("mid")} orange, ${n("ok")} vert — sources BODACC et registre, consulté le ${today}.`, `${out.length} client(s): ${n("bad")} red, ${n("mid")} amber, ${n("ok")} green — sources BODACC and register, retrieved ${today}.`);
        out.sort((a, b) => "bad mid ok".indexOf(a.level) - "bad mid ok".indexOf(b.level));
        const w = store.get(CK, null), prev = w ? w.state || {} : null, id = (x) => x.siren || fold(x.q);
        out.forEach((x) => { const p = prev && prev[id(x)]; x.changed = !!p && (p.level !== x.level || p.why !== x.why); });
        const nCh = out.filter((x) => x.changed).length, snap = () => Object.fromEntries(out.map((x) => [id(x), { level: x.level, why: x.why }]));
        if (w) store.set(CK, { list: lines.join("\n"), at: Date.now(), state: snap() });
        cur = out;
        const acts = `<p class="cta t-acts"><button class="btn ghost" type="button" data-csv>${tr("Exporter en CSV", "Export as CSV")}</button>`
          + (w ? "" : `<button class="btn ghost" type="button" data-save>${tr("Suivre ces clients dans ce navigateur", "Watch these clients in this browser")}</button>`) + `</p>`
          + (w ? `<p class="t-note">${nCh ? tr(`${nCh} client(s) ont changé depuis la vérification du ${dfmt(w.at)}.`, `${nCh} client(s) changed since the check of ${dfmt(w.at)}.`) : tr(`Aucun changement depuis la vérification du ${dfmt(w.at)}.`, `No change since the check of ${dfmt(w.at)}.`)}</p>` : "");
        list.innerHTML = acts + `<ul class="t-tenders">${out.map((x, i) => `<li><span class="t-due" data-level="${x.level}"><strong>${LV[x.level]}</strong></span><span class="t-tbody">${x.changed ? `<span class="t-new">${tr("Changement", "Changed")}</span>` : ""}${x.url ? `<a href="${esc(x.url)}" rel="noopener" target="_blank">${esc(x.name)}</a>` : `<strong>${esc(x.name)}</strong>`}<small>${x.siren ? `SIREN ${esc(x.siren)} · ` : ""}${esc(x.city || "")}${x.court ? ` · ${esc(x.court)}` : ""}</small><em>${esc(x.why)}</em>${dl(x)}${cal(x, i)}${x.detail ? `<details><summary>${tr("Extrait du jugement", "Judgment excerpt")}</summary><p>${esc(x.detail)}…</p></details>` : ""}</span></li>`).join("")}</ul>`;
        $("[data-save]", list)?.addEventListener("click", (e) => {
          const ok = store.set(CK, { list: lines.join("\n"), at: Date.now(), state: snap() });
          e.currentTarget.textContent = ok ? tr("Liste suivie dans ce navigateur", "List watched in this browser") : tr("Enregistrement impossible dans ce navigateur", "This browser blocks saving");
          e.currentTarget.disabled = true; drawPanel();
        });
        $("[data-csv]", list).addEventListener("click", () => csvDownload("creanzo-controle-clients.csv", [["saisie", "entreprise", "siren", "niveau", "signal", "date_limite_creance", "lien"], ...out.map((x) => [x.q, x.name, x.siren || "", LV[x.level], x.why, x.deadline ? x.deadline.toISOString().slice(0, 10) : "", x.url || ""])]));
      } catch { st.textContent = tr("BODACC momentanément indisponible. Réessayez dans un instant.", "BODACC temporarily unavailable. Please retry in a moment."); }
      drawPanel();
    });
    const w = store.get(CK, null); if (w && !form.list.value) form.list.value = w.list;
    drawPanel();
  }

  // ---------- Docelyn: French e-invoicing checks (Factur-X/CII or UBL, read in the browser) ----------
  const sirenOk = (s) => /^\d{9}$/.test(s) && [...s].reduce((a, c, i) => { let d = +c; if (i % 2) { d *= 2; if (d > 9) d -= 9; } return a + d; }, 0) % 10 === 0;
  const vatFor = (siren) => `FR${String((12 + 3 * (Number(siren) % 97)) % 97).padStart(2, "0")}${siren}`;
  const NS = "(?:[\\w-]+:)?";
  const sect = (x, n) => (new RegExp(`<${NS}${n}[\\s>][\\s\\S]*?</${NS}${n}>`).exec(x) || [""])[0];
  const sects = (x, n) => [...x.matchAll(new RegExp(`<${NS}${n}[\\s>][\\s\\S]*?</${NS}${n}>`, "g"))].map((m) => m[0]);
  const val = (x, n, attr = "") => ((new RegExp(`<${NS}${n}(?:\\s[^>]*${attr}[^>]*)?${attr ? "" : "(?:\\s[^>]*)?"}>([^<]*)</`).exec(x) || [])[1] || "").trim();
  const num = (v) => (v === "" ? NaN : Number(v));
  const digits = (v) => String(v || "").replace(/\D/g, "");
  // Normalised fields from CII (Factur-X) or UBL. Pure: testable in node.
  function invoiceFields(xml) {
    if (/CrossIndustryInvoice/.test(xml)) {
      const doc = sect(xml, "ExchangedDocument"), sum = sect(xml, "SpecifiedTradeSettlementHeaderMonetarySummation");
      const party = (n) => { const p = sect(xml, n); return { name: val(p, "Name"), siren: digits(val(sect(p, "SpecifiedLegalOrganization"), "ID")), vat: val(sect(p, "SpecifiedTaxRegistration"), "ID", 'schemeID="VA"').replace(/\s/g, "") }; };
      const d = val(sect(doc, "IssueDateTime"), "DateTimeString");
      return { syntax: "CII", profile: val(sect(xml, "GuidelineSpecifiedDocumentContextParameter"), "ID"), number: val(doc, "ID"), date: d.replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3"),
        seller: party("SellerTradeParty"), buyer: party("BuyerTradeParty"), currency: val(xml, "InvoiceCurrencyCode"),
        lineTotal: num(val(sum, "LineTotalAmount")), base: num(val(sum, "TaxBasisTotalAmount")), tax: num(val(sum, "TaxTotalAmount")), total: num(val(sum, "GrandTotalAmount")), due: num(val(sum, "DuePayableAmount")),
        lines: sects(xml, "IncludedSupplyChainTradeLineItem").map((l) => num(val(sect(l, "SpecifiedTradeSettlementLineMonetarySummation"), "LineTotalAmount"))),
        terms: !!(sect(xml, "DueDateDateTime") || val(sect(xml, "SpecifiedTradePaymentTerms"), "Description")) };
    }
    if (/<(?:[\w-]+:)?Invoice[\s>]/.test(xml) && /ubl/i.test(xml)) {
      const sum = sect(xml, "LegalMonetaryTotal");
      const party = (n) => { const p = sect(xml, n); return { name: val(sect(p, "PartyLegalEntity"), "RegistrationName") || val(p, "Name"), siren: digits(val(sect(p, "PartyLegalEntity"), "CompanyID")).slice(0, 9), vat: val(sect(p, "PartyTaxScheme"), "CompanyID").replace(/\s/g, "") }; };
      return { syntax: "UBL", profile: val(xml, "CustomizationID"), number: val(xml, "ID"), date: val(xml, "IssueDate"), seller: party("AccountingSupplierParty"), buyer: party("AccountingCustomerParty"),
        currency: val(xml, "DocumentCurrencyCode"), lineTotal: num(val(sum, "LineExtensionAmount")), base: num(val(sum, "TaxExclusiveAmount")), tax: num(val(sect(xml, "TaxTotal"), "TaxAmount")),
        total: num(val(sum, "TaxInclusiveAmount")), due: num(val(sum, "PayableAmount")), lines: sects(xml, "InvoiceLine").map((l) => num(val(l, "LineExtensionAmount"))), terms: !!(val(xml, "DueDate") || sect(xml, "PaymentTerms")) };
    }
    return null;
  }
  // Written rules, no AI. Each check: [level ok|mid|bad, label]
  function invoiceChecks(f) {
    const c = [], fr = (a, b) => tr(a, b), eq = (a, b) => Math.abs(a - b) < 0.011;
    const p = f.profile.toLowerCase();
    const prof = /minimum/.test(p) ? ["bad", "MINIMUM"] : /basicwl/.test(p) ? ["bad", "BASIC WL"] : /extended/.test(p) ? ["ok", "EXTENDED"] : /en16931|comfort|xrechnung|peppol|cen\.eu/.test(p) ? ["ok", "EN 16931"] : /basic/.test(p) ? ["ok", "BASIC"] : ["mid", f.profile || "?"];
    c.push([prof[0], prof[0] === "bad" ? fr(`Profil ${prof[1]} : données incomplètes, ce n’est pas une facture complète`, `${prof[1]} profile: incomplete data, not a full invoice`) : fr(`Format ${f.syntax}, profil ${prof[1]}`, `${f.syntax} format, ${prof[1]} profile`)]);
    c.push(f.number && /^\d{4}-\d{2}-\d{2}$/.test(f.date) ? ["ok", fr(`Facture n° ${f.number} du ${f.date.split("-").reverse().join("/")}`, `Invoice ${f.number} dated ${f.date}`)] : ["bad", fr("Numéro ou date de facture manquant", "Invoice number or date missing")]);
    const s = f.seller;
    c.push(!s.siren ? ["bad", fr("SIREN du vendeur absent", "Seller SIREN missing")] : sirenOk(s.siren) ? ["ok", fr(`SIREN du vendeur ${s.siren} valide`, `Seller SIREN ${s.siren} valid`)] : ["bad", fr(`SIREN du vendeur ${s.siren} invalide (clé de contrôle)`, `Seller SIREN ${s.siren} invalid (check digit)`)]);
    if (!s.vat) c.push(["mid", fr("Numéro de TVA du vendeur absent (obligatoire sauf franchise en base)", "Seller VAT number missing (required unless VAT-exempt)")]);
    else if (/^FR/i.test(s.vat) && sirenOk(s.siren)) c.push(s.vat.toUpperCase() === vatFor(s.siren) ? ["ok", fr(`TVA ${s.vat} : clé cohérente avec le SIREN`, `VAT ${s.vat}: key matches the SIREN`)] : ["bad", fr(`TVA ${s.vat} : la clé ne correspond pas au SIREN (attendu ${vatFor(s.siren)})`, `VAT ${s.vat}: key does not match the SIREN (expected ${vatFor(s.siren)})`)]);
    else c.push(["ok", fr(`TVA du vendeur ${s.vat}`, `Seller VAT ${s.vat}`)]);
    const b = f.buyer;
    c.push(!b.siren ? ["mid", fr("SIREN du client absent : nouvelle mention obligatoire de la réforme", "Client SIREN missing: new mandatory mention under the reform")] : sirenOk(b.siren) ? ["ok", fr(`SIREN du client ${b.siren} valide`, `Client SIREN ${b.siren} valid`)] : ["bad", fr(`SIREN du client ${b.siren} invalide`, `Client SIREN ${b.siren} invalid`)]);
    if ([f.base, f.tax, f.total].some(Number.isNaN)) c.push(["bad", fr("Totaux HT, TVA ou TTC manquants", "Net, VAT or gross total missing")]);
    else c.push(eq(f.base + f.tax, f.total) ? ["ok", fr(`Totaux cohérents : ${f.base} + ${f.tax} = ${f.total} ${f.currency}`, `Totals add up: ${f.base} + ${f.tax} = ${f.total} ${f.currency}`)] : ["bad", fr(`Totaux incohérents : ${f.base} + ${f.tax} ≠ ${f.total}`, `Totals do not add up: ${f.base} + ${f.tax} ≠ ${f.total}`)]);
    if (f.lines.length && !Number.isNaN(f.lineTotal)) { const t = Math.round(f.lines.reduce((a, x) => a + (x || 0), 0) * 100) / 100; c.push(eq(t, f.lineTotal) ? ["ok", fr(`${f.lines.length} ligne(s), somme ${t} conforme`, `${f.lines.length} line(s), sum ${t} matches`)] : ["bad", fr(`Somme des lignes ${t} ≠ total des lignes ${f.lineTotal}`, `Line sum ${t} ≠ line total ${f.lineTotal}`)]); }
    c.push(f.terms ? ["ok", fr("Échéance ou conditions de paiement indiquées", "Due date or payment terms stated")] : ["mid", fr("Date d’échéance et conditions de paiement absentes (mention obligatoire)", "Due date and payment terms missing (mandatory mention)")]);
    return c;
  }
  async function xmlFromPdf(bytes) {
    const s = new TextDecoder("latin1").decode(bytes), inflate = async (u8) => new TextDecoder().decode(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer());
    const found = []; let i = 0;
    while ((i = s.indexOf("stream", i)) !== -1 && found.length < 400) {
      if (s.slice(i - 3, i) === "end") { i += 6; continue; }
      const st = i + 6 + (s[i + 6] === "\r" ? 2 : 1), en = s.indexOf("endstream", st), dict = s.slice(Math.max(0, i - 700), i), own = dict.slice(dict.lastIndexOf(" obj"));
      const L = /\/Length\s+(\d+)(?!\s+\d+\s+R)/.exec(own);  // direct length, else trim the EOL before "endstream"
      let end = L && st + +L[1] <= en ? st + +L[1] : en; if (!L) while (end > st && (bytes[end - 1] === 10 || bytes[end - 1] === 13)) end--;
      if (en > st && en - st < 3e6) found.push({ st, en: end, emb: /EmbeddedFile/.test(own), flate: /FlateDecode/.test(own) });
      i = en > 0 ? en + 9 : i + 6;
    }
    found.sort((a, b) => b.emb - a.emb);
    for (const f of found) {
      try { const raw = bytes.subarray(f.st, f.en), t = f.flate ? await inflate(raw) : new TextDecoder().decode(raw); if (/CrossIndustryInvoice|urn:oasis:names:specification:ubl/.test(t)) return t.trim(); } catch { /* not this stream */ }
    }
    return null;
  }
  const DEMO = `<?xml version="1.0" encoding="UTF-8"?><rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100" xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100" xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100">
<rsm:ExchangedDocumentContext><ram:GuidelineSpecifiedDocumentContextParameter><ram:ID>urn:factur-x.eu:1p0:basic</ram:ID></ram:GuidelineSpecifiedDocumentContextParameter></rsm:ExchangedDocumentContext>
<rsm:ExchangedDocument><ram:ID>FA-2026-0413</ram:ID><ram:TypeCode>380</ram:TypeCode><ram:IssueDateTime><udt:DateTimeString format="102">20261115</udt:DateTimeString></ram:IssueDateTime></rsm:ExchangedDocument>
<rsm:SupplyChainTradeTransaction><ram:IncludedSupplyChainTradeLineItem><ram:SpecifiedLineTradeSettlement><ram:SpecifiedTradeSettlementLineMonetarySummation><ram:LineTotalAmount>1200.00</ram:LineTotalAmount></ram:SpecifiedTradeSettlementLineMonetarySummation></ram:SpecifiedLineTradeSettlement></ram:IncludedSupplyChainTradeLineItem>
<ram:IncludedSupplyChainTradeLineItem><ram:SpecifiedLineTradeSettlement><ram:SpecifiedTradeSettlementLineMonetarySummation><ram:LineTotalAmount>300.00</ram:LineTotalAmount></ram:SpecifiedTradeSettlementLineMonetarySummation></ram:SpecifiedLineTradeSettlement></ram:IncludedSupplyChainTradeLineItem>
<ram:ApplicableHeaderTradeAgreement><ram:SellerTradeParty><ram:Name>Atelier Exemple SAS</ram:Name><ram:SpecifiedLegalOrganization><ram:ID schemeID="0002">000000000</ram:ID></ram:SpecifiedLegalOrganization><ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">FR12000000000</ram:ID></ram:SpecifiedTaxRegistration></ram:SellerTradeParty>
<ram:BuyerTradeParty><ram:Name>Client Fictif SARL</ram:Name></ram:BuyerTradeParty></ram:ApplicableHeaderTradeAgreement>
<ram:ApplicableHeaderTradeSettlement><ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode><ram:SpecifiedTradeSettlementHeaderMonetarySummation><ram:LineTotalAmount>1500.00</ram:LineTotalAmount><ram:TaxBasisTotalAmount>1500.00</ram:TaxBasisTotalAmount><ram:TaxTotalAmount currencyID="EUR">300.00</ram:TaxTotalAmount><ram:GrandTotalAmount>1800.00</ram:GrandTotalAmount><ram:DuePayableAmount>1800.00</ram:DuePayableAmount></ram:SpecifiedTradeSettlementHeaderMonetarySummation></ram:ApplicableHeaderTradeSettlement></rsm:SupplyChainTradeTransaction></rsm:CrossIndustryInvoice>`;
  const fdate = (iso) => new Date(iso + "T00:00:00Z").toLocaleDateString(FR ? "fr-FR" : "en-GB", { timeZone: "UTC" });
  function factelio(root) {
    const inp = $("input[name=inv]", root), st = $(".t-status", root), res = $(".t-res", root), cal = $(".t-cal", root), calres = $(".t-calres", root);
    const show = async (xml, label, demo) => {
      const f = xml && invoiceFields(xml);
      if (!f) { st.textContent = ""; res.innerHTML = `<ul class="t-tenders"><li><span class="t-due" data-level="bad"><strong>${tr("Bloquant", "Blocking")}</strong></span><span class="t-tbody"><strong>${esc(label)}</strong><em>${tr("Aucun XML Factur-X, CII ou UBL trouvé : c’est un document PDF simple, pas une facture électronique au sens de la réforme.", "No Factur-X, CII or UBL XML found: this is a plain PDF, not an e-invoice under the reform.")}</em></span></li></ul>`; return; }
      const checks = invoiceChecks(f), n = (l) => checks.filter((x) => x[0] === l).length;
      const verdict = n("bad") ? ["bad", tr("Bloquant", "Blocking")] : n("mid") ? ["mid", tr("À corriger", "To fix")] : ["ok", tr("Conforme", "Compliant")];
      st.textContent = tr(`${label} — ${checks.length} contrôles : ${n("ok")} conformes, ${n("mid")} à corriger, ${n("bad")} bloquants. Lu dans votre navigateur.`, `${label} — ${checks.length} checks: ${n("ok")} pass, ${n("mid")} to fix, ${n("bad")} blocking. Read in your browser.`);
      res.innerHTML = `<p class="t-verdict" data-level="${verdict[0]}"><strong>${verdict[1]}</strong> ${esc(f.seller.name)} → ${esc(f.buyer.name)}</p><ul class="t-checks">${checks.map(([l, t]) => `<li data-level="${l}"><span class="t-mark" aria-hidden="true">${l === "ok" ? "✓" : l === "mid" ? "!" : "✕"}</span><span class="sr">${l === "ok" ? tr("Conforme", "Pass") : l === "mid" ? tr("À corriger", "To fix") : tr("Bloquant", "Blocking")} : </span>${esc(t)}</li>`).join("")}</ul><p class="t-live"></p>`;
      if (demo || !sirenOk(f.seller.siren) || /^0+$/.test(f.seller.siren)) return;
      try {
        const c = (await (await fetch(`https://recherche-entreprises.api.gouv.fr/search?q=${f.seller.siren}&per_page=1`)).json()).results?.find((x) => x.siren === f.seller.siren);
        $(".t-live", res).textContent = c ? tr(`Registre : ${c.nom_complet}, ${c.etat_administratif === "A" ? "active" : "fermée"}.`, `Register: ${c.nom_complet}, ${c.etat_administratif === "A" ? "active" : "closed"}.`) : tr("Registre : SIREN du vendeur introuvable.", "Register: seller SIREN not found.");
      } catch { /* register optional */ }
    };
    inp.addEventListener("change", async () => {
      const file = inp.files[0]; if (!file) return;
      if (file.size > 15e6) { st.textContent = tr("Fichier trop lourd (15 Mo max).", "File too large (15 MB max)."); return; }
      st.textContent = tr("Lecture de la facture…", "Reading the invoice…"); res.innerHTML = "";
      const bytes = new Uint8Array(await file.arrayBuffer());
      const isPdf = new TextDecoder("latin1").decode(bytes.subarray(0, 5)) === "%PDF-";
      try { await show(isPdf ? await xmlFromPdf(bytes) : new TextDecoder().decode(bytes), file.name, false); }
      catch { st.textContent = tr("Fichier illisible. Essayez le PDF d’origine ou le XML.", "Unreadable file. Try the original PDF or the XML."); }
    });
    $("[data-demo]", root).addEventListener("click", () => show(DEMO, tr("Facture d’exemple (fictive)", "Sample invoice (fictional)"), true));
    cal.addEventListener("submit", async (ev) => {
      ev.preventDefault(); const s = digits(cal.siren.value);
      if (!sirenOk(s)) { calres.textContent = tr("SIREN invalide : 9 chiffres avec une clé de contrôle correcte.", "Invalid SIREN: 9 digits with a correct check digit."); return; }
      calres.textContent = tr("Recherche dans le registre…", "Searching the register…");
      try {
        const c = (await (await fetch(`https://recherche-entreprises.api.gouv.fr/search?q=${s}&per_page=1`)).json()).results?.find((x) => x.siren === s);
        if (!c) { calres.textContent = tr("SIREN introuvable dans le registre.", "SIREN not found in the register."); return; }
        const big = ["GE", "ETI"].includes(c.categorie_entreprise), emit = big ? "2026-09-01" : "2027-09-01";
        const left = (iso) => Math.ceil((Date.parse(iso) - Date.now()) / 864e5);
        const when = (iso) => left(iso) <= 0 ? tr(`depuis le ${fdate(iso)}`, `since ${fdate(iso)}`) : tr(`le ${fdate(iso)}, dans ${left(iso)} jours`, `on ${fdate(iso)}, in ${left(iso)} days`);
        calres.innerHTML = `<ul class="t-checks"><li data-level="ok"><span class="t-mark" aria-hidden="true">i</span>${esc(c.nom_complet)} — ${tr("catégorie", "category")} ${esc(c.categorie_entreprise || tr("non publiée", "not published"))} ${tr("(indicatif, source registre)", "(indicative, register source)")}</li>
<li data-level="${left("2026-09-01") <= 0 ? "bad" : "mid"}"><span class="t-mark" aria-hidden="true">!</span>${tr("Réception des factures électroniques obligatoire", "Receiving e-invoices mandatory")} ${when("2026-09-01")}</li>
<li data-level="${left(emit) <= 0 ? "bad" : "mid"}"><span class="t-mark" aria-hidden="true">!</span>${tr("Émission obligatoire", "Issuing mandatory")} ${when(emit)}</li></ul>`
          + (left(emit) > 0 ? `<button class="t-link" type="button" data-emit>${tr("+ Ajouter l'échéance d'émission au calendrier", "+ Add the issuing deadline to your calendar")}</button>` : "");
        $("[data-emit]", calres)?.addEventListener("click", () => icsDownload(`facturation-electronique-${s}.ics`,
          tr(`Facturation électronique : émission obligatoire (${c.nom_complet})`, `E-invoicing: issuing mandatory (${c.nom_complet})`), emit, location.href.split("?")[0],
          tr("Échéance indicative selon la catégorie publiée au registre. Vérifiez sur impots.gouv.fr.", "Indicative date based on the category published in the register. Check impots.gouv.fr.")));
      } catch { calres.textContent = tr("Registre momentanément indisponible.", "Register temporarily unavailable."); }
    });
  }

  // ---------- Hub: live pulse from official open data ----------
  function pulse(root) {
    const fmt = new Intl.NumberFormat(FR ? "fr-FR" : "en-GB"), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const set = (k, v) => { const el = $(`[data-k=${k}]`, root); if (!el) return; if (v == null) { el.textContent = "—"; return; }
      if (still) { el.textContent = fmt.format(v); return; } const t0 = performance.now();
      const step = (t) => { const p = Math.min(1, (t - t0) / 900); el.textContent = fmt.format(Math.round(v * (1 - Math.pow(1 - p, 3)))); if (p < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); };
    const count = async (url) => { try { const r = await fetch(url); return r.ok ? (await r.json()).total_count : null; } catch { return null; } };
    const since = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
    count(`${BOAMP}?limit=0&where=${encodeURIComponent("datelimitereponse>now()")}`).then((v) => set("tenders", v));
    count(`${BODACC}?limit=0&where=${encodeURIComponent(`familleavis="collective" and dateparution>=date'${since}'`)}`).then((v) => set("judg", v));
    set("einv", Math.max(0, Math.ceil((Date.parse("2027-09-01") - Date.now()) / 864e5)));
  }

  // ---------- Creanzo: late payment penalties and reminder letters (art. L. 441-10 Code de commerce) ----------
  const DAY = 864e5, utc = (iso) => Date.parse(iso + "T00:00:00Z");
  // Days late are split by half-year: each one has its own rate (ECB rate on 1 January or 1 July, plus 10 points).
  function penalties(amount, due, until, rates, own) {
    if (!Number.isFinite(amount) || amount <= 0) return { parts: [], days: 0, sum: 0, total: 0 };
    const halves = Object.keys(rates).sort(), parts = [];
    let day = utc(due) + DAY; const end = utc(until);
    while (day <= end) {
      const d = new Date(day), y = d.getUTCFullYear(), first = d.getUTCMonth() < 6;
      const stop = Math.min(end, Date.UTC(first ? y : y + 1, first ? 6 : 0, 1) - DAY), key = `${y}-${first ? "01" : "07"}-01`;
      const days = Math.round((stop - day) / DAY) + 1, known = key in rates, rate = own || rates[known ? key : halves.filter((h) => h < key).pop() ?? halves[0]] + 10;
      parts.push({ from: day, to: stop, days, rate, known: known || !!own, sum: amount * rate / 100 * days / 365 });
      day = stop + DAY;
    }
    const sum = Math.round(parts.reduce((s, p) => s + p.sum, 0) * 100) / 100;
    return { parts, days: parts.reduce((s, p) => s + p.days, 0), sum, total: Math.round((amount + sum + (parts.length ? 40 : 0)) * 100) / 100 };
  }
  function relance(root) {
    const f = $("form", root), res = $(".t-res", root), out = $("[name=texte]", root), subject = $("[name=objet]", root), status = $(".t-status", root);
    const copy = $("[data-copy]", root), doc = $("[data-doc]", root);
    const rates = JSON.parse(root.dataset.taux), texts = [...document.querySelectorAll("[data-lettre]")].map((x) => x.textContent), subjects = [...document.querySelectorAll("[data-objet]")].map((x) => x.textContent);
    const eur = (n) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR" }), pct = (n) => `${n.toLocaleString("fr-FR", { minimumFractionDigits: 2 })} %`;
    const date = (t) => new Date(t).toLocaleDateString("fr-FR", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" });
    const run = () => {
      status.textContent = "";
      const amount = Number(f.montant.value), due = f.echeance.value, until = f.arret.value, ready = due && until && due >= "2024-01-01";
      const validAmount = Number.isFinite(amount) && amount > 0;
      copy.disabled = doc.disabled = !validAmount;
      if (!validAmount) { res.innerHTML = `<p class="t-warn">Indiquez un montant impayé strictement positif.</p>`; subject.value = out.value = ""; return; }
      const p = ready ? penalties(amount, due, until, rates, +f.taux.value || 0) : { parts: [], days: 0, sum: 0, total: amount };
      res.innerHTML = !ready ? `<p class="t-warn">Indiquez la date limite de paiement, à partir du 1er janvier 2024, et la date de calcul.</p>`
        : !p.days ? `<p class="t-warn">La facture n'est pas encore en retard à cette date : aucune pénalité n'est due.</p>`
        : `<div class="t-kpis"><div><span class="num">${p.days} j</span><small>de retard</small></div><div><span class="num">${eur(p.sum)}</span><small>de pénalités</small></div>
<div><span class="num">${eur(p.total)}</span><small>à réclamer, avec les 40 € d'indemnité</small></div></div>
<p class="t-mute">${p.parts.map((x) => `${x.days} j à ${pct(x.rate)} (du ${date(x.from)} au ${date(x.to)}) : ${eur(x.sum)}`).join("<br>")}${p.parts.some((x) => !x.known) ? "<br>Le taux du nouveau semestre n'est pas encore repris ici : le dernier taux connu est utilisé." : ""}</p>`;
      const rateText = [...new Set(p.parts.map((x) => pct(x.rate)))].join(" puis ");
      const say = { "numéro": f.numero.value.trim(), "échéance": due && date(utc(due)), montant: amount && eur(amount), "délai": f.delai.value, jours: p.days || "", date: until && date(utc(until)),
        "pénalités": p.days ? eur(p.sum) : "", taux: rateText, total: p.days ? eur(p.total) : "", "votre entreprise": f.moi.value.trim(), "votre client": f.client.value.trim() };
      const fill = (t) => t.replace(/\[([^\]]+)\]/g, (all, k) => say[k] || all), n = +f.lettre.value;
      subject.value = fill(subjects[n]); out.value = fill(texts[n]);
    };
    f.addEventListener("input", run); f.addEventListener("submit", (ev) => ev.preventDefault());
    copy.addEventListener("click", async () => {
      if (copy.disabled) return;
      try { await navigator.clipboard.writeText(`Objet : ${subject.value}\n\n${out.value}`); status.textContent = "Lettre copiée."; } catch { out.select(); status.textContent = "Sélectionnée : copiez-la avec votre clavier."; }
    });
    doc.addEventListener("click", () => {
      if (doc.disabled) return;
      const html = `<html><head><meta charset="utf-8"></head><body style="font-family:Calibri,sans-serif"><p><b>Objet : ${esc(subject.value)}</b></p>${out.value.split("\n\n").map((x) => `<p>${esc(x).replace(/\n/g, "<br>")}</p>`).join("")}</body></html>`;
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + html], { type: "application/msword" }));
      a.download = "relance-facture.doc"; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    });
    run();
  }

  // ---------- Creanzo: late payment penalties calculator (same penalties() as the letter tool) ----------
  function penalites(root) {
    const f = $("form", root), res = $(".t-res", root), status = $(".t-status", root), copy = $("[data-copy]", root);
    const rates = JSON.parse(root.dataset.taux);
    const eur = (n) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
    const pct = (n) => `${n.toLocaleString("fr-FR", { minimumFractionDigits: 2 })} %`;
    const date = (t) => new Date(t).toLocaleDateString("fr-FR", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" });
    const run = () => {
      status.textContent = "";
      const amount = Number(f.montant.value), due = f.echeance.value, until = f.arret.value, own = f.taux.value.trim() === "" ? 0 : Number(f.taux.value);
      const ready = due && until && due >= "2024-01-01" && until >= due;
      const validAmount = Number.isFinite(amount) && amount > 0 && amount <= 99999999;
      const validRate = f.taux.value.trim() === "" || (Number.isFinite(own) && own >= 0 && own <= 100);
      copy.disabled = !(validAmount && validRate && ready);
      if (!validAmount) { res.innerHTML = `<p class="t-warn">Indiquez un montant strictement positif, au maximum 99 999 999 €.</p>`; return; }
      if (!validRate) { res.innerHTML = `<p class="t-warn">Le taux de vos conditions de vente doit être compris entre 0 et 100 %.</p>`; return; }
      if (!ready) { res.innerHTML = `<p class="t-warn">Indiquez la date limite de paiement, à partir du 1er janvier 2024, puis la date de calcul, au même titre ou après.</p>`; return; }
      const p = penalties(amount, due, until, rates, own);
      if (!p.days) { res.innerHTML = `<p class="t-warn">La facture n'est pas encore en retard à cette date : aucune pénalité n'est due.</p>`; copy.disabled = true; return; }
      res.innerHTML = !ready ? `<p class="t-warn">Indiquez la date limite de paiement, à partir du 1er janvier 2024, et la date de calcul.</p>`
        : !p.days ? `<p class="t-warn">La facture n'est pas encore en retard à cette date : aucune pénalité n'est due.</p>`
        : `<div class="t-kpis"><div><span class="num">${p.days} j</span><small>de retard</small></div><div><span class="num">${eur(p.sum)}</span><small>de pénalités</small></div>
<div><span class="num">${eur(p.total)}</span><small>à réclamer, avec les 40 € d'indemnité</small></div></div>
<p class="t-mute">${p.parts.map((x) => `${x.days} j à ${pct(x.rate)} (du ${date(x.from)} au ${date(x.to)}) : ${eur(x.sum)}`).join("<br>")}${p.parts.some((x) => !x.known) ? "<br>Le taux du nouveau semestre n'est pas encore repris ici : le dernier taux connu est utilisé." : ""}</p>`;
      copy.dataset.copy = p.days ? `Retard : ${p.days} jours. Pénalités : ${eur(p.sum)}. Indemnité forfaitaire : 40,00 €. Total : ${eur(p.total)}.` : "";
    };
    f.addEventListener("input", run); f.addEventListener("submit", (ev) => ev.preventDefault());
    copy.addEventListener("click", async () => {
      if (copy.disabled || !copy.dataset.copy) return;
      try { await navigator.clipboard.writeText(copy.dataset.copy); status.textContent = "Résultat copié."; } catch { status.textContent = "Copie impossible sur ce navigateur."; }
    });
    run();
  }

  // ---------- Candiluma: action verbs for a CV ----------
  // Every word typed must be found (accents and case ignored) in the verb, its English or its lines.
  function verbMatch(text, family, query, chosen) {
    const t = fold(text); return (!chosen || family === chosen) && fold(query).split(/\s+/).every((w) => t.includes(w));
  }
  function verbes(root) {
    const f = $("form", root), status = $(".t-status", root), more = $("[data-more]", root), rows = [...root.querySelectorAll(".v-list li")], FIRST = 8;
    const texts = rows.map((li) => [...li.querySelectorAll(".v-h, [data-copy]")].map((x) => x.dataset.copy || x.textContent).join(" "));
    let all = false;
    const run = () => {
      const found = rows.filter((li, i) => { li.hidden = !verbMatch(texts[i], li.dataset.famille, f.q.value.trim(), f.famille.value); return !li.hidden; });
      if (!all) found.slice(FIRST).forEach((li) => { li.hidden = true; });
      more.hidden = all || found.length <= FIRST; more.textContent = `Voir les ${found.length} verbes`;
      status.textContent = found.length ? `${found.length} verbe${found.length > 1 ? "s" : ""}` : "Aucun verbe trouvé. Essayez un mot plus court.";
    };
    f.addEventListener("input", () => { all = false; run(); }); f.addEventListener("submit", (ev) => ev.preventDefault());
    more.addEventListener("click", () => { all = true; run(); });
    copyable(root); run();
  }
  function copyable(root) {
    root.addEventListener("click", async (ev) => {
      const b = ev.target.closest("[data-copy]"); if (!b) return;
      try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = "Copié"; } catch { b.textContent = "Sélectionnez la ligne"; }
      setTimeout(() => { b.textContent = "Copier"; }, 1600);
    });
  }

  // ---------- Candiluma: language level on a CV ----------
  // ETS gives a minimum per section: the level is the weaker section's. null: not a real score; "": under A1.
  function toeicLevel(marks, oral, written) {
    if (![oral, written].every((s) => s >= 5 && s <= 495 && s % 5 === 0)) return null;
    const passed = Math.min(...[[marks.oral, oral], [marks.ecrit, written]].map(([m, s]) => m.filter((x) => s >= x).length));
    return ["", "A1", "A2", "B1", "B2", "C1"][passed];
  }
  function levelLines(map, fr, en, level, total, year) {
    const proof = total ? `TOEIC ${total}/990${year ? `, ${year}` : ""}` : "";
    return { fr: `${fr} : ${level} (${proof || map.fr[level]})`, en: `${en}: ${level} (${proof || map.en[level]})` };
  }
  function niveau(root) {
    const f = $("form", root), status = $(".t-status", root), map = JSON.parse(root.dataset.map), test = $("[data-toeic]", root);
    const run = () => {
      const lang = f.langue.selectedOptions[0], english = lang.value === "English";
      test.hidden = !english;
      const given = english && f.oral.value && f.ecrit.value, oral = +f.oral.value, written = +f.ecrit.value;
      const found = given ? toeicLevel(map.toeic, oral, written) : "", year = f.annee.checkValidity() ? f.annee.value : "";
      status.textContent = !given ? (english && (f.oral.value || f.ecrit.value) ? "Ajoutez le score de l’autre épreuve." : "")
        : found === null ? "Un score TOEIC va de 5 à 495 par épreuve, de 5 en 5." : found ? `Vos scores donnent le niveau ${found}.` : "Ces scores sont sous le niveau A1 : mieux vaut ne pas les indiquer.";
      const lines = levelLines(map, lang.textContent, lang.value, found || f.niveau.value, found ? oral + written : 0, year);
      for (const k of ["fr", "en"]) { const s = $(`[data-line="${k}"]`, root); s.textContent = lines[k]; s.parentNode.querySelector("[data-copy]").dataset.copy = lines[k]; }
    };
    f.addEventListener("input", run); f.addEventListener("submit", (ev) => ev.preventDefault());
    copyable(root); run();
  }

  // ---------- Hub: which service fits ----------
  function hub(root) {
    const f = $("form", root), res = $(".t-res", root), map = JSON.parse(root.dataset.map || "{}");
    f.addEventListener("change", () => {
      const m = map[f.need.value]; if (!m) return;
      res.innerHTML = `<p class="t-pick"><strong>${esc(m[0])}</strong> — ${esc(m[1])}</p><p class="cta"><a class="btn" href="${esc(m[2])}">${tr("Voir le service et son exemple", "See the service and its sample")}</a> <a class="btn ghost" href="${esc(m[3])}">${tr("Essayer l'outil gratuit", "Try the free tool")}</a></p>`;
    });
  }

  if (DOC) { const RUN = { localoom, signaldesk, flowpatch, careerlift, soumissio, solvaro, factelio, relance, penalites, verbes, niveau, pulse, hub }; document.querySelectorAll("[data-tool]").forEach((el) => RUN[el.dataset.tool]?.(el)); }
  if (typeof module !== "undefined") module.exports = { penalties, verbMatch, toeicLevel, levelLines, icsText, checkPair, nums, csvParse, words, riskOf, invoiceFields, invoiceChecks, xmlFromPdf, sirenOk, vatFor, DEMO };  // node self-test only
})();
