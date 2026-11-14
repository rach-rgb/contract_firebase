/* Shared fictional data + masking helpers for the three proposal mockups.
   Mock only: nothing here is the real app code. Fictional parties and amounts. */
(function () {
  const TYPE_LABEL = {
    PARTY: "Party",
    PERSON: "Person",
    ADDRESS: "Address",
    CONTACT: "Contact",
    AMOUNT: "Amount",
    DATE: "Date",
    PROJECT: "Project",
    OTHER: "Other",
  };

  const CONTRACT_TYPES = [
    { id: "nda", label: "NDA", desc: "Confidentiality between parties", enabled: true },
    { id: "msa", label: "Service agreement", desc: "MSA, statement of work", enabled: false },
    { id: "employment", label: "Employment", desc: "Offer letter, employment terms", enabled: false },
    { id: "lease", label: "Lease", desc: "Office or residential rental", enabled: false },
    { id: "license", label: "Software license", desc: "SaaS terms, EULA", enabled: false },
    { id: "sales", label: "Sales and purchase", desc: "Goods, supply, distribution", enabled: false },
    { id: "freelance", label: "Freelance", desc: "Consulting, contractor work", enabled: false },
    { id: "partnership", label: "Partnership", desc: "Joint venture, shareholders", enabled: false },
  ];

  const PARAGRAPHS = [
    "This Mutual Non-Disclosure Agreement (the “Agreement”) is entered into on March 3, 2026 between Northwind Labs Inc., 410 Harbor Street, Portland, OR 97209 (“Northwind”), and Halden Robotics Ltd. (“Halden”), together the “Parties”.",
    "1. Purpose. The Parties wish to evaluate a possible collaboration known as Project Lantern and may disclose Confidential Information to each other solely for that purpose.",
    "2. Confidentiality. Each Party shall hold the other’s Confidential Information in strict confidence for five (5) years after disclosure and shall not disclose it to any third party without prior written consent.",
    "3. Remedies. A breach of this Agreement entitles the disclosing Party to liquidated damages of $250,000, in addition to injunctive relief. Notices go to Mina Okafor at mina.okafor@northwind.example or +1 503 555 0142.",
    "4. Governing law. This Agreement is governed by the laws of the State of Oregon, and Halden consents to the courts of Multnomah County.",
  ];

  const SEED_MASKS = [
    { id: "m1", text: "Northwind Labs Inc.", type: "PARTY", src: "model" },
    { id: "m2", text: "Halden Robotics Ltd.", type: "PARTY", src: "model" },
    { id: "m3", text: "410 Harbor Street, Portland, OR 97209", type: "ADDRESS", src: "model" },
    { id: "m4", text: "March 3, 2026", type: "DATE", src: "model" },
    { id: "m5", text: "Project Lantern", type: "PROJECT", src: "model" },
    { id: "m6", text: "$250,000", type: "AMOUNT", src: "model" },
    { id: "m7", text: "Mina Okafor", type: "PERSON", src: "model" },
    { id: "m8", text: "mina.okafor@northwind.example", type: "CONTACT", src: "pattern" },
    { id: "m9", text: "+1 503 555 0142", type: "CONTACT", src: "pattern" },
  ];

  /* Cookie-sized records: metadata + a summary that still has placeholders.
     No contract text, no placeholder-to-original map. */
  const HISTORY = [
    {
      id: "h5", title: "Northwind–Halden mutual NDA", file: "northwind-halden-nda.pdf",
      date: "2026-11-12", engine: "cloud", masks: 9,
      risks: { HIGH: 2, MEDIUM: 3, LOW: 1 },
      summary: "[PARTY_1] and [PARTY_2] exchange confidential information for [PROJECT_1]. The [AMOUNT_1] liquidated-damages clause favors the disclosing side, and the five-year term has no carve-out for trade secrets.",
      top: ["Fixed [AMOUNT_1] damages with no proof of loss", "No return-or-destroy clause after termination"],
    },
    {
      id: "h4", title: "Quill Studio vendor NDA", file: "quill-nda-v3.txt",
      date: "2026-11-03", engine: "cloud", masks: 6,
      risks: { HIGH: 0, MEDIUM: 2, LOW: 2 },
      summary: "One-way NDA protecting [PARTY_1]. Definition of Confidential Information is broad but standard exclusions are present.",
      top: ["Definition covers “any information”, even if not marked", "Governing law set to [ADDRESS_1] courts only"],
    },
    {
      id: "h3", title: "Acme pilot NDA (quick analysis)", file: "acme-pilot.pdf",
      date: "2026-10-21", engine: "on-device", masks: 11,
      risks: { HIGH: 1, MEDIUM: 1, LOW: 0 },
      summary: "Reduced analysis on this device because the cloud did not reply. Flags a missing term limit.",
      top: ["No end date for confidentiality duties"],
    },
    {
      id: "h2", title: "Orchard Bio research NDA", file: "orchard-bio.txt",
      date: "2026-10-02", engine: "cloud", masks: 14,
      risks: { HIGH: 1, MEDIUM: 2, LOW: 3 },
      summary: "Mutual NDA for [PROJECT_1]. Residuals clause lets [PARTY_2] reuse anything its staff remember.",
      top: ["Residuals clause in section 6", "Injunctive relief without bond"],
    },
    {
      id: "h1", title: "Sample NDA", file: "sample-nda.txt",
      date: "2026-09-18", engine: "cloud", masks: 8,
      risks: { HIGH: 0, MEDIUM: 1, LOW: 2 },
      summary: "Balanced mutual NDA between [PARTY_1] and [PARTY_2]. Only minor wording issues.",
      top: ["Notice period of 3 days is short"],
    },
  ];

  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  function placeholder(masks, m) {
    const same = masks.filter((x) => x.type === m.type);
    return "[" + m.type + "_" + (same.indexOf(m) + 1) + "]";
  }

  function count(masks, m) {
    const all = PARAGRAPHS.join("\n");
    const hits = all.match(new RegExp(reEsc(m.text), "g"));
    return hits ? hits.length : 0;
  }

  /* Render the document. view: "masked" (what the cloud sees) or "original". */
  function render(el, masks, view) {
    const sorted = masks.slice().sort((a, b) => b.text.length - a.text.length);
    const re = sorted.length ? new RegExp(sorted.map((m) => reEsc(m.text)).join("|"), "g") : null;
    el.innerHTML = PARAGRAPHS.map((p) => {
      let out = "", last = 0, hit;
      if (re) {
        re.lastIndex = 0;
        while ((hit = re.exec(p))) {
          const m = sorted.find((x) => x.text === hit[0]);
          out += esc(p.slice(last, hit.index));
          const label = view === "masked" ? placeholder(masks, m) : hit[0];
          out += `<button type="button" class="mk t-${m.type} ${m.src === "you" ? "by-you" : ""} ${view}" data-id="${m.id}" title="${TYPE_LABEL[m.type]}">${esc(label)}</button>`;
          last = hit.index + hit[0].length;
        }
      }
      return `<p>${out + esc(p.slice(last))}</p>`;
    }).join("");
  }

  /* Calls cb(text, rect) when the reader selects plain text inside el; cb(null) when cleared. */
  function onSelect(el, cb) {
    document.addEventListener("selectionchange", () => {
      const sel = window.getSelection();
      const text = sel.toString().trim();
      if (!sel.rangeCount || !text || text.length < 2 || text.length > 60 || /\n/.test(text)) return cb(null);
      const range = sel.getRangeAt(0);
      if (!el.contains(range.commonAncestorContainer) || range.commonAncestorContainer.closest?.(".mk")) return cb(null);
      cb(text, range.getBoundingClientRect());
    });
  }

  function cookieBytes(list) {
    return encodeURIComponent(JSON.stringify(list)).length;
  }

  function fmtDate(iso) {
    const d = new Date(iso + "T00:00:00");
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }
  function daysAgo(iso) {
    const n = Math.round((new Date("2026-11-14T00:00:00") - new Date(iso + "T00:00:00")) / 864e5);
    return n === 0 ? "today" : n === 1 ? "yesterday" : n + " days ago";
  }

  let nextId = 100;
  function newMask(text, type) {
    return { id: "m" + nextId++, text, type, src: "you" };
  }

  window.MOCK = {
    TYPE_LABEL, CONTRACT_TYPES, PARAGRAPHS, SEED_MASKS, HISTORY,
    placeholder, count, render, onSelect, cookieBytes, fmtDate, daysAgo, newMask, esc,
    COOKIE_LIMIT: 4096, HISTORY_CAP: 8,
  };
})();

/* Full findings per history entry (mock). The real cookie record would keep only the few that fit. */
(function () {
  const F = (sev, clause, issue, fix) => ({ sev, clause, issue, fix });
  const FINDINGS = {
    h5: [
      F("MEDIUM", "§1", "Purpose is open-ended, so almost any use can be argued as related", "Name the specific evaluation and exclude other uses."),
      F("HIGH", "§3", "Fixed [AMOUNT_1] damages with no proof of loss", "Replace with actual damages or add a cap and a proof requirement."),
      F("LOW", "§4", "Court venue favors [PARTY_2]", "Agree on a neutral venue or the defendant’s home court."),
      F("HIGH", "§5", "No return-or-destroy clause after termination", "Require return or certified deletion within 30 days."),
      F("MEDIUM", "§2", "Five-year term has no carve-out for trade secrets", "Let trade secrets stay protected as long as they qualify."),
      F("MEDIUM", "§2", "No exclusion for information already public or independently developed", "Add the standard exclusions."),
    ],
    h4: [
      F("MEDIUM", "§1", "Definition covers “any information”, even if not marked", "Limit to information marked or reasonably understood as confidential."),
      F("LOW", "§7", "Governing law set to [ADDRESS_1] courts only", "Accept only if the venue is practical for both sides."),
      F("MEDIUM", "§4", "Disclosure to contractors allowed without notice", "Require written notice and equal confidentiality terms."),
      F("LOW", "§8", "Notices by post only", "Allow email notice."),
    ],
    h3: [
      F("HIGH", "§2", "No end date for confidentiality duties", "Set a fixed term such as three to five years."),
      F("MEDIUM", "§5", "Remedies limited to injunctions", "Confirm that is intended."),
    ],
    h2: [
      F("HIGH", "§6", "Residuals clause lets [PARTY_2] reuse anything its staff remember", "Delete the clause or limit it to general skills."),
      F("MEDIUM", "§9", "Injunctive relief without bond", "Keep a bond requirement."),
      F("MEDIUM", "§3", "Research data counted as confidential only if labeled in writing", "Treat all shared research data as confidential."),
      F("LOW", "§10", "Assignment allowed with notice only", "Require consent for assignment."),
      F("LOW", "§11", "Survival period not stated", "State how long duties survive termination."),
      F("LOW", "§12", "Counterparts and e-signature clause missing", "Add a standard counterparts clause."),
    ],
    h1: [
      F("MEDIUM", "§5", "Notice period of 3 days is short", "Extend to 10 business days."),
      F("LOW", "§2", "“Reasonable care” is not defined", "Say at least the care used for own information."),
      F("LOW", "§8", "Entire-agreement clause missing", "Add one."),
    ],
  };
  window.MOCK.HISTORY.forEach((h) => { h.findings = FINDINGS[h.id]; });
})();
