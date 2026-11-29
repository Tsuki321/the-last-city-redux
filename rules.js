(() => {
  const { choices } = CITY_DATA;
  const byId = Object.fromEntries(choices.map(choice => [choice.id, choice]));
  const groups = {};
  for (const choice of choices) (groups[choice.section] ??= []).push(choice);
  const categories = ['technological', 'magical', 'social', 'special'];
  const modes = { standard: 'Standard', freeform: 'Freeform', lastStand: 'Last Stand' };
  const rates = {
    'low-degradation-rate': { slots: 14, level: 2 },
    'normal-degradation-rate': { slots: 16, level: 3 },
    'high-degradation-rate': { slots: 18, level: 4 }
  };
  const limits = {
    1: { 'city-drawbacks': 0, allies: 0, 'invader-traits': 2, 'invader-drawbacks': 2 },
    2: { 'city-drawbacks': 1, allies: 1, 'invader-traits': 3, 'invader-drawbacks': 1 },
    3: { 'city-drawbacks': 2, allies: 1, 'invader-traits': 4, 'invader-drawbacks': 1 },
    4: { 'city-drawbacks': 2, allies: 1, 'invader-traits': 5, 'invader-drawbacks': 1 },
    5: { 'city-drawbacks': 3, allies: 2, 'invader-traits': 6, 'invader-drawbacks': 2 }
  };
  const perks = {
    'tarlan-empire': 'sky-ships',
    'retorian-holy-kingdom': 'the-preservers-initiative',
    'solanian-federation': 'ghost-hands',
    'enevian-thalassocracy': 'undersea-ships',
    'dietzs-revolutionary-republic': 'the-survival-imperative',
    'free-territory-of-krevia': 'psychic-beacons'
  };
  const archetypes = { arcane: 'magical', biological: 'social', synthetic: 'technological' };
  const scaledGroups = Object.keys(limits[1]);

  function empty() {
    return { mode: 'standard', degradation: null, city: null, archetype: null,
      countries: [], world: {}, projects: [], grand: null, tuning: [] };
  }

  function instability(state) {
    const rate = rates[state.degradation];
    if (!rate) return null;
    return rate.level
      - Number(state.tuning.includes('stable-field-generators'))
      + Number(state.tuning.includes('disruptors'));
  }

  function required(state, group) {
    return Math.max(0, (limits[instability(state)]?.[group] ?? 0)
      - Number(group === 'invader-traits' && Boolean(state.archetype)));
  }

  function normalizeWorld(state) {
    if (!instability(state)) return;
    for (const group of scaledGroups) {
      const count = required(state, group);
      const selected = state.world[group] ?? [];
      let remaining = count;
      for (const entry of selected) {
        if (entry.extra) continue;
        entry.extra = remaining === 0;
        remaining = Math.max(0, remaining - 1);
      }
      const unselected = groups[group].length - selected.length;
      for (const entry of selected.filter(item => item.extra).slice(0, Math.max(0, remaining - unselected))) {
        entry.extra = false;
      }
    }
  }

  function projectAccess(choice, state) {
    const { category, tier, requirement, capstone } = choice;
    const level = instability(state);
    if (!level) return 'Choose a degradation rate first.';
    if (level === 5 && category === 'technological' && tier !== 'base') {
      return 'Advanced and grand technological projects require instability 4 or lower.';
    }
    if (tier === 'grand') {
      if ((level === 1 && category === 'magical') || (level === 2 && category === 'magical')) {
        return 'Planar Ascension requires instability 3 or higher.';
      }
      if (level === 4 && category === 'technological') return 'Planar Stabilization requires instability 3 or lower.';
      return '';
    }
    if (tier === 'advanced' && category !== 'special') {
      if (level === 1 && category === 'magical') return 'Advanced magical projects require instability 2 or higher.';
      const bases = state.projects.filter(id => byId[id].section === category + '-base').length;
      if (bases < 4) return `Complete four base ${category} projects (${bases}/4).`;
    }
    if (requirement) {
      const hasRequirement = state.projects.includes(requirement)
        || Object.values(state.world).some(entries => entries.some(entry => entry.id === requirement));
      if (!hasRequirement) return `Requires ${byId[requirement].title}.`;
    }
    if (capstone) {
      const advanced = state.projects.filter(id => id !== choice.id && byId[id].tier === 'advanced').length;
      if (advanced < 3) return `Complete three other advanced projects (${advanced}/3).`;
    }
    return '';
  }

  function reconcile(state) {
    const dropped = [];
    let invalid;
    do {
      invalid = state.projects.filter(id => projectAccess(byId[id], state));
      if (state.grand && projectAccess(byId[state.grand], state)) {
        dropped.push(state.grand);
        state.grand = null;
      }
      if (invalid.length) {
        dropped.push(...invalid);
        state.projects = state.projects.filter(id => !invalid.includes(id));
        state.tuning = state.tuning.filter(id => state.projects.includes(id));
      }
    } while (invalid.length);
    normalizeWorld(state);
    return dropped;
  }

  function grandCost(category, state) {
    const level = instability(state);
    const base = state.mode === 'lastStand' ? 16 : 14;
    const levelDiscount = (level === 1 && category === 'technological') || (level === 5 && category === 'magical')
      ? 4 : Number(level === 3 && category === 'social') * 2;
    const projectDiscount = state.projects.reduce((sum, id) => sum + (byId[id].discount ?? 0), 0);
    return Math.max(0, base - levelDiscount - projectDiscount);
  }

  function totals(state) {
    const level = instability(state);
    const world = {};
    for (const group of scaledGroups) {
      const entries = state.world[group] ?? [];
      world[group] = { extra: entries.filter(entry => entry.extra).length,
        standard: entries.filter(entry => !entry.extra).length, required: required(state, group) };
    }
    const chosen = state.projects.map(id => byId[id]);
    const countryExtras = Math.max(0, state.countries.length - 1);
    const extraCost = count => count * (count + 3) / 2;
    const countriesCost = extraCost(countryExtras);
    const alliesCost = extraCost(world.allies.extra);
    const spent = chosen.filter(choice => !state.countries.some(country => perks[country] === choice.id)).length
      + (state.grand ? grandCost(byId[state.grand].category, state) : 0);
    const slots = (rates[state.degradation]?.slots ?? 0) + 2 * Number(Boolean(state.city))
      + 2 * state.countries.length + 2 * (state.world.allies?.length ?? 0)
      + 2 * world['city-drawbacks'].extra + world['invader-traits'].extra + Number(Boolean(state.archetype))
      + chosen.reduce((sum, choice) => sum + (choice.slots ?? 0), 0)
      - countriesCost - alliesCost - world['invader-drawbacks'].extra;

    const counts = Object.fromEntries(categories.map(category => [category, 0]));
    let readiness = chosen.filter(choice => choice.readiness).length;
    for (const choice of chosen) counts[choice.category]++;
    if (state.grand) {
      const category = byId[state.grand].category;
      const weight = Math.ceil(grandCost(category, state) / 2);
      counts[category] += weight;
      readiness += weight;
    }
    const main = categories.slice(0, 3);
    const balanced = main.every(category => counts[category] === counts[main[0]]);
    const match = counts[archetypes[state.archetype]] === Math.max(...main.map(category => counts[category]));
    const mitigated = new Set(chosen.map(choice => choice.mitigates).filter(Boolean));
    const unmitigated = (state.world['city-drawbacks'] ?? []).filter(entry => !mitigated.has(entry.id)).length;
    const traits = (state.world['invader-traits']?.length ?? 0) + Number(Boolean(state.archetype));
    const threatParts = [
      ['Base threat', 15],
      ['Instability', level ?? 0],
      ['Unresolved city drawbacks', unmitigated],
      ['Invader traits', traits],
      ['Invader drawbacks', -(state.world['invader-drawbacks']?.length ?? 0)],
      ['Project effects', chosen.reduce((sum, choice) => sum + (choice.threat ?? 0), 0)],
      ['Project distribution', balanced ? -2 : 2 * Number(match)]
    ];
    const threat = threatParts.reduce((sum, [, value]) => sum + value, 0);
    return { level, slots, spent, remaining: slots - spent, threat, readiness, world, counts, threatParts };
  }

  function problems(state, total) {
    const issues = [];
    if (!state.degradation) issues.push(['city-setup', 'Choose a degradation rate.']);
    if (!state.countries.length) issues.push(['city-setup', 'Choose an original country.']);
    if (!state.city) issues.push(['city-setup', 'Choose a city location.']);
    if (!state.archetype) issues.push(['invasion', 'Choose an invader archetype.']);
    const labels = { 'city-drawbacks': 'city drawbacks', allies: 'extraplanar allies',
      'invader-traits': 'additional invader traits', 'invader-drawbacks': 'invader drawbacks' };
    if (total.level) {
      for (const [group, info] of Object.entries(total.world)) {
        const stage = group.startsWith('invader') ? 'invasion' : 'city-setup';
        if (info.standard < info.required) issues.push([stage, `Choose ${info.required - info.standard} more ${labels[group]}.`]);
        if (state.mode === 'lastStand' && info.extra) issues.push([stage, `Remove ${info.extra} extra ${labels[group]} for Last Stand.`]);
      }
    }
    if (state.mode === 'lastStand' && state.countries.length > 1) issues.push(['city-setup', 'Keep one original country for Last Stand.']);
    if (total.remaining < 0) issues.push(['projects', `Free up ${-total.remaining} project slots.`]);
    return issues;
  }

  globalThis.CityRules = { byId, groups, categories, modes, perks, rates, limits, scaledGroups,
    empty, instability, required, reconcile, projectAccess, grandCost, totals, problems };
})();
