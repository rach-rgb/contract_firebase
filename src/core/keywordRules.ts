import type { KeywordRule } from "@/core/packs";

/** Keyword rules for the local classifier. Every rule that matches adds its own SCR row. */
export const NDA_KEYWORD_RULES: KeywordRule[] = [
  {
    // A change word near "unilateral", so a "unilateral NDA" title is not an amendment issue.
    re: /(?:modif|amend|chang)\w*[^.]{0,60}unilateral|unilateral\w*[^.]{0,60}(?:modif|amend|chang)|sole\s+discretion\s+to\s+(?:modify|amend)/,
    clauseType: "AMENDMENT",
    issueCode: "UNILATERAL_AMENDMENT",
    severity: "HIGH",
  },
  {
    re: /liquidated\s+damages|penalty\s+of|fixed\s+damages/,
    clauseType: "REMEDIES",
    issueCode: "EXCESSIVE_LIQUIDATED_DAMAGES",
    severity: "HIGH",
  },
  {
    re: /perpetual|indefinite(?:ly)?|in\s+perpetuity|without\s+(?:any\s+)?time\s+limit/,
    clauseType: "TERM_SURVIVAL",
    issueCode: "PERPETUAL_SURVIVAL",
    severity: "MEDIUM",
  },
  {
    re: /residual|unaided\s+memory/,
    clauseType: "RESIDUALS",
    issueCode: "RESIDUALS_CLAUSE",
    severity: "MEDIUM",
  },
  {
    // Tuned on ContractNLI train+dev ("shall not solicit some of Disclosing Party's
    // representatives"): soliciting, hiring or inducing the other side's staff.
    re: /non-?solicit|\bsolicit(?:ing|ation)?\b[^.]{0,120}\b(?:employ|personnel|staff|officer|director|representative|consultant|agent)|\b(?:hire|employ|engage)\b[^.]{0,60}\b(?:any|its)\s+(?:of\s+the\s+)?(?:employees?|officers?|personnel)|induce[^.]{0,80}(?:leave|terminate)[^.]{0,40}employ/,
    clauseType: "NON_SOLICIT",
    issueCode: "NON_SOLICITATION_OVERREACH",
    severity: "MEDIUM",
  },
  {
    // Information counts as confidential even when it was never marked (ContractNLI nda-1
    // "Contradiction": it need not be expressly identified). Tuned on train+dev only.
    re: /(?<!not\s+apply\s+to\s+information\s+)whether\s+or\s+not\s+(?:(?:it|such\s+\w+)\s+(?:is|was|are|were)\s+)?(?:so\s+|formally\s+|expressly\s+|specifically\s+)?(?:marked|designated|identified|labell?ed)|whether\s+(?:it\s+be|such\s+information\s+is)\s+(?:marked|designated|identified|labell?ed)[^.;]{0,40}\bor\s+not\b|\bis\s+or\s+is\s+not\s+(?:marked|designated|identified|labell?ed)|(?:regardless|irrespective|independently)\s+of\s+whether[^.;]{0,60}\b(?:marked|designated|identified|labell?ed)|(?:need\s+not|does\s+not\s+need\s+to|not\s+(?:be\s+)?required\s+to)\s+be\s+(?:identified\s+as\s+or\s+|so\s+|expressly\s+|specifically\s+)?(?:marked|designated|identified|labell?ed)|(?:although|even\s+(?:if|though))\s+not\s+(?:so\s+)?(?:marked|designated|identified|labell?ed)|without\s+an\s+appropriate\s+[^.;]{0,30}\b(?:stamp|legend)|absence\s+of\s+(?:any\s+)?(?:such\s+)?(?:a\s+)?(?:mark|marking|legend)\b[^.;]{0,40}\b(?:preclude|will\s+not|shall\s+not)|failure\s+(?:of\s+any\s+[^.;]{0,40}\s+to\s+be\s+marked|by\s+[^.;]{0,40}\s+to\s+include\s+any\s+legend)|unless\s+(?:it\s+is\s+)?specifically\s+(?:designated\s+as\s+non-?(?:proprietary|confidential)|stated\s+otherwise)|automatically\s+be\s+deemed\s+(?:to\s+be\s+)?(?:confidential|proprietary)|deemed\s+by\s+its\s+nature\s+to\s+be\s+confidential|obvious\s+from\s+its\s+content|assumed\s+to\s+be\s+of\s+a\s+confidential|(?:marked|designated)\s+as\s+(?:being\s+)?["“]?confidential["”]?\s+or\s+(?:which\s+)?(?:should|ought)\s+reasonably\s+(?:to\s+)?be\s+(?:considered|understood)|(?:given|based\s+on)\s+the\s+nature\s+of\s+(?:the|such)\s+information[^.;]{0,80}\b(?:should|ought\s+to|would)\b[^.;]{0,40}\bconfidential|reasonable\s+person\s+(?:in\s+the\s+same|familiar\s+with|receiving\s+such\s+information[^.;]{0,40}under\s+like|would\s+understand\s+to\s+be\s+confidential)|considered\s+as\s+confidential\s+by\s+a\s+party\s+exercising\s+reasonable\s+judgment/,
    clauseType: "DEFINITION",
    issueCode: "OVERBROAD_DEFINITION",
    severity: "MEDIUM",
  },
  {
    // An injunction without posting a bond or other security.
    re: /without\s+(?:the\s+)?(?:necessity|need|requirement)\s+(?:of|to|for)\s+(?:the\s+)?(?:post(?:ing)?|furnish(?:ing)?|provid(?:e|ing)|giv(?:e|ing)|secur(?:e|ing))[^.]{0,30}\bbond|without\s+(?:posting|furnishing|providing)\s+(?:a\s+|any\s+)?(?:bond|security)|waives?[^.]{0,80}\bbond\b|no\s+bond\s+(?:or\s+other\s+security\s+)?(?:shall|will)\s+be\s+required/,
    clauseType: "REMEDIES",
    issueCode: "INJUNCTIVE_RELIEF_NO_BOND",
    severity: "MEDIUM",
  },
];

export const MSA_KEYWORD_RULES: KeywordRule[] = [
  {
    re: /(?:modif|amend|chang)\w*[^.]{0,60}unilateral|unilateral\w*[^.]{0,60}(?:modif|amend|chang)|sole\s+discretion\s+to\s+(?:modify|amend|change)|(?:modify|amend|change)\s+(?:the\s+)?(?:scope|fees|rates|terms)(?:\s+(?:or|and)\s+(?:scope|fees|rates|terms))*\s+at\s+any\s+time/,
    clauseType: "AMENDMENT",
    issueCode: "UNILATERAL_AMENDMENT",
    severity: "HIGH",
  },
  {
    re: /unlimited\s+liability|without\s+limit(?:ation)?\s+of\s+liability|shall\s+not\s+be\s+subject\s+to\s+any\s+(?:cap|limit)|liable\s+for\s+all\s+damages\s+of\s+any\s+kind/,
    clauseType: "LIABILITY_CAP",
    issueCode: "UNCAPPED_LIABILITY",
    severity: "HIGH",
  },
  {
    re: /assigns?\s+all\s+right,\s+title,?\s+and\s+interest[^.]{0,120}(?:including|together\s+with)\s+(?:all\s+)?(?:pre-?existing|background|prior)\s+(?:ip|intellectual\s+property|tools)/,
    clauseType: "IP_OWNERSHIP",
    issueCode: "AUTOMATIC_IP_ASSIGNMENT",
    severity: "HIGH",
  },
  {
    re: /terminate\s+(?:this\s+agreement\s+)?(?:for\s+convenience|without\s+cause)\s+immediately|terminate\s+at\s+any\s+time\s+without\s+(?:prior\s+)?notice/,
    clauseType: "TERM_TERMINATION",
    issueCode: "TERMINATION_WITHOUT_CAUSE_NO_NOTICE",
    severity: "HIGH",
  },
  {
    re: /automatically\s+renew|auto-?renew/,
    clauseType: "TERM_TERMINATION",
    issueCode: "AUTO_RENEWAL_TRAP",
    severity: "MEDIUM",
  },
  {
    re: /late\s+(?:fee|charge|interest)\s+of\s+(?:[2-9]|\d{2,})(?:\.\d+)?%\s+per\s+month|suspend\s+services\s+immediately\s+without\s+notice/,
    clauseType: "PAYMENT",
    issueCode: "EXCESSIVE_LATE_FEES",
    severity: "MEDIUM",
  },
  {
    re: /provided\s+["“]?as\s+is["”]?[^.]{0,80}without\s+warrant(?:y|ies)|disclaims?\s+all\s+warranties,\s+express\s+or\s+implied/,
    clauseType: "WARRANTY",
    issueCode: "BROAD_WARRANTY_DISCLAIMER",
    severity: "MEDIUM",
  },
  {
    re: /non-?solicit|\bsolicit(?:ing|ation)?\b[^.]{0,120}\b(?:employ|personnel|staff|contractor|consultant)/,
    clauseType: "NON_SOLICIT",
    issueCode: "NON_SOLICITATION_OVERREACH",
    severity: "MEDIUM",
  },
];
