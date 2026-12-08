'use strict';

const SPOT_MS = 7500;
const SPOT_PHOTOS = Array.from({ length: 6 }, (_, i) => `assets/destaques/estadio-${i + 1}.jpg`);
const spot = { matches: [], index: 0, timer: null, sig: '', pauses: new Set() };
const photoCache = new Map();
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const REL_DAYS = ['Hoje', 'Amanhã', 'Ontem'];

function probePhoto(url) {
    if (!photoCache.has(url)) {
      photoCache.set(url, new Promise((resolve) => { const img = new Image(); img.onload = () => resolve(true); img.onerror = () => resolve(false); img.src = url; }));
    }
    return photoCache.get(url);
}

function whenPhrase(m, past = false) {
    if (!m.start) return '';
    const label = dayLabel(dayKey(m.start));
    if (!REL_DAYS.includes(label)) return `em ${label}`;
    return past && label !== 'Amanhã' ? `de ${label.toLowerCase()}` : label.toLowerCase();
}

function spotDescription(m) {
    const comp = m.pc ? m.pc.label : 'competição principal';
    if (m.status === 'live') return `Em andamento agora pela ${comp}${m.minute ? `, aos ${m.minute}'` : ''}.`;
    if (m.status === 'finished') {
      const result = !m.hasScore ? '' : m.scoreHome > m.scoreAway ? `${teamName(m.home)} venceu` : m.scoreHome < m.scoreAway ? `${teamName(m.away)} venceu` : 'empate';
      return `Resultado ${whenPhrase(m, true)} pela ${comp}${result ? `: ${result}` : ''}.`.replace(/\s+/g, ' ');
    }
    return `A bola rola ${whenPhrase(m)}${m.start ? ` às ${fmtTime(m.start)}` : ''} pela ${comp}.`.replace(/\s+/g, ' ');
}

function spotScore(m) {
    if (m.status === 'scheduled') {
      if (!m.start) return 'Horário a definir';
      const label = dayLabel(dayKey(m.start));
      return `${REL_DAYS.includes(label) ? label : fmtDate(m.start)} · ${fmtTime(m.start)}`;
    }
    return m.hasScore ? `${m.scoreHome} – ${m.scoreAway}` : 'VS';
}

function spotSlide(m, i, all) {
    const fav = isFavorite('matches', m.key);
    const compName = m.pc ? m.pc.label : 'Liga principal';
    return `
      <article class="spot-slide" data-index="${i}" role="group" aria-roledescription="slide" aria-label="${i + 1} de ${all.length}: ${esc(teamName(m.home))} contra ${esc(teamName(m.away))}" aria-hidden="true">
        <div class="spot-bg no-photo"><div class="spot-crests">${crest(m.home)}<i></i>${crest(m.away)}</div></div>
        <div class="spot-shade"></div>
        <div class="spot-content">
          <p class="spot-comp">${m.competition && m.competition.logo ? crest(m.competition) : ''}<span>${esc(compName)}</span></p>
          <h2 class="spot-teams">
            <span class="spot-team">${crest(m.home)}<span>${esc(teamName(m.home))}</span></span>
            <span class="spot-vs" aria-hidden="true">×</span>
            <span class="spot-team">${crest(m.away)}<span>${esc(teamName(m.away))}</span></span>
          </h2>
          <div class="spot-meta"><span class="spot-score">${esc(spotScore(m))}</span>${statusBadge(m)}</div>
          <p class="spot-desc">${esc(spotDescription(m))}</p>
          <div class="spot-actions">
            <button class="btn btn-primary" type="button" data-action="open-match" data-key="${esc(m.key)}"><span>Ver partida</span></button>
            <button class="btn btn-fav${fav ? ' is-on' : ''}" type="button" data-action="fav" data-type="matches" data-key="${esc(m.key)}" data-label-on="★ Favorita" data-label-off="☆ Favoritar" aria-pressed="${fav}"><span>${fav ? '★ Favorita' : '☆ Favoritar'}</span></button>
          </div>
        </div>
      </article>`;
}

function spotMessage(title, text, retry = false) {
    spot.matches = []; spot.sig = ''; clearTimeout(spot.timer);
    $('#spotlight').classList.add('is-single');
    $('#spot-dots').innerHTML = '';
    $('#spot-slides').innerHTML = `
      <article class="spot-slide is-active is-empty">
        <div class="spot-bg no-photo"></div><div class="spot-shade"></div>
        <div class="spot-content">
          <p class="spot-comp"><span>UEFA Champions League</span></p>
          <h2 class="spot-teams">${esc(title)}</h2>
          <p class="spot-desc">${esc(text)}</p>
          <div class="spot-actions">
            <a class="btn btn-primary" href="#/partidas"><span>Ver calendário</span></a>
            <button class="btn btn-fav" type="button" data-action="retry"><span>${retry ? 'Tentar novamente' : 'Atualizar dados'}</span></button>
          </div>
        </div>
      </article>`;
}

function spotLoading() {
    spot.matches = []; spot.sig = ''; clearTimeout(spot.timer);
    $('#spotlight').classList.add('is-single');
    $('#spot-dots').innerHTML = '';
    $('#spot-slides').innerHTML = `<article class="spot-slide is-active"><div class="spot-bg no-photo"></div><div class="spot-shade"></div>
      <div class="spot-content" style="opacity:1"><div class="skeleton" style="width:200px;min-height:14px"></div><div class="skeleton" style="width:min(520px,78vw);min-height:130px"></div><div class="skeleton" style="width:min(320px,60vw);min-height:18px"></div></div></article>`;
}

function syncSpotFavs() {
    $$('#spot-slides .btn-fav[data-type="matches"]').forEach((b) => {
      const on = isFavorite('matches', b.dataset.key);
      b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on));
      if (b.firstElementChild) b.firstElementChild.textContent = on ? b.dataset.labelOn : b.dataset.labelOff;
    });
}

function renderSpotlight() {
    const box = $('#spot-slides');
    const now = new Date();
    const monday = new Date(now);
    monday.setHours(0, 0, 0, 0);
    monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7);
    const nextMonday = new Date(monday);
    nextMonday.setDate(nextMonday.getDate() + 7);
    const week = curated().filter(m => m.start && m.start >= monday && m.start < nextMonday && !/cancel|postpon|adiad|abandon/i.test(m.statusText || "")).sort(byStart);
    const today = week.filter(m => dayKey(m.start) === dayKey(now));
    const picks = today.length ? [...today, ...week.filter(m => !today.includes(m))] : week;
    $('#spot-title').innerHTML = today.length ? 'GAME<em>DAY</em>' : 'Destaques <em>da semana</em>';
    $('#spotlight').setAttribute('aria-label', today.length ? 'Gameday' : 'Destaques da semana');
    const sig = picks.map((m) => `${m.key}|${m.status}|${m.scoreHome}-${m.scoreAway}|${m.minute || ''}`).join(',') || 'vazio';
    if (sig === spot.sig && box.children.length) { syncSpotFavs(); return; }
    if (!picks.length) {
      spotMessage('Semana sem partidas', 'Nenhum jogo da semana apareceu no calendário. Confira as próximas datas na aba Partidas.');
      spot.sig = sig; return;
    }
    const currentKey = spot.matches[spot.index] && spot.matches[spot.index].key;
    spot.sig = sig; spot.matches = picks;
    $('#spotlight').classList.toggle('is-single', picks.length < 2);
    box.innerHTML = picks.map(spotSlide).join('');
    $('#spot-dots').innerHTML = picks.length > 1 ? picks.map((m, i) =>
      `<button class="spot-dot" type="button" data-action="spot-go" data-index="${i}" aria-label="Destaque ${i + 1}: ${esc(teamName(m.home))} contra ${esc(teamName(m.away))}"></button>`).join('') : '';

    Promise.all(SPOT_PHOTOS.map(probePhoto)).then((oks) => {
      const good = SPOT_PHOTOS.filter((_, k) => oks[k]);
      if (!good.length) return;
      picks.forEach((m, i) => {
        const bg = $(`.spot-slide[data-index="${i}"] .spot-bg`, box);
        if (!bg) return;
        bg.style.setProperty('--photo', `url("${good[i % good.length]}")`);
        bg.classList.remove('no-photo');
      });
    });
    const keep = picks.findIndex((m) => m.key === currentKey);
    goTo(keep >= 0 ? keep : 0, { silent: true });
}

function goTo(i, { silent = false } = {}) {
    const n = spot.matches.length;
    if (!n) return;
    spot.index = ((i % n) + n) % n;
    $$('.spot-slide', $('#spot-slides')).forEach((el, k) => {
      const on = k === spot.index;
      el.classList.toggle('is-active', on); el.setAttribute('aria-hidden', String(!on));
    });
    const dots = $$('.spot-dot', $('#spot-dots'));
    dots.forEach((d) => { d.classList.remove('is-active'); d.removeAttribute('aria-current'); });
    void $('#spot-dots').offsetWidth;
    if (dots[spot.index]) { dots[spot.index].classList.add('is-active'); dots[spot.index].setAttribute('aria-current', 'true'); }
    if (!silent) {
      const m = spot.matches[spot.index];
      $('#spot-live').textContent = `Destaque ${spot.index + 1} de ${n}: ${teamName(m.home)} contra ${teamName(m.away)}`;
    }
    armAutoplay();
}

function armAutoplay() {
    clearTimeout(spot.timer);
    if (spot.matches.length < 2 || reducedMotion() || spot.pauses.size) return;
    spot.timer = setTimeout(() => goTo(spot.index + 1, { silent: true }), SPOT_MS);
}

function setSpotPause(reason, on) {
    const before = spot.pauses.size;
    if (on) spot.pauses.add(reason); else spot.pauses.delete(reason);
    $('#spotlight').classList.toggle('is-paused', spot.pauses.size > 0);
    if (spot.pauses.size) clearTimeout(spot.timer);
    else if (before) goTo(spot.index, { silent: true });
}

function bindSpotlight() {
    const root = $('#spotlight');
    $('#spot-prev').addEventListener('click', () => goTo(spot.index - 1));
    $('#spot-next').addEventListener('click', () => goTo(spot.index + 1));
    root.addEventListener('mouseenter', () => setSpotPause('hover', true));
    root.addEventListener('mouseleave', () => setSpotPause('hover', false));
    root.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) setSpotPause('focus', true); });
    root.addEventListener('focusout', (e) => { if (!root.contains(e.relatedTarget)) setSpotPause('focus', false); });
    document.addEventListener('visibilitychange', () => setSpotPause('hidden', document.hidden));
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => setSpotPause('offscreen', !entry.isIntersecting), { threshold: 0.35 }).observe(root);
    }
    root.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') { goTo(spot.index - 1); e.preventDefault(); }
      if (e.key === 'ArrowRight') { goTo(spot.index + 1); e.preventDefault(); }
    });

    let startX = 0; let startY = 0; let dragging = false;
    root.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, a')) return;
      startX = e.clientX; startY = e.clientY; dragging = true; setSpotPause('touch', true);
    });
    const end = (e, cancel) => {
      if (!dragging) return;
      dragging = false; setSpotPause('touch', false);
      const dx = e.clientX - startX; const dy = e.clientY - startY;
      if (!cancel && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) goTo(spot.index + (dx < 0 ? 1 : -1));
    };
    root.addEventListener('pointerup', (e) => end(e, false));
    root.addEventListener('pointercancel', (e) => end(e, true));
    root.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') end(e, false); });
}

function fillMatchFilters() {
    const sel = $('#f-day');
    const previous = sel.value || 'all';
    sel.innerHTML = '<option value="all">Todos os dias</option>' + availableDays(curated()).map(d => `<option value="${esc(d)}">${esc(dayLabel(d))}</option>`).join('');
    sel.value = [...sel.options].some(o => o.value === previous) ? previous : 'all';
}

async function renderMatchesPage(token) {
    $('#matches-list').innerHTML = skeletons(8);
    $('#matches-pager').innerHTML = '';
    try { await loadMatches(); } catch (err) {
      if (stale(token)) return;
      $('#matches-list').innerHTML = errorBox(err); $('#matches-count').textContent = ''; return;
    }
    if (stale(token)) return;
    fillMatchFilters();
    renderMatchesList();
    enrichPriorityData().then((added) => {
      if (added && !stale(token)) { fillMatchFilters(); renderMatchesList(); }
    });
}

function renderMatchesList() {
    const filters = { q: $('#f-q').value, day: $('#f-day').value || 'all', status: $('#f-status').value };
    const base = curated();
    const list = sortMatches(filterMatches(base, filters), $('#f-sort').value);
    const info = paginate(list, 'matches');
    $('#matches-count').textContent = `${list.length} ${list.length === 1 ? "partida" : "partidas"}`;
    $('#matches-list').innerHTML = info.items.length ? info.items.map(matchCard).join('')
      : emptyBox('Nenhuma partida encontrada', 'Ajuste os filtros ou use a pesquisa.');
    renderPager($('#matches-pager'), 'matches', info);
}

async function openMatch(key) {
    let base = state.matchIndex.get(key);
    const dialog = $('#match-dialog');
    const box = $('#match-detail');
    const saved = !base && getFavorites().matches.find((f) => f.key === key);
    const savedId = saved && saved.snap ? saved.snap.id : null;
    if (!base && (savedId === null || savedId === undefined)) return;
    $('#search-dialog').close();
    if (!dialog.open) dialog.showModal();

    const header = (m) => `
      <div class="md-head">
        <p class="md-comp">${esc(m.pc ? m.pc.label : (m.competition ? m.competition.name : 'Competição'))}</p>
        <div class="md-teams">
          <a class="md-team" href="#/times/${routeKey(m.home.key)}" data-close>${crest(m.home, 'lg')}<span>${esc(teamName(m.home))}</span></a>
          <div class="md-score">${m.hasScore ? `${esc(m.scoreHome)}–${esc(m.scoreAway)}` : 'VS'}</div>
          <a class="md-team" href="#/times/${routeKey(m.away.key)}" data-close>${crest(m.away, 'lg')}<span>${esc(teamName(m.away))}</span></a>
        </div>
        <p class="md-info">${statusBadge(m)} &nbsp; ${esc(fmtDate(m.start))} · ${esc(fmtTime(m.start))}</p>
      </div>`;

    if (!base) {
      box.innerHTML = '<div class="md-section">' + skeletons(1, 160) + '</div>';
      try {
        const d = API.normalizeMatchDetail(await API.getMatch({ id: savedId }));
        base = d.match; base.key = key; CUR.tag(base);
        if (!base.pc) { box.innerHTML = stateBox('empty', 'Partida indisponível', 'Partida não encontrada no calendário da Champions.'); return; }
        registerMatches([base]);
      } catch (err) {
        box.innerHTML = stateBox('error', 'Partida indisponível', `${err.message}`); return;
      }
    }

    if (!isPriorityMatch(base)) {
      box.innerHTML = stateBox('empty', 'Partida indisponível', 'Partida não encontrada no calendário da Champions.');
      return;
    }

    if (base.id === null && !base.slug) {
      box.innerHTML = `${header(base)}<div class="md-section"><p class="muted">"Estatísticas e eventos indisponíveis para esta partida."</p></div>`;
      return;
    }

    box.innerHTML = header(base) + '<div class="md-section">' + skeletons(1, 120) + '</div>';
    try {
      const params = base.id !== null ? { id: base.id } : { slug: base.slug };
      const detail = API.normalizeMatchDetail(await API.getMatch(params));
      const m = { ...base, ...(!base.hasScore && detail.match.hasScore ? { hasScore: true, scoreHome: detail.match.scoreHome, scoreAway: detail.match.scoreAway } : {}) };
      if (dialog.open && state.matchIndex.get(key) === base) box.innerHTML = header(m) + renderMatchDetail(detail);
    } catch (err) {
      box.innerHTML = header(base) + `<div class="md-section">${stateBox('error', 'Detalhes indisponíveis', `${err.message}`)}</div>`;
    }
}

function renderMatchDetail(d) {
    let html = '';
    const nameOf = (p) => (typeof p === 'string' ? p : (p && (p.name || (p.player && p.player.name) || p.player_name)) || '');
    if (d.events.length) {
      html += `<div class="md-section"><h2 class="sub-title">Eventos</h2><ul class="event-list">${d.events.map((e) => `<li><span class="event-min">${esc(e.minute ? `${e.minute}'` : '')}</span><span>${esc([e.type, e.player, e.team].filter(Boolean).join(' · '))}</span></li>`).join('')}</ul></div>`;
    }
    if (d.stats.length) {
      const num = (v) => parseFloat(String(v)) || 0;
      html += `<div class="md-section"><h2 class="sub-title">Estatísticas</h2>${d.stats.map((s) => {
        const total = num(s.home) + num(s.away) || 1;
        return `<div class="stat-row"><span class="lab">${esc(s.label)}</span><span>${esc(s.home)}</span><div class="stat-bar"><i style="width:${(num(s.home) / total) * 100}%"></i></div><span>${esc(s.away)}</span></div>`;
      }).join('')}</div>`;
    }
    if (d.lineups && typeof d.lineups === 'object') {
      const side = (v) => (Array.isArray(v) ? v : (v && (v.players || v.starters || v.starting || v.startXI)) || []).map(nameOf).filter(Boolean);
      const h = side(d.lineups.home); const a = side(d.lineups.away);
      html += `<div class="md-section"><h2 class="sub-title">Escalações</h2>` + (h.length || a.length
        ? `<div class="split"><ul class="event-list">${h.map((n) => `<li>${esc(n)}</li>`).join('')}</ul><ul class="event-list">${a.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></div>`
        : '<p class="muted">Escalações não disponíveis para esta partida.</p>') + '</div>';
    }
    if (!html) html = '<div class="md-section"><p class="muted">A API não retornou eventos, estatísticas ou escalações para esta partida.</p></div>';
    return html;
}
