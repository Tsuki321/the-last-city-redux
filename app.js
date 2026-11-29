(() => {
  const data = CITY_DATA;
  const rules = CityRules;
  const { byId, groups, categories, modes, perks } = rules;
  const storageKey = 'the-last-city-redux.build.v1';
  const screen = document.querySelector('#screen');
  const build = document.querySelector('#build');
  const status = document.querySelector('#status');
  const dialog = document.querySelector('#reference');
  const words = {
    'city-setup': 'City Setup', degradation: 'The Planar Instability', countries: 'The Survivors',
    cities: 'The City', 'city-drawbacks': 'City Drawbacks', allies: 'The Extraplanar Survivors',
    invasion: 'The Invasion', archetypes: 'Invader Archetypes', 'invader-traits': 'Invader Traits',
    'invader-drawbacks': 'Invader Drawbacks', projects: 'Projects', siege: 'The Siege',
    technological: 'Technological', magical: 'Magical', social: 'Social', special: 'Special',
    base: 'Base Projects', advanced: 'Advanced Projects', grand: 'Grand Project'
  };
  const hints = {
    'city-setup': 'Set the conditions for one of humanity’s last cities.',
    invasion: 'Choose the enemy your city will face.',
    projects: 'Spend project slots to prepare the city for the siege.',
    siege: 'Review your choices and see how the city fares.',
    degradation: 'Choose one rate of degradation. It sets your starting slots and instability.',
    countries: 'Choose one original country. Extra survivor groups cost 2 slots, then 3, then 4, and so on.',
    cities: 'Choose one city location.',
    'city-drawbacks': 'Each extra drawback grants 2 slots. Each unresolved drawback adds 1 threat.',
    allies: 'Extra allies cost 2 slots, then 3, then 4, and so on.',
    archetypes: 'Choose one archetype. It brings its natural trait and grants 1 project slot.',
    'invader-traits': 'Each trait adds 1 threat. Each extra trait grants 1 project slot.',
    'invader-drawbacks': 'Each drawback reduces threat by 1. Each extra drawback costs 1 project slot.',
    technological: 'Build machines and infrastructure to keep the city running and defend it.',
    magical: 'Study planar anomalies and put the city’s new magic to work.',
    social: 'Prepare the city’s people, institutions, and alliances for the siege.',
    special: 'Counter the city’s drawbacks and develop projects with extraplanar allies.'
  };
  const setupGroups = ['degradation', 'countries', 'cities', 'city-drawbacks', 'allies'];
  const invasionGroups = ['archetypes', 'invader-traits', 'invader-drawbacks'];
  const wideGroups = ['city-drawbacks', 'invader-traits', 'invader-drawbacks'];
  const worldSections = [...setupGroups, ...invasionGroups];
  const bannerArt = { degradation: 'instability', countries: 'survivors', cities: 'city',
    allies: 'allies', archetypes: 'invasion', technological: 'technological',
    magical: 'magical', social: 'social', special: 'special', siege: 'siege' };
  const artSizes = globalThis.CITY_ART_SIZES ?? {};
  const singleColumnArt = '(max-width: 410px) calc(100vw - 2rem)';
  const cardArtSizes = `${singleColumnArt}, (max-width: 800px) 50vw, (max-width: 1060px) 37vw, 345px`;
  const wideArtSizes = `${singleColumnArt}, (max-width: 800px) 50vw, (max-width: 1376px) 40vw, 520px`;
  const stages = ['city-setup', 'invasion', 'projects', 'siege'];
  const single = { degradation: 'degradation', cities: 'city', archetypes: 'archetype' };
  const openLore = new Set();
  let state = load();
  let [stage, subsection] = route();
  let category = categories.includes(subsection) && stage === 'projects' ? subsection : 'technological';
  let availableOnly = false;
  let notice = '';

  function load() {
    const initial = rules.empty();
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (!saved || !modes[saved.mode]) return initial;
      const next = { ...initial, mode: saved.mode };
      for (const [group, field] of Object.entries(single)) {
        if (byId[saved[field]]?.section === group) next[field] = saved[field];
      }
      const validList = (values, valid) => [...new Set(Array.isArray(values) ? values.filter(valid) : [])];
      next.countries = validList(saved.countries, id => byId[id]?.section === 'countries');
      next.projects = validList(saved.projects, id => byId[id]?.category && byId[id].tier !== 'grand');
      next.tuning = validList(saved.tuning, id => next.projects.includes(id) && byId[id]?.tune);
      if (byId[saved.grand]?.tier === 'grand') next.grand = saved.grand;
      for (const group of rules.scaledGroups) {
        const entries = saved.world?.[group];
        if (!Array.isArray(entries)) continue;
        const ids = validList(entries.map(entry => entry?.id), id => byId[id]?.section === group);
        next.world[group] = ids.map(id => ({ id, extra: entries.some(entry => entry?.id === id && entry.extra === true) }));
      }
      rules.reconcile(next);
      return next;
    } catch {
      return initial;
    }
  }

  function commit(message, focus) {
    const dropped = rules.reconcile(state);
    notice = dropped.length ? `Removed projects with unmet requirements: ${dropped.map(id => byId[id].title).join(', ')}.` : '';
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      notice += `${notice ? ' ' : ''}Browser storage is unavailable. Export your build to keep a copy.`;
    }
    render(focus);
    if (focus && !document.querySelector(`[data-focus="${focus}"]:focus`)) {
      document.querySelector(`[data-card="${focus}"] summary`)?.focus({ preventScroll: true });
    }
    status.textContent = [message, notice].filter(Boolean).join(' ');
  }

  function html(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
  }

  function paras(values) {
    return (values ?? []).map(value => `<p>${html(value)}</p>`).join('');
  }

  function artImage(file, sizes) {
    const src = `assets/art/${file}`;
    const dimensions = artSizes[file];
    const responsive = dimensions ? ` width="${dimensions[0]}" height="${dimensions[1]}"
      srcset="${src} ${dimensions[0]}w, assets/art/2x/${file} ${2 * dimensions[0]}w, assets/art/4x/${file} ${4 * dimensions[0]}w"
      sizes="auto, ${sizes}"` : '';
    return `<img src="${src}" alt="" loading="lazy" decoding="async"${responsive}>`;
  }

  function groupIntro(key, hint = hints[key], title = words[key]) {
    const image = bannerArt[key];
    const story = data.lore[key];
    return `<div class="group-head${image ? ' illustrated' : ''}">
      <div class="group-copy"><h3>${title}</h3>${hint ? `<p class="hint">${hint}</p>` : ''}
      ${story?.length ? `<details class="group-lore" data-lore="${key}" ${openLore.has(key) ? 'open' : ''}>
        <summary>Read the background</summary>${paras(story)}</details>` : ''}</div>
      ${image ? `<div class="group-art">${artImage(`${image}.webp`, '(max-width: 520px) 90vw, 320px')}</div>` : ''}</div>`;
  }

  function selected(choice) {
    const { id, section, tier } = choice;
    if (single[section]) return state[single[section]] === id;
    if (section === 'countries') return state.countries.includes(id);
    if (tier === 'grand') return state.grand === id;
    if (tier) return state.projects.includes(id);
    return (state.world[section] ?? []).some(entry => entry.id === id);
  }

  function extra(choice, total) {
    if (choice.section === 'countries') return state.countries.indexOf(choice.id) > 0 || (!selected(choice) && state.countries.length > 0);
    const group = total.world[choice.section];
    if (!group) return false;
    const entry = (state.world[choice.section] ?? []).find(item => item.id === choice.id);
    return entry ? entry.extra : group.standard >= group.required;
  }

  function lock(choice, total) {
    if (selected(choice)) return '';
    if (choice.tier) return rules.projectAccess(choice, state);
    if (total.world[choice.section]) {
      if (!total.level) return 'Choose a degradation rate first.';
      if (choice.section.startsWith('invader') && !state.archetype) return 'Choose an invader archetype first.';
    }
    if (state.mode === 'lastStand' && extra(choice, total)) return 'Last Stand allows only the required choices.';
    return '';
  }

  function availablePerk(id) {
    return state.countries.find(country => perks[country] === id);
  }

  function selectionCost(choice, total, picked) {
    if (choice.tier === 'grand') return `${rules.grandCost(choice.category, state)} slots`;
    if (choice.tier) return availablePerk(choice.id) ? 'Free survivor perk' : '1 slot';
    if (!extra(choice, total)) return '';
    const index = (state.world[choice.section] ?? []).filter(entry => entry.extra).findIndex(entry => entry.id === choice.id);
    if (choice.section === 'countries') return `Extra · ${picked ? state.countries.indexOf(choice.id) + 1 : state.countries.length + 1} slots`;
    if (choice.section === 'allies') return `Extra · ${picked ? index + 2 : total.world.allies.extra + 2} slots`;
    if (choice.section === 'city-drawbacks') return 'Extra · +2 slots';
    if (choice.section === 'invader-traits') return 'Extra · +1 slot';
    return 'Extra · 1 slot';
  }

  function card(choice, total) {
    const { id, title, art, tier, description, requirement, effect, natural, tune } = choice;
    const picked = selected(choice);
    const locked = lock(choice, total);
    const cost = selectionCost(choice, total, picked);
    const requirementText = requirement ? `Requires ${byId[requirement].title}` : '';
    const findPerk = choice.section === 'countries' ? perks[id] : null;
    const action = picked ? 'Remove' : locked ? 'Unavailable' : 'Select';
    const detailId = `description-${id}`;
    const sizes = tier === 'grand' ? '(max-width: 680px) calc(100vw - 2rem), 640px'
      : wideGroups.includes(choice.section) ? wideArtSizes : cardArtSizes;
    return `<article class="card ${picked ? 'picked' : ''} ${tier === 'grand' ? 'grand' : ''}" data-card="${id}">
      <div class="card-art">${artImage(art, sizes)}</div>
      <div class="card-body">
        <div class="card-title"><h4>${html(title)}</h4>${picked ? '<span class="picked-tag" aria-hidden="true">Selected</span>' : ''}</div>
        <div class="card-meta">
          ${[cost, effect, requirementText, findPerk ? `Free project available: ${byId[findPerk].title}` : '']
            .filter(Boolean).map(value => `<span>${html(value)}</span>`).join('')}
        </div>
        <details class="card-lore" data-lore="${id}" id="${detailId}" ${openLore.has(id) ? 'open' : ''}>
          <summary aria-label="Description of ${html(title)}">Full description</summary>
          ${paras(description)}
          ${natural ? `<p><strong>Natural trait · ${html(natural.title)}</strong></p>${paras(natural.description)}` : ''}
        </details>
        <button type="button" class="button choice-button" data-choice="${id}" data-focus="${id}"
          aria-label="${action} ${html(title)}" aria-pressed="${picked}" ${locked ? `disabled aria-describedby="lock-${id}"` : ''}>${action}</button>
        ${locked ? `<p class="lock-reason" id="lock-${id}">${html(locked)}</p>` : ''}
        ${picked && findPerk ? `<label class="tuning"><input type="checkbox" data-perk="${findPerk}"
          data-focus="perk-${findPerk}" ${selected(byId[findPerk]) ? 'checked' : ''}
          ${rules.projectAccess(byId[findPerk], state) ? 'disabled' : ''}> Start with ${html(byId[findPerk].title)} completed</label>` : ''}
        ${picked && tune ? `<label class="tuning"><input type="checkbox" data-tune="${id}" data-focus="tune-${id}"
          ${state.tuning.includes(id) ? 'checked' : ''}> ${tune < 0 ? 'Lower' : 'Raise'} instability by 1</label>` : ''}
      </div></article>`;
  }

  function groupHint(key, total) {
    const info = total.world[key];
    if (!info || !total.level) return hints[key];
    const natural = key === 'invader-traits' && state.archetype ? ' Your natural trait counts separately toward the required total.' : '';
    const count = `${info.standard} of ${info.required} required selected${info.extra ? ` · ${info.extra} extra` : ''}.`;
    return `${count}${natural} ${hints[key]}`;
  }

  function header(links = '') {
    return `<header class="stage-head" id="stage-heading" tabindex="-1">
      <h2>${words[stage]}</h2><p>${hints[stage]}</p>${links}</header>`;
  }

  function worldPage(keys, total, next) {
    return header(`<nav class="jump" aria-label="Jump to choices">${keys.map(key =>
      `<a href="#${stage}/${key}">${words[key]}</a>`).join('')}</nav>`)
      + keys.map(key => `<section class="choice-group" id="${key}" tabindex="-1">
        ${groupIntro(key, groupHint(key, total))}
        <div class="card-grid ${wideGroups.includes(key) ? 'wide' : ''}">
          ${groups[key].map(choice => card(choice, total)).join('')}</div></section>`).join('')
      + `<div class="stage-footer"><a class="button primary" href="#${next}">${words[next]} <span aria-hidden="true">→</span></a></div>`;
  }

  function projectPage(total) {
    const tabs = `<div class="category-tabs" role="group" aria-label="Project category">${categories.map(key =>
      `<button type="button" data-category="${key}" data-focus="category-${key}" aria-pressed="${key === category}">${words[key]}</button>`).join('')}</div>`;
    return header() + tabs + groupIntro(category, hints[category], `${words[category]} Projects`)
      + `<label class="filter"><input type="checkbox" data-available data-focus="available" ${availableOnly ? 'checked' : ''}> Show available and selected projects</label>`
      + ['base', 'advanced', 'grand'].map(tier => {
        const section = groups[`${category}-${tier}`];
        if (!section) return '';
        const visible = section.filter(choice => !availableOnly || selected(choice) || !lock(choice, total));
        return `<section class="choice-group"><h3 class="section-label">${words[tier]}</h3>
          ${tier === 'advanced' && category !== 'special' ? '<p class="section-note">Requires four completed base projects in this category.</p>' : ''}
          ${tier === 'grand' ? '<p class="section-note">One grand project per build. Costs reflect your instability and completed projects.</p>' : ''}
          ${visible.length ? `<div class="${tier === 'grand' ? '' : 'card-grid'}">${visible.map(choice => card(choice, total)).join('')}</div>`
            : '<p class="section-note">No projects in this tier are available yet.</p>'}</section>`;
      }).join('')
      + '<div class="stage-footer"><a class="button primary" href="#siege">Review the siege <span aria-hidden="true">→</span></a></div>';
  }

  function report(total) {
    return {
      threat: data.threat[Math.max(0, Math.min(4, Math.ceil((total.threat - 15) / 5)))],
      readiness: data.readiness[Math.min(7, Math.ceil(total.readiness / 5))]
    };
  }

  function sections() {
    const world = worldSections.map(key => [words[key], groups[key].filter(selected)]);
    const projects = categories.flatMap(key => ['base', 'advanced', 'grand'].map(tier =>
      [`${words[key]} · ${words[tier]}`, (groups[`${key}-${tier}`] ?? []).filter(selected)]));
    return [...world, ...projects].filter(([, entries]) => entries.length);
  }

  function siegePage(total) {
    const problems = rules.problems(state, total);
    const outcome = report(total);
    return header() + groupIntro('siege', null, 'The battle for the city')
      + (problems.length ? `<div class="notice"><strong>Build in progress</strong><ul>${problems.map(([page, problem]) =>
        `<li><a href="#${page}">${html(problem)}</a></li>`).join('')}</ul></div>` : '<p class="ready">All required choices are complete and your build is within budget.</p>')
      + (state.mode === 'freeform' ? '<p>Freeform mode skips threat, readiness, and siege outcomes.</p>'
        : `<div class="report-grid">
          <article class="report"><h3>Threat · ${total.threat}</h3>${paras([outcome.threat.text])}
            <details><summary>Threat calculation</summary><ul>${total.threatParts.map(([label, value]) =>
              `<li>${label} · ${value > 0 ? '+' : ''}${value}</li>`).join('')}</ul></details></article>
          <article class="report"><h3>Readiness · ${total.readiness}</h3>${paras([outcome.readiness.text])}</article>
        </div>`)
      + `<section class="selection-summary"><h3>Selected choices</h3>
        ${sections().map(([title, entries]) => `<h4>${html(title)}</h4><ul>${entries.map(choice =>
          `<li>${html(choice.title)}${choice.natural ? ` · ${html(choice.natural.title)}` : ''}</li>`).join('')}</ul>`).join('')
          || '<p>Your selections will appear here as you make them.</p>'}</section>
        <div class="stage-footer"><button class="button primary" type="button" data-export>Download Markdown</button></div>`;
  }

  function sidebar(total) {
    return `<h2 id="build-heading">Your Build</h2><p class="build-sub">${state.city ? html(byId[state.city].title) : 'Choices are saved in this browser.'}</p>
      <dl class="stats">
        <div><dt>Project slots left</dt><dd><strong class="${total.remaining < 0 ? 'negative' : ''}">${total.remaining}</strong>
          <small>${total.spent} spent · ${total.slots} total</small></dd></div>
        <div><dt><button type="button" class="link-button" data-dialog="scale" data-focus="scale">Instability</button></dt><dd><strong>${total.level ?? '—'}</strong></dd></div>
        ${state.mode === 'freeform' ? '' : `<div><dt>Threat</dt><dd><strong>${total.level ? total.threat : '—'}</strong></dd></div>
          <div><dt>Readiness</dt><dd><strong>${total.readiness}</strong></dd></div>`}
      </dl>
      <div class="mode-select"><label for="mode">Game mode</label>
        <select id="mode" data-focus="mode">${Object.entries(modes).map(([key, label]) =>
          `<option value="${key}" ${state.mode === key ? 'selected' : ''}>${label}</option>`).join('')}</select></div>
      <div class="build-actions"><a class="button" href="#siege">Review build</a>
        <button type="button" class="link-button" data-dialog="reset" data-focus="reset">Reset build</button></div>`;
  }

  function render(focus) {
    const total = rules.totals(state);
    for (const link of document.querySelectorAll('.stages a')) {
      if (link.hash === '#' + stage) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    let content;
    if (stage === 'city-setup') content = worldPage(setupGroups, total, 'invasion');
    if (stage === 'invasion') content = worldPage(invasionGroups, total, 'projects');
    if (stage === 'projects') content = projectPage(total);
    if (stage === 'siege') content = siegePage(total);
    screen.innerHTML = (notice ? `<p class="notice">${html(notice)}</p>` : '') + content;
    build.innerHTML = sidebar(total);
    if (focus) document.querySelector(`[data-focus="${focus}"]`)?.focus({ preventScroll: true });
  }

  function route() {
    const [key, anchor] = location.hash.slice(1).split('/');
    return stages.includes(key) ? [key, anchor] : ['city-setup', null];
  }

  function choose(id) {
    const choice = byId[id];
    const total = rules.totals(state);
    if (!choice || lock(choice, total)) return;
    const picked = selected(choice);
    const toggle = values => picked ? values.filter(item => item !== id) : [...values, id];
    if (choice.tier === 'grand') state.grand = picked ? null : id;
    else if (choice.tier) {
      state.projects = toggle(state.projects);
      if (picked) state.tuning = state.tuning.filter(item => item !== id);
    } else if (single[choice.section]) state[single[choice.section]] = picked ? null : id;
    else if (choice.section === 'countries') state.countries = toggle(state.countries);
    else {
      const entries = state.world[choice.section] ?? [];
      state.world[choice.section] = picked ? entries.filter(entry => entry.id !== id)
        : [...entries, { id, extra: extra(choice, total) }];
    }
    commit(`${choice.title} ${picked ? 'removed' : 'selected'}.`, id);
  }

  function showDialog(key) {
    const body = document.querySelector('#dialog-content');
    const title = document.querySelector('#dialog-title');
    if (key === 'prologue') {
      title.textContent = 'Prologue';
      body.innerHTML = paras(data.lore.prologue) + '<h3>Game modes</h3>'
        + paras(['Standard applies all rules. Freeform skips threat, readiness, and siege outcomes. Last Stand limits picks to the required choices and sets the base grand project cost to 16 slots.'])
        + '<h3>How the rules are applied</h3>'
        + paras([
          'An archetype automatically supplies its natural trait. That trait counts toward the required trait total and grants one project slot.',
          'When two project categories tie for the largest share, either can match the invader archetype. Three equal main categories reduce threat by two.',
          'You can plan over budget. The siege review marks the build as incomplete until its project costs fit the available slots.'
        ]);
    }
    if (key === 'credits') {
      title.textContent = 'Art and source credits';
      body.innerHTML = '<p>Based on The Last City Redux v1.0 by hexalby. The illustrations are cropped from the four original pages.</p>'
        + paras(data.credits);
    }
    if (key === 'scale') {
      title.textContent = 'The Borelli-Basov Instability Scale';
      const columns = ['city-drawbacks', 'allies', 'invader-traits', 'invader-drawbacks'];
      body.innerHTML = artImage('scale.webp', '(max-width: 460px) calc(100vw - 4.5rem), 384px')
        + paras(data.lore.scale) + `<div class="table-wrap"><table>
        <thead><tr><th>Level</th><th>Project effects</th><th>City drawbacks</th><th>Allies</th><th>Invader traits</th><th>Invader drawbacks</th></tr></thead>
        <tbody>${data.scale.map(row => `<tr><th scope="row">${html(row.label)}</th><td>${html(row.modifier)}</td>
          ${columns.map(column => `<td>${rules.limits[row.level]?.[column] ?? '—'}</td>`).join('')}</tr>`).join('')}</tbody>
        </table></div>` + data.scale.map(row =>
          `<h3>Level ${html(row.label)}</h3>${paras([row.text])}`).join('');
    }
    if (key === 'reset') {
      title.textContent = 'Reset build?';
      body.innerHTML = '<p>This clears the choices saved in this browser.</p><button class="button primary" type="button" data-reset>Clear saved choices</button>';
    }
    if (!dialog.open) dialog.showModal();
    body.scrollIntoView({ block: 'nearest' });
    dialog.scrollTop = 0;
  }

  function markdown(value) {
    return String(value).replace(/[\\`*_<>\[\]]/g, '\\$&');
  }

  function markdownParagraphs(paragraphs) {
    return paragraphs.flatMap(paragraph => [markdown(paragraph), '']);
  }

  function exportBuild() {
    const total = rules.totals(state);
    const problems = rules.problems(state, total);
    const outcome = report(total);
    const lines = ['# The Last City Redux', '', 'Build for the CYOA by hexalby.', '',
      '## Build summary', '', `- **Mode:** ${modes[state.mode]}`,
      `- **Instability:** ${total.level ?? 'Unselected'}`,
      `- **Project slots:** ${total.spent} spent / ${total.slots} total (${total.remaining} remaining)`];
    if (state.mode !== 'freeform') lines.push(`- **Threat:** ${total.threat}`, `- **Readiness:** ${total.readiness}`);
    if (problems.length) lines.push('', '### Remaining requirements', '', ...problems.map(([, problem]) => '- ' + markdown(problem)));

    const worldLore = {
      prologue: 'Prologue', degradation: words.degradation, countries: words.countries,
      cities: words.cities, allies: words.allies, archetypes: words.invasion,
      scale: 'The Borelli-Basov Instability Scale'
    };
    lines.push('', '## Setting', '');
    for (const [key, title] of Object.entries(worldLore)) {
      lines.push(`### ${title}`, '', ...markdownParagraphs(data.lore[key]));
    }
    const level = data.scale.find(entry => entry.level === total.level);
    if (level) lines.push(`#### Current instability level ${markdown(level.label)}`, '', markdown(level.text), '');
    lines.push('### Project background', '');
    for (const key of categories) {
      lines.push(`#### ${words[key]} Projects`, '', ...markdownParagraphs(data.lore[key]));
    }

    lines.push('## Selected choices', '');
    const chosen = sections();
    if (!chosen.length) lines.push('No choices selected.', '');
    for (const [label, entries] of chosen) {
      lines.push(`### ${label}`, '');
      for (const choice of entries) {
        const { title, description, effect, requirement, natural, id } = choice;
        lines.push(`#### ${markdown(title)}`, '', ...markdownParagraphs(description));
        const cost = selectionCost(choice, total, true);
        if (cost) lines.push(`- **Selection:** ${markdown(cost)}`);
        if (effect) lines.push(`- **Effect:** ${markdown(effect)}`);
        if (requirement) lines.push(`- **Requires:** ${markdown(byId[requirement].title)}`);
        if (choice.capstone) lines.push('- **Requires:** Three other advanced projects.');
        if (perks[id]) lines.push(`- **Available survivor perk:** ${markdown(byId[perks[id]].title)}`);
        if (state.tuning.includes(id)) lines.push(`- **Instability adjustment applied:** ${choice.tune > 0 ? '+1' : '−1'}`);
        if (cost || effect || requirement || choice.capstone || perks[id] || state.tuning.includes(id)) lines.push('');
        if (natural) lines.push(`##### Natural Trait — ${markdown(natural.title)}`, '',
          ...markdownParagraphs(natural.description), '- **Effect:** +1 project slot, +1 threat', '');
      }
    }
    lines.push('## The Siege', '', ...markdownParagraphs(data.lore.siege));
    if (state.mode !== 'freeform') {
      lines.push(`### Threat · ${total.threat}`, '', markdown(outcome.threat.text), '',
        `### Readiness · ${total.readiness}`, '', markdown(outcome.readiness.text), '');
    }
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.download = state.city ? `the-last-city-${state.city}.md` : 'the-last-city-build.md';
    anchor.href = url;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = 'Markdown build downloaded.';
  }

  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (link && link.hash === location.hash && stages.includes(link.hash.slice(1).split('/')[0])) {
      event.preventDefault();
      navigate();
    }
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.choice) choose(button.dataset.choice);
    if (button.dataset.category) {
      category = button.dataset.category;
      history.replaceState(null, '', '#projects/' + category);
      render(button.dataset.focus);
    }
    if (button.hasAttribute('data-export')) exportBuild();
    if (button.dataset.dialog) showDialog(button.dataset.dialog);
    if (button.hasAttribute('data-reset')) {
      state = rules.empty();
      dialog.close();
      commit('Build reset.', 'reset');
    }
  });

  document.addEventListener('change', event => {
    const input = event.target;
    if (input.id === 'mode') {
      state.mode = input.value;
      commit(`Mode changed to ${modes[state.mode]}.`, 'mode');
    }
    if (input.dataset.perk) {
      choose(input.dataset.perk);
      document.querySelector(`[data-focus="${input.dataset.focus}"]`)?.focus({ preventScroll: true });
    }
    if (input.dataset.tune) {
      const id = input.dataset.tune;
      state.tuning = input.checked ? [...state.tuning, id] : state.tuning.filter(item => item !== id);
      commit(`Instability is now ${rules.instability(state)}.`, input.dataset.focus);
    }
    if (input.hasAttribute('data-available')) {
      availableOnly = input.checked;
      render('available');
    }
  });

  screen.addEventListener('toggle', event => {
    if (!screen.contains(event.target)) return;
    const key = event.target.dataset.lore;
    if (key) {
      if (event.target.open) openLore.add(key);
      else openLore.delete(key);
    }
  }, true);

  function navigate() {
    [stage, subsection] = route();
    if (stage === 'projects' && categories.includes(subsection)) category = subsection;
    render();
    const destination = document.getElementById(subsection) ?? document.querySelector('#stage-heading');
    destination?.scrollIntoView({ block: 'start' });
    destination?.focus({ preventScroll: true });
  }

  window.addEventListener('hashchange', () => {
    if (location.hash !== '#main') navigate();
  });
  render();
  if (stages.includes(location.hash.slice(1).split('/')[0])) requestAnimationFrame(navigate);
})();
