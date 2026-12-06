function renderSeasonForecast() {
  const root = document.getElementById('forecastContent');
  const forecast = DATA.seasonForecast;
  if (!forecast) {
    root.textContent = 'The forecast will appear after the next results refresh.';
    return;
  }

  const select = document.getElementById('forecastTeam');
  const rankings = new Map(DATA.rankings.map(row => [row.Team, row]));
  select.replaceChildren(...[...rankings.keys()].sort().map(team => new Option(team)));
  if (rankings.has('Coastal Carolina')) select.value = 'Coastal Carolina';

  const allPlayoffGames = forecast.rounds.flatMap(round => round.games);
  const teamPlays = (game, team) => game.homeTeam === team || game.awayTeam === team;
  const gameCard = game => {
    const projected = game.projected;
    const venue = game.neutralSite ? 'Neutral site' : 'Home field · ' + game.homeTeam;
    const label = projected ? 'Projection' : 'Final';
    const winner = projected ? 'Projected winner' : 'Winner';
    const confidence = projected ? ' · ' + game.winnerConfidence + '% model confidence' : '';
    return `<article class="card"><div class="pickrank">${label} · ${esc(venue)}</div>
      <h3>${esc(game.awayTeam)} <strong>${game.awayPoints}</strong></h3>
      <h3>${esc(game.homeTeam)} <strong>${game.homePoints}</strong></h3>
      <p>${winner}: <strong>${esc(game.winner)}</strong>${confidence}</p></article>`;
  };
  const cards = games => '<div class="cards">' + games.map(gameCard).join('') + '</div>';
  const field = forecast.weeklyFields.at(-1).field;

  function renderTeam() {
    const team = select.value;
    const record = rankings.get(team).Record;
    const remaining = forecast.games.filter(game => teamPlays(game, team));
    const seeded = field.find(row => row.Team === team);
    document.getElementById('forecastTeamSummary').textContent =
      `${team} · ${record} through latest final${seeded ? ' · CFP seed ' + seeded.seed : ''}`;
    document.getElementById('forecastGames').innerHTML = remaining.map(game => {
      const home = game.homeTeam === team;
      const date = new Date(game.startDate).toLocaleDateString('en-US', {
        timeZone: 'America/New_York', month: 'short', day: 'numeric',
      });
      const score = home ? [game.homePoints, game.awayPoints] : [game.awayPoints, game.homePoints];
      const venue = game.neutralSite ? 'Neutral vs.' : home ? 'Home vs.' : 'Away at';
      return `<tr><td>${game.seasonType === 'postseason' ? 'Postseason' : esc(game.week)}</td>
        <td>${esc(date)}</td><td>${venue} ${esc(home ? game.awayTeam : game.homeTeam)}</td>
        <td><strong>${game.winner === team ? 'W' : 'L'} ${score.join('–')}</strong></td>
        <td>${game.winnerConfidence}% ${esc(game.winner)}</td></tr>`;
    }).join('') || '<tr><td colspan="5">No remaining confirmed FBS matchups in the schedule feed.</td></tr>';

    const path = allPlayoffGames.filter(game => teamPlays(game, team));
    document.getElementById('forecastTeamPath').innerHTML = path.length
      ? '<h3>CFP path</h3>' + cards(path) : '';
  }

  const title = forecast.championFinal ? 'National champion' : 'Projected national champion';
  const fieldTitle = forecast.official ? 'Official CFP field' : 'Projected CFP field';
  const fieldRows = field.map(row => `<tr><td>${row.seed}${row.seed <= 4 ? ' · bye' : ''}</td>
    <td><strong>${esc(row.Team)}</strong></td><td>#${row.Rank}</td>
    <td>${esc(row.Record)}</td><td>${esc(row.bid)}</td></tr>`).join('');
  root.innerHTML = `<div class="forecast-champion"><div class="eyebrow">${title}</div>
    <h2>${esc(forecast.champion)}</h2></div>
    <h3>${fieldTitle}</h3>
    <div class="table-wrap"><table><thead><tr><th>Seed</th><th>Team</th><th>Current model rank</th>
    <th>Current record</th><th>Bid</th></tr></thead><tbody>${fieldRows}</tbody></table></div>
    <h3>${forecast.official ? 'Conference championship finals' : 'Projected conference championships'}</h3>
    ${cards(forecast.conferenceTitles)}
    <h3>CFP bracket</h3>
    <p class="map-status">First-round pairings and byes are set. Later matchups use projected winners until results are final.</p>
    ${forecast.rounds.map(round => '<h3>' + esc(round.label) + '</h3>' + cards(round.games)).join('')}
    ${forecast.official ? '<p><a href="' + esc(forecast.source) + '">Official CFP selection announcement</a></p>' : ''}`;
  select.addEventListener('change', renderTeam);
  renderTeam();
}
