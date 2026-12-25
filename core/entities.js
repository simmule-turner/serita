// The names Org text can use for special characters (\alpha, \rarr, \copy), and how each is written in HTML, LaTeX, Texinfo, Unicode, ASCII and Latin-1.
// The names are Org's syntax. What they stand for comes from public sources: the character entity names of HTML 4 (W3C), the Unicode character data, and the
// commands of LaTeX, amssymb and textcomp that carry a character's name; the plain-text forms are our own. No table of Emacs or Org was used.

/** HTML 4's names with their code points, in the order of Unicode. lang and rang have the code points HTML 5 gives them. */
const HTML4 = `quot 22, amp 26, lt 3c, gt 3e, nbsp a0, iexcl a1, cent a2, pound a3, curren a4, yen a5, brvbar a6, sect a7, uml a8, copy a9, ordf aa, laquo ab, not ac,
shy ad, reg ae, macr af, deg b0, plusmn b1, sup2 b2, sup3 b3, acute b4, micro b5, para b6, middot b7, cedil b8, sup1 b9, ordm ba, raquo bb, frac14 bc,
frac12 bd, frac34 be, iquest bf, Agrave c0, Aacute c1, Acirc c2, Atilde c3, Auml c4, Aring c5, AElig c6, Ccedil c7, Egrave c8, Eacute c9, Ecirc ca,
Euml cb, Igrave cc, Iacute cd, Icirc ce, Iuml cf, ETH d0, Ntilde d1, Ograve d2, Oacute d3, Ocirc d4, Otilde d5, Ouml d6, times d7, Oslash d8, Ugrave d9,
Uacute da, Ucirc db, Uuml dc, Yacute dd, THORN de, szlig df, agrave e0, aacute e1, acirc e2, atilde e3, auml e4, aring e5, aelig e6, ccedil e7,
egrave e8, eacute e9, ecirc ea, euml eb, igrave ec, iacute ed, icirc ee, iuml ef, eth f0, ntilde f1, ograve f2, oacute f3, ocirc f4, otilde f5, ouml f6,
oslash f8, ugrave f9, uacute fa, ucirc fb, uuml fc, yacute fd, thorn fe, yuml ff, OElig 152, oelig 153, Scaron 160, scaron 161, Yuml 178, fnof 192,
circ 2c6, tilde 2dc, Alpha 391, Beta 392, Gamma 393, Delta 394, Epsilon 395, Zeta 396, Eta 397, Theta 398, Iota 399, Kappa 39a, Lambda 39b, Mu 39c,
Nu 39d, Xi 39e, Omicron 39f, Pi 3a0, Rho 3a1, Sigma 3a3, Tau 3a4, Upsilon 3a5, Phi 3a6, Chi 3a7, Psi 3a8, Omega 3a9, alpha 3b1, beta 3b2, gamma 3b3,
delta 3b4, epsilon 3b5, zeta 3b6, eta 3b7, theta 3b8, iota 3b9, kappa 3ba, lambda 3bb, mu 3bc, nu 3bd, xi 3be, omicron 3bf, pi 3c0, rho 3c1, sigmaf 3c2,
sigma 3c3, tau 3c4, upsilon 3c5, phi 3c6, chi 3c7, psi 3c8, omega 3c9, thetasym 3d1, upsih 3d2, piv 3d6, ensp 2002, emsp 2003, thinsp 2009, zwnj 200c,
zwj 200d, lrm 200e, rlm 200f, ndash 2013, mdash 2014, lsquo 2018, rsquo 2019, sbquo 201a, ldquo 201c, rdquo 201d, bdquo 201e, dagger 2020, Dagger 2021,
bull 2022, hellip 2026, permil 2030, prime 2032, Prime 2033, lsaquo 2039, rsaquo 203a, oline 203e, frasl 2044, euro 20ac, image 2111, weierp 2118,
real 211c, trade 2122, alefsym 2135, larr 2190, uarr 2191, rarr 2192, darr 2193, harr 2194, crarr 21b5, lArr 21d0, uArr 21d1, rArr 21d2, dArr 21d3,
hArr 21d4, forall 2200, exist 2203, empty 2205, nabla 2207, isin 2208, notin 2209, ni 220b, prod 220f, sum 2211, minus 2212, lowast 2217, radic 221a,
prop 221d, infin 221e, ang 2220, cap 2229, cup 222a, int 222b, there4 2234, sim 223c, cong 2245, asymp 2248, ne 2260, equiv 2261, le 2264, ge 2265,
sub 2282, sup 2283, nsub 2284, sube 2286, supe 2287, oplus 2295, otimes 2297, perp 22a5, sdot 22c5, lceil 2308, rceil 2309, lfloor 230a, rfloor 230b,
lang 27e8, rang 27e9, loz 25ca, spades 2660, clubs 2663, hearts 2665, diams 2666`;

/** HTML 4's other names of characters that Org names in another way. */
const HTML4_ONLY = 'and 2227, divide f7, or 2228, part 2202';

/** Names HTML 4 does not have, with their characters: other names of the same characters, and names of LaTeX commands. \\tilde is the character of the keyboard, for paths. */
const MORE = `Amacr Ā, amacr ā, AA Å, Idot İ, inodot ı, ell ℓ, imath ı, jmath ȷ, varepsilon ε, vartheta ϑ, varsigma ς, varphi φ, acutex x́, varpi ϖ, partial ∂,
aleph ℵ, gimel ℷ, beth ℶ, dalet ℸ, dots …, cdots ⋯, vert |, vbar |, S §, P ¶, slash /, plus +, under _, equal =, asciicirc ^, dag †, ddag ‡, EUR €, dollar $, USD $, tilde ~,
pm ±, colon :, div ÷, infty ∞, propto ∝, neg ¬, land ∧, wedge ∧, lor ∨, vee ∨, smile ⌣, frown ⌢, therefore ∴, because ∵, simeq ≃, approx ≈, neq ≠, triangleq ≜,
leq ≤, geq ≥, lessgtr ≶, lesseqgtr ⋚, ll ≪, Ll ⋘, lll ⋘, gg ≫, Gg ⋙, ggg ⋙, prec ≺, preceq ≼, preccurlyeq ≼, succ ≻, succeq ≽, succcurlyeq ≽, subset ⊂, supset ⊃,
nsup ⊅, setminus ∖, exists ∃, nexist ∄, nexists ∄, emptyset ∅, in ∈, angle ∠, parallel ∥, cdot ⋅, langle ⟨, rangle ⟩, hbar ℏ, mho ℧, leftarrow ←, gets ←, Leftarrow ⇐,
uparrow ↑, Uparrow ⇑, to →, rightarrow →, Rightarrow ⇒, downarrow ↓, Downarrow ⇓, leftrightarrow ↔, Leftrightarrow ⇔, hookleftarrow ↩, bullet •, star ⋆, ast *, odot ⊙,
check ✓, checkmark ✓, smiley ☺, blacksmile ☻, sad ☹, frowny ☹, clubsuit ♣, spadesuit ♠, heartsuit ♥, diamondsuit ♦, diamond ⋄, Diamond ◇`;

/** The named functions of mathematics, which LaTeX sets upright; elsewhere they are words. */
const FUNCTIONS = 'arccos arcsin arctan arg cos cosh cot coth csc det dim exp gcd hom inf ker lg lim liminf limsup ln log max min Pr sec sin sinh tan tanh';

/** Characters with a command for mathematics; the first command of a character is the one its other names use. */
const MATH = `α alpha, β beta, γ gamma, δ delta, ε varepsilon epsilon, ζ zeta, η eta, θ theta, ι iota, κ kappa, λ lambda, μ mu, ν nu, ξ xi, π pi, ρ rho, ς varsigma, σ sigma,
τ tau, υ upsilon, φ phi varphi, χ chi, ψ psi, ω omega, ϑ vartheta, ϒ Upsilon, ϖ varpi, Γ Gamma, Δ Delta, Θ Theta, Λ Lambda, Ξ Xi, Π Pi, Σ Sigma, Υ Upsilon, Φ Phi, Ψ Psi, Ω Omega,
ℑ Im, ℜ Re, ℘ wp, ℓ ell, ℵ aleph, ℶ beth, ℷ gimel, ℸ daleth, ı imath, ȷ jmath, ℏ hbar, ℧ mho, ⋯ cdots, ← leftarrow gets, ↑ uparrow, → rightarrow to, ↓ downarrow, ↔ leftrightarrow,
↩ hookleftarrow, ⇐ Leftarrow, ⇑ Uparrow, ⇒ Rightarrow, ⇓ Downarrow, ⇔ Leftrightarrow, ∀ forall, ∂ partial, ∃ exists, ∄ nexists, ∅ emptyset, ∇ nabla, ∈ in, ∉ notin, ∋ ni, ∏ prod, ∑ sum,
− minus, ¬ neg, ∖ setminus, ∗ ast, * ast, ∝ propto, ∞ infty, ∠ angle, ∥ parallel, ∧ wedge land, ∨ vee lor, ∩ cap, ∪ cup, ∫ int, ∴ therefore, ∵ because, ∼ sim, ≃ simeq,
≅ cong, ≈ approx, ≠ neq ne, ≡ equiv, ≜ triangleq, ≤ leq le, ≥ geq ge, ≪ ll, ≫ gg, ≶ lessgtr, ⋚ lesseqgtr, ⋘ lll, ⋙ ggg, ≺ prec, ≻ succ, ≼ preceq preccurlyeq,
≽ succeq succcurlyeq, ⊂ subset, ⊃ supset, ⊆ subseteq, ⊇ supseteq, ⊕ oplus, ⊗ otimes, ⊙ odot, ⊥ perp, ⋅ cdot, ⋄ diamond, ◇ Diamond, ⋆ star, ⌈ lceil, ⌉ rceil, ⌊ lfloor, ⌋ rfloor,
⟨ langle, ⟩ rangle, ⌣ smile, ⌢ frown, ✓ checkmark, | vert, ♠ spadesuit, ♣ clubsuit, ♥ heartsuit, ♦ diamondsuit, ′ prime, • bullet`;
/** Characters whose form in LaTeX is more than a command, in mathematics. */
const MATH_FORMS = { '−': '-', '⊄': '\\not\\subset', '⊅': '\\not\\supset', '″': '\\prime\\prime', '√': '\\surd', '⁄': '/', '◊': '\\lozenge', '↵': '\\hookleftarrow', '☺': '\\stackrel{..}{\\smile}', '☻': '\\stackrel{..}{\\smile}', '☹': '\\stackrel{..}{\\frown}' };
/** Characters written in running text. A space is a tie or a \hspace; the characters without width leave nothing that shows. */
const TEXT = {
  '&': '\\&', '<': '\\textless{}', '>': '\\textgreater{}', '"': '\\textquotedbl{}', '|': '\\textbar{}', '_': '\\_', '$': '\\$', '^': '\\textasciicircum{}', '~': '\\textasciitilde{}', '/': '/', '+': '+', '=': '=', ':': ':',
  '\u00a0': '~', '\u2002': '\\hspace*{.5em}', '\u2003': '\\hspace*{1em}', '\u2009': '\\hspace*{.2em}', '\u00ad': '\\-', '\u200c': '\\/{}', '\u200d': '', '\u200e': '', '\u200f': '',
  '¡': '!`', '¿': '?`', '§': '\\S{}', '¶': '\\P{}', '†': '\\dag{}', '‡': '\\ddag{}', '©': '\\textcopyright{}', '®': '\\textregistered{}', '™': '\\texttrademark{}', '…': '\\dots{}',
  '–': '--', '—': '---', '‘': '`', '’': "'", '‚': '\\quotesinglbase{}', '“': '``', '”': "''", '„': '\\quotedblbase{}', '«': '\\guillemotleft{}', '»': '\\guillemotright{}', '‹': '\\guilsinglleft{}', '›': '\\guilsinglright{}',
  '¢': '\\textcent{}', '£': '\\pounds{}', '¤': '\\textcurrency{}', '¥': '\\textyen{}', '€': '\\texteuro{}', '¦': '\\textbrokenbar{}', '°': '\\textdegree{}', '‰': '\\textperthousand{}', 'µ': '\\textmu{}',
  '¹': '\\textonesuperior{}', '²': '\\texttwosuperior{}', '³': '\\textthreesuperior{}', 'ª': '\\textordfeminine{}', 'º': '\\textordmasculine{}', '·': '\\textperiodcentered{}', '•': '\\textbullet{}',
  '×': '\\texttimes{}', '÷': '\\textdiv{}', '±': '\\textpm{}', '¬': '\\textlnot{}', '´': '\\textasciiacute{}', '¨': '\\textasciidieresis{}', '¯': '\\textasciimacron{}', '¸': '\\c{}', 'ˆ': '\\^{}', '˜': '\\~{}', '‾': '\\textasciimacron{}', 'ƒ': '\\textit{f}', '½': '\\textonehalf{}', '¼': '\\textonequarter{}', '¾': '\\textthreequarters{}',
  'Æ': '\\AE{}', 'æ': '\\ae{}', 'Œ': '\\OE{}', 'œ': '\\oe{}', 'Ø': '\\O{}', 'ø': '\\o{}', 'Å': '\\AA{}', 'å': '\\aa{}', 'ß': '\\ss{}', 'Ð': '\\DH{}', 'ð': '\\dh{}', 'Þ': '\\TH{}', 'þ': '\\th{}', 'ı': '\\i{}',
};
/** The commands the Texinfo manual gives for characters; any other character is written as it is. */
const TEXINFO = { '\u00a0': '@tie{}', '©': '@copyright{}', '®': '@registeredsymbol{}', '…': '@dots{}', '•': '@bullet{}', '→': '@arrow{}', '−': '@minus{}', '≤': '@leq{}', '≥': '@geq{}', '≡': '@equiv{}', '€': '@euro{}', '£': '@pounds{}', '°': '@textdegree{}' };
/** LaTeX's accents, by the combining character that Unicode takes a letter apart into. */
const ACCENTS = { '\u0300': '`', '\u0301': "'", '\u0302': '^', '\u0303': '~', '\u0304': '=', '\u0307': '.', '\u0308': '"', '\u030c': 'v ', '\u0327': 'c ' };

/**
 * Characters as a typewriter writes them. A letter with an accent loses it, an umlaut gets an e (as ICAO 9303 writes names in passports), a Greek letter is its name,
 * and what is not here is the name Unicode gives the character, in brackets.
 */
const PLAIN = {
  '\u00a0': ' ', '\u2002': ' ', '\u2003': '  ', '\u2009': ' ', '\u00ad': '', '\u200c': '', '\u200d': '', '\u200e': '', '\u200f': '', '¡': '!', '¿': '?', '…': '...', '⋯': '...', '–': '-', '—': '--',
  '‘': "'", '’': "'", '‚': ',', '“': '"', '”': '"', '„': '"', '«': '<<', '»': '>>', '‹': '<', '›': '>', 'ˆ': '^', '˜': '~', '¨': ':', '¸': ',', '´': "'", '¯': '-', '‾': '-', '¦': '|',
  '©': '(c)', '®': '(r)', '™': '(tm)', '€': 'EUR', '£': 'pound', '¥': 'yen', '¢': 'cent', 'µ': 'micro', '°': 'degree', '‰': 'per mille', '¹': '^1', '²': '^2', '³': '^3', '½': '1/2', '¼': '1/4', '¾': '3/4', '⁄': '/',
  '§': 'section', '¶': 'paragraph', '¤': 'currency', 'Ä': 'Ae', 'ä': 'ae', 'Ö': 'Oe', 'ö': 'oe', 'Ü': 'Ue', 'ü': 'ue', 'ª': 'a', 'º': 'o', '·': '.', '•': '*', '⋅': '*', '∗': '*', '⋆': '*', '−': '-', '±': '+/-', '×': '*', '÷': '/', '¬': 'not', '′': "'", '″': "''", '∼': '~', '≈': '~=', '≅': '~=', '≃': '~=', '≠': '!=', '≡': '==', '≤': '<=', '≥': '>=',
  '≪': '<<', '≫': '>>', '⋘': '<<<', '⋙': '>>>', '∖': '\\', '←': '<-', '→': '->', '↔': '<->', '⇐': '<=', '⇒': '=>', '⇔': '<=>', '↩': '<-', '↵': '<-', '⟨': '<', '⟩': '>', '∧': 'and', '∨': 'or',
  'Æ': 'AE', 'æ': 'ae', 'Œ': 'OE', 'œ': 'oe', 'Ø': 'O', 'ø': 'o', 'ß': 'ss', 'Ð': 'D', 'ð': 'd', 'Þ': 'TH', 'þ': 'th', 'ı': 'i', 'ȷ': 'j', 'ƒ': 'f', 'ℓ': 'l', 'ς': 'sigma', 'ℵ': 'aleph', 'ℶ': 'beth', 'ℷ': 'gimel', 'ℸ': 'dalet', '℧': 'mho', '∑': 'sum', '∏': 'product', '♠': 'spades', '♣': 'clubs', '♥': 'hearts', '♦': 'diamonds',
  '↑': '[up arrow]', '↓': '[down arrow]', '⇑': '[double up arrow]', '⇓': '[double down arrow]', 'ℑ': 'Im', 'ℜ': 'Re', 'ℏ': 'hbar', '☺': ':-)', '☻': ':-)', '☹': ':-(',
};

/** The names Unicode gives characters that have no plain form above. */
const UNICODE_NAMES = `´ acute accent, ‘ left single quotation mark, ’ right single quotation mark, † dagger, ‡ double dagger, ℘ script capital p, ∀ for all, ∃ there exists, ∅ empty
set, ∇ nabla, ∈ element of, ∉ not an element of, ∋ contains as member, √ square root, ∝ proportional to, ∞ infinity, ∠ angle, ∩ intersection, ∪ union, ∫
integral, ∴ therefore, ⊂ subset of, ⊃ superset of, ⊄ not a subset of, ⊆ subset of or equal to, ⊇ superset of or equal to, ⊕ circled plus, ⊗ circled times, ⊥
up tack, ⌈ left ceiling, ⌉ right ceiling, ⌊ left floor, ⌋ right floor, ◊ lozenge, ∂ partial differential, ⌣ smile, ⌢ frown, ∵ because, ≜ delta equal to, ≶
less-than or greater-than, ⋚ less-than equal to or greater-than, ≺ precedes, ≼ precedes or equal to, ≻ succeeds, ≽ succeeds or equal to, ⊅ not a superset of,
∄ there does not exist, ∥ parallel to, ⊙ circled dot operator, ✓ check mark, ⋄ diamond operator, ◇ white diamond`;

const pairs = (text) => text.split(/,\s+/).map((p) => { const i = p.search(/\s/); return [p.slice(0, i), p.slice(i + 1)]; });
const nameOf = new Map(); // a character's name in HTML 4
const charOf = new Map();
for (const [name, hex] of pairs(HTML4)) { const c = String.fromCodePoint(parseInt(hex, 16)); charOf.set(name, c); if (!nameOf.has(c)) nameOf.set(c, name); }
for (const [name, hex] of pairs(HTML4_ONLY)) nameOf.set(String.fromCodePoint(parseInt(hex, 16)), name);
for (const [name, c] of pairs(MORE)) charOf.set(name, c);
const wordsOf = new Map(pairs(UNICODE_NAMES).map(([c, words]) => [c, words.replace(/\s+/g, ' ')]));
const commandOf = new Map(); // the command of a character
const commands = new Map(); // a command that is a name here too, with its character
for (const [c, list] of pairs(MATH)) { const all = list.split(' '); if (!commandOf.has(c)) commandOf.set(c, all[0]); for (const x of all) commands.set(`${c}${x}`, x); }

/** Letters: the base and its accent, as Unicode takes them apart; null for anything else. */
const letter = (c) => { const [base, mark, more] = c.normalize('NFD'); return mark && !more && /[A-Za-z]/.test(base) ? [base, mark] : null; };
const GREEK = /^[\u0391-\u03d6]$/;

function latexOf(name, c) {
  if (c in TEXT && !(commands.has(`${c}${name}`))) return [TEXT[c], false];
  if (c in MATH_FORMS) return [MATH_FORMS[c], true];
  const own = commands.get(`${c}${name}`) ?? commandOf.get(c);
  if (own) return [`\\${own}`, true];
  const l = letter(c);
  if (l && l[1] in ACCENTS) return [`\\${ACCENTS[l[1]].trim()}{${l[0]}}`, false];
  return GREEK.test(c) ? [c.normalize('NFD')[0] in LOOKALIKE ? LOOKALIKE[c] : c, false] : [c, false];
}
/** The Greek capitals (and omicron) that LaTeX has no command for, because a Latin letter has the same shape. */
const LOOKALIKE = { Α: 'A', Β: 'B', Ε: 'E', Ζ: 'Z', Η: 'H', Ι: 'I', Κ: 'K', Μ: 'M', Ν: 'N', Ο: 'O', ο: 'o', Ρ: 'P', Τ: 'T', Χ: 'X' };

const plainOf = (c) => (/^[\x20-\x7e]+$/.test(c) ? c : c in PLAIN ? PLAIN[c] : letter(c)?.[0] ?? (GREEK.test(c) ? nameOf.get(c.normalize('NFKD')[0]) : `[${wordsOf.get(c)}]`));
const latin1Of = (c, plain) => ([...c].every((x) => x.codePointAt(0) < 256) ? c : plain);
const htmlOf = (c) => [...c].map((x) => (nameOf.has(x) ? `&${nameOf.get(x)};` : x.codePointAt(0) < 128 ? x : `&#${x.codePointAt(0)};`)).join('');

/** name: { latex, math (the LaTeX form belongs in mathematics), html, texinfo, utf8, ascii, latin1 } */
export const ENTITIES = {};
const add = (name, c) => {
  const [latex, math] = latexOf(name, c);
  const ascii = plainOf(c);
  ENTITIES[name] = { latex, math, html: htmlOf(c), texinfo: TEXINFO[c] ?? c, utf8: c, ascii, latin1: latin1Of(c, ascii) };
};
for (const [name, c] of charOf) add(name, c);
for (const name of FUNCTIONS.split(' ')) ENTITIES[name] = { latex: `\\${name}`, math: true, html: name, texinfo: name, utf8: name, ascii: name, latin1: name };
// \_ and 1 to 20 spaces is that many spaces of half an em
for (let n = 1; n <= 20; n++) { const s = ' '.repeat(n); ENTITIES[`_${s}`] = { latex: `\\hspace*{${(n / 2).toFixed(1)}em}`, math: false, html: '&ensp;'.repeat(n), texinfo: `@w{${s}}`, utf8: '\u2002'.repeat(n), ascii: s, latin1: s }; }
