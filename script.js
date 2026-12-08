'use strict';

async function renderHome(token) {
    if (!spot.sig) spotLoading();
    $('#home-table').innerHTML = skeletons(1, 200);
    $('#home-scorers').innerHTML = skeletons(1, 200);
    try {
      await loadMatches();
    } catch (err) {
      if (stale(token)) return;
      spotMessage('Não foi possível carregar os jogos', 'Tente atualizar os dados.', true);
      $('#home-table').innerHTML = errorBox(err);
      $('#home-scorers').innerHTML = '';
      return;
    }
    if (stale(token)) return;
    renderSpotlight();
    renderHomeScorersAndTable(token);
    enrichPriorityData().then(added => {
      if (added && !stale(token)) renderSpotlight();
    });
}

async function renderHomeScorersAndTable(token) {
    const scorersEl = $('#home-scorers');
    const tableEl = $('#home-table');
    scorersEl.innerHTML = skeletons(1, 200);
    tableEl.innerHTML = skeletons(1, 200);

    const comp = getChampions();
    const slug = await resolveCompetitionSlug(comp.entry);
    if (stale(token)) return;
    if (!slug) {
      const msg = '<p class="muted">Competição sem identificador disponível na API.</p>';
      scorersEl.innerHTML = msg; tableEl.innerHTML = msg; return;
    }

    const [sc, st] = await Promise.all([
      API.getTopScorers(slug).catch(() => undefined),
      API.getStandings(slug).catch(() => undefined),
    ]);
    if (stale(token)) return;

    if (sc !== undefined) {
      const list = API.normalizeScorers(sc, comp);
      state.scorersByComp.set(comp.key, list);
      const top5 = list.slice().sort((a,b) => (b.goals ?? 0) - (a.goals ?? 0)).slice(0, 5);
      scorersEl.innerHTML = top5.length
        ? `<p class="muted" style="margin-bottom:6px">${esc(comp.name)}</p>` + top5.map((p, i) => `
          <a class="mini-row" href="#/jogadores/${routeKey(p.key)}">
            <span class="mini-rank">${i + 1}</span>
            <div class="grow"><span class="t">${esc(p.name)}</span><span class="s">${esc(p.team ? p.team.name : '')}</span></div>
            <span class="mini-val">${p.goals ?? '–'}</span>
          </a>`).join('')
        : '<p class="muted">A API não disponibilizou artilheiros para esta competição.</p>';
    } else scorersEl.innerHTML = '<p class="muted">Não foi possível carregar os artilheiros agora.</p>';

    if (st !== undefined) {
      const tables = API.normalizeStandings(st);
      if (tables.length) state.standingsByEntry.set(comp.key, tables);
      const html = standingsTable(tables.slice(0, 1));
      tableEl.innerHTML = html ? `<p class="muted" style="margin-bottom:6px">${esc(comp.name)}</p>${html}`
        : '<p class="muted">A API não disponibilizou classificação para esta competição.</p>';
    } else tableEl.innerHTML = '<p class="muted">Não foi possível carregar a classificação agora.</p>';
}

function renderFavorites() {
    const el = $('#favs-content');
    const favs = getFavorites();
    const total = FAV_TYPES.reduce((n, t) => n + favs[t].length, 0);
    if (!total) { el.innerHTML = emptyBox('Você ainda não tem favoritos', 'Use a estrela nas partidas, times e jogadores para salvá-los aqui.'); return; }
    const groups = [
      ['matches', 'Partidas', null], ['teams', 'Times', 'times'], ['players', 'Jogadores', 'jogadores'],
    ];
    el.innerHTML = groups.filter(([t]) => favs[t].length).map(([type, title, route]) => `
      <h2 class="sub-title" style="margin-top:30px">${title}</h2>
      <div class="team-grid">${favs[type].map((f) => `
        <article class="team-card">
          ${route
    ? `<a class="team-link" href="#/${route}/${routeKey(f.key)}" aria-label="Abrir ${esc(f.name)}"></a>`
    : `<button class="team-link" type="button" data-action="open-match" data-key="${esc(f.key)}" aria-label="Ver partida ${esc(f.name)}" style="background:none;border:0"></button>`}
          ${favButton(type, f)}
          ${crest(f, 'lg')}
          <h3>${esc(f.name)}</h3>
          ${f.sub ? `<span class="meta">${esc(f.sub)}</span>` : ''}
        </article>`).join('')}</div>`).join('');
}

function resolveRoute([name = 'inicio', arg]) {
    switch (name) {
      case 'partidas': return { view: 'view-partidas', nav: 'partidas', title: 'Partidas', render: renderMatchesPage };
      case 'hall': return { view: 'view-hall', nav: 'hall', title: 'Hall da Fama', render: renderHall };
      case 'times':
        return arg ? { view: 'view-time', nav: 'times', title: 'Time', render: (t) => renderTeamDetail(t, arg) }
          : { view: 'view-times', nav: 'times', title: 'Times', render: renderTeamsPage };
      case 'jogadores':
        return arg ? { view: 'view-jogador', nav: 'jogadores', title: 'Jogador', render: (t) => renderPlayerDetail(t, arg) }
          : { view: 'view-jogadores', nav: 'jogadores', title: 'Jogadores', render: renderPlayersPage };
      case 'favoritos': return { view: 'view-favoritos', nav: null, title: 'Favoritos', render: renderFavorites };
      default: return { view: 'view-inicio', nav: 'inicio', title: 'Início', render: renderHome };
    }
}

async function router() {
    const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
    const route = resolveRoute(parts);
    state.token += 1;
    const token = state.token;

    $$('.view').forEach((v) => { v.hidden = v.id !== route.view; });
    $$('.nav-link').forEach((a) => {
      if (a.dataset.nav === route.nav) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    $('#main-nav').classList.remove('is-open');
    $('#nav-toggle').setAttribute('aria-expanded', 'false');
    document.title = `${route.title} — OS CAMPEÕES`;
    window.scrollTo({ top: 0 });

    try { await route.render(token); } catch (err) {
      console.error(err);
      if (!stale(token)) $(`#${route.view}`).insertAdjacentHTML('beforeend', `<div class="container">${errorBox(err)}</div>`);
    }
}

function updateFavCount() {
    const favs = getFavorites();
    const total = FAV_TYPES.reduce((n, t) => n + favs[t].length, 0);
    const badge = $('#fav-count');
    badge.textContent = total; badge.hidden = total === 0;
}

function entityFor(type, key) {
    if (type === 'teams') { const t = getTeams(state.matches).find((x) => x.key === key); return t && { key: t.key, slug: t.slug, name: t.name, logo: t.logo, sub: `${t.count} partida(s)` }; }
    if (type === 'matches') {
      const m = state.matchIndex.get(key);
      return m && { key: m.key, slug: null, name: `${teamName(m.home)} × ${teamName(m.away)}`, logo: m.home.logo, sub: `${m.pc ? m.pc.label : ''} · ${fmtDate(m.start)} ${fmtTime(m.start)}`, snap: { id: m.id } };
    }
    const p = state.scorers.find((x) => x.key === key);
    return p && { key: p.key, slug: p.slug, name: p.name, logo: p.photo, sub: p.team ? p.team.name : '' };
}

function onToggleFavorite(button) {
    const { type, key } = button.dataset;
    const current = getFavorites()[type].find((f) => f.key === key);
    const entity = current || entityFor(type, key) || { key, name: key.replace(/^n:/, '') };
    const added = toggleFavorite(type, entity);
    updateFavCount();
    $$(`[data-action="fav"][data-type="${type}"]`).filter((b) => b.dataset.key === key).forEach((b) => {
      b.classList.toggle('is-on', added);
      b.setAttribute('aria-pressed', String(added));
      if (b.classList.contains('btn-outline')) b.textContent = added ? '★ Favorito' : '☆ Favoritar';
      if (b.dataset.labelOn && b.firstElementChild) b.firstElementChild.textContent = added ? b.dataset.labelOn : b.dataset.labelOff;
    });
    if (!$('#view-favoritos').hidden) renderFavorites();
}

function runSearch(query) {
    const q = query.trim().toLowerCase();
    const out = $('#search-results');
    if (q.length < 2) { out.innerHTML = '<p class="muted" style="margin-top:14px">Digite pelo menos 2 letras para buscar clubes, jogadores ou partidas da Champions League.</p>'; return; }
    const has = (text) => String(text || '').toLowerCase().includes(q);
    loadScorers().catch(() => []);

    const teams = getTeams(curated()).filter((t) => has(t.name)).slice(0, 6);
    const players = state.scorers.filter((p) => has(p.name) || has(p.team && p.team.name)).slice(0, 6);
    const matches = curated().filter((m) => has(m.home.name) || has(m.away.name) || (m.pc && has(m.pc.label))).slice(0, 6);

    const group = (title, items) => (items.length ? `<section class="search-group"><h3>${title}</h3>${items.join('')}</section>` : '');
    const item = (href, ent, title, sub) => `<a class="search-item" href="${href}" data-action="search-pick">${crest(ent)}<span>${esc(title)}<small>${esc(sub)}</small></span></a>`;

    out.innerHTML = [
      group('Times', teams.map((t) => item(`#/times/${routeKey(t.key)}`, t, t.name, `${t.count} partida(s)`))),
      group('Jogadores', players.map((p) => item(`#/jogadores/${routeKey(p.key)}`, { name: p.name, logo: p.photo }, p.name, `${p.team ? p.team.name : ''} · ${p.goals ?? '–'} gols`))),
      group('Partidas', matches.map((m) => `<button class="search-item" type="button" data-action="open-match" data-key="${esc(m.key)}" style="width:100%;background:none;border:0;text-align:left">${crest(m.home)}<span>${esc(teamName(m.home))} × ${esc(teamName(m.away))}<small>${esc(m.pc ? m.pc.label : '')} · ${esc(fmtDate(m.start))}</small></span></button>`)),
    ].join('') || emptyBox('Nada encontrado', `Nenhum resultado para “${query}”.`);
}

function renderSearchHistory() {
    const list = getHistory();
    $('#search-history').innerHTML = list.map((h) => `<button class="chip" type="button" data-action="search-term" data-term="${esc(h)}">${esc(h)}</button>`).join('');
}

async function openSearch() {
    const dialog = $('#search-dialog');
    renderSearchHistory();
    $('#search-results').innerHTML = '';
    if (!dialog.open) dialog.showModal();
    $('#search-input').focus();
    try { await loadMatches(); } catch {   }
    if ($('#search-input').value) runSearch($('#search-input').value);
}

async function refreshAll() {
    const btn = $('#btn-refresh');
    btn.classList.add('is-spinning'); btn.disabled = true;
    API.clearCache();
    state.matches = []; state.matchesLoaded = false; state.matchIndex.clear();
    state.resolvedSlugs.clear(); state.standingsByEntry.clear();
    state.scorers = []; state.scorersLoaded = false; state.scorersByComp.clear();
    state.enriched = false;
    try { await router(); } finally { btn.classList.remove('is-spinning'); btn.disabled = false; }
  }

const listRenderers = { matches: renderMatchesList, teams: renderTeamsList, players: renderPlayersList };
const listAnchors = { matches: '#matches-list', teams: '#teams-list', players: '#players-list' };

function bindEvents() {
    document.addEventListener('click', (event) => {
      const closer = event.target.closest('[data-close]');
      if (closer) { const dlg = closer.closest('dialog'); if (dlg) dlg.close(); }

      const el = event.target.closest('[data-action]');
      if (!el) return;
      switch (el.dataset.action) {
        case 'open-match': openMatch(el.dataset.key); break;
        case 'fav': onToggleFavorite(el); break;
        case 'retry': refreshAll(); break;
        case 'spot-go': goTo(Number(el.dataset.index)); break;
        case 'open-search': openSearch(); break;
        case 'search-pick': saveHistory($('#search-input').value); $('#search-dialog').close(); break;
        case 'search-term': $('#search-input').value = el.dataset.term; runSearch(el.dataset.term); break;
        case 'page': {
          const target = el.dataset.target;
          state.pages[target] += Number(el.dataset.dir);
          listRenderers[target]();
          $(listAnchors[target]).scrollIntoView({ behavior: 'smooth', block: 'start' });
          break;
        }
        default: break;
      }
    });

    document.addEventListener('error', (event) => {
      const img = event.target;
      if (!(img instanceof HTMLImageElement) || img.dataset.fallback === undefined) return;
      const span = document.createElement('span');
      span.className = `${img.className} crest-initials`;
      span.textContent = img.dataset.fallback;
      span.setAttribute('aria-hidden', 'true');
      img.replaceWith(span);
    }, true);

    $$('dialog').forEach((dlg) => dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }));

    const bindForm = (formId, pageKey, render) => {
      const form = $(formId);
      form.addEventListener('submit', (e) => e.preventDefault());
      form.addEventListener('input', () => { state.pages[pageKey] = 1; render(); });
    };
    bindForm('#matches-form', 'matches', renderMatchesList);
    bindForm('#teams-form', 'teams', renderTeamsList);
    bindForm('#players-form', 'players', renderPlayersList);

    bindSpotlight();

    $('#nav-toggle').addEventListener('click', () => {
      const open = $('#main-nav').classList.toggle('is-open');
      $('#nav-toggle').setAttribute('aria-expanded', String(open));
    });
    $('#btn-search').addEventListener('click', openSearch);
    $('#btn-refresh').addEventListener('click', refreshAll);
    $('#btn-theme').addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = next; Store.write('theme', next);
    });

    $('#search-input').addEventListener('input', (e) => runSearch(e.target.value));
    $('#search-form').addEventListener('submit', (e) => { e.preventDefault(); saveHistory($('#search-input').value); renderSearchHistory(); });


    window.addEventListener('hashchange', router);
}

function init() {
  document.documentElement.dataset.theme = Store.read('theme', 'dark');
  updateFavCount();
  bindEvents();
  if (!location.hash) history.replaceState(null, '', '#/inicio');
  router();
}

try {
  init();
} catch (err) {
  console.error(err);
  const home = $('#view-inicio');
  if (home) home.hidden = false;
  spotMessage('Não foi possível iniciar o site', 'Recarregue a página e confira se todos os arquivos estão na mesma pasta.');
}
