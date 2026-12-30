// =========================================================
// js/odds.js – Predikční model 2.0 (Opponent-Adjusted Solver, GK, Kurzy)
// =========================================================

const ODDS_STATE = {
  initialized: false,
  homeTeam: '',
  awayTeam: '',
  showComparison: true,
  showOdds: false,
  useGK: true,
  homeGK: 'AUTO',
  awayGK: 'AUTO',
  useRating: true,
  ratingWeight: 0.05,
  usePressing: true,
  pressingWeight: 0.05,
  useH2H: true,
  h2hWeight: 0.15,
  homeFormation: 'AUTO',
  awayFormation: 'AUTO',
  tsOdds: { home: '', draw: '', away: '' }
};

const ODDS_FAV_MAX_ODD = 2.30; // pod 2.30 = favorit (+5 p.b.), 2.30+ = outsider/remíza (+12 p.b.)
const ODDS_FAV_THRESHOLD = 0.05;
const ODDS_DOG_THRESHOLD = 0.12;

function oddsEsc(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function oddsNum(obj, keys) {
  if (!obj) return null;
  for (const k of keys) {
    if (obj[k] !== undefined && obj[k] !== null && obj[k] !== '') {
      const v = parseFloat(String(obj[k]).replace(',', '.'));
      if (!isNaN(v)) return v;
    }
  }
  return null;
}

function oddsClamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

// Měkký strop na extrémní zápasy (červená karta / debakl 7:0 nerozbije půl sezony)
function oddsSoftCap(val, cap = 3.0, slope = 0.4) {
  if (val === null || val === undefined || isNaN(val)) return 0;
  return val > cap ? cap + slope * (val - cap) : Math.max(0, val);
}

function oddsGetAllTeams() {
  const set = new Set();
  (ALL_MATCHES || []).forEach(m => { if (m.team) set.add(m.team); });
  (FACR_MATCHES || []).forEach(m => {
    if (m['Home']) set.add(getTeamName(m['Home']));
    if (m['Away']) set.add(getTeamName(m['Away']));
  });
  return [...set].filter(Boolean).sort();
}

function oddsExtractScheme(m) {
  const raw = m['Scheme'] || m['scheme'] || m['Formation'] || m['formation'];
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.split('(')[0].trim();
  return (cleaned && cleaned !== '-') ? cleaned : null;
}

// Sjednocený seznam zápasů týmu (Wyscout xG + FAČR góly pro chybějící zápasy)
function oddsBuildTeamSchedule(teamName) {
  if (!teamName) return [];
  const wyscout = (ALL_MATCHES || []).filter(m => m.team === teamName);
  const usedWyscout = new Set();
  const list = [];

  (FACR_MATCHES || []).forEach(fm => {
    if (!fm['Score'] || !String(fm['Score']).includes(':')) return;
    const home = getTeamName(fm['Home']);
    const away = getTeamName(fm['Away']);
    if (home !== teamName && away !== teamName) return;

    const isHome = home === teamName ? 1 : 0;
    const opp = isHome ? away : home;
    const rawScore = String(fm['Score']).split('(')[0].replace(/[^\d:]/g, '');
    const [hgStr, agStr] = rawScore.split(':');
    const hg = parseInt(hgStr, 10);
    const ag = parseInt(agStr, 10);
    if (isNaN(hg) || isNaN(ag)) return;

    const goals = isHome ? hg : ag;
    const goalsAgainst = isHome ? ag : hg;

    const wIdx = wyscout.findIndex((wm, idx) => !usedWyscout.has(idx) && wm.opponent === opp && wm.isHome === isHome);
    if (wIdx !== -1) {
      usedWyscout.add(wIdx);
      const wm = wyscout[wIdx];
      list.push({
        date: wm.date || fm['Date'] || '',
        ts: parseCzDate(wm.date || fm['Date'] || ''),
        opponent: opp,
        isHome,
        goals: wm.goals != null ? Number(wm.goals) : goals,
        goalsAgainst: wm.goalsAgainst != null ? Number(wm.goalsAgainst) : goalsAgainst,
        xg: Number(wm.xg),
        xga: Number(wm.xga),
        hasWyscout: !isNaN(Number(wm.xg)) && !isNaN(Number(wm.xga)),
        scheme: oddsExtractScheme(wm),
        raw: wm
      });
    } else {
      list.push({
        date: fm['Date'] || '',
        ts: parseCzDate(fm['Date'] || ''),
        opponent: opp,
        isHome,
        goals,
        goalsAgainst,
        xg: null,
        xga: null,
        hasWyscout: false,
        scheme: null,
        raw: null
      });
    }
  });

  wyscout.forEach((wm, idx) => {
    if (usedWyscout.has(idx)) return;
    list.push({
      date: wm.date || '',
      ts: parseCzDate(wm.date || ''),
      opponent: wm.opponent || '',
      isHome: wm.isHome ? 1 : 0,
      goals: Number(wm.goals) || 0,
      goalsAgainst: Number(wm.goalsAgainst) || 0,
      xg: Number(wm.xg),
      xga: Number(wm.xga),
      hasWyscout: !isNaN(Number(wm.xg)) && !isNaN(Number(wm.xga)),
      scheme: oddsExtractScheme(wm),
      raw: wm
    });
  });

  return list.sort((a, b) => b.ts - a.ts);
}

// =========================================================
// TABULKA & HYBRIDNÍ xPTS PRO CELOU LIGU
// =========================================================

function oddsComputeLeagueStandings() {
  const teams = {};
  oddsGetAllTeams().forEach(name => {
    teams[name] = { name, z: 0, pts: 0, gf: 0, ga: 0, xpts: 0 };
  });

  const poisson = (k, lam) => {
    let p = Math.exp(-lam);
    for (let i = 1; i <= k; i++) p *= (lam / i);
    return p;
  };

  (FACR_MATCHES || []).forEach(m => {
    if (!m['Score'] || !String(m['Score']).includes(':')) return;
    const homeName = getTeamName(m['Home']);
    const awayName = getTeamName(m['Away']);
    const rawScore = String(m['Score']).split('(')[0].replace(/[^\d:]/g, '');
    const [hgStr, agStr] = rawScore.split(':');
    const hg = parseInt(hgStr, 10);
    const ag = parseInt(agStr, 10);
    if (isNaN(hg) || isNaN(ag)) return;

    if (!teams[homeName]) teams[homeName] = { name: homeName, z: 0, pts: 0, gf: 0, ga: 0, xpts: 0 };
    if (!teams[awayName]) teams[awayName] = { name: awayName, z: 0, pts: 0, gf: 0, ga: 0, xpts: 0 };

    teams[homeName].z++;
    teams[homeName].gf += hg;
    teams[homeName].ga += ag;
    teams[awayName].z++;
    teams[awayName].gf += ag;
    teams[awayName].ga += hg;

    const hAct = hg > ag ? 3 : (hg === ag ? 1 : 0);
    const aAct = ag > hg ? 3 : (hg === ag ? 1 : 0);
    teams[homeName].pts += hAct;
    teams[awayName].pts += aAct;

    const wMatch = (ALL_MATCHES || []).find(wm => wm.team === homeName && wm.opponent === awayName && wm.isHome === 1);
    if (wMatch && !isNaN(Number(wMatch.xg)) && !isNaN(Number(wMatch.xga))) {
      let hWin = 0, draw = 0, aWin = 0;
      const xgH = Number(wMatch.xg), xgA = Number(wMatch.xga);
      for (let h = 0; h <= 8; h++) {
        const pH = poisson(h, xgH);
        for (let a = 0; a <= 8; a++) {
          const prob = pH * poisson(a, xgA);
          if (h > a) hWin += prob;
          else if (h === a) draw += prob;
          else aWin += prob;
        }
      }
      const tot = hWin + draw + aWin || 1;
      teams[homeName].xpts += ((hWin / tot) * 3) + (draw / tot);
      teams[awayName].xpts += ((aWin / tot) * 3) + (draw / tot);
    } else {
      teams[homeName].xpts += hAct;
      teams[awayName].xpts += aAct;
    }
  });

  const arr = Object.values(teams).filter(t => t.z > 0);
  const byPts = [...arr].sort((a, b) => (b.pts - a.pts) || ((b.gf - b.ga) - (a.gf - a.ga)) || (b.gf - a.gf));
  const byXPts = [...arr].sort((a, b) => (b.xpts - a.xpts) || (b.pts - a.pts));

  const map = {};
  byPts.forEach((t, i) => { map[t.name] = { ...t, rank: i + 1, xptsRank: 0 }; });
  byXPts.forEach((t, i) => { if (map[t.name]) map[t.name].xptsRank = i + 1; });

  return map;
}

// =========================================================
// ITERATIVNÍ SOLVER (OPPONENT-ADJUSTED ATTACK & DEFENSE)
// =========================================================

function oddsSolveLeagueStrengths() {
  const teams = oddsGetAllTeams();
  const allWy = (ALL_MATCHES || []).filter(m => !isNaN(Number(m.xg)) && !isNaN(Number(m.xga)));
  const mu = allWy.length
    ? allWy.reduce((s, m) => s + oddsSoftCap(Number(m.xg)), 0) / allWy.length
    : 1.45;

  const homeWy = allWy.filter(m => m.isHome === 1);
  const awayWy = allWy.filter(m => m.isHome === 0);
  let homeAdv = 1.12;
  if (homeWy.length >= 10 && awayWy.length >= 10) {
    const hAvg = homeWy.reduce((s, m) => s + oddsSoftCap(Number(m.xg)), 0) / homeWy.length;
    const aAvg = awayWy.reduce((s, m) => s + oddsSoftCap(Number(m.xg)), 0) / awayWy.length;
    if (aAvg > 0.2) homeAdv = oddsClamp(hAvg / aAvg, 1.03, 1.25);
  }

  // Sestavíme rozpis pro všechny týmy a najdeme nejnovější datum v lize
  const schedules = {};
  let latestTs = 0;
  teams.forEach(t => {
    const sched = oddsBuildTeamSchedule(t);
    schedules[t] = sched;
    sched.forEach(m => { if (m.ts > latestTs) latestTs = m.ts; });
  });
  if (!latestTs) latestTs = Date.now();

  const XI = 0.0045;
  const PRIOR_W = 2.0;
  const sqrtHA = Math.sqrt(homeAdv);

  // Předpočítáme vážené a zastropované hodnoty pro každý zápas (80 % xG + 20 % góly)
  const teamObs = {};
  const coverage = {};
  teams.forEach(t => {
    let wyCount = 0, fallbackCount = 0;
    teamObs[t] = (schedules[t] || []).map(m => {
      const daysAgo = m.ts > 0 ? Math.max(0, (latestTs - m.ts) / 86400000) : 60;
      const timeW = Math.exp(-XI * daysAgo);

      let effFor, effAgainst, srcW;
      if (m.hasWyscout) {
        const capXg = oddsSoftCap(m.xg);
        const capXga = oddsSoftCap(m.xga);
        const capGf = oddsSoftCap(m.goals);
        const capGa = oddsSoftCap(m.goalsAgainst);
        effFor = 0.80 * capXg + 0.20 * capGf;
        effAgainst = 0.80 * capXga + 0.20 * capGa;
        srcW = 1.0;
        wyCount++;
      } else {
        const capGf = oddsSoftCap(m.goals);
        const capGa = oddsSoftCap(m.goalsAgainst);
        effFor = 0.75 * capGf + 0.25 * mu;
        effAgainst = 0.75 * capGa + 0.25 * mu;
        srcW = 0.6;
        fallbackCount++;
      }

      return {
        opp: m.opponent,
        venueMult: m.isHome === 1 ? sqrtHA : (1 / sqrtHA),
        w: timeW * srcW,
        effFor,
        effAgainst
      };
    });
    coverage[t] = { wyCount, fallbackCount };
  });

  // Inicializace sil na 1.0
  const atk = {};
  const def = {};
  teams.forEach(t => { atk[t] = 1.0; def[t] = 1.0; });

  // 15 iterací pro kalibraci podle síly soupeřů
  for (let iter = 0; iter < 15; iter++) {
    const nextAtk = {};
    const nextDef = {};

    teams.forEach(t => {
      let numA = PRIOR_W * mu;
      let denA = PRIOR_W * mu;
      let numD = PRIOR_W * mu;
      let denD = PRIOR_W * mu;

      teamObs[t].forEach(obs => {
        const oppDef = def[obs.opp] || 1.0;
        const oppAtk = atk[obs.opp] || 1.0;
        numA += obs.w * obs.effFor;
        denA += obs.w * mu * oppDef * obs.venueMult;
        numD += obs.w * obs.effAgainst;
        denD += obs.w * mu * oppAtk / obs.venueMult;
      });

      nextAtk[t] = oddsClamp(denA > 0 ? numA / denA : 1.0, 0.35, 2.50);
      nextDef[t] = oddsClamp(denD > 0 ? numD / denD : 1.0, 0.35, 2.50);
    });

    // Normalizace ligového průměru zpět na 1.0
    const meanAtk = teams.length ? teams.reduce((s, t) => s + nextAtk[t], 0) / teams.length : 1;
    const meanDef = teams.length ? teams.reduce((s, t) => s + nextDef[t], 0) / teams.length : 1;
    teams.forEach(t => {
      atk[t] = nextAtk[t] / (meanAtk || 1);
      def[t] = nextDef[t] / (meanDef || 1);
    });
  }

  return { mu, homeAdv, atk, def, coverage, schedules };
}

// =========================================================
// BRANKÁŘI (PREVENTED GOALS / 90 + SHRINKAGE)
// =========================================================

function oddsGetTeamGKs(teamName) {
  if (!teamName || !PLAYERS_DATA) return [];
  return PLAYERS_DATA
    .filter(p => {
      if (typeof matchesCurrentCategory === 'function' && !matchesCurrentCategory(p)) return false;
      const t = String(p['Team'] || p['Team within selected timeframe'] || p['team'] || '').trim();
      if (t !== teamName) return false;
      const pos = String(p['Position'] || p.OriginalPosition || p.Pozice || '').toUpperCase();
      return p.ratingGroup === 'GK' || pos.includes('GK');
    })
    .map(p => {
      const mins = parseInt(p['Minutes played'] || p['Minutes Played'] || p['Minutes']) || 0;
      let prev = oddsNum(p, ['Prevented goals per 90_GK', 'Prevented goals per 90']);
      if (prev !== null && Math.abs(prev) > 10) prev = prev / 1000;
      const saveRate = oddsNum(p, ['Save rate %_GK', 'Save rate, %_GK', 'Save rate %', 'Save rate, %']);
      return {
        name: p.Player || 'Neznámý GK',
        mins,
        prevPer90: prev !== null ? prev : 0,
        hasPrev: prev !== null,
        saveRate
      };
    })
    .sort((a, b) => b.mins - a.mins);
}

function oddsPopulateGKSelects() {
  const fill = (selectId, teamName, currentVal) => {
    const sel = document.getElementById(selectId);
    if (!sel) return;
    const gks = oddsGetTeamGKs(teamName);
    let html = `<option value="AUTO">${gks.length ? `Jednička: ${oddsEsc(gks[0].name)} (${gks[0].mins}' · ${gks[0].prevPer90 >= 0 ? '+' : ''}${gks[0].prevPer90.toFixed(2)})` : 'Automaticky (bez dat GK)'}</option>`;
    html += `<option value="NONE">Bez brankářské korekce (průměr ligy)</option>`;
    gks.forEach(g => {
      const sign = g.prevPer90 >= 0 ? '+' : '';
      html += `<option value="${oddsEsc(g.name)}">${oddsEsc(g.name)} (${g.mins}' · Prev. ${sign}${g.prevPer90.toFixed(2)}/90)</option>`;
    });
    sel.innerHTML = html;
    const validVals = ['AUTO', 'NONE', ...gks.map(g => g.name)];
    sel.value = validVals.includes(currentVal) ? currentVal : 'AUTO';
  };

  fill('odds-home-gk', ODDS_STATE.homeTeam, ODDS_STATE.homeGK);
  fill('odds-away-gk', ODDS_STATE.awayTeam, ODDS_STATE.awayGK);
}

function oddsGetGKModifier(teamName, chosenGK, mu) {
  if (!ODDS_STATE.useGK || chosenGK === 'NONE') return { mult: 1.0, label: null };
  const gks = oddsGetTeamGKs(teamName);
  if (!gks.length) return { mult: 1.0, label: null };

  const gk = chosenGK === 'AUTO' ? gks[0] : (gks.find(g => g.name === chosenGK) || gks[0]);
  if (!gk || !gk.hasPrev || gk.mins < 90) return { mult: 1.0, label: null };

  // Silné tlumení k nule u menšího vzorku minut (900 min = 50 % váha)
  const shrink = gk.mins / (gk.mins + 900);
  const effPrev = shrink * gk.prevPer90;
  // Kladný prevented goals snižuje soupeřovo očekávané xG, max ±8 %
  const mult = oddsClamp(1 - (effPrev / (mu || 1.45)), 0.92, 1.08);
  return {
    mult,
    label: `${gk.name} (${gk.mins}', Prev. ${gk.prevPer90 >= 0 ? '+' : ''}${gk.prevPer90.toFixed(2)} → ${mult.toFixed(2)}×)`
  };
}

// =========================================================
// INICIALIZACE A OVLÁDÁNÍ UI
// =========================================================

window.initOddsTab = function() {
  const homeSel = document.getElementById('odds-home-select');
  const awaySel = document.getElementById('odds-away-select');
  if (!homeSel || !awaySel) return;

  const teams = oddsGetAllTeams();
  if (teams.length === 0) return;

  const prevHome = ODDS_STATE.homeTeam || homeSel.value;
  const prevAway = ODDS_STATE.awayTeam || awaySel.value;

  homeSel.innerHTML = teams.map(t => `<option value="${oddsEsc(t)}">${oddsEsc(t)}</option>`).join('');
  awaySel.innerHTML = teams.map(t => `<option value="${oddsEsc(t)}">${oddsEsc(t)}</option>`).join('');

  const headerOpp = document.getElementById('global-opponent')?.value || '';
  const defaultHome = teams.includes(prevHome) ? prevHome : (teams.includes(CONFIG.primaryTeam) ? CONFIG.primaryTeam : teams[0]);
  const defaultAway = (teams.includes(prevAway) && prevAway !== defaultHome)
    ? prevAway
    : (teams.includes(headerOpp) && headerOpp !== defaultHome
      ? headerOpp
      : (teams.find(t => t !== defaultHome) || defaultHome));

  ODDS_STATE.homeTeam = defaultHome;
  ODDS_STATE.awayTeam = defaultAway;
  homeSel.value = defaultHome;
  awaySel.value = defaultAway;
  ODDS_STATE.initialized = true;

  oddsPopulateFormationSelects();
  oddsPopulateGKSelects();
  oddsRecalculateAll();
};

window.onOddsTeamChange = function() {
  ODDS_STATE.homeTeam = document.getElementById('odds-home-select')?.value || '';
  ODDS_STATE.awayTeam = document.getElementById('odds-away-select')?.value || '';
  ODDS_STATE.homeFormation = 'AUTO';
  ODDS_STATE.awayFormation = 'AUTO';
  ODDS_STATE.homeGK = 'AUTO';
  ODDS_STATE.awayGK = 'AUTO';
  oddsPopulateFormationSelects();
  oddsPopulateGKSelects();
  oddsRecalculateAll();
};

window.swapOddsTeams = function() {
  const h = ODDS_STATE.homeTeam;
  ODDS_STATE.homeTeam = ODDS_STATE.awayTeam;
  ODDS_STATE.awayTeam = h;
  const homeSel = document.getElementById('odds-home-select');
  const awaySel = document.getElementById('odds-away-select');
  if (homeSel) homeSel.value = ODDS_STATE.homeTeam;
  if (awaySel) awaySel.value = ODDS_STATE.awayTeam;
  ODDS_STATE.homeFormation = 'AUTO';
  ODDS_STATE.awayFormation = 'AUTO';
  ODDS_STATE.homeGK = 'AUTO';
  ODDS_STATE.awayGK = 'AUTO';
  oddsPopulateFormationSelects();
  oddsPopulateGKSelects();
  oddsRecalculateAll();
};

window.toggleOddsComparison = function() {
  ODDS_STATE.showComparison = !ODDS_STATE.showComparison;
  const box = document.getElementById('odds-comparison-section');
  const btn = document.getElementById('btn-toggle-odds-comparison');
  if (box) box.classList.toggle('hidden', !ODDS_STATE.showComparison);
  if (btn) btn.textContent = ODDS_STATE.showComparison ? 'Skrýt porovnání týmů' : 'Zobrazit porovnání týmů';
};

window.toggleOddsBettingSection = function() {
  const chk = document.getElementById('odds-show-betting-toggle');
  ODDS_STATE.showOdds = Boolean(chk?.checked);
  const box = document.getElementById('odds-betting-section');
  if (box) box.classList.toggle('hidden', !ODDS_STATE.showOdds);
  if (ODDS_STATE.showOdds) oddsRecalculateAll();
};

window.onOddsControlsChange = function() {
  ODDS_STATE.useGK = Boolean(document.getElementById('odds-use-gk')?.checked);
  ODDS_STATE.homeGK = document.getElementById('odds-home-gk')?.value || 'AUTO';
  ODDS_STATE.awayGK = document.getElementById('odds-away-gk')?.value || 'AUTO';

  ODDS_STATE.useRating = Boolean(document.getElementById('odds-use-rating')?.checked);
  ODDS_STATE.ratingWeight = parseFloat(document.getElementById('odds-rating-weight')?.value) || 0;
  ODDS_STATE.usePressing = Boolean(document.getElementById('odds-use-pressing')?.checked);
  ODDS_STATE.pressingWeight = parseFloat(document.getElementById('odds-pressing-weight')?.value) || 0;
  ODDS_STATE.useH2H = Boolean(document.getElementById('odds-use-h2h')?.checked);
  ODDS_STATE.h2hWeight = parseFloat(document.getElementById('odds-h2h-weight')?.value) || 0;
  ODDS_STATE.homeFormation = document.getElementById('odds-home-formation')?.value || 'AUTO';
  ODDS_STATE.awayFormation = document.getElementById('odds-away-formation')?.value || 'AUTO';

  const rVal = document.getElementById('odds-rating-weight-val');
  const pVal = document.getElementById('odds-pressing-weight-val');
  const hVal = document.getElementById('odds-h2h-weight-val');
  if (rVal) rVal.textContent = ODDS_STATE.ratingWeight.toFixed(2);
  if (pVal) pVal.textContent = `${Math.round(ODDS_STATE.pressingWeight * 100)} %`;
  if (hVal) hVal.textContent = `${Math.round(ODDS_STATE.h2hWeight * 100)} %`;

  oddsRecalculateAll();
};

window.onTipsportOddsInput = function() {
  ODDS_STATE.tsOdds = {
    home: document.getElementById('ts-odd-home')?.value || '',
    draw: document.getElementById('ts-odd-draw')?.value || '',
    away: document.getElementById('ts-odd-away')?.value || ''
  };
  oddsRecalculateAll();
};

function oddsGetFormationsMap(teamName) {
  const map = {};
  (ALL_MATCHES || []).filter(m => m.team === teamName).forEach(m => {
    const f = oddsExtractScheme(m) || 'Neznámá';
    if (!map[f]) map[f] = { count: 0, xg: 0, xga: 0 };
    map[f].count++;
    map[f].xg += Number(m.xg) || 0;
    map[f].xga += Number(m.xga) || 0;
  });
  return Object.entries(map)
    .map(([name, d]) => ({ name, count: d.count, xg: d.xg / d.count, xga: d.xga / d.count }))
    .sort((a, b) => b.count - a.count);
}

function oddsPopulateFormationSelects() {
  const fill = (selectId, teamName, currentVal) => {
    const sel = document.getElementById(selectId);
    if (!sel) return;
    const forms = oddsGetFormationsMap(teamName).filter(f => f.name !== 'Neznámá');
    sel.innerHTML = `<option value="AUTO">Automaticky (celá sezona)</option>` +
      forms.map(f => `<option value="${oddsEsc(f.name)}">${oddsEsc(f.name)} (${f.count} z. · xG ${f.xg.toFixed(2)} / xGA ${f.xga.toFixed(2)})</option>`).join('');
    sel.value = forms.some(f => f.name === currentVal) ? currentVal : 'AUTO';
  };
  fill('odds-home-formation', ODDS_STATE.homeTeam, ODDS_STATE.homeFormation);
  fill('odds-away-formation', ODDS_STATE.awayTeam, ODDS_STATE.awayFormation);
}

// =========================================================
// 1. POROVNÁNÍ TÝMŮ (Tabulka/xPTS, 10 statistik, Top 7 od 600', Formace, D/V)
// =========================================================

function oddsComputeTeamSnapshot(teamName, standingsMap, solver) {
  const wyMatches = (ALL_MATCHES || []).filter(m => m.team === teamName);
  const fullSched = solver?.schedules?.[teamName] || oddsBuildTeamSchedule(teamName);

  const avgOf = (arr, getter) => {
    let sum = 0, cnt = 0;
    arr.forEach(item => {
      const v = getter(item);
      if (v !== null && !isNaN(v)) { sum += v; cnt++; }
    });
    return cnt > 0 ? sum / cnt : null;
  };

  const stats = {
    xg: avgOf(wyMatches, m => oddsNum(m, ['xg', 'xG'])),
    xga: avgOf(wyMatches, m => oddsNum(m, ['xga', 'xGA'])),
    goals: avgOf(fullSched, m => m.goals),
    ga: avgOf(fullSched, m => m.goalsAgainst),
    shots: avgOf(wyMatches, m => oddsNum(m, ['shots', 'Shots'])),
    poss: avgOf(wyMatches, m => oddsNum(m, ['Possession %', 'possession', 'Possession, %'])),
    ppda: avgOf(wyMatches, m => oddsNum(m, ['ppda', 'PPDA'])),
    passPct: avgOf(wyMatches, m => oddsNum(m, ['Passes%', 'Accurate passes %', 'Passes %'])),
    highRec: avgOf(wyMatches, m => oddsNum(m, ['HighRecoveries', 'High recoveries'])),
    lowLoss: avgOf(wyMatches, m => oddsNum(m, ['LowLosses', 'Low losses']))
  };

  const players = (PLAYERS_DATA || [])
    .filter(p => {
      if (typeof matchesCurrentCategory === 'function' && !matchesCurrentCategory(p)) return false;
      const t = String(p['Team'] || p['Team within selected timeframe'] || p['team'] || '').trim();
      const mins = parseInt(p['Minutes played'] || p['Minutes Played'] || p['Minutes']) || 0;
      return t === teamName && mins >= 600 && p.rating !== null && p.rating !== undefined;
    })
    .sort((a, b) => b.rating - a.rating)
    .slice(0, 7);

  const formations = oddsGetFormationsMap(teamName);

  const calcSplit = (isH) => {
    const sub = wyMatches.filter(m => (m.isHome ? 1 : 0) === isH);
    if (!sub.length) return { count: 0, xg: 0, xga: 0, ppda: 0 };
    return {
      count: sub.length,
      xg: sub.reduce((s, m) => s + (Number(m.xg) || 0), 0) / sub.length,
      xga: sub.reduce((s, m) => s + (Number(m.xga) || 0), 0) / sub.length,
      ppda: sub.reduce((s, m) => s + (Number(m.ppda) || 0), 0) / sub.length
    };
  };

  return {
    teamName,
    wyCount: wyMatches.length,
    totalCount: fullSched.length,
    standing: standingsMap?.[teamName] || null,
    atkIndex: solver?.atk?.[teamName] ?? 1.0,
    defIndex: solver?.def?.[teamName] ?? 1.0,
    stats,
    players,
    formations,
    homeSplit: calcSplit(1),
    awaySplit: calcSplit(0)
  };
}

function renderOddsComparison(homeSnap, awaySnap) {
  const container = document.getElementById('odds-comparison-section');
  if (!container) return;

  const fmt = (v, dec = 2, suffix = '') => (v === null || v === undefined || isNaN(v)) ? '—' : `${v.toFixed(dec)}${suffix}`;

  const renderHeaderCard = (snap, sideLabel, accentBorder, badgeBg) => {
    const st = snap.standing;
    const diff = st ? (st.pts - st.xpts) : 0;
    const diffStr = `${diff >= 0 ? '+' : ''}${diff.toFixed(1)} b.`;
    const diffCls = diff >= 2.5 ? 'text-red-600 font-bold' : (diff <= -2.5 ? 'text-emerald-700 font-bold' : 'text-gray-600 font-semibold');

    const tableStrip = st ? `
      <div class="grid grid-cols-3 gap-2 pt-3 mt-3 border-t border-gray-100 text-xs sm:text-sm">
        <div class="bg-slate-50 rounded-lg px-2.5 py-2 border border-slate-100">
          <div class="text-[10px] sm:text-xs font-bold text-gray-500 uppercase">Tabulka</div>
          <div class="font-black text-gray-900 tabular-nums mt-0.5">${st.rank}. <span class="font-bold text-gray-600">(${st.pts} b.)</span></div>
        </div>
        <div class="bg-slate-50 rounded-lg px-2.5 py-2 border border-slate-100">
          <div class="text-[10px] sm:text-xs font-bold text-gray-500 uppercase">xPTS (Rozdíl)</div>
          <div class="font-black text-indigo-700 tabular-nums mt-0.5">${st.xptsRank}. <span class="text-xs ${diffCls}">(${diffStr})</span></div>
        </div>
        <div class="bg-slate-50 rounded-lg px-2.5 py-2 border border-slate-100" title="Kalibrovaný index vůči síle soupeřů (1.00 = průměr ligy; u obrany méně = lépe)">
          <div class="text-[10px] sm:text-xs font-bold text-gray-500 uppercase">Síla (Út / Ob)</div>
          <div class="font-black text-gray-900 tabular-nums mt-0.5">${snap.atkIndex.toFixed(2)}× / ${snap.defIndex.toFixed(2)}×</div>
        </div>
      </div>` : '';

    return `
      <div class="bg-white border border-gray-200 rounded-xl shadow-sm p-4 sm:p-5 border-t-4 ${accentBorder}">
        <div class="flex items-center justify-between gap-3">
          <div>
            <span class="inline-block px-2.5 py-0.5 text-xs font-black uppercase rounded ${badgeBg} mb-1.5">${sideLabel}</span>
            <h3 class="text-lg sm:text-xl font-black text-gray-900 leading-tight">${oddsEsc(snap.teamName)}</h3>
          </div>
          <div class="text-right text-xs text-gray-500 font-semibold tabular-nums space-y-0.5">
            <div>Wyscout: <strong class="text-gray-900 text-sm">${snap.wyCount}</strong> z.</div>
            <div>FAČR celkem: <strong class="text-gray-900 text-sm">${snap.totalCount}</strong> z.</div>
          </div>
        </div>
        ${tableStrip}
      </div>`;
  };

  const renderStatsCard = (snap, otherSnap) => {
    const s = snap.stats;
    const o = otherSnap.stats;
    const statRow = (label, val, otherVal, dec, suffix, dir) => {
      let cls = 'text-gray-900 font-bold';
      if (val !== null && otherVal !== null && dir !== 'neutral' && Math.abs(val - otherVal) > 1e-4) {
        const better = dir === 'lower' ? val < otherVal : val > otherVal;
        cls = better ? 'text-emerald-700 font-black' : 'text-gray-500 font-semibold';
      }
      return `
        <div class="flex justify-between items-center py-2 border-b border-gray-200/70 last:border-0 text-xs sm:text-sm">
          <span class="text-gray-700 font-medium">${label}</span>
          <span class="tabular-nums text-sm sm:text-base ${cls}">${fmt(val, dec, suffix)}</span>
        </div>`;
    };

    return `
      <div class="bg-white border border-gray-200 rounded-xl shadow-sm p-4 sm:p-5">
        <h4 class="text-xs font-black text-gray-500 uppercase tracking-wider mb-3">10 klíčových statistik · ${oddsEsc(snap.teamName)}</h4>
        <div class="bg-slate-50 rounded-lg px-3.5 sm:px-4 py-1 border border-slate-100">
          ${statRow('Očekávané góly (xG)', s.xg, o.xg, 2, '', 'higher')}
          ${statRow('Inkasované (xGA)', s.xga, o.xga, 2, '', 'lower')}
          ${statRow('Vstřelené góly (FAČR)', s.goals, o.goals, 2, '', 'higher')}
          ${statRow('Obdržené góly (FAČR)', s.ga, o.ga, 2, '', 'lower')}
          ${statRow('Střely na zápas', s.shots, o.shots, 1, '', 'higher')}
          ${statRow('Držení míče', s.poss, o.poss, 1, ' %', 'neutral')}
          ${statRow('Intenzita presinku (PPDA)', s.ppda, o.ppda, 1, '', 'lower')}
          ${statRow('Přesnost přihrávek', s.passPct, o.passPct, 1, ' %', 'higher')}
          ${statRow('Vysoké zisky (High Recoveries)', s.highRec, o.highRec, 1, '', 'higher')}
          ${statRow('Ztráty nízko (Low Losses)', s.lowLoss, o.lowLoss, 1, '', 'lower')}
        </div>
      </div>`;
  };

  const renderPlayersCard = (snap) => {
    const rows = snap.players.length
      ? snap.players.map((p, idx) => {
          const mins = parseInt(p['Minutes played'] || p['Minutes Played'] || p['Minutes']) || 0;
          const pos = p.ratingGroup || p.Position || '-';
          const badge = typeof renderRatingBadge === 'function'
            ? renderRatingBadge(p.rating, p.Player, snap.teamName)
            : `<span class="font-black text-sm px-2 py-0.5 rounded bg-gray-800 text-white">${p.rating.toFixed(1)}</span>`;
          return `
            <div class="flex items-center justify-between py-2 border-b border-gray-100 last:border-0 gap-2 text-xs sm:text-sm">
              <div class="min-w-0 flex items-center gap-2">
                <span class="text-gray-400 font-mono w-5">${idx + 1}.</span>
                <span class="font-bold text-gray-900 truncate">${oddsEsc(p.Player)}</span>
                <span class="text-[11px] font-bold px-2 py-0.5 rounded bg-gray-100 text-gray-700">${oddsEsc(pos)}</span>
                <span class="text-xs text-gray-500 tabular-nums">${mins}'</span>
              </div>
              <div class="flex-shrink-0">${badge}</div>
            </div>`;
        }).join('')
      : '<div class="text-sm text-gray-400 italic py-3">Žádní hráči s alespoň 600 odehranými minutami.</div>';

    return `
      <div class="bg-white border border-gray-200 rounded-xl shadow-sm p-4 sm:p-5 flex flex-col">
        <h4 class="text-xs font-black text-gray-500 uppercase tracking-wider mb-3">Top 7 hráčů podle ratingu (min. 600 min) · ${oddsEsc(snap.teamName)}</h4>
        <div class="flex-1">${rows}</div>
      </div>`;
  };

  const renderFormationsCard = (snap) => {
    const rows = snap.formations.length
      ? snap.formations.slice(0, 6).map(f => {
          const diff = f.xg - f.xga;
          const diffCls = diff >= 0.4 ? 'text-emerald-700 font-bold' : (diff <= -0.4 ? 'text-red-600 font-bold' : 'text-gray-600');
          return `
            <tr class="border-b border-gray-100 last:border-0 text-xs sm:text-sm">
              <td class="py-2 font-bold text-gray-900">${oddsEsc(f.name)}</td>
              <td class="py-2 text-center text-gray-600 tabular-nums">${f.count}</td>
              <td class="py-2 text-right tabular-nums text-gray-900">${f.xg.toFixed(2)}</td>
              <td class="py-2 text-right tabular-nums text-gray-600">${f.xga.toFixed(2)}</td>
              <td class="py-2 text-right tabular-nums ${diffCls}">${diff >= 0 ? '+' : ''}${diff.toFixed(2)}</td>
            </tr>`;
        }).join('')
      : '<tr><td colspan="5" class="py-3 text-sm text-gray-400 italic">Bez dat o formacích.</td></tr>';

    return `
      <div class="bg-white border border-gray-200 rounded-xl shadow-sm p-4 sm:p-5">
        <h4 class="text-xs font-black text-gray-500 uppercase tracking-wider mb-3">Formace (celá sezona) · ${oddsEsc(snap.teamName)}</h4>
        <table class="w-full text-left">
          <thead class="text-xs uppercase text-gray-500 border-b border-gray-200">
            <tr>
              <th class="py-2">Systém</th>
              <th class="py-2 text-center">Z</th>
              <th class="py-2 text-right">xG</th>
              <th class="py-2 text-right">xGA</th>
              <th class="py-2 text-right">Rozdíl</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>`;
  };

  const renderSplitsCard = (snap) => {
    const hS = snap.homeSplit;
    const aS = snap.awaySplit;
    return `
      <div class="bg-white border border-gray-200 rounded-xl shadow-sm p-4 sm:p-5">
        <h4 class="text-xs font-black text-gray-500 uppercase tracking-wider mb-3">Doma vs. Venku (Wyscout) · ${oddsEsc(snap.teamName)}</h4>
        <table class="w-full text-left text-xs sm:text-sm">
          <thead class="text-xs uppercase text-gray-500 border-b border-gray-200">
            <tr>
              <th class="py-2">Hřiště</th>
              <th class="py-2 text-center">Z</th>
              <th class="py-2 text-right">xG</th>
              <th class="py-2 text-right">xGA</th>
              <th class="py-2 text-right">PPDA</th>
            </tr>
          </thead>
          <tbody>
            <tr class="border-b border-gray-100">
              <td class="py-2.5 font-bold text-gray-900">Doma</td>
              <td class="py-2.5 text-center text-gray-600 tabular-nums">${hS.count}</td>
              <td class="py-2.5 text-right tabular-nums font-semibold">${hS.count ? hS.xg.toFixed(2) : '—'}</td>
              <td class="py-2.5 text-right tabular-nums text-gray-600">${hS.count ? hS.xga.toFixed(2) : '—'}</td>
              <td class="py-2.5 text-right tabular-nums font-bold text-brand-primary">${hS.count ? hS.ppda.toFixed(1) : '—'}</td>
            </tr>
            <tr>
              <td class="py-2.5 font-bold text-gray-900">Venku</td>
              <td class="py-2.5 text-center text-gray-600 tabular-nums">${aS.count}</td>
              <td class="py-2.5 text-right tabular-nums font-semibold">${aS.count ? aS.xg.toFixed(2) : '—'}</td>
              <td class="py-2.5 text-right tabular-nums text-gray-600">${aS.count ? aS.xga.toFixed(2) : '—'}</td>
              <td class="py-2.5 text-right tabular-nums font-bold text-brand-primary">${aS.count ? aS.ppda.toFixed(1) : '—'}</td>
            </tr>
          </tbody>
        </table>
      </div>`;
  };

  container.innerHTML = `
    <div class="space-y-5">
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
        ${renderHeaderCard(homeSnap, 'Domácí', 'border-brand-primary', 'bg-brand-primary-soft text-brand-primary')}
        ${renderHeaderCard(awaySnap, 'Hosté', 'border-brand-secondary', 'bg-brand-secondary-soft text-brand-secondary')}
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
        ${renderStatsCard(homeSnap, awaySnap)}
        ${renderStatsCard(awaySnap, homeSnap)}
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
        ${renderPlayersCard(homeSnap)}
        ${renderPlayersCard(awaySnap)}
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
        ${renderFormationsCard(homeSnap)}
        ${renderFormationsCard(awaySnap)}
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
        ${renderSplitsCard(homeSnap)}
        ${renderSplitsCard(awaySnap)}
      </div>
    </div>`;
}

// =========================================================
// 2. MATEMATICKÝ MODEL (Solver + Brankář + Formace + Rating + Pressing + H2H)
// =========================================================

function oddsComputeLeaguePressingStats() {
  const teams = oddsGetAllTeams();
  const rows = [];
  teams.forEach(t => {
    const ms = (ALL_MATCHES || []).filter(m => m.team === t);
    if (!ms.length) return;
    const avg = (keys) => {
      const vals = ms.map(m => oddsNum(m, keys)).filter(v => v !== null);
      return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    };
    const ppda = avg(['ppda', 'PPDA']);
    const highRec = avg(['HighRecoveries', 'High recoveries']);
    const lowLoss = avg(['LowLosses', 'Low losses']);
    if (ppda !== null || highRec !== null || lowLoss !== null) {
      rows.push({ team: t, ppda, highRec, lowLoss });
    }
  });

  const meanStd = (vals) => {
    const clean = vals.filter(v => v !== null);
    if (clean.length < 2) return { mean: clean[0] || 0, std: 1 };
    const mean = clean.reduce((a, b) => a + b, 0) / clean.length;
    const variance = clean.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / clean.length;
    return { mean, std: Math.sqrt(variance) || 1 };
  };

  return {
    rows,
    ppda: meanStd(rows.map(r => r.ppda)),
    highRec: meanStd(rows.map(r => r.highRec)),
    lowLoss: meanStd(rows.map(r => r.lowLoss))
  };
}

function oddsWeightedRating(teamName) {
  const eligible = (PLAYERS_DATA || [])
    .filter(p => {
      if (typeof matchesCurrentCategory === 'function' && !matchesCurrentCategory(p)) return false;
      const t = String(p['Team'] || p['Team within selected timeframe'] || p['team'] || '').trim();
      return t === teamName && p.rating !== null && p.rating !== undefined;
    })
    .sort((a, b) => (parseInt(b['Minutes played'] || b['Minutes']) || 0) - (parseInt(a['Minutes played'] || a['Minutes']) || 0))
    .slice(0, 14);

  if (!eligible.length) return null;
  let num = 0, den = 0;
  eligible.forEach(p => {
    const w = Math.max(100, parseInt(p['Minutes played'] || p['Minutes']) || 300);
    num += p.rating * w;
    den += w;
  });
  return den > 0 ? num / den : null;
}

function calculateMatchModel(homeTeam, awayTeam, solver) {
  const { mu, homeAdv, atk, def, coverage, schedules } = solver;
  let atkH = atk[homeTeam] || 1.0;
  let defH = def[homeTeam] || 1.0;
  let atkA = atk[awayTeam] || 1.0;
  let defA = def[awayTeam] || 1.0;

  const covH = coverage[homeTeam] || { wyCount: 0, fallbackCount: 0 };
  const covA = coverage[awayTeam] || { wyCount: 0, fallbackCount: 0 };

  const breakdown = [];
  breakdown.push(
    `Iterativní solver (80 % xG / 20 % góly, strop >3.0): μ = ${mu.toFixed(2)}, domácí výhoda ${homeAdv.toFixed(2)}×. ` +
    `Indexy: Domácí ${atkH.toFixed(2)}/${defH.toFixed(2)} vs. Hosté ${atkA.toFixed(2)}/${defA.toFixed(2)} (Wyscout/FAČR: ${covH.wyCount}/${covH.fallbackCount} vs. ${covA.wyCount}/${covA.fallbackCount}).`
  );

  // MODIFIKÁTOR 1: Formace
  const applyFormation = (teamName, chosenForm, curAtk, curDef, label) => {
    if (!chosenForm || chosenForm === 'AUTO') return { atk: curAtk, def: curDef };
    const fObj = oddsGetFormationsMap(teamName).find(f => f.name === chosenForm);
    if (!fObj || !fObj.count) return { atk: curAtk, def: curDef };
    const blend = Math.min(0.65, fObj.count / (fObj.count + 3));
    const fAtk = oddsSoftCap(fObj.xg) / mu;
    const fDef = oddsSoftCap(fObj.xga) / mu;
    breakdown.push(`Formace ${label} (${chosenForm}, ${fObj.count} z.): váha ${Math.round(blend * 100)} % → xG ${fObj.xg.toFixed(2)} / xGA ${fObj.xga.toFixed(2)}.`);
    return {
      atk: (1 - blend) * curAtk + blend * fAtk,
      def: (1 - blend) * curDef + blend * fDef
    };
  };

  const adjFormH = applyFormation(homeTeam, ODDS_STATE.homeFormation, atkH, defH, 'Domácí');
  const adjFormA = applyFormation(awayTeam, ODDS_STATE.awayFormation, atkA, defA, 'Hosté');
  atkH = adjFormH.atk; defH = adjFormH.def;
  atkA = adjFormA.atk; defA = adjFormA.def;

  let lambdaH = mu * atkH * defA * Math.sqrt(homeAdv);
  let lambdaA = mu * atkA * defH / Math.sqrt(homeAdv);

  // MODIFIKÁTOR 2: Brankáři (Prevented goals / 90 upravuje λ soupeře)
  if (ODDS_STATE.useGK) {
    const gkH = oddsGetGKModifier(homeTeam, ODDS_STATE.homeGK, mu);
    const gkA = oddsGetGKModifier(awayTeam, ODDS_STATE.awayGK, mu);
    // Brankář domácích ovlivňuje λ hostů a naopak
    lambdaA *= gkH.mult;
    lambdaH *= gkA.mult;
    const parts = [];
    if (gkH.label) parts.push(`Domácí: ${gkH.label}`);
    if (gkA.label) parts.push(`Hosté: ${gkA.label}`);
    if (parts.length) breakdown.push(`Brankáři (max ±8 %): ${parts.join(' · ')}.`);
  }

  // MODIFIKÁTOR 3: Rating hráčů
  if (ODDS_STATE.useRating && ODDS_STATE.ratingWeight > 0) {
    const rH = oddsWeightedRating(homeTeam);
    const rA = oddsWeightedRating(awayTeam);
    if (rH !== null && rA !== null) {
      const deltaR = oddsClamp(rH - rA, -1.5, 1.5);
      const multH = Math.exp(ODDS_STATE.ratingWeight * deltaR);
      const multA = Math.exp(-ODDS_STATE.ratingWeight * deltaR);
      lambdaH *= multH;
      lambdaA *= multA;
      breakdown.push(`Rating kádru: ${rH.toFixed(2)} vs. ${rA.toFixed(2)} (Δ ${deltaR >= 0 ? '+' : ''}${deltaR.toFixed(2)} → ${multH.toFixed(2)}× / ${multA.toFixed(2)}×).`);
    }
  }

  // MODIFIKÁTOR 4: Pressing (PPDA + High Recoveries vs. Low Losses)
  if (ODDS_STATE.usePressing && ODDS_STATE.pressingWeight > 0) {
    const pStats = oddsComputeLeaguePressingStats();
    const rowH = pStats.rows.find(r => r.team === homeTeam);
    const rowA = pStats.rows.find(r => r.team === awayTeam);
    if (rowH && rowA) {
      const z = (val, stat) => (val === null || val === undefined) ? 0 : oddsClamp((val - stat.mean) / stat.std, -2.5, 2.5);
      const pressH = 0.5 * (-z(rowH.ppda, pStats.ppda)) + 0.5 * z(rowH.highRec, pStats.highRec);
      const pressA = 0.5 * (-z(rowA.ppda, pStats.ppda)) + 0.5 * z(rowA.highRec, pStats.highRec);
      const vulnH = z(rowH.lowLoss, pStats.lowLoss);
      const vulnA = z(rowA.lowLoss, pStats.lowLoss);

      const edgeH = oddsClamp(pressH + 0.6 * vulnA, -2.5, 2.5);
      const edgeA = oddsClamp(pressA + 0.6 * vulnH, -2.5, 2.5);
      const netPress = oddsClamp((edgeH - edgeA) / 2, -2.0, 2.0);

      const multH = oddsClamp(1 + ODDS_STATE.pressingWeight * netPress, 0.80, 1.25);
      const multA = oddsClamp(1 - ODDS_STATE.pressingWeight * netPress * 0.7, 0.80, 1.25);
      lambdaH *= multH;
      lambdaA *= multA;
      breakdown.push(`Pressing střet: výhoda ${netPress >= 0 ? 'Domácí' : 'Hosté'} (${netPress >= 0 ? '+' : ''}${netPress.toFixed(2)}σ → ${multH.toFixed(2)}× / ${multA.toFixed(2)}×).`);
    }
  }

  // MODIFIKÁTOR 5: 1. vzájemný zápas (H2H)
  if (ODDS_STATE.useH2H && ODDS_STATE.h2hWeight > 0) {
    const h2hMatches = (schedules[homeTeam] || []).filter(m => m.opponent === awayTeam);
    if (h2hMatches.length > 0) {
      let h2hH = 0, h2hA = 0;
      h2hMatches.forEach(m => {
        const gH = m.hasWyscout
          ? (0.80 * oddsSoftCap(m.xg) + 0.20 * oddsSoftCap(m.goals))
          : (0.75 * oddsSoftCap(m.goals) + 0.25 * mu);
        const gA = m.hasWyscout
          ? (0.80 * oddsSoftCap(m.xga) + 0.20 * oddsSoftCap(m.goalsAgainst))
          : (0.75 * oddsSoftCap(m.goalsAgainst) + 0.25 * mu);
        const venueFactor = m.isHome === 1 ? 1.0 : Math.sqrt(homeAdv);
        h2hH += gH * venueFactor;
        h2hA += gA / venueFactor;
      });
      h2hH /= h2hMatches.length;
      h2hA /= h2hMatches.length;

      const w = ODDS_STATE.h2hWeight;
      lambdaH = (1 - w) * lambdaH + w * h2hH;
      lambdaA = (1 - w) * lambdaA + w * h2hA;
      breakdown.push(`Vzájemné zápasy (${h2hMatches.length}×): směs ${Math.round(w * 100)} % (H2H λ ${h2hH.toFixed(2)} : ${h2hA.toFixed(2)}).`);
    } else {
      breakdown.push(`Vzájemné zápasy: týmy se letos ještě nepotkaly (váha 0 %).`);
    }
  }

  lambdaH = oddsClamp(lambdaH, 0.20, 5.50);
  lambdaA = oddsClamp(lambdaA, 0.20, 5.50);

  // POISSON MATICE 0..10 x 0..10 + Dixon-Coles korekce (rho = -0.06)
  const poisson = (k, lam) => {
    let p = Math.exp(-lam);
    for (let i = 1; i <= k; i++) p *= (lam / i);
    return p;
  };

  const rho = -0.06;
  const dcTau = (h, a) => {
    if (h === 0 && a === 0) return Math.max(0.1, 1 - lambdaH * lambdaA * rho);
    if (h === 0 && a === 1) return Math.max(0.1, 1 + lambdaH * rho);
    if (h === 1 && a === 0) return Math.max(0.1, 1 + lambdaA * rho);
    if (h === 1 && a === 1) return Math.max(0.1, 1 - rho);
    return 1;
  };

  const MAX_G = 10;
  let totalP = 0;
  const grid = [];
  for (let h = 0; h <= MAX_G; h++) {
    const pH = poisson(h, lambdaH);
    for (let a = 0; a <= MAX_G; a++) {
      const p = pH * poisson(a, lambdaA) * dcTau(h, a);
      grid.push({ h, a, p });
      totalP += p;
    }
  }

  let pHome = 0, pDraw = 0, pAway = 0, pOver25 = 0, pBTTS = 0;
  grid.forEach(cell => {
    cell.p = totalP > 0 ? cell.p / totalP : 0;
    if (cell.h > cell.a) pHome += cell.p;
    else if (cell.h === cell.a) pDraw += cell.p;
    else pAway += cell.p;
    if (cell.h + cell.a > 2.5) pOver25 += cell.p;
    if (cell.h > 0 && cell.a > 0) pBTTS += cell.p;
  });

  const topScores = [...grid].sort((a, b) => b.p - a.p).slice(0, 5);

  return {
    lambdaH,
    lambdaA,
    pHome,
    pDraw,
    pAway,
    pOver25,
    pUnder25: 1 - pOver25,
    pBTTS,
    topScores,
    breakdown
  };
}

// =========================================================
// 3. VYKRESLENÍ PRAVDĚPODOBNOSTÍ A KURZOVÉ SEKCE (TIPSPORT)
// =========================================================

function renderOddsProbabilities(model) {
  const out = document.getElementById('odds-prob-output');
  if (!out) return;

  const pct = (p) => `${(p * 100).toFixed(1)} %`;
  const hName = cleanTeamName ? cleanTeamName(ODDS_STATE.homeTeam) : ODDS_STATE.homeTeam;
  const aName = cleanTeamName ? cleanTeamName(ODDS_STATE.awayTeam) : ODDS_STATE.awayTeam;

  out.innerHTML = `
    <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">
      <div class="bg-brand-primary-soft border border-brand-primary/30 rounded-xl p-4 sm:p-5 text-center">
        <div class="text-xs font-bold uppercase text-brand-primary">1 · Výhra domácích</div>
        <div class="text-sm font-semibold text-gray-700 truncate mt-1">${oddsEsc(hName)}</div>
        <div class="text-3xl sm:text-4xl font-black text-gray-900 tabular-nums mt-1.5">${pct(model.pHome)}</div>
        <div class="text-xs text-gray-600 mt-1.5 tabular-nums">Očekávané góly (λ): <strong>${model.lambdaH.toFixed(2)}</strong></div>
      </div>

      <div class="bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-5 text-center">
        <div class="text-xs font-bold uppercase text-slate-600">0 · Remíza</div>
        <div class="text-sm font-semibold text-gray-500 mt-1">Nerozhodný výsledek</div>
        <div class="text-3xl sm:text-4xl font-black text-gray-900 tabular-nums mt-1.5">${pct(model.pDraw)}</div>
        <div class="text-xs text-gray-600 mt-1.5 tabular-nums">Celkem λ: <strong>${(model.lambdaH + model.lambdaA).toFixed(2)}</strong> gólů</div>
      </div>

      <div class="bg-brand-secondary-soft border border-brand-secondary/30 rounded-xl p-4 sm:p-5 text-center">
        <div class="text-xs font-bold uppercase text-brand-secondary">2 · Výhra hostů</div>
        <div class="text-sm font-semibold text-gray-700 truncate mt-1">${oddsEsc(aName)}</div>
        <div class="text-3xl sm:text-4xl font-black text-gray-900 tabular-nums mt-1.5">${pct(model.pAway)}</div>
        <div class="text-xs text-gray-600 mt-1.5 tabular-nums">Očekávané góly (λ): <strong>${model.lambdaA.toFixed(2)}</strong></div>
      </div>
    </div>

    <div class="w-full h-4 rounded-full overflow-hidden flex bg-gray-200 mb-5 shadow-inner">
      <div style="width:${(model.pHome * 100).toFixed(1)}%" class="bg-brand-primary transition-all duration-300" title="Domácí ${pct(model.pHome)}"></div>
      <div style="width:${(model.pDraw * 100).toFixed(1)}%" class="bg-slate-400 transition-all duration-300" title="Remíza ${pct(model.pDraw)}"></div>
      <div style="width:${(model.pAway * 100).toFixed(1)}%" class="bg-brand-secondary transition-all duration-300" title="Hosté ${pct(model.pAway)}"></div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div class="bg-gray-50 border border-gray-200 rounded-lg p-4">
        <div class="text-xs font-black text-gray-500 uppercase tracking-wider mb-3">Doplňkové trhy &amp; nejpravděpodobnější skóre</div>
        <div class="flex flex-wrap gap-2.5 text-xs sm:text-sm mb-3">
          <span class="bg-white border border-gray-200 rounded-md px-3 py-1.5 font-bold text-gray-800">Over 2.5: <span class="tabular-nums text-indigo-700">${pct(model.pOver25)}</span></span>
          <span class="bg-white border border-gray-200 rounded-md px-3 py-1.5 font-bold text-gray-800">Under 2.5: <span class="tabular-nums text-gray-600">${pct(model.pUnder25)}</span></span>
          <span class="bg-white border border-gray-200 rounded-md px-3 py-1.5 font-bold text-gray-800">Oba dají gól (BTTS): <span class="tabular-nums text-emerald-700">${pct(model.pBTTS)}</span></span>
        </div>
        <div class="flex flex-wrap gap-2">
          ${model.topScores.map(s => `
            <span class="bg-white border border-gray-200 rounded-md px-3 py-1.5 text-xs sm:text-sm font-mono font-bold text-gray-900">
              ${s.h}:${s.a} <span class="text-gray-500 font-sans font-normal text-xs">(${(s.p * 100).toFixed(1)} %)</span>
            </span>`).join('')}
        </div>
      </div>

      <div class="bg-gray-50 border border-gray-200 rounded-lg p-4">
        <div class="text-xs font-black text-gray-500 uppercase tracking-wider mb-3">Rozpad výpočtu modelu</div>
        <ul class="space-y-1.5 text-xs sm:text-sm text-gray-700 list-disc pl-5">
          ${model.breakdown.map(line => `<li>${oddsEsc(line)}</li>`).join('')}
        </ul>
      </div>
    </div>`;
}

function renderTipsportEvaluation(model) {
  const out = document.getElementById('odds-tipsport-output');
  if (!out) return;

  const parseOdd = (v) => {
    const n = parseFloat(String(v || '').replace(',', '.'));
    return (!isNaN(n) && n > 1.01) ? n : null;
  };

  const oH = parseOdd(ODDS_STATE.tsOdds.home);
  const oD = parseOdd(ODDS_STATE.tsOdds.draw);
  const oA = parseOdd(ODDS_STATE.tsOdds.away);

  const fairOdd = (p) => p > 0.001 ? (1 / p).toFixed(2) : '—';

  const items = [
    { key: '1', label: `1 · ${cleanTeamName ? cleanTeamName(ODDS_STATE.homeTeam) : ODDS_STATE.homeTeam}`, pModel: model.pHome, tsOdd: oH },
    { key: '0', label: '0 · Remíza', pModel: model.pDraw, tsOdd: oD },
    { key: '2', label: `2 · ${cleanTeamName ? cleanTeamName(ODDS_STATE.awayTeam) : ODDS_STATE.awayTeam}`, pModel: model.pAway, tsOdd: oA }
  ];

  const allThreeFilled = Boolean(oH && oD && oA);
  const sumImp = allThreeFilled ? (1 / oH + 1 / oD + 1 / oA) : null;
  const marginPct = sumImp ? ((sumImp - 1) * 100) : null;

  const recommendations = [];

  const rowsHtml = items.map(it => {
    const pImp = it.tsOdd ? (1 / it.tsOdd) : null;
    const pFair = (pImp && sumImp) ? (pImp / sumImp) : null;
    const diffImp = pImp !== null ? (it.pModel - pImp) : null;
    const ev = it.tsOdd ? (it.pModel * it.tsOdd - 1) : null;

    let roleBadge = '<span class="text-gray-400">—</span>';
    let verdictHtml = '<span class="text-sm text-gray-400 italic">Zadej kurz</span>';

    if (it.tsOdd !== null) {
      const isFav = it.tsOdd < ODDS_FAV_MAX_ODD;
      const reqEdge = isFav ? ODDS_FAV_THRESHOLD : ODDS_DOG_THRESHOLD;
      const isBet = diffImp >= reqEdge;

      roleBadge = isFav
        ? `<span class="px-2.5 py-1 text-xs font-bold rounded bg-blue-50 text-blue-700 border border-blue-200 whitespace-nowrap">Favorit (+5 %)</span>`
        : `<span class="px-2.5 py-1 text-xs font-bold rounded bg-purple-50 text-purple-700 border border-purple-200 whitespace-nowrap">Outsider (+12 %)</span>`;

      if (isBet) {
        recommendations.push({ ...it, isFav, diffImp, ev, reqEdge });
        verdictHtml = `<span class="px-3 py-1 text-xs font-black rounded-md bg-emerald-600 text-white shadow-sm whitespace-nowrap">✓ VSADIT (+${(diffImp * 100).toFixed(1)} p.b.)</span>`;
      } else if (diffImp > 0) {
        verdictHtml = `<span class="px-2.5 py-1 text-xs font-bold rounded bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">Malý náskok (+${(diffImp * 100).toFixed(1)} p.b.)</span>`;
      } else {
        verdictHtml = `<span class="text-sm font-semibold text-gray-400 whitespace-nowrap">Ne (${(diffImp * 100).toFixed(1)} p.b.)</span>`;
      }
    }

    return `
      <tr class="border-b border-gray-100 last:border-0 hover:bg-gray-50 text-xs sm:text-sm">
        <td class="py-3 px-3 font-bold text-gray-900">${oddsEsc(it.label)}</td>
        <td class="py-3 px-2 text-right font-mono font-bold text-gray-900">${(it.pModel * 100).toFixed(1)} %</td>
        <td class="py-3 px-2 text-right font-mono font-black text-indigo-700">${fairOdd(it.pModel)}</td>
        <td class="py-3 px-2 text-right font-mono font-bold text-gray-900">${it.tsOdd ? it.tsOdd.toFixed(2) : '—'}</td>
        <td class="py-3 px-2 text-right font-mono text-gray-700">${pImp !== null ? `${(pImp * 100).toFixed(1)} %` : '—'}</td>
        <td class="py-3 px-2 text-right font-mono text-gray-500">${pFair !== null ? `${(pFair * 100).toFixed(1)} %` : '—'}</td>
        <td class="py-3 px-2 text-right font-mono font-bold ${ev !== null && ev > 0 ? 'text-emerald-600' : 'text-gray-500'}">${ev !== null ? `${ev >= 0 ? '+' : ''}${(ev * 100).toFixed(1)} %` : '—'}</td>
        <td class="py-3 px-2 text-center">${roleBadge}</td>
        <td class="py-3 px-3 text-right">${verdictHtml}</td>
      </tr>`;
  }).join('');

  let summaryBox = '';
  if (!oH && !oD && !oA) {
    summaryBox = `<div class="bg-gray-50 border border-dashed border-gray-300 rounded-lg p-4 text-sm text-gray-500 text-center">Zadej nahoře kurzy Tipsportu pro vyhodnocení hodnoty a doporučení sázky.</div>`;
  } else if (recommendations.length > 0) {
    recommendations.sort((a, b) => b.ev - a.ev);
    const best = recommendations[0];
    summaryBox = `
      <div class="bg-emerald-50 border-2 border-emerald-500 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div class="text-xs font-black uppercase tracking-wider text-emerald-800">Doporučení modelu (splněn práh ${best.isFav ? '+5 % favorit' : '+12 % outsider'})</div>
          <div class="text-lg font-black text-emerald-950 mt-0.5">
            Hodnota na: ${oddsEsc(best.label)} @ ${best.tsOdd.toFixed(2)}
          </div>
          <div class="text-sm text-emerald-900 mt-1">
            Náš model: <strong>${(best.pModel * 100).toFixed(1)} %</strong> vs. Tipsport implikovaná šance: <strong>${((1 / best.tsOdd) * 100).toFixed(1)} %</strong>
            (náskok <strong>+${(best.diffImp * 100).toFixed(1)} p.b.</strong> · EV <strong>+${(best.ev * 100).toFixed(1)} %</strong>).
          </div>
        </div>
        ${recommendations.length > 1 ? `<div class="text-sm font-bold text-emerald-800 bg-white/80 px-3 py-2 rounded-lg border border-emerald-200">Další splněné tipy: ${recommendations.slice(1).map(r => r.key).join(', ')}</div>` : ''}
      </div>`;
  } else {
    summaryBox = `
      <div class="bg-slate-50 border border-slate-200 rounded-xl p-4 text-sm text-slate-700">
        <strong class="text-slate-900">NO BET (Bez sázky):</strong> Žádný z vypsaných kurzů nepřekračuje nastavenou bezpečnostní hranici
        (<strong>+5 p.b.</strong> pro favorita pod kurz ${ODDS_FAV_MAX_ODD.toFixed(2)}, <strong>+12 p.b.</strong> pro outsidera / remízu od ${ODDS_FAV_MAX_ODD.toFixed(2)}).
      </div>`;
  }

  out.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-gray-600 mb-3">
      <span>Pravidlo: <strong>Favorit (&lt; ${ODDS_FAV_MAX_ODD.toFixed(2)})</strong> vyžaduje náskok <strong>+5 p.b.</strong> · <strong>Outsider / remíza (≥ ${ODDS_FAV_MAX_ODD.toFixed(2)})</strong> vyžaduje <strong>+12 p.b.</strong></span>
      ${marginPct !== null ? `<span class="font-bold text-gray-800 bg-gray-100 px-3 py-1 rounded">Marže Tipsportu: <span class="tabular-nums">${marginPct.toFixed(1)} %</span></span>` : ''}
    </div>

    <div class="overflow-x-auto mb-4">
      <table class="w-full text-xs sm:text-sm text-left border-collapse">
        <thead class="text-xs uppercase text-gray-500 bg-gray-50 border-b border-gray-200">
          <tr>
            <th class="py-2.5 px-3">Tip</th>
            <th class="py-2.5 px-2 text-right">Náš model</th>
            <th class="py-2.5 px-2 text-right text-indigo-700">Fair kurz</th>
            <th class="py-2.5 px-2 text-right">Tipsport</th>
            <th class="py-2.5 px-2 text-right" title="1 / kurz Tipsportu">Implik. %</th>
            <th class="py-2.5 px-2 text-right" title="Pravděpodobnost Tipsportu po odečtení marže">Fair % TS</th>
            <th class="py-2.5 px-2 text-right" title="Očekávaná hodnota = P_model * kurz - 1">EV</th>
            <th class="py-2.5 px-2 text-center">Kategorie</th>
            <th class="py-2.5 px-3 text-right">Verdikt</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
    ${summaryBox}`;
}

function oddsRecalculateAll() {
  if (!ODDS_STATE.homeTeam || !ODDS_STATE.awayTeam) return;
  const solver = oddsSolveLeagueStrengths();
  const standingsMap = oddsComputeLeagueStandings();

  const homeSnap = oddsComputeTeamSnapshot(ODDS_STATE.homeTeam, standingsMap, solver);
  const awaySnap = oddsComputeTeamSnapshot(ODDS_STATE.awayTeam, standingsMap, solver);
  renderOddsComparison(homeSnap, awaySnap);

  const model = calculateMatchModel(ODDS_STATE.homeTeam, ODDS_STATE.awayTeam, solver);
  renderOddsProbabilities(model);
  if (ODDS_STATE.showOdds) {
    renderTipsportEvaluation(model);
  }
}