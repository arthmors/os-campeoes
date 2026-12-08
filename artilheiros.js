'use strict';

async function renderPlayersPage(token) {
    $('#players-list').innerHTML = skeletons(8, 280);
    try { await loadScorers(); } catch (err) { if (!stale(token)) $('#players-list').innerHTML = errorBox(err); return; }
    if (stale(token)) return;
    renderPlayersList();
}

function renderPlayersList() {
    const q = $('#p-q').value.trim().toLowerCase();
    const sort = $('#p-sort').value;
    let list = state.scorers.filter((p) =>
      (!q || `${p.name} ${p.team ? p.team.name : ''}`.toLowerCase().includes(q)));
    if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    else if (sort === 'assists') list.sort((a, b) => (b.assists ?? -1) - (a.assists ?? -1));
    else list.sort((a, b) => (b.goals ?? -1) - (a.goals ?? -1));
    const info = paginate(list, 'players');
    const offset = (info.page - 1) * PAGE_SIZE;
    $('#players-list').innerHTML = info.items.length ? info.items.map((p, i) => playerCard(p, offset + i + 1)).join('')
      : emptyBox('Nenhum artilheiro encontrado', state.scorers.length ? 'Tente outro nome.' : 'A API não disponibilizou artilheiros para a Champions League no momento.');
    renderPager($('#players-pager'), 'players', info);
}

async function renderPlayerDetail(token, key) {
    const el = $('#player-detail');
    el.innerHTML = `<div class="container">${skeletons(1, 320)}</div>`;
    try { await loadScorers(); } catch {   }
    if (stale(token)) return;
    const found = state.scorers.find((p) => p.key === key);
    if (!found) {
      el.innerHTML = `<div class="container"><a class="back-link" href="#/jogadores">← Jogadores</a>${emptyBox('Jogador não encontrado', 'Este perfil não pertence aos artilheiros das Champions League.')}</div>`;
      return;
    }
    const slug = found.slug;
    let info = null; let note = '';
    if (slug) {
      try { info = API.normalizePlayerResponse(await API.getPlayer(slug)); } catch (err) { note = `Não foi possível carregar o perfil individual (${err.message}).`; }
      if (stale(token)) return;
    } else note = 'A API não informou um identificador (slug) para este jogador.';

    const name = (info && info.name) || (found && found.name) || key.replace(/^n:/, '');
    const photo = (info && info.photo) || (found && found.photo) || null;
    const team = (info && info.team) || (found && found.team) || null;
    const entity = { key: found ? found.key : key, slug, name, logo: photo, sub: team ? team.name : '' };
    const fav = isFavorite('players', entity.key);
    const photoHtml = photo
      ? `<img class="profile-photo" src="${esc(photo)}" alt="Foto de ${esc(name)}" data-fallback="${esc(initials(name))}">`
      : `<span class="profile-photo crest-initials" style="font-size:3.6rem" aria-hidden="true">${esc(initials(name))}</span>`;

    el.innerHTML = `
      <div class="profile-hero"><div class="profile-inner">
        ${photoHtml}
        <div>
          <h1 class="profile-name"><small>${esc(team ? team.name : 'Jogador')}</small>${esc(name)}</h1>
          <div class="profile-actions"><button class="btn-outline${fav ? ' is-on' : ''}" type="button" data-action="fav" data-type="players" data-key="${esc(entity.key)}">${fav ? '★ Favorito' : '☆ Favoritar'}</button></div>
        </div>
      </div></div>
      <div class="container profile-body">
        <a class="back-link" href="#/jogadores">← Jogadores</a>
        ${note ? `<p class="muted">${esc(note)}</p>` : ''}
        ${found ? `<div class="stat-tiles">
          <div class="stat-tile"><b>${found.goals ?? '–'}</b><span>Gols</span></div>
          ${found.assists !== null && found.assists !== undefined ? `<div class="stat-tile"><b>${found.assists}</b><span>Assistências</span></div>` : ''}
          ${found.competition ? `<div class="stat-tile"><b style="font-size:1.4rem">${esc(found.competition.name)}</b><span>Competição</span></div>` : ''}
        </div>` : ''}
        ${info && info.extras.length ? `<div><h2 class="sub-title">Informações da API</h2><dl class="kv">${info.extras.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></div>`
          : '<p class="muted">A API não retornou informações individuais adicionais para este jogador.</p>'}
      </div>`;
}
