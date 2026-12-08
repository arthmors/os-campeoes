'use strict';

const API = SportAPI;
const PAGE_SIZE = 12;
const CUR = Champions;

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const fmtTime = (d) => (d ? d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '--:--');
const fmtDate = (d) => (d ? d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' }) : 'Sem data');

const byStart = (a, b) => (a.start ? a.start.getTime() : Infinity) - (b.start ? b.start.getTime() : Infinity);
const routeKey = (key) => encodeURIComponent(key);
const teamName = (t) => (t && t.name) || 'A definir';

function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function initials(name = '') {
    const words = String(name).trim().split(/\s+/).filter(Boolean);
    if (!words.length) return '?';
    if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
    return (words[0][0] + words[1][0]).toUpperCase();
}

function dayKey(date) {
    if (!date) return 'sem-data';
    const p = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

function utcDateKey(offset = 0) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + offset);
    return d.toISOString().slice(0, 10);
}

function dayLabel(key) {
    if (key === 'sem-data') return 'Sem data';
    const today = new Date();
    const shift = (n) => { const d = new Date(today); d.setDate(d.getDate() + n); return dayKey(d); };
    if (key === dayKey(today)) return 'Hoje';
    if (key === shift(1)) return 'Amanhã';
    if (key === shift(-1)) return 'Ontem';
    const [y, m, d] = key.split('-').map(Number);
    return fmtDate(new Date(y, m - 1, d));
}

const Store = {
  read(key, fallback) {
    try {
      const raw = localStorage.getItem(`pulse.${key}`);
      return raw ? JSON.parse(raw) : fallback;
    } catch { return fallback; }
  },
  write(key, value) {
    try { localStorage.setItem(`pulse.${key}`, JSON.stringify(value)); } catch {   }
  },
};

const FAV_TYPES = ['teams', 'players', 'matches'];

const isFavorite = (type, key) => getFavorites()[type].some((f) => f.key === key);

const getHistory = () => Store.read('history', []);

function getFavorites() {
    const saved = Store.read('favorites', {});
    return FAV_TYPES.reduce((acc, t) => ({ ...acc, [t]: Array.isArray(saved[t]) ? saved[t] : [] }), {});
}

function toggleFavorite(type, entity) {
    const favs = getFavorites();
    const index = favs[type].findIndex((f) => f.key === entity.key);
    if (index >= 0) favs[type].splice(index, 1);
    else favs[type].push({ key: entity.key, slug: entity.slug || null, name: entity.name, logo: entity.logo || null, sub: entity.sub || '', snap: entity.snap || null });
    Store.write('favorites', favs);
    return index < 0;
}

function saveHistory(term) {
    const clean = term.trim();
    if (clean.length < 2) return;
    const list = [clean, ...getHistory().filter((h) => h.toLowerCase() !== clean.toLowerCase())].slice(0, 8);
    Store.write('history', list);
}

const emptyBox = (title, message) => stateBox('empty', title, message);
const errorBox = (err) => stateBox('error', 'Não foi possível carregar os dados',
  (err && err.message) || 'Ocorreu um erro inesperado. Tente novamente em instantes.', true);

const skeletons = (n = 6, height = 130) =>
  Array.from({ length: n }, () => `<div class="skeleton" style="min-height:${height}px" aria-hidden="true"></div>`).join('');

const availableDays = (list = curated()) => [...new Set(list.map((m) => dayKey(m.start)))].sort();

const stale = (token) => token !== state.token;

function crest(entity, size = '') {
    const cls = size ? ` crest-${size}` : '';
    if (entity && entity.logo) {
      return `<img class="crest${cls}" src="${esc(entity.logo)}" alt="" loading="lazy" data-fallback="${esc(initials(entity.name))}">`;
    }
    return `<span class="crest crest-initials${cls}" aria-hidden="true">${esc(initials(entity && entity.name))}</span>`;
}

function statusBadge(m) {
    if (m.status === 'live') return `<span class="badge live"><i></i>AO VIVO${m.minute ? ` ${esc(m.minute)}'` : ''}</span>`;
    if (m.status === 'finished') return '<span class="badge finished">ENCERRADA</span>';
    return `<span class="badge scheduled">${/postpon|cancel|adiad/i.test(m.statusText) ? esc(m.statusText.toUpperCase()) : 'AGENDADA'}</span>`;
}

function matchCard(m) {
    const score = (v) => (m.hasScore ? esc(v) : '–');
    const when = m.status === 'scheduled' ? fmtTime(m.start) : m.start ? fmtTime(m.start) : '';
    const compLabel = m.pc ? m.pc.label : (m.competition ? m.competition.name : 'Competição');
    return `
      <article class="match is-${m.status}">
        <button class="match-open" type="button" data-action="open-match" data-key="${esc(m.key)}" aria-label="Ver detalhes: ${esc(teamName(m.home))} contra ${esc(teamName(m.away))}"></button>
        <div class="match-top">
          <span class="match-comp">${esc(compLabel)}</span>
          ${statusBadge(m)}
        </div>
        <div class="match-team">${crest(m.home)}<span class="name">${esc(teamName(m.home))}</span><span class="score">${score(m.scoreHome)}</span></div>
        <div class="match-team">${crest(m.away)}<span class="name">${esc(teamName(m.away))}</span><span class="score">${score(m.scoreAway)}</span></div>
        <div class="match-foot"><span>${esc(fmtDate(m.start))}</span><span>${esc(when)}</span></div>
      </article>`;
}

function stateBox(kind, title, message, retry = false) {
    const cls = kind === 'error' ? 'state state-error' : 'state';
    return `<div class="${cls}" role="${kind === 'error' ? 'alert' : 'status'}"><h3>${esc(title)}</h3><p>${esc(message)}</p>${retry ? '<button class="btn-outline" type="button" data-action="retry">Tentar novamente</button>' : ''}</div>`;
}

function favButton(type, entity) {
    const on = isFavorite(type, entity.key);
    return `<button class="fav-btn${on ? ' is-on' : ''}" type="button" data-action="fav" data-type="${type}" data-key="${esc(entity.key)}" aria-pressed="${on}" aria-label="${on ? 'Remover dos' : 'Adicionar aos'} favoritos: ${esc(entity.name)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z"/></svg></button>`;
}

function teamCard(t) {
    return `
      <article class="team-card">
        <a class="team-link" href="#/times/${routeKey(t.key)}" aria-label="Abrir perfil de ${esc(t.name)}"></a>
        ${favButton('teams', t)}
        ${crest(t, 'lg')}
        <h3>${esc(t.name)}</h3>
        <span class="meta">${t.count ? `${t.count} partida(s) na lista` : 'Na tabela da competição'}</span>
      </article>`;
}

function playerCard(p, rank) {
    const photo = p.photo
      ? `<img class="player-photo" src="${esc(p.photo)}" alt="" loading="lazy" data-fallback="${esc(initials(p.name))}">`
      : `<span class="player-photo crest-initials" aria-hidden="true">${esc(initials(p.name))}</span>`;
    return `
      <article class="player-card" data-rank="${rank}">
        <a class="team-link" href="#/jogadores/${routeKey(p.key)}" aria-label="Abrir perfil de ${esc(p.name)}"></a>
        ${favButton('players', p)}
        ${photo}
        <h3>${esc(p.name)}</h3>
        <p class="meta">${esc(p.team ? p.team.name : 'Time não informado')}${p.competition ? ` · ${esc(p.competition.name)}` : ''}</p>
        <div class="player-stats">
          <div><b>${p.goals ?? '–'}</b><span>Gols</span></div>
          ${p.assists !== null && p.assists !== undefined ? `<div><b>${p.assists}</b><span>Assist.</span></div>` : ''}
        </div>
      </article>`;
}

function standingsTable(groups, limit = null) {
    if (!groups.length || !groups.some((g) => g.rows.length)) return '';
    const n = (v) => (v === null || v === undefined ? '–' : esc(v));
    return groups.map((g) => {
      const rows = limit ? g.rows.slice(0, limit) : g.rows;
      return `
      <div class="table-wrap" style="margin-bottom:18px">
        <table class="table${limit ? ' compact' : ''}">
          ${g.name ? `<caption>${esc(g.name)}</caption>` : ''}
          <thead><tr><th>#</th><th class="left">Time</th><th>Pts</th><th>J</th><th>V</th><th>E</th><th>D</th><th>GM</th><th>GS</th><th>SG</th></tr></thead>
          <tbody>${rows.map((r) => `
            <tr>
              <td class="pos">${n(r.position)}</td>
              <td class="left"><span class="team-cell">${crest(r.team)}${r.team.slug || r.team.name !== 'A definir' ? `<a href="#/times/${routeKey(r.team.key)}">${esc(r.team.name)}</a>` : 'A definir'}</span></td>
              <td class="pts">${n(r.points)}</td><td>${n(r.played)}</td><td>${n(r.won)}</td><td>${n(r.drawn)}</td><td>${n(r.lost)}</td><td>${n(r.gf)}</td><td>${n(r.ga)}</td><td>${n(r.gd)}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
    }).join('');
}

function renderPager(el, key, info) {
    if (info.pages <= 1) { el.innerHTML = ''; return; }
    el.innerHTML = `
      <button type="button" data-action="page" data-target="${key}" data-dir="-1" ${info.page <= 1 ? 'disabled' : ''}>← Anterior</button>
      <span>Página ${info.page} de ${info.pages}</span>
      <button type="button" data-action="page" data-target="${key}" data-dir="1" ${info.page >= info.pages ? 'disabled' : ''}>Próximo →</button>`;
}

function paginate(list, key, size = PAGE_SIZE) {
    const pages = Math.max(1, Math.ceil(list.length / size));
    state.pages[key] = Math.min(Math.max(1, state.pages[key]), pages);
    const start = (state.pages[key] - 1) * size;
    return { items: list.slice(start, start + size), page: state.pages[key], pages };
}

function filterMatches(list, { status = 'all', day = 'all', q = '' } = {}) {
    const term = q.trim().toLowerCase();
    return list.filter((m) => {
      if (!m.pc) return false;
      if (status !== 'all' && m.status !== status) return false;
      if (day !== 'all' && dayKey(m.start) !== day) return false;
      if (term && !`${m.home.name} ${m.away.name} ${m.pc.label}`.toLowerCase().includes(term)) return false;
      return true;
    });
}

function sortMatches(list, mode) {
    const copy = [...list];
    if (mode === 'name') copy.sort((a, b) => a.home.name.localeCompare(b.home.name, 'pt-BR'));
    else copy.sort(byStart);
    return copy;
}
