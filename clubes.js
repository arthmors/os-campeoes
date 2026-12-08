'use strict';

const isSameTeam = (a, b) => a.key === b.key || a.name === b.name;

async function renderTeamsPage(token) {
    $('#teams-list').innerHTML = skeletons(8, 170);
    try { await loadMatches(); } catch (err) { if (!stale(token)) $('#teams-list').innerHTML = errorBox(err); return; }
    if (stale(token)) return;
    renderTeamsList();
    enrichPriorityData().then(() => { if (!stale(token)) renderTeamsList(); });
}

function renderTeamsList() {
    const q = $('#t-q').value.trim().toLowerCase();
    let list = getTeams(curated()).filter((t) => (!q || t.name.toLowerCase().includes(q)));
    list = $('#t-sort').value === 'matches' ? list.sort((a, b) => b.count - a.count) : list.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    const info = paginate(list, 'teams');
    $('#teams-list').innerHTML = info.items.length ? info.items.map(teamCard).join('')
      : emptyBox('Nenhum time encontrado', 'Tente outro nome.');
    renderPager($('#teams-pager'), 'teams', info);
}

async function renderTeamDetail(token, key) {
    const el = $('#team-detail');
    el.innerHTML = `<div class="container">${skeletons(1, 320)}</div>`;
    try { await loadMatches(); } catch (err) { if (!stale(token)) el.innerHTML = `<div class="container">${errorBox(err)}</div>`; return; }
    if (stale(token)) return;
    const known = getTeams(curated()).find((t) => t.key === key);
    if (!known) {
      el.innerHTML = `<div class="container"><a class="back-link" href="#/times">← Times</a>${emptyBox('Time não encontrado', 'Este time não aparece nas partidas ou classificações das Champions League.')}</div>`;
      return;
    }
    let team = known;
    let matches = state.matches.filter((m) => isSameTeam(m.home, team) || isSameTeam(m.away, team));
    let extras = []; let apiNote = '';

    if (team.slug) {
      try {
        const data = API.normalizeTeamResponse(await API.getTeam(team.slug));
        if (stale(token)) return;
        if (data.team.name !== 'A definir') team = { ...team, name: data.team.name, logo: data.team.logo || team.logo };
        if (data.matches.length) {
          const approved = data.matches.filter(isPriorityMatch);
          if (approved.length) {
            registerMatches(approved);
            matches = approved.filter((m) => isSameTeam(m.home, team) || isSameTeam(m.away, team));
          }
        }
        extras = data.extras;
      } catch (err) {
        apiNote = `Não foi possível carregar o endpoint do time (${err.message}).`;
      }
    } else apiNote = 'A API não informou um identificador (slug) para este time; o perfil usa apenas as partidas já carregadas.';

    const upcoming = matches.filter((m) => m.status !== 'finished').sort(byStart).slice(0, 6);
    const recent = matches.filter((m) => m.status === 'finished').sort((a, b) => byStart(b, a)).slice(0, 8);
    const played = matches.filter((m) => m.status === 'finished' && m.hasScore);
    let w = 0; let d = 0; let l = 0; let gf = 0; let ga = 0; const form = [];
    [...played].sort((a, b) => byStart(b, a)).forEach((m) => {
      const home = isSameTeam(m.home, team);
      const f = home ? m.scoreHome : m.scoreAway; const a = home ? m.scoreAway : m.scoreHome;
      gf += f; ga += a;
      const r = f > a ? 'W' : f < a ? 'L' : 'D';
      if (r === 'W') w += 1; else if (r === 'L') l += 1; else d += 1;
      if (form.length < 5) form.push(r);
    });
    const fav = isFavorite('teams', team.key);
    const labelOf = { W: 'V', D: 'E', L: 'D' };

    el.innerHTML = `
      <div class="profile-hero"><div class="profile-inner">
        ${crest(team, 'xl')}
        <div>
          <h1 class="profile-name"><small>Perfil do time</small>${esc(team.name)}</h1>
          <div class="profile-actions"><button class="btn-outline${fav ? ' is-on' : ''}" type="button" data-action="fav" data-type="teams" data-key="${esc(team.key)}">${fav ? '★ Favorito' : '☆ Favoritar'}</button></div>
        </div>
      </div></div>
      <div class="container profile-body">
        <a class="back-link" href="#/times">← Times</a>
        ${apiNote ? `<p class="muted">${esc(apiNote)}</p>` : ''}
        ${played.length ? `
          <div>
            <h2 class="sub-title">Desempenho nas partidas disponíveis</h2>
            <div class="stat-tiles">
              <div class="stat-tile"><b>${played.length}</b><span>Jogos</span></div>
              <div class="stat-tile"><b>${w}</b><span>Vitórias</span></div>
              <div class="stat-tile"><b>${d}</b><span>Empates</span></div>
              <div class="stat-tile"><b>${l}</b><span>Derrotas</span></div>
              <div class="stat-tile"><b>${gf}</b><span>Gols pró</span></div>
              <div class="stat-tile"><b>${ga}</b><span>Gols contra</span></div>
            </div>
            <div class="form-dots" style="margin-top:12px" aria-label="Forma recente">${form.map((r) => `<span class="form-dot ${r}">${labelOf[r]}</span>`).join('')}</div>
          </div>` : ''}
        <div class="split">
          <div><h2 class="sub-title">Próximos confrontos</h2>${upcoming.length ? upcoming.map(matchCard).join('<div style="height:12px"></div>') : '<p class="muted">Nenhum confronto futuro nos dados da API.</p>'}</div>
          <div><h2 class="sub-title">Resultados recentes</h2>${recent.length ? recent.map(matchCard).join('<div style="height:12px"></div>') : '<p class="muted">Nenhum resultado finalizado nos dados da API.</p>'}</div>
        </div>
        ${extras.length ? `<div><h2 class="sub-title">Informações da API</h2><dl class="kv">${extras.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></div>` : ''}
      </div>`;
}
