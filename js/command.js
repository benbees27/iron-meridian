// Generals (skill, traits, experience) and battle-plan objectives for armies.
const GEN_NAMES = {
  de: ['Becker', 'Hartmann', 'Krüger', 'Lang', 'Vogel', 'Brandt', 'Seidel', 'Winter', 'Roth', 'Kessler', 'Ullrich', 'Faber'],
  en: ['Hughes', 'Carter', 'Ellis', 'Barlow', 'Pryce', 'Whitlock', 'Hale', 'Marsh', 'Turner', 'Ashby', 'Kendall', 'Rowe'],
  fr: ['Moreau', 'Lefèvre', 'Girard', 'Roux', 'Fontaine', 'Mercier', 'Blanchard', 'Garnier', 'Chevalier', 'Perrin'],
  ru: ['Volkov', 'Sokolov', 'Orlov', 'Belov', 'Zaitsev', 'Morozov', 'Lebedev', 'Kovalev', 'Gromov', 'Nikitin', 'Yegorov', 'Frolov'],
  it: ['Rossi', 'Ferrari', 'Conti', 'Galli', 'Bruno', 'Greco', 'Marini', 'Lombardi', 'Fabbri', 'Serra'],
  gen: ['Novak', 'Horváth', 'Popescu', 'Petrov', 'Nielsen', 'Lindqvist', 'Kowalski', 'Yilmaz', 'García', 'Silva', 'Janssen', 'Kask'],
};
const GEN_LANG = { GER: 'de', AUS: 'de', SWI: 'de', UK: 'en', USA: 'en', IRE: 'en', FRA: 'fr', BEL: 'fr', SOV: 'ru', ITA: 'it' };
const TRAITS = {
  offensive: { n: 'Offensive Doctrine', d: '+10% attack' },
  defensive: { n: 'Defensive Doctrine', d: '+15% defense, +1 entrenchment' },
  panzer: { n: 'Panzer Leader', d: 'Mobile divisions +15% attack and +10% speed' },
  infantry: { n: 'Infantry Officer', d: 'Infantry +10% defense, +3 organization' },
  logistics: { n: 'Logistics Wizard', d: '-15% supply use' },
  winter: { n: 'Winter Specialist', d: 'Halves winter penalties' },
  trickster: { n: 'Trickster', d: '+10% breakthrough' },
  engineer: { n: 'Engineer', d: 'Halves river-crossing penalty' },
};
function makeGenerals(c) {
  const names = GEN_NAMES[GEN_LANG[c.tag] || 'gen'].slice().sort(() => Math.random() - 0.5);
  const n = COUNTRIES[c.tag].major ? 8 : 3, keys = Object.keys(TRAITS);
  c.gens = [];
  for (let i = 0; i < n && i < names.length; i++) {
    const skill = 1 + Math.floor(Math.random() ** 2 * 4) + (i === 0 ? 1 : 0);
    c.gens.push({ id: c.tag + 'g' + i, n: names[i], skill: Math.min(5, skill), xp: 0, traits: [keys[(Math.random() * keys.length) | 0]] });
  }
  c.gens.sort((a, b) => b.skill - a.skill);
}
// the general leading a division: its army's for the player, the country's best for the AI
function genOf(d) {
  const c = G.c[d.owner]; if (!c || !c.gens || !c.gens.length) return null;
  if (d.army && G.armies[d.army] && G.armies[d.army].gen) return c.gens.find(g => g.id === G.armies[d.army].gen) || null;
  return d.owner === G.player ? null : c.gens[0];
}
// combat/movement modifiers from the general
function genMod(d, kind) {
  const g = genOf(d); if (!g) return kind === 'winter' || kind === 'river' ? 1 : 0;
  const s = divStats(d), t = g.traits;
  const lv = (g.skill - 1) * 0.05;
  switch (kind) {
    case 'attack': return lv + (t.includes('offensive') ? 0.1 : 0) + (t.includes('panzer') && s.mobile ? 0.15 : 0);
    case 'defense': return lv + (t.includes('defensive') ? 0.15 : 0) + (t.includes('infantry') && !s.mobile ? 0.1 : 0);
    case 'breakthrough': return lv * 0.5 + (t.includes('trickster') ? 0.1 : 0);
    case 'speed': return t.includes('panzer') && s.mobile ? 0.1 : 0;
    case 'supply': return t.includes('logistics') ? -0.15 : 0;
    case 'entrench': return t.includes('defensive') ? 1 : 0;
    case 'winter': return t.includes('winter') ? 0.5 : 1;
    case 'river': return t.includes('engineer') ? 0.5 : 1;
  }
  return 0;
}
function genXP(d, amount) {
  const g = genOf(d); if (!g) return;
  g.xp += amount;
  if (g.skill < 5 && g.xp >= 120 * g.skill) {
    g.xp = 0; g.skill++;
    if (d.owner === G.player) log(`General ${g.n} has been promoted to skill ${g.skill}.`, [d.owner], 'war');
    else G.c[d.owner].gens.sort((a, b) => b.skill - a.skill);
  }
}
function freeGenerals(c) { const used = new Set(Object.values(G.armies).filter(a => a.owner === c.tag).map(a => a.gen)); return (c.gens || []).filter(g => !used.has(g.id)); }

// Battle plans: an army's objective pulls its spearheads and attacks toward one province.
const distTo = (h, o) => (M.hexes[h].x - M.hexes[o].x) ** 2 + (M.hexes[h].y - M.hexes[o].y) ** 2;
function objectiveSpear(fronts, obj, n) { return fronts.slice().sort((a, b) => distTo(a, obj) - distTo(b, obj)).slice(0, n); }
