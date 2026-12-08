'use strict';

const SportAPI = (() => {
  const BASE_URL = 'https://sportscore.com';
  const SPORT = 'football';
  const CACHE_TTL = 60 * 1000;

  const cache = new Map();
  const inflight = new Map();
  function buildUrl(endpoint, params = {}) {
    const url = new URL(BASE_URL + endpoint);
    url.searchParams.set('sport', SPORT);
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, value);
      }
    });
    return url.toString();
  }

  async function fetchData(url, allow404) {
    let response;
    try {
      response = await fetch(url, { headers: { Accept: 'application/json' } });
    } catch {
      throw new Error('Não foi possível conectar à SportScore. Confira sua conexão.');
    }
    if (response.status === 404 && allow404) return null;
    if (!response.ok) throw new Error(`A API respondeu com erro HTTP ${response.status}.`);
    try {
      return await response.json();
    } catch {
      throw new Error('A API devolveu dados em um formato inválido.');
    }
  }

  async function request(endpoint, params = {}, { force = false, allow404 = false } = {}) {
    const url = buildUrl(endpoint, params);
    const saved = cache.get(url);
    if (!force && saved && Date.now() - saved.time < CACHE_TTL) return saved.data;
    if (inflight.has(url)) return inflight.get(url);
    const promise = fetchData(url, allow404);
    inflight.set(url, promise);
    try {
      const data = await promise;
      cache.set(url, { time: Date.now(), data });
      return data;
    } finally {
      inflight.delete(url);
    }
  }

  function clearCache() { cache.clear(); }

  const getMatches = (opts) => request('/api/widget/matches/', { limit: 50 }, { ...opts });

  const getFixtures = (date, competition, opts = {}) => request('/api/v1/fixtures/', { date, competition, limit: 50 }, { allow404: true, ...opts });
  const getMatch = (params, opts) => {
    const q = typeof params === 'object' && params !== null ? params : { id: params };
    return request('/api/widget/match/', q, { ...opts });
  };
  const getTeam = (slug, opts) => request('/api/widget/team/', { slug, limit: 15 }, { allow404: true, ...opts });
  const getStandings = (slug, opts) => request('/api/widget/standings/', { slug }, { allow404: true, ...opts });
  const getTopScorers = (slug, opts) => request('/api/widget/topscorers/', { slug, limit: 20 }, { allow404: true, ...opts });
  const getPlayer = (slug, opts) => request('/api/widget/player/', { slug }, { allow404: true, ...opts });
  const getBracket = (slug, opts) => request('/api/widget/bracket/', { slug }, { allow404: true, ...opts });

  function pick(obj, ...paths) {
    if (obj === null || obj === undefined) return undefined;
    for (const path of paths) {
      let current = obj;
      for (const key of path.split('.')) {
        if (current === null || current === undefined) { current = undefined; break; }
        current = current[key];
      }
      if (current !== undefined && current !== null && current !== '') return current;
    }
    return undefined;
  }

  function str(value) {
    if (value === null || value === undefined) return '';
    if (typeof value === 'object') return str(pick(value, 'name', 'description', 'type', 'short', 'text', 'label', 'country'));
    return String(value);
  }

  function toNum(value) {
    if (value === null || value === undefined || value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }

  function parseDate(value) {
    if (value === null || value === undefined || value === '') return null;
    if (typeof value === 'number' || /^\d{9,13}$/.test(String(value))) {
      const n = Number(value);
      return new Date(n < 1e12 ? n * 1000 : n);
    }
    const text = String(value).trim();
    const date = new Date(text);
    if (!Number.isNaN(date.getTime())) return date;
    const hm = text.match(/^(\d{1,2}):(\d{2})$/);
    if (hm) {
      const now = new Date();
      now.setHours(Number(hm[1]), Number(hm[2]), 0, 0);
      return now;
    }
    return null;
  }

  function findArray(json, keys = []) {
    if (Array.isArray(json)) return json;
    if (!json || typeof json !== 'object') return [];
    for (const key of keys) {
      if (Array.isArray(json[key])) return json[key];
    }
    if (json.data) {
      const inner = findArray(json.data, keys);
      if (inner.length) return inner;
    }
    const firstArray = Object.values(json).find(Array.isArray);
    return firstArray || [];
  }

  function primitiveEntries(obj, skip = []) {
    const out = [];
    const humanize = (key) => key.replace(/[_-]+/g, ' ').replace(/^./, (c) => c.toUpperCase());
    const isUseful = (v) => (typeof v === 'string' && v.length > 0 && v.length <= 120 && !/^https?:\/\//i.test(v))
      || typeof v === 'number' || typeof v === 'boolean';
    if (!obj || typeof obj !== 'object') return out;
    for (const [key, value] of Object.entries(obj)) {
      if (skip.includes(key) || /(^id$|_id$|slug|logo|image|photo|img)/i.test(key)) continue;
      if (isUseful(value)) {
        out.push([humanize(key), typeof value === 'boolean' ? (value ? 'Sim' : 'Não') : value]);
      } else if (value && typeof value === 'object' && !Array.isArray(value)) {
        for (const [k2, v2] of Object.entries(value)) {
          if (/(^id$|_id$|slug|logo|image|photo|img)/i.test(k2)) continue;
          if (isUseful(v2)) out.push([`${humanize(key)} › ${humanize(k2)}`, v2]);
        }
      }
      if (out.length >= 24) break;
    }
    return out;
  }

  function asTeam(value, fallback = {}) {
    let name; let slug; let logo;
    if (value && typeof value === 'object') {
      name = str(pick(value, 'name', 'short_name', 'title')) || fallback.name;
      slug = pick(value, 'slug') || fallback.slug;
      logo = pick(value, 'logo', 'logo_url', 'image', 'badge', 'crest', 'img', 'icon') || fallback.logo;
    } else {
      name = str(value) || fallback.name;
      slug = fallback.slug;
      logo = fallback.logo;
    }
    name = name || 'A definir';
    return { name, slug: slug || null, logo: logo || null, key: slug || `n:${name}` };
  }

  function asCompetition(value, fallback = {}) {
    let name; let slug; let logo; let country; let id;
    if (value && typeof value === 'object') {
      name = str(pick(value, 'name', 'title', 'short_name')) || fallback.name;
      slug = pick(value, 'slug') || fallback.slug;
      id = pick(value, 'id') ?? fallback.id ?? null;
      logo = pick(value, 'logo', 'logo_url', 'image', 'badge', 'img', 'icon') || fallback.logo;
      country = str(pick(value, 'country', 'country_name', 'category', 'area', 'region')) || fallback.country;
    } else {
      name = str(value) || fallback.name;
      slug = fallback.slug;
      id = fallback.id ?? null;
      logo = fallback.logo;
      country = fallback.country;
    }
    if (!name && !slug) return null;
    const cleanName = name || String(slug);
    return { name: cleanName, slug: slug || null, id, logo: logo || null, country: country || '', key: slug || `n:${cleanName}` };
  }

  function parseScore(raw) {
    let home = pick(raw, 'home_score', 'homeScore', 'home_goals', 'score.home', 'scores.home', 'score.home_score');
    let away = pick(raw, 'away_score', 'awayScore', 'away_goals', 'score.away', 'scores.away', 'score.away_score');
    if (home === undefined || away === undefined) {
      const text = pick(raw, 'score', 'result');
      if (typeof text === 'string') {
        const m = text.match(/(\d+)\s*[-:–x]\s*(\d+)/i);
        if (m) { home = m[1]; away = m[2]; }
      }
    }
    return { home: toNum(home), away: toNum(away) };
  }

  function parseStatus(raw, start, hasScore) {
    const text = str(pick(raw, 'status', 'status_type', 'state', 'match_status', 'status.type', 'status.description', 'status_text')).toLowerCase();
    let status = null;
    if (pick(raw, 'is_live', 'live') === true) status = 'live';
    else if (/postpon|cancel|abandon|suspend|adiad/.test(text)) status = 'scheduled';
    else if (/finish|ended|full.?time|^ft$|after|complete|final|encerr/.test(text)) status = 'finished';
    else if (/not.?start|sched|upcoming|^ns$|pre.?match|fixture|tbd|agend/.test(text)) status = 'scheduled';
    else if (/live|in.?play|progress|1st|2nd|half|^ht$|ongoing|playing|ao vivo/.test(text)) status = 'live';

    const now = Date.now();
    const ageMs = start ? now - start.getTime() : null;
    const futureMs = start ? start.getTime() - now : null;

    if (ageMs !== null && ageMs > 4 * 60 * 60 * 1000) {
      status = 'finished';
    } else if (futureMs !== null && futureMs > 30 * 60 * 1000 && status === 'live') {

      status = 'scheduled';
    } else if (!status) {
      if (hasScore && ageMs !== null && ageMs > 3 * 60 * 60 * 1000) status = 'finished';
      else if (futureMs !== null && futureMs > 0) status = 'scheduled';
      else status = 'scheduled';  
    }
    return { status, text: str(pick(raw, 'status_text', 'status', 'status_type', 'match_status', 'status.description')) };
  }

  function normalizeMatch(raw, index = 0, fallbackCompetition = null) {
    const home = asTeam(pick(raw, 'home_team', 'homeTeam', 'home', 'teams.home', 'participants.home'), {
      name: str(pick(raw, 'home_team_name', 'home_name')),
      slug: pick(raw, 'home_team_slug', 'home_slug'),
      logo: pick(raw, 'home_logo', 'home_team_logo', 'home_badge', 'home_image'),
    });
    const away = asTeam(pick(raw, 'away_team', 'awayTeam', 'away', 'teams.away', 'participants.away'), {
      name: str(pick(raw, 'away_team_name', 'away_name')),
      slug: pick(raw, 'away_team_slug', 'away_slug'),
      logo: pick(raw, 'away_logo', 'away_team_logo', 'away_badge', 'away_image'),
    });
    const competition = asCompetition(pick(raw, 'competition', 'tournament', 'league'), {
      name: str(pick(raw, 'competition_name', 'tournament_name', 'league_name')) || (fallbackCompetition && fallbackCompetition.name),
      slug: pick(raw, 'competition_slug', 'tournament_slug', 'league_slug') || (fallbackCompetition && fallbackCompetition.slug),
      logo: pick(raw, 'competition_logo', 'tournament_logo', 'league_logo') || (fallbackCompetition && fallbackCompetition.logo),
      country: str(pick(raw, 'country', 'country_name', 'category', 'region')) || (fallbackCompetition && fallbackCompetition.country),
    });
    const start = parseDate(pick(raw, 'start_time', 'start_at', 'kickoff', 'kickoff_time', 'datetime', 'date_time', 'start_timestamp', 'timestamp', 'date', 'time'));
    const score = parseScore(raw);
    const hasScore = score.home !== null && score.away !== null;
    const { status, text } = parseStatus(raw, start, hasScore);
    const id = pick(raw, 'id', 'match_id', 'uuid');
    const slug = pick(raw, 'slug');
    const url = pick(raw, 'url', 'match_url') || null;
    const stableKey = id ?? slug ?? url ?? `${competition ? competition.key : 'comp'}:${home.key}-vs-${away.key}:${pick(raw, 'time') ?? index}`;

    return {
      key: String(stableKey),
      id: id ?? null,
      slug: slug ?? null,
      url,
      popular: Boolean(pick(raw, 'competition_popular')),
      home, away, competition, start,
      scoreHome: score.home,
      scoreAway: score.away,
      hasScore,
      status,
      statusText: text,
      minute: pick(raw, 'live_minute', 'minute', 'elapsed', 'status.minute', 'clock'),
      raw,
    };
  }

  function normalizeMatches(json, fallbackCompetition = null) {
    const arr = findArray(json, ['matches', 'data', 'results', 'events', 'fixtures']);
    const matches = [];
    arr.forEach((item, i) => {
      if (!item || typeof item !== 'object') return;
      try { matches.push(normalizeMatch(item, i, fallbackCompetition)); } catch { }
    });
    return matches;
  }

  function normalizeTeamResponse(json) {
    if (!json) return { team: asTeam(null, {}), matches: [], extras: [] };
    const obj = json && typeof json.team === 'object' ? json.team
      : (json && json.data && !Array.isArray(json.data) && typeof json.data === 'object' ? json.data : json);
    const team = asTeam(obj, {});
    const matches = findArray(json, ['matches', 'fixtures', 'events', 'results']).map((m, i) => normalizeMatch(m, i));
    return { team, matches, extras: primitiveEntries(obj, ['name']) };
  }

  function normalizeStandings(json) {
    if (!json) return [];
    const compMeta = asCompetition(json, {
      name: str(pick(json, 'competition', 'tournament', 'league')),
      slug: pick(json, 'competition_slug', 'slug'),
      logo: pick(json, 'competition_logo', 'logo'),
      country: str(pick(json, 'country', 'country_name')),
    });
    const list = findArray(json, ['tables', 'standings', 'table', 'rows', 'data', 'results']);
    const rowOf = (raw, i) => {
      const team = asTeam(pick(raw, 'team', 'club', 'participant'), {
        name: str(pick(raw, 'team_name', 'name')),
        slug: pick(raw, 'team_slug', 'slug'),
        logo: pick(raw, 'team_logo', 'logo'),
      });
      const gf = toNum(pick(raw, 'goals_for', 'gf', 'scored', 'goals_scored', 'for', 'goals.for'));
      const ga = toNum(pick(raw, 'goals_against', 'ga', 'conceded', 'goals_conceded', 'against', 'goals.against'));
      let gd = toNum(pick(raw, 'goal_difference', 'goal_diff', 'gd', 'diff'));
      if (gd === null && gf !== null && ga !== null) gd = gf - ga;
      return {
        position: toNum(pick(raw, 'position', 'rank', 'pos', 'place')) ?? i + 1,
        team,
        played: toNum(pick(raw, 'played', 'matches_played', 'games', 'mp', 'p')),
        won: toNum(pick(raw, 'won', 'wins', 'w')),
        drawn: toNum(pick(raw, 'drawn', 'draws', 'd')),
        lost: toNum(pick(raw, 'lost', 'losses', 'l')),
        gf, ga, gd,
        points: toNum(pick(raw, 'points', 'pts')),
        competition: compMeta,
      };
    };
    const nestedKey = ['rows', 'table', 'standings', 'teams'];
    const first = list[0];
    const isGrouped = first && typeof first === 'object' && nestedKey.some((k) => Array.isArray(first[k]));
    if (isGrouped) {
      return list.map((group, gi) => {
        const rows = group[nestedKey.find((k) => Array.isArray(group[k]))];
        return { name: str(pick(group, 'name', 'group', 'title')) || `Grupo ${gi + 1}`, rows: rows.map(rowOf), competition: compMeta };
      });
    }
    return list.length ? [{ name: '', rows: list.map(rowOf), competition: compMeta }] : [];
  }

  function normalizeScorers(json, competition = null) {
    if (!json) return [];
    const list = findArray(json, ['topscorers', 'top_scorers', 'scorers', 'players', 'data', 'results']);
    return list.map((raw, i) => {
      const playerRaw = pick(raw, 'player');
      const name = str(pick(raw, 'player.name', 'player_name', 'name')) || (typeof playerRaw === 'string' ? playerRaw : '');
      const slug = pick(raw, 'player.slug', 'player_slug', 'slug') || null;
      const team = asTeam(pick(raw, 'team', 'club'), {
        name: str(pick(raw, 'team_name', 'player.team')),
        slug: pick(raw, 'team_slug'),
        logo: pick(raw, 'team_logo'),
      });
      return {
        key: slug || `n:${name}`,
        name: name || 'Jogador',
        slug,
        photo: pick(raw, 'player.photo', 'player.image', 'player.logo', 'player.img', 'photo', 'image', 'img') || null,
        team: team.name === 'A definir' ? null : team,
        goals: toNum(pick(raw, 'goals', 'goals_scored', 'scored', 'value', 'count', 'total')),
        assists: toNum(pick(raw, 'assists', 'assist')),
        position: i + 1,
        competition,
      };
    }).filter((p) => p.name !== 'Jogador' || p.slug);
  }

  function normalizeBracketMatches(json, fallbackCompetition = null) {
    if (!json) return [];
    const matches = [];
    const walk = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(walk); return; }
      const hasTeams = pick(node, 'home_team', 'home', 'away_team', 'away', 'home_name', 'away_name');
      if (hasTeams) matches.push(normalizeMatch(node, matches.length, fallbackCompetition));
      Object.values(node).forEach((v) => { if (v && typeof v === 'object') walk(v); });
    };
    walk(json);
    return matches;
  }

  function normalizePlayerResponse(json) {
    if (!json) return { name: '', photo: null, team: null, extras: [] };
    const obj = json && typeof json.player === 'object' ? json.player
      : (json && json.data && !Array.isArray(json.data) && typeof json.data === 'object' ? json.data : json);
    const teamRaw = pick(obj, 'team', 'club', 'current_team');
    return {
      name: str(pick(obj, 'name', 'full_name', 'player_name')),
      photo: pick(obj, 'photo', 'image', 'img', 'photo_url', 'logo') || null,
      team: teamRaw ? asTeam(teamRaw) : null,
      extras: primitiveEntries(obj, ['name']),
    };
  }

  function normalizeMatchDetail(json) {
    const obj = json && typeof json.match === 'object' && !Array.isArray(json.match) ? json.match
      : (json && json.data && !Array.isArray(json.data) && typeof json.data === 'object' ? json.data : json);
    const events = findArrayStrict(obj, ['events', 'incidents', 'timeline']);
    const stats = pick(obj, 'statistics', 'stats');
    const lineups = pick(obj, 'lineups', 'lineup');
    return {
      match: normalizeMatch(obj),
      events: events.map((e) => ({
        minute: str(pick(e, 'minute', 'time', 'elapsed')),
        type: str(pick(e, 'type', 'event', 'incident_type', 'name')),
        player: str(pick(e, 'player.name', 'player', 'player_name')),
        team: str(pick(e, 'team.name', 'team', 'team_name', 'side')),
      })),
      stats: normalizeStats(stats),
      lineups,
      extras: primitiveEntries(obj, ['home_score', 'away_score']),
    };
  }

  function findArrayStrict(obj, keys) {
    for (const k of keys) if (obj && Array.isArray(obj[k])) return obj[k];
    return [];
  }

  function normalizeStats(stats) {
    if (Array.isArray(stats)) {
      return stats.map((s) => ({
        label: str(pick(s, 'name', 'label', 'type', 'title')),
        home: pick(s, 'home', 'home_value'),
        away: pick(s, 'away', 'away_value'),
      })).filter((s) => s.label && s.home !== undefined && s.away !== undefined);
    }
    if (stats && typeof stats === 'object') {
      return Object.entries(stats)
        .filter(([, v]) => v && typeof v === 'object' && 'home' in v && 'away' in v)
        .map(([label, v]) => ({ label: label.replace(/[_-]+/g, ' '), home: v.home, away: v.away }));
    }
    return [];
  }

  return {
    clearCache,
    getMatches, getFixtures, getMatch, getTeam, getStandings, getTopScorers, getPlayer, getBracket,
    normalizeMatches, normalizeMatch, normalizeTeamResponse, normalizeStandings,
    normalizeScorers, normalizeBracketMatches, normalizePlayerResponse, normalizeMatchDetail,
  };
})();

const Champions = (() => {
  const norm = (s) => String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

  const COUNTRY = {
    europe: /\b(europe|europa|uefa|world|international|mundo)\b/,
  };

  const NOT_SENIOR = /\b(women|femin|femen|youth|juvenil|junior|reserv|amateur|amistos|friendl|u ?\d{2}|sub ?\d{2})\b/;

  const CATALOG = [
    {
      id: 'champions', label: 'UEFA Champions League',
      slugs: ['uefa-champions-league', 'champions-league'],
      names: /\b(champions league|liga dos campeoes|liga de campeones|uefa champions)\b/,
      exclude: /\b(afc|caf|concacaf|conmebol|ofc|asian|africa|arab|gulf|oceania|qualif|women|femin|youth|juvenil|u ?\d{2})\b/,
      hint: /\b(uefa|europe|europa)\b/,
    },
  ];

  function classify(competition) {
    if (!competition) return null;
    const entry = CATALOG[0];
    const name = norm(competition.name);
    const country = norm(competition.country);
    const slug = norm(competition.slug);
    if (NOT_SENIOR.test(name) || NOT_SENIOR.test(country)) return null;
    if (!entry.names.test(name) && !entry.names.test(slug)) return null;
    if (entry.exclude.test(name) || entry.exclude.test(slug)) return null;
    if (country ? !COUNTRY.europe.test(country) : !entry.hint.test(`${name} ${slug}`)) return null;
    return entry;
  }

  function tag(match) {
    match.pc = classify(match.competition);
    return match.pc;
  }

  return { CATALOG, classify, tag };
})();

const state = {
  matches: [],
  matchesLoaded: false,
  matchIndex: new Map(),
  resolvedSlugs: new Map(),  
  standingsByEntry: new Map(),
  scorers: [],
  scorersLoaded: false,
  scorersByComp: new Map(),
  enriched: false,
  pages: { matches: 1, teams: 1, players: 1 },
  token: 0,
};

let loadPromise = null;

const curated = () => state.matches;
const isPriorityMatch = (match) => !!(match && CUR.tag(match));

function registerMatches(list) {
    list.forEach((m) => state.matchIndex.set(m.key, m));
}

function addPriorityMatches(list) {
    const known = new Set(state.matches.map((m) => m.key));
    let added = 0;
    for (const rawM of list) {
      const m = { ...rawM };
      CUR.tag(m);
      if (!m.pc) continue;
      if (!known.has(m.key)) {
        known.add(m.key);
        state.matches.push(m);
        registerMatches([m]);
        added += 1;
      }
    }
    if (added > 0) state.matches.sort(byStart);
    return added;
}

async function resolveCompetitionSlug(entry, force = false) {
    if (!force && state.resolvedSlugs.has(entry.id)) return state.resolvedSlugs.get(entry.id);
    const fromMatches = state.matches.find((m) => m.pc && m.pc.id === entry.id && m.competition && m.competition.slug);
    const candidates = [
      ...(fromMatches ? [fromMatches.competition.slug] : []),
      ...(entry.slugs || []),
    ].filter((v, i, arr) => v && arr.indexOf(v) === i);

    for (const slug of candidates) {
      const [st, sc] = await Promise.all([
        API.getStandings(slug, { force }).catch(() => null),
        API.getTopScorers(slug, { force }).catch(() => null),
      ]);
      const tables = st ? API.normalizeStandings(st) : [];
      const scorers = sc ? API.normalizeScorers(sc, { name: entry.label, slug, key: entry.id }) : [];
      if (tables.length) state.standingsByEntry.set(entry.id, tables);
      if (scorers.length) state.scorersByComp.set(entry.id, scorers);
      if (tables.length || scorers.length) {
        state.resolvedSlugs.set(entry.id, slug);
        return slug;
      }
    }

    const fallbackSlug = candidates[0] || null;
    if (fallbackSlug) state.resolvedSlugs.set(entry.id, fallbackSlug);
    return fallbackSlug;
}

async function enrichPriorityData(force = false) {
    if (state.enriched && !force) return 0;
    const entry = CUR.CATALOG[0];
    const slug = await resolveCompetitionSlug(entry, force);
    let added = 0;
    if (slug) {
      const bracket = await API.getBracket(slug, { force }).catch(() => null);
      if (bracket) {
        const matches = API.normalizeBracketMatches(bracket, { name: entry.label, slug, country: 'Europe' });
        added = addPriorityMatches(matches);
      }
    }
    state.enriched = true;
    return added;
}

async function loadMatches(force = false) {
    if (state.matchesLoaded && !force) return state.matches;
    if (loadPromise && !force) return loadPromise;

    loadPromise = (async () => {

      const comp = CUR.CATALOG[0];
      const slug = state.resolvedSlugs.get(comp.id) || comp.slugs[0];
      const fallbackCompetition = { name: comp.label, slug, country: 'Europe', logo: null };

      const generalPromise = API.getMatches({ force }).catch(error => ({ __error: error }));

      const dates = Array.from({ length: 38 }, (_, i) => utcDateKey(i - 7));
      const fixtureResults = [];
      for (let i = 0; i < dates.length; i += 4) {
        const batch = dates.slice(i, i + 4);
        const responses = await Promise.all(batch.map((date) =>
          API.getFixtures(date, slug, { force }).catch((error) => ({ __error: error, date }))
        ));
        fixtureResults.push(...responses);
      }

      const generalJson = await generalPromise;
      if (generalJson && generalJson.__error && fixtureResults.every(r => r && r.__error)) {
        throw new Error('Não foi possível consultar as partidas na SportScore. Tente novamente.');
      }
      const generalMatches = generalJson && !generalJson.__error ? API.normalizeMatches(generalJson) : [];
      const fixtureMatches = fixtureResults
        .filter((r) => r && !r.__error)
        .flatMap((r) => API.normalizeMatches(r, fallbackCompetition));

      const verifiedFixtures = fixtureMatches.filter((m) => {
        const rawComp = m.raw && (m.raw.competition || m.raw.tournament || m.raw.league);
        if (!rawComp) return true;
        const rawSlug = typeof rawComp === 'object' ? (rawComp.slug || rawComp.competition_slug) : '';
        const rawName = typeof rawComp === 'object' ? (rawComp.name || rawComp.title) : rawComp;
        if (rawSlug && String(rawSlug).toLowerCase() !== slug.toLowerCase()) return false;
        if (rawName && !/champions league|uefa champions/i.test(String(rawName))) return false;
        return true;
      });

      state.matches = [];
      state.matchIndex.clear();

      addPriorityMatches([...verifiedFixtures, ...generalMatches]);
      state.matches.sort(byStart);
      state.matchesLoaded = true;
      return state.matches;
    })().finally(() => { loadPromise = null; });

    return loadPromise;
}

function getChampions() {
  const entry = CUR.CATALOG[0];
  return { entry, key: entry.id, name: entry.label };
}

function getTeams(source = state.matches) {
    const map = new Map();
    source.forEach((m) => {
      if (!m.pc) return;
      [m.home, m.away].forEach((t) => {
        if (t.name === 'A definir') return;
        if (!map.has(t.key)) map.set(t.key, { ...t, count: 0 });
        const entry = map.get(t.key);
        entry.count += 1;
        if (!entry.logo && t.logo) entry.logo = t.logo;
      });
    });
    state.standingsByEntry.forEach((tables) => {
      tables.forEach((g) => g.rows.forEach((r) => {
        const t = r.team;
        if (!t || t.name === 'A definir') return;
        if (!map.has(t.key)) map.set(t.key, { ...t, count: 0 });
        const entry = map.get(t.key);
        if (!entry.logo && t.logo) entry.logo = t.logo;
      }));
    });
    return [...map.values()];
}

async function loadScorers(force = false) {
    if (state.scorersLoaded && !force) return state.scorers;
    await loadMatches(force);
    await enrichPriorityData(force);

    const all = [];
    state.scorersByComp.forEach((list) => all.push(...list));

    const entriesToCheck = CUR.CATALOG.filter((c) => !state.scorersByComp.has(c.id));
    if (entriesToCheck.length) {
      for (const entry of entriesToCheck) {
        const slug = await resolveCompetitionSlug(entry, force);
        if (!slug || state.scorersByComp.has(entry.id)) continue;
        const sc = await API.getTopScorers(slug, { force }).catch(() => null);
        const list = API.normalizeScorers(sc, { name: entry.label, slug, key: entry.id });
        state.scorersByComp.set(entry.id, list);
        all.push(...list);
      }
    }

    const allowed = new Set(CUR.CATALOG.map((c) => c.id));
    const unique = new Map();
    all.filter((p) => p && p.competition && allowed.has(p.competition.key))
      .forEach((p) => { if (!unique.has(p.key)) unique.set(p.key, p); });
    state.scorers = [...unique.values()];
    state.scorersLoaded = true;
    return state.scorers;
}
