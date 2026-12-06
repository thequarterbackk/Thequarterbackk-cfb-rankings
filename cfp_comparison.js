let cfpRequest;

function initCfpComparison() {
  if (cfpRequest) return;
  const status = document.getElementById('cfpStatus');
  status.textContent = 'Loading CFP comparison…';
  cfpRequest = fetch('cfp_comparison.json', {cache: 'no-cache'})
    .then(response => {
      if (!response.ok) throw new Error('CFP comparison data could not load');
      return response.json();
    })
    .then(data => {
      setupCfpComparison(data);
      return fetch('selection_2026.json')
        .then(response => {
          if (!response.ok) throw new Error('Selection Day data could not load');
          return response.json();
        })
        .then(selection => {
          renderModelPlayoff(data, selection);
          const pollSelect = document.getElementById('cfpPoll');
          const updateVisibility = () => {
            document.getElementById('cfpModelField').hidden = pollSelect.value !== selection.released;
          };
          updateVisibility();
          pollSelect.addEventListener('change', updateVisibility);
        })
        .catch(error => console.error(error));
    })
    .catch(error => {
      status.textContent = 'CFP comparison is temporarily unavailable. Reopen this tab to retry.';
      cfpRequest = null;
      console.error(error);
    });
}

function setupCfpComparison({polls, teams, source}) {
  const element = id => document.getElementById(id);
  const pollSelect = element('cfpPoll');
  const conferenceSelect = element('cfpConference');
  const scopeSelect = element('cfpScope');
  const sortSelect = element('cfpSort');
  const dateLabel = date => new Date(date + 'T12:00:00Z').toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'
  });
  const conferences = [...new Set(Object.values(teams))].sort();
  const signed = value => value > 0 ? '+' + value : String(value);
  const gapClass = value => value > 0 ? 'move-up' : value < 0 ? 'move-down' : 'move-flat';

  pollSelect.replaceChildren(...polls.map(poll => new Option((poll.released === '2026-12-06' ? 'Final · ' : '') + dateLabel(poll.released), poll.released)));
  conferenceSelect.replaceChildren(new Option('All conferences', ''),
    ...conferences.map(conference => new Option(conference, conference)));
  element('cfpSource').href = source;

  function render() {
    const selected = polls.find(poll => poll.released === pollSelect.value);
    const official = new Map(selected.cfp.map((team, index) => [team, index + 1]));
    const model = new Map(selected.model.map(row => [row.team, row]));
    const modelTop25 = selected.model.filter(row => row.rank <= 25);
    const comparison = [...new Set([...selected.cfp, ...modelTop25.map(row => row.team)])]
      .map(team => {
        const cfpRank = official.get(team);
        const modelRank = model.get(team)?.rank;
        return {
          team, cfpRank, modelRank, conference: teams[team], record: model.get(team)?.record,
          gap: cfpRank && modelRank ? modelRank - cfpRank : null
        };
      });
    const shared25 = modelTop25.filter(row => official.has(row.team)).length;
    const shared10 = modelTop25.filter(row => row.rank <= 10 && official.get(row.team) <= 10).length;
    const gaps = comparison.filter(row => row.gap !== null);
    const largestShift = [...gaps].sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap))[0];
    const stats = [
      ['Top 25 overlap', shared25 + ' of 25'],
      ['Top 10 overlap', shared10 + ' of 10'],
      ['Largest measured gap', largestShift ? largestShift.team + ' (' + signed(largestShift.gap) + ')' : '—']
    ];
    const final = selected.released === '2026-12-06';
    element('cfpCutoff').textContent = 'Games through ' + dateLabel(selected.through);
    element('cfpSource').href = final ? 'https://collegefootballplayoff.com/news/2026/12/6/rankings' : source;
    element('cfpSource').textContent = final ? 'Official final CFP rankings' : 'Official CFP rankings archive';
    element('cfpSummary').innerHTML = stats.map(([label, value]) =>
      `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('');

    const scopeRules = {
      either: () => true,
      cfp: row => Boolean(row.cfpRank),
      model: row => row.modelRank <= 25,
      'cfp-only': row => row.cfpRank && !(row.modelRank <= 25),
      'model-only': row => row.modelRank <= 25 && !row.cfpRank
    };
    const order = {
      cfp: row => row.cfpRank ?? Infinity,
      model: row => row.modelRank ?? Infinity,
      gap: row => row.gap === null ? Infinity : -Math.abs(row.gap),
      higher: row => row.gap === null ? Infinity : -row.gap,
      lower: row => row.gap ?? Infinity
    }[sortSelect.value];
    const rows = comparison
      .filter(row => !conferenceSelect.value || row.conference === conferenceSelect.value)
      .filter(scopeRules[scopeSelect.value])
      .sort((a, b) => order(a) - order(b) || (a.modelRank ?? Infinity) - (b.modelRank ?? Infinity)
        || a.team.localeCompare(b.team));
    element('cfpTeams').innerHTML = rows.map(row => `<tr>
      <td><strong>${esc(row.team)}</strong></td><td>${esc(row.conference)}</td><td>${esc(row.record ?? '—')}</td>
      <td>${row.modelRank ? '#' + row.modelRank : 'NR'}</td><td>${row.cfpRank ? '#' + row.cfpRank : 'NR'}</td>
      <td class="cfp-gap ${gapClass(row.gap)}">${row.gap === null ? '—' : signed(row.gap)}</td>
    </tr>`).join('') || '<tr><td colspan="6">No teams match these filters.</td></tr>';

    const history = polls.filter(poll => poll.released <= selected.released);
    element('cfpHistoryHeading').textContent = 'Total across ' + history.length + (history.length === 1 ? ' release' : ' releases');
    element('cfpConferences').innerHTML = conferences.map(conference => {
      const modelCount = modelTop25.filter(row => teams[row.team] === conference).length;
      const cfpCount = selected.cfp.filter(team => teams[team] === conference).length;
      const total = history.reduce((sum, poll) => sum
        + poll.cfp.filter(team => teams[team] === conference).length
        - poll.model.filter(row => row.rank <= 25 && teams[row.team] === conference).length, 0);
      return {conference, modelCount, cfpCount, difference: cfpCount - modelCount, total};
    }).sort((a, b) => b.difference - a.difference || b.total - a.total || a.conference.localeCompare(b.conference))
      .map(row => `<tr>
        <td><strong>${esc(row.conference)}</strong></td><td>${row.modelCount}</td><td>${row.cfpCount}</td>
        <td class="cfp-gap ${gapClass(row.difference)}">${signed(row.difference)}</td>
        <td class="cfp-gap ${gapClass(row.total)}">${signed(row.total)}</td>
      </tr>`).join('');
  }

  render();
  for (const select of [pollSelect, conferenceSelect, scopeSelect, sortSelect]) {
    select.addEventListener('change', render);
  }
  element('cfpStatus').hidden = true;
  element('cfpContent').hidden = false;
}


function modelPlayoffField(rankedTeams, conferences, selection) {
  const groupOfSix = new Set([
    'American Athletic', 'Conference USA', 'Mid-American', 'Mountain West', 'Pac-12', 'Sun Belt',
  ]);
  const ordered = [...rankedTeams].sort((a, b) => a.rank - b.rank);
  const groupQualifier = ordered.find(row => groupOfSix.has(conferences[row.team]))?.team;
  // The committee's Group of Six pick can differ from the model's eligible team.
  const champions = new Set(selection.automaticBids.filter(team => team !== selection.groupBid));
  const selected = new Set(champions);
  if (groupQualifier) selected.add(groupQualifier);
  const notreDame = ordered.find(row => row.team === 'Notre Dame');
  if (notreDame?.rank <= 12) selected.add(notreDame.team);
  for (const row of ordered) {
    if (selected.size === 12) break;
    selected.add(row.team);
  }
  return ordered.filter(row => selected.has(row.team)).map(row => ({
    ...row,
    bid: champions.has(row.team) ? 'Conference champion'
      : row.team === groupQualifier ? 'Group of Six bid'
      : row.team === 'Notre Dame' && row.rank <= 12 ? 'Notre Dame top-12 guarantee'
      : 'At-large',
  }));
}

function renderModelPlayoff({polls, teams}, selection) {
  const snapshot = polls.find(poll => poll.released === selection.released);
  if (!snapshot) return;
  const model = modelPlayoffField(snapshot.model, teams, selection);
  const official = [...selection.cfp.slice(0, 11), selection.groupBid];
  const modelNames = model.map(row => row.team);
  const onlyModel = modelNames.filter(team => !official.includes(team));
  const onlyOfficial = official.filter(team => !modelNames.includes(team));
  const matchups = [[12, 5], [11, 6], [10, 7], [9, 8]];
  const slots = modelNames.filter((team, i) => team === official[i]).length;
  const sharedByes = modelNames.slice(0, 4).filter(team => official.slice(0, 4).includes(team)).length;
  const sharedMatchups = matchups.filter(([away, home]) =>
    modelNames[away - 1] === official[away - 1] && modelNames[home - 1] === official[home - 1]).length;
  const summary = [
    ['Teams in both fields', `${12 - onlyModel.length} of 12`],
    ['Seed slots changed', `${12 - slots} of 12`],
    ['Same bye teams', `${sharedByes} of 4`],
    ['First-round games changed', `${4 - sharedMatchups} of 4`],
  ];
  document.getElementById('cfpFieldSummary').innerHTML = summary.map(([label, value]) =>
    `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('');
  document.getElementById('cfpFieldChanges').textContent = onlyModel.length
    ? `Model field only · ${onlyModel.join(', ')}. Official field only · ${onlyOfficial.join(', ')}.`
    : 'Both fields have the same 12 teams.';
  document.getElementById('cfpFieldSeeds').innerHTML = model.map(({team, rank, bid}, i) => {
    const seed = i + 1;
    return `<tr><th scope="row">${seed}${seed <= 4 ? ' · Bye' : ''}</th>
      <td><strong>${esc(team)}</strong> <span class="cfp-note">· Rank #${rank} · ${esc(bid)}</span></td>
      <td>${esc(official[i])}</td></tr>`;
  }).join('');
  document.getElementById('cfpFieldMatchups').innerHTML = matchups.map(([away, home]) =>
    `<tr><th scope="row">#${away} at #${home}</th>
      <td>${esc(modelNames[away - 1])} at ${esc(modelNames[home - 1])}</td>
      <td>${esc(official[away - 1])} at ${esc(official[home - 1])}</td></tr>`).join('');
}
