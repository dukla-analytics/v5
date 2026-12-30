
// =========================================================
// AI LOGIKA – sdílené formátování, cache, Briefing kádru, Pizza grafy
// =========================================================

function aiEscapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function aiNowTime() {
  return new Date().toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });
}

function aiGetSectionAccentClass(title) {
  const lower = String(title || '').toLowerCase();
  if (/ocenit|siln|opírá|synergi/.test(lower)) return 'border-l-4 border-emerald-500';
  if (/výzv|potenciál|rezerv|pozornost|trade-off/.test(lower)) return 'border-l-4 border-amber-500';
  if (/otázk|video|kontrast|tahoun|vyváženost|konkurence/.test(lower)) return 'border-l-4 border-blue-500';
  if (/archetyp|trénink|doporučení|priorit|vytížení|ročník/.test(lower)) return 'border-l-4 border-brand-secondary';
  if (/kontext|férové|typologi|profil/.test(lower)) return 'border-l-4 border-slate-400';
  return 'border-l-4 border-gray-300';
}

function aiApplyTokensAndInline(rawLine, nameMap) {
  let html = aiEscapeHtml(rawLine)
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^\*])\*([^\*\n]+)\*/g, '$1<em>$2</em>');

  Object.entries(nameMap || {}).forEach(([token, info]) => {
    const label = typeof info === 'string' ? info : info.name;
    const colorClass = typeof info === 'string' ? 'text-brand-secondary' : (info.colorClass || 'text-brand-secondary');
    html = html.replaceAll(token, `<span class="font-bold ${colorClass}">${aiEscapeHtml(label)}</span>`);
  });
  return html;
}

function aiRenderLinesBlock(lines, nameMap) {
  const parts = [];
  let bullets = [];

  const flushBullets = () => {
    if (!bullets.length) return;
    parts.push(`<div class="space-y-1.5">${bullets.map(b =>
      `<div class="flex gap-2 items-start"><span class="text-gray-400 font-bold leading-relaxed">•</span><span class="flex-1">${b}</span></div>`
    ).join('')}</div>`);
    bullets = [];
  };

  lines.forEach(line => {
    const trimmed = line.trim();
    if (!trimmed) {
      flushBullets();
      return;
    }
    if (/^([-*_])\1{2,}$/.test(trimmed)) {
  flushBullets();
  return;
}
    const bulletMatch = trimmed.match(/^[-*•]\s+(.*)$/);
    if (bulletMatch) {
      bullets.push(aiApplyTokensAndInline(bulletMatch[1], nameMap));
    } else {
      flushBullets();
      parts.push(`<p class="leading-relaxed">${aiApplyTokensAndInline(trimmed, nameMap)}</p>`);
    }
  });
  flushBullets();
  return parts.join('');
}

function aiBuildOutputHtml(rawText, nameMap, metaLabel, copyOnclick) {
  const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
  const introLines = [];
  const sections = [];
  let current = null;

  lines.forEach(line => {
    const headingMatch = line.match(/^\s*#{2,4}\s+(.*)$/);
    if (headingMatch) {
      if (current) sections.push(current);
      current = { title: headingMatch[1].trim(), lines: [] };
    } else if (current) {
      current.lines.push(line);
    } else {
      introLines.push(line);
    }
  });
  if (current) sections.push(current);

  const headerBar = `
    <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-gray-100">
      <span class="text-[11px] font-bold text-gray-500">${aiEscapeHtml(metaLabel)}</span>
      <button type="button" onclick="${copyOnclick}"
              class="px-2.5 py-1 text-[11px] font-bold text-gray-600 hover:text-gray-900 bg-gray-50 hover:bg-gray-100 border border-gray-200 rounded-md transition whitespace-nowrap">
        📋 Kopírovat
      </button>
    </div>`;

  const cleanIntro = introLines.filter(l => l.trim() !== '');
  let bodyHtml = '';

  if (cleanIntro.length > 0) {
    const isWarning = /vzorek|minut|rezerv|upozorn/i.test(cleanIntro.join(' '));
    const introClass = isWarning
      ? 'bg-amber-50 border border-amber-200 text-amber-900'
      : 'bg-gray-50 border border-gray-200 text-gray-800';
    bodyHtml += `<div class="${introClass} rounded-lg px-3.5 py-2.5 text-xs space-y-1">${aiRenderLinesBlock(cleanIntro, nameMap)}</div>`;
  }

  if (sections.length > 0) {
    bodyHtml += `<div class="space-y-2.5">${sections.map(sec => {
      const accent = aiGetSectionAccentClass(sec.title);
      return `
        <div class="bg-gray-50 rounded-lg p-3.5 border border-gray-200 ${accent} space-y-1.5">
          <h4 class="font-black text-gray-900 uppercase text-[11px] tracking-wider">${aiEscapeHtml(sec.title)}</h4>
          <div class="text-sm text-gray-800 space-y-1.5">${aiRenderLinesBlock(sec.lines, nameMap)}</div>
        </div>`;
    }).join('')}</div>`;
  } else if (cleanIntro.length === 0) {
    bodyHtml += `<div class="bg-gray-50 rounded-lg p-3.5 border border-gray-200 text-sm text-gray-800">${aiApplyTokensAndInline(rawText, nameMap)}</div>`;
  }

  return headerBar + bodyHtml;
}

function aiBuildSkeletonHtml(labelText) {
  return `
    <div class="space-y-2.5">
      <div class="text-[11px] font-bold text-gray-400">${aiEscapeHtml(labelText)}</div>
      <div class="bg-gray-50 border border-gray-200 rounded-lg p-3.5 space-y-2 animate-pulse">
        <div class="h-2.5 bg-gray-200 rounded w-1/4"></div>
        <div class="h-3 bg-gray-200 rounded w-11/12"></div>
        <div class="h-3 bg-gray-200 rounded w-4/5"></div>
      </div>
      <div class="bg-gray-50 border border-gray-200 rounded-lg p-3.5 space-y-2 animate-pulse">
        <div class="h-2.5 bg-gray-200 rounded w-1/3"></div>
        <div class="h-3 bg-gray-200 rounded w-full"></div>
        <div class="h-3 bg-gray-200 rounded w-2/3"></div>
      </div>
    </div>`;
}

function aiBuildErrorHtml(message, retryOnclick) {
  return `
    <div class="bg-red-50 border border-red-200 rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3">
      <p class="text-red-700 text-xs font-bold">Chyba: ${aiEscapeHtml(message)}</p>
      <button type="button" onclick="${retryOnclick}"
              class="px-3 py-1 text-xs font-bold bg-white text-red-700 border border-red-200 hover:bg-red-100 rounded-md transition whitespace-nowrap">
        ↻ Zkusit znovu
      </button>
    </div>`;
}

async function aiCopyPlainText(rawText, nameMap, btnEl) {
  let plain = String(rawText || '')
    .replace(/^#{2,4}\s+(.*)$/gm, (_, t) => `\n${t.toUpperCase()}`)
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/^[-*]\s+/gm, '• ')
    .replace(/^\s*([-*_])\1{2,}\s*$/gm, '')
    .trim();

  Object.entries(nameMap || {}).forEach(([token, info]) => {
    const label = typeof info === 'string' ? info : info.name;
    plain = plain.replaceAll(token, label);
  });

  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(plain);
    } else {
      const ta = document.createElement('textarea');
      ta.value = plain;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    if (btnEl) {
      const old = btnEl.textContent;
      btnEl.textContent = '✓ Zkopírováno';
      setTimeout(() => { btnEl.textContent = old; }, 1600);
    }
  } catch (e) {
    alert('Nepodařilo se zkopírovat text do schránky.');
  }
}

// =========================================================
// A) AI BRIEFING KÁDRU (úhly pohledu + délka + cache)
// =========================================================

const TEAM_BRIEFING_ANGLES = {
  overview: {
    label: 'Celkový přehled kádru',
    fullTask: `Rozděl výstup přesně do těchto 4 sekcí pomocí ### :

### 1. Herní profil a silné stránky kádru
Co podle dat dnes tým [T1] zdobí a o jaké herní principy se může opřít (rozehrávka, progrese, finální třetina, soubojovost).

### 2. Klíčoví tahouni podle řad
Které hráče v obraně, záloze a útoku dnes data ukazují jako opory (v ratingu, xG/xA, progresi nebo ziscích míče).

### 3. Rozvojové rezervy a oblasti k ověření
Kde má tým [T1] podle čísel největší prostor pro posun — formuluj jako věcné podněty k ověření na videu a v kontextu rolí, nikoli jako kritiku.

### 4. Praktické podněty pro trénink
3–4 konkrétní a bezpečně formulované týmové i individuální oblasti, které stojí za to rozvíjet v tréninkovém procesu.`
  },
  balance: {
    label: 'Vyváženost & konkurence',
    fullTask: `Zaměř se na složení kádru, rozložení minutáže a konkurenci na jednotlivých postech. Rozděl výstup přesně do těchto 4 sekcí pomocí ### :

### 1. Rozložení kádru podle postů
Kolik hráčů v datech nese hlavní zátěž v obraně, záloze a útoku — kde má tým [T1] šířku a kde působí úžeji.

### 2. Konkurence a typologická pestrost
Kde si hráči profilově konkurují a kde se naopak v rámci řady typologicky doplňují (např. konstruktivní vs. soubojové typy).

### 3. Rizika úzkého hrdla a vytížení
Které role stojí na úzkém okruhu hráčů nebo vysoké minutáži a jak to ovlivňuje vyváženost týmu [T1].

### 4. Otázky pro trenérský štáb
2–3 otevřené otázky k využití hráčů, rotaci a zkoušení rolí na videu či v tréninku.`
  },
  training: {
    label: 'Tréninkové priority',
    fullTask: `Vyber z dat 3 nejzásadnější týmové priority do tréninku (bez obviňování jednotlivců). Rozděl výstup přesně do těchto 4 sekcí pomocí ### :

### 1. Tréninková priorita 1
Která herní oblast v týmu [T1] nejvíc volá po posunu podle dat, proč je důležitá a na co se v cvičeních zaměřit.

### 2. Tréninková priorita 2
Druhá klíčová oblast z čísel — včetně vysvětlení, co konkrétně sledovat na videu a v tréninku.

### 3. Tréninková priorita 3
Třetí oblast nebo posílení silné zbraně na vyšší úroveň (jak ji ještě lépe vytěžit).

### 4. Individuální fokus po řadách
Krátký souhrn, jaké společné návyky rozvíjet u obránců, záložníků a útočníků.`
  },
  workload: {
    label: 'Vytížení & rozvoj',
    fullTask: `Porovnej skupinu nejvytíženějších hráčů s hráči s menší minutáží (případně podle věku, pokud je v datech uveden). Rozděl výstup přesně do těchto 3 sekcí pomocí ### :

### 1. Páteř týmu (nejvytíženější hráči)
Kteří hráči v týmu [T1] nesou největší porci minut a o co se jejich přínos podle čísel opírá.

### 2. Hráči s rostoucím prostorem (menší minutáž)
Kdo z hráčů pod 350 minut (nebo mladších ročníků, pokud jsou data o věku) naznačuje zajímavý datový signál — s jasným upozorněním na menší vzorek minut.

### 3. Kontext k férovému hodnocení
Kde se vyplatí být opatrný při srovnávání (rozdílné minuty, hráči pod 300 min bez vypočteného ratingu, přechod mezi rolemi) a co ověřit na hřišti.`
  }
};

const TEAM_BRIEFING_STATE = {
  angle: 'overview',
  length: 'full', // 'full' | 'short'
  cache: {},
  inFlight: new Set(),
  errors: {}
};

function getBriefingTeamPlayers() {
  const ourTeam = ((typeof CONFIG !== 'undefined' && (CONFIG.ourTeam || CONFIG.primaryTeam)) || '').trim();
  const currentCat = (typeof CONFIG !== 'undefined' && CONFIG.category) ? CONFIG.category : null;

  const teamPlayers = (PLAYERS_DATA || []).filter(p => {
    if (currentCat && p.Kategorie && String(p.Kategorie).trim() !== currentCat) return false;
    const tName = String(p['Team'] || p['Team within selected timeframe'] || p['team'] || '').trim();
    const mins = parseInt(p['Minutes played'] || p['Minutes Played'] || p['Minutes']) || 0;
    return tName === ourTeam && mins >= 180;
  });

  return { ourTeam, currentCat, teamPlayers };
}

function getCurrentBriefingStateKey() {
  const ourTeam = ((typeof CONFIG !== 'undefined' && (CONFIG.ourTeam || CONFIG.primaryTeam)) || '').trim();
  const currentCat = (typeof CONFIG !== 'undefined' && CONFIG.category) ? CONFIG.category : '';
  return `${currentCat}|${ourTeam}|${TEAM_BRIEFING_STATE.angle}|${TEAM_BRIEFING_STATE.length}`;
}

window.setTeamBriefingAngle = function(angle) {
  if (!TEAM_BRIEFING_ANGLES[angle]) return;
  TEAM_BRIEFING_STATE.angle = angle;
  syncTeamBriefingUI();
};

window.setTeamBriefingLength = function(length) {
  TEAM_BRIEFING_STATE.length = length === 'short' ? 'short' : 'full';
  syncTeamBriefingUI();
};

window.copyActiveTeamBriefing = function(btnEl) {
  const entry = TEAM_BRIEFING_STATE.cache[getCurrentBriefingStateKey()];
  if (entry) aiCopyPlainText(entry.rawText, entry.nameMap, btnEl);
};

window.syncTeamBriefingUI = function() {
  if (typeof canAccess !== 'function' || !canAccess('aiTeam')) return;
  const btn = document.getElementById('btn-ai-team-briefing');
  const out = document.getElementById('ai-team-briefing-output');
  const subtitle = document.getElementById('ai-team-briefing-subtitle');
  if (!btn || !out) return;

  // Zvýraznění aktivního chipu
  document.querySelectorAll('.ai-briefing-chip').forEach(chip => {
    const active = chip.dataset.angle === TEAM_BRIEFING_STATE.angle;
    chip.className = active
      ? 'ai-briefing-chip px-3 py-1.5 text-xs font-bold rounded-full bg-brand-secondary text-white shadow-sm transition'
      : 'ai-briefing-chip px-3 py-1.5 text-xs font-bold rounded-full bg-gray-100 text-gray-800 hover:bg-gray-200 transition';
  });

  // Přepínač délky
  const btnFull = document.getElementById('briefing-len-full');
  const btnShort = document.getElementById('briefing-len-short');
  if (btnFull && btnShort) {
    const isShort = TEAM_BRIEFING_STATE.length === 'short';
    btnFull.className = !isShort
      ? 'px-2.5 py-1 text-xs font-bold rounded-md bg-white text-gray-900 shadow-sm transition'
      : 'px-2.5 py-1 text-xs font-bold rounded-md text-gray-600 hover:text-gray-900 transition';
    btnShort.className = isShort
      ? 'px-2.5 py-1 text-xs font-bold rounded-md bg-white text-gray-900 shadow-sm transition'
      : 'px-2.5 py-1 text-xs font-bold rounded-md text-gray-600 hover:text-gray-900 transition';
  }

  const { teamPlayers } = getBriefingTeamPlayers();
  if (subtitle) {
    const angleLabel = TEAM_BRIEFING_ANGLES[TEAM_BRIEFING_STATE.angle].label;
    subtitle.textContent = teamPlayers.length > 0
      ? `Připraveno ${teamPlayers.length} hráčů (min. 180 min) · pohled: ${angleLabel} · bez odesílání jmen.`
      : 'Shrnutí klíčových dat kádru pro trenéry (bez odesílání jmen, hráči od 180 min).';
  }

  const key = getCurrentBriefingStateKey();
  const isInFlight = TEAM_BRIEFING_STATE.inFlight.has(key);
  const cached = TEAM_BRIEFING_STATE.cache[key];
  const errMsg = TEAM_BRIEFING_STATE.errors[key];

  if (isInFlight) {
    btn.disabled = true;
    btn.textContent = '⏳ Analyzuji data...';
    out.innerHTML = aiBuildSkeletonHtml('Připravuji anonymizovaný briefing kádru...');
    out.classList.remove('hidden');
  } else if (errMsg) {
    btn.disabled = false;
    btn.textContent = '🔄 Spustit znovu';
    out.innerHTML = aiBuildErrorHtml(errMsg, 'runOurTeamAiBriefing(true)');
    out.classList.remove('hidden');
  } else if (cached) {
    btn.disabled = false;
    btn.textContent = '🔄 Spustit znovu';
    out.innerHTML = aiBuildOutputHtml(cached.rawText, cached.nameMap, cached.metaLabel, 'copyActiveTeamBriefing(this)');
    out.classList.remove('hidden');
  } else {
    btn.disabled = false;
    btn.textContent = '✨ Vygenerovat briefing';
    out.innerHTML = '';
    out.classList.add('hidden');
  }
};

async function runOurTeamAiBriefing(forceRegenerate = false) {
  if (typeof canAccess !== 'function' || !canAccess('aiTeam')) return;
  const key = getCurrentBriefingStateKey();
  if (TEAM_BRIEFING_STATE.inFlight.has(key)) return;
  if (!forceRegenerate && TEAM_BRIEFING_STATE.cache[key]) {
    syncTeamBriefingUI();
    return;
  }

  const { ourTeam, teamPlayers } = getBriefingTeamPlayers();
  if (teamPlayers.length === 0) {
    TEAM_BRIEFING_STATE.errors[key] = 'Nenalezeni žádní hráči týmu s dostatkem minut (min. 180 min).';
    syncTeamBriefingUI();
    return;
  }

  const angleKey = TEAM_BRIEFING_STATE.angle;
  const lengthKey = TEAM_BRIEFING_STATE.length;
  const angleCfg = TEAM_BRIEFING_ANGLES[angleKey];

  const nameMap = { '[T1]': (typeof cleanTeamName === 'function' ? cleanTeamName(ourTeam) : ourTeam) };
  const safeVal = (p, keys, dec = 2) => {
  const v = typeof getSafeMetric === 'function' ? getSafeMetric(p, keys) : null;
  return v !== null ? Number(v.toFixed(dec)) : 0;
};

const anonymizedData = teamPlayers.map((p, idx) => {
  const token = `[P${idx + 1}]`;
  nameMap[token] = p.Player;
  const mins = parseInt(p['Minutes played'] || p['Minutes Played'] || p['Minutes']) || 0;
  const posStr = String(p.ratingGroup || p.Position || '-');
  const isGK = posStr.toUpperCase().includes('GK');

  const base = {
    id: token,
    post: posStr,
    vek: p.Age || null,
    minuty: mins,
    malyVzorekMinut: mins < 350,
    rating: p.rating != null ? Number(p.rating.toFixed(1)) : null,
    ratingPoznamka: mins < 300 ? 'pod 300 min — rating se záměrně nepočítá' : null
  };

  if (isGK) {
    let prev = safeVal(p, ['Prevented goals per 90_GK', 'Prevented goals per 90'], 2);
    if (Math.abs(prev) > 10) prev = Number((prev / 1000).toFixed(2));
    return {
      ...base,
      jeBrankar: true,
      saveRatePct: safeVal(p, ['Save rate %_GK', 'Save rate, %_GK', 'Save rate %', 'Save rate, %'], 1),
      zabraneneGoly90: prev,
      vybehy90: safeVal(p, ['Exits per 90_GK', 'Exits per 90'], 2),
      strelyProtiCelkem: safeVal(p, ['Shots against_GK', 'Shots against'], 0),
      prihrPct: safeVal(p, ['Accurate passes %', 'Accurate passes, %'], 1)
    };
  }

  return {
    ...base,
    jeBrankar: false,
    goly: safeVal(p, ['Goals'], 0),
    xG90: safeVal(p, ['xG per 90'], 2),
    xA90: safeVal(p, ['xA per 90'], 2),
    vapno90: safeVal(p, ['Touches in box per 90'], 2),
    progrPrihr90: safeVal(p, ['Progressive passes per 90'], 2),
    finTretina90: safeVal(p, ['Passes to final third per 90'], 2),
    vyvezeni90: safeVal(p, ['Progressive runs per 90'], 2),
    prihrPct: safeVal(p, ['Accurate passes %', 'Accurate passes, %'], 1),
    obrSoubojePct: safeVal(p, ['Defensive duels won %', 'Defensive duels won, %'], 1),
    hlavickyPct: safeVal(p, ['Aerial duels won %', 'Aerial duels won, %'], 1),
    ziskyPAdj: safeVal(p, ['PAdj Interceptions'], 2)
  };
});

  const lengthRule = lengthKey === 'short'
    ? `DÉLKA A STRUKTURA: Stručná verze pro rychlé přečtení před tréninkem nebo do WhatsAppu. Ignoruj více sekcí a napiš jen jednu sekci:\n\n### Shrnutí v 5 bodech\nPřesně 5 stručných, konkrétních odrážek (každá 1–2 věty opřené o data), které zachytí hlavní smysl zvoleného pohledu (${angleCfg.label}).`
    : angleCfg.fullTask;

  const systemInstruction = `Jsi respektovaný fotbalový analytik v mládežnickém klubu extrémně zaměřeném na rozvoj hráčů. Píšeš česky pro trenéry a vedení, kteří se s daty učí pracovat.

ZLATÁ PRAVIDLA:
1. Vycházej výhradně z dodaných čísel, nic si nevymýšlej. Každé tvrzení opři o konkrétní statistiku z dat.
2. Používej přesné kódy v hranatých závorkách ([T1], [P1], [P2]…). Nikdy je neskloňuj ani neměň (piš např. "u hráče [P1]", "tým [T1]").
3. ZÁKAZ poučování a dogmatických soudů: Nikdy nepiš "hráč neumí", "je slabý", "tým selhává" ani "trenér by měl". Mluv o rozvojovém prostoru, herní roli a věcech k ověření na videu. Data jsou vždy jen jeden z dílků skládačky vedle očí trenéra.
4. Pokud má hráč rating: null (ratingPoznamka: pod 300 min), neznamená to slabý výkon ani chybu — jen se mu rating kvůli menší minutáži zatím nepočítá.
5. Překládej čísla do fotbalové češtiny.
6. U hráčů s malyVzorekMinut: true (pod 350 min) zmiň menší vzorek minut a ber jejich per-90 čísla s rezervou. Hráče s jeBrankar: true hodnoť jen podle brankářských metrik, nesrovnávej je v xG/gólech s hráči v poli.
7. V textu nepoužívej oddělovače --- ani jiné vodorovné čáry. Pokud porovnáváš bez ligových průměrů, zdůrazni, že jde o srovnání uvnitř vlastního kádru (ne celé ligy).

${lengthRule}`;

  const prompt = `Zpracuj pohled "${angleCfg.label}" pro tým [T1] na základě těchto sezónních hráčských dat:\n${JSON.stringify(anonymizedData)}`;

  delete TEAM_BRIEFING_STATE.errors[key];
  TEAM_BRIEFING_STATE.inFlight.add(key);
  syncTeamBriefingUI();

  try {
    const rawAnswer = await window.callDuklaAI(prompt, systemInstruction, 'team');
    const lenLabel = lengthKey === 'short' ? 'Stručně (5 bodů)' : 'Plná verze';
    TEAM_BRIEFING_STATE.cache[key] = {
      rawText: rawAnswer,
      nameMap: nameMap,
      metaLabel: `${angleCfg.label} · ${lenLabel} · ${teamPlayers.length} hráčů (min. 180 min) · vygenerováno ${aiNowTime()}`
    };
  } catch (err) {
    TEAM_BRIEFING_STATE.errors[key] = err.message || 'Nepodařilo se získat odpověď od AI.';
  } finally {
    TEAM_BRIEFING_STATE.inFlight.delete(key);
    if (getCurrentBriefingStateKey() === key) syncTeamBriefingUI();
  }
}

// =========================================================
// B) AI ROZBOR PIZZA GRAFU (Varianta A: stateKey + cache + bez blokování)
// =========================================================

window.ACTIVE_PIZZA_SLOTS = { 1: null, 2: null };

const PIZZA_AI_STATE = {
  mode: 'scouting', // 'scouting' | 'interview'
  cache: {},
  inFlight: new Set(),
  errors: {}
};

function getVisiblePizzaSlots() {
  const isCompareOn = Boolean(document.getElementById('our-compare-toggle')?.checked);
  const s1 = window.ACTIVE_PIZZA_SLOTS[1] || null;
  const s2 = isCompareOn ? (window.ACTIVE_PIZZA_SLOTS[2] || null) : null;
  return { s1, s2, active: [s1, s2].filter(Boolean) };
}

function getCurrentPizzaStateKey() {
  const { active } = getVisiblePizzaSlots();
  if (active.length === 0) return '';
  const modeKey = active.length === 2 ? 'compare' : PIZZA_AI_STATE.mode;
  const parts = active.map(s =>
    `${s.team || ''}:${s.name || ''}:${s.ratingOverride || 'AUTO'}:${s.position || ''}:${s.minMinutes ?? 0}:${s.posFilter || 'All'}`
  );
  return `${modeKey}||${parts.join('||')}`;
}

function syncPizzaCardBorders(s1, s2) {
  const card1 = document.querySelector('#our-player-card .player-card');
  const card2 = document.querySelector('#our-compare-player-card .player-card');

  if (card1) {
    card1.classList.remove('border-t-4', 'border-brand-secondary', 'border-blue-600');
    if (s1) card1.classList.add('border-t-4', 'border-brand-secondary');
  }
  if (card2) {
    card2.classList.remove('border-t-4', 'border-brand-secondary', 'border-blue-600');
    if (s2) card2.classList.add('border-t-4', s1 ? 'border-blue-600' : 'border-brand-secondary');
  }
}

window.updatePizzaAiSlot = function(slotIndex, slotData) {
  window.ACTIVE_PIZZA_SLOTS[slotIndex] = slotData || null;
  syncPizzaAiUI();
};

function setPizzaAiMode(mode) {
  PIZZA_AI_STATE.mode = mode === 'interview' ? 'interview' : 'scouting';
  syncPizzaAiUI();
}

window.copyActivePizzaAi = function(btnEl) {
  const entry = PIZZA_AI_STATE.cache[getCurrentPizzaStateKey()];
  if (entry) aiCopyPlainText(entry.rawText, entry.nameMap, btnEl);
};

function syncPizzaAiUI() {
  if (typeof canAccess !== 'function' || !canAccess('aiPlayer')) return;
  const btnRun = document.getElementById('btn-ai-pizza-run');
  const toggle = document.getElementById('ai-pizza-mode-toggle');
  const compareBadge = document.getElementById('ai-pizza-compare-badge');
  const subtitle = document.getElementById('ai-pizza-subtitle');
  const filterBadge = document.getElementById('ai-pizza-filter-badge');
  const out = document.getElementById('ai-pizza-output');
  if (!btnRun || !out) return;

  const { s1, s2, active } = getVisiblePizzaSlots();
  syncPizzaCardBorders(s1, s2);

  // Vizuální přepínač režimu
  const btnScout = document.getElementById('mode-btn-scouting');
  const btnInt = document.getElementById('mode-btn-interview');
  if (btnScout && btnInt) {
    if (PIZZA_AI_STATE.mode === 'scouting') {
      btnScout.className = 'px-3 py-1.5 text-xs font-bold rounded-md bg-white text-gray-900 shadow-sm transition';
      btnInt.className = 'px-3 py-1.5 text-xs font-bold rounded-md text-gray-600 hover:text-gray-900 transition';
    } else {
      btnInt.className = 'px-3 py-1.5 text-xs font-bold rounded-md bg-white text-gray-900 shadow-sm transition';
      btnScout.className = 'px-3 py-1.5 text-xs font-bold rounded-md text-gray-600 hover:text-gray-900 transition';
    }
  }

  // Štítek aktivního kontextu výpočtu
  if (filterBadge) {
    if (active.length > 0) {
      filterBadge.textContent = `Kontext výpočtu: ${active[0].posFilterLabel || active[0].posFilter || 'Celá liga'} · min. ${active[0].minMinutes ?? 0} min`;
    } else {
      const posEl = document.getElementById('our-position-filter-select') || document.getElementById('position-filter-select');
      const minEl = document.getElementById('our-min-minutes-slider') || document.getElementById('min-minutes-slider');
      const posText = posEl?.options[posEl.selectedIndex]?.text || 'Celá liga (Všichni v poli)';
      const minVal = minEl ? minEl.value : 300;
      filterBadge.textContent = `Kontext výpočtu: ${posText} · min. ${minVal} min`;
    }
  }

  if (active.length === 0) {
    btnRun.disabled = true;
    btnRun.textContent = '✨ Vygenerovat rozbor';
    toggle?.classList.add('hidden');
    compareBadge?.classList.add('hidden');
    if (subtitle) subtitle.textContent = 'Vyber alespoň jednoho hráče do Pizza grafu.';
    out.classList.add('hidden');
    out.innerHTML = '';
    return;
  }

  if (active.length === 1) {
    toggle?.classList.remove('hidden');
    compareBadge?.classList.add('hidden');
    if (subtitle) subtitle.textContent = `Připraven anonymizovaný rozbor pro: ${active[0].name}`;
  } else {
    toggle?.classList.add('hidden');
    compareBadge?.classList.remove('hidden');
    if (subtitle) subtitle.textContent = `Připraveno anonymizované porovnání: ${active[0].name} vs. ${active[1].name}`;
  }

  const key = getCurrentPizzaStateKey();
  const isInFlight = PIZZA_AI_STATE.inFlight.has(key);
  const cached = PIZZA_AI_STATE.cache[key];
  const errMsg = PIZZA_AI_STATE.errors[key];

  if (isInFlight) {
    btnRun.disabled = true;
    btnRun.textContent = '⏳ Zpracovávám...';
    out.innerHTML = aiBuildSkeletonHtml('Generuji rozbor podle aktuálního grafu (můžeš mezitím klidně přepnout na jiného hráče)...');
    out.classList.remove('hidden');
  } else if (errMsg) {
    btnRun.disabled = false;
    btnRun.textContent = '🔄 Spustit znovu';
    out.innerHTML = aiBuildErrorHtml(errMsg, 'runPizzaAiAnalysis(true)');
    out.classList.remove('hidden');
  } else if (cached) {
    btnRun.disabled = false;
    btnRun.textContent = '🔄 Spustit znovu';
    out.innerHTML = aiBuildOutputHtml(cached.rawText, cached.nameMap, cached.metaLabel, 'copyActivePizzaAi(this)');
    out.classList.remove('hidden');
  } else {
    btnRun.disabled = false;
    btnRun.textContent = '✨ Vygenerovat rozbor';
    out.innerHTML = '';
    out.classList.add('hidden');
  }
}

async function runPizzaAiAnalysis(forceRegenerate = false) {
  if (typeof canAccess !== 'function' || !canAccess('aiPlayer')) return;
const includeRatings = canAccess('ratings');
  const { active } = getVisiblePizzaSlots();
  if (active.length === 0) return;

  const key = getCurrentPizzaStateKey();
  if (!key || PIZZA_AI_STATE.inFlight.has(key)) return;
  if (!forceRegenerate && PIZZA_AI_STATE.cache[key]) {
    syncPizzaAiUI();
    return;
  }

  const modeSnapshot = active.length === 2 ? 'compare' : PIZZA_AI_STATE.mode;
  const refLabel = active[0].posFilterLabel || active[0].posFilter || 'Celá liga';
  const refMinMins = active[0].minMinutes ?? 0;

  // 1. ANONYMIZACE DAT (žádná jména ani klub nejdou ven)
  const nameMap = {};
  const anonymizedPlayers = active.map((slot, idx) => {
    const token = `[P${idx + 1}]`;
    nameMap[token] = {
      name: slot.name,
      colorClass: idx === 0 ? 'text-brand-secondary' : 'text-blue-700'
    };

const mins = Number(slot.minutes) || 0;
  const obj = {
    id: token,
    post: slot.position || '-',
    vek: slot.age || null,
    minuty: mins,
    malyVzorekMinut: mins < 350,
    referencniSkupinaPercentilu: refLabel,
    minimalniMinutyFiltru: refMinMins,
    metrikyPizzaGrafu: slot.metrics
  };
  if (includeRatings) {
    obj.hodnocenoJako = (slot.ratingOverride && slot.ratingOverride !== 'AUTO') ? slot.ratingOverride : null;
    obj.rating = slot.rating != null ? Number(Number(slot.rating).toFixed(1)) : null;
    obj.ratingPoznamka = mins < 300 ? 'pod 300 min — rating se záměrně nepočítá' : null;
  }
  return obj;
  });
const ratingRule = includeRatings
  ? ' Pokud má ratingPoznamka, zmiň, že pod 300 min se rating záměrně nepočítá. Rating se vždy počítá vůči přesné podskupině postu (CB/FB/CM/AMW/CF/GK), zatímco percentily vycházejí ze zvoleného filtru.'
  : ' Nepoužívej pojem rating ani celkovou číselnou známku hráče (ani nezmiňuj, že chybí).';
  // 2. SPOLEČNÁ PRAVIDLA TÓNU (diplomacie + překlad do lidštiny + respekt k filtru)
  const baseRules = `Jsi respektovaný fotbalový analytik v mládežnickém klubu extrémně zaměřeném na rozvoj hráčů. Píšeš česky pro trenéry a vedení, kteří se s daty učí pracovat.
ZLATÁ PRAVIDLA:
1. Vycházej výhradně z dodaných čísel, nic si nevymýšlej.
2. Používej přesné kódy v hranatých závorkách ([P1], případně [P2]). Nikdy je neskloňuj ani neměň (piš např. "u hráče [P1]", "profil hráče [P2]").
3. ZÁKAZ poučování a dogmatických soudů: Nikdy nepiš "hráč neumí", "je slabý" nebo "trenér by měl". Místo toho mluv o rozvojovém prostoru, herní roli a věcech k ověření na videu. Data jsou vždy jen doplněk k očím trenéra.
4. Překládej čísla do normální fotbalové řeči (když zmíníš percentil nebo metriku, hned vysvětli, co to znamená na hřišti) a vždy ber v úvahu, vůči jaké skupině jsou percentily spočítány (${refLabel}, min. ${refMinMins} min) — nepiš "proti celé lize", pokud jde o zúženou skupinu.
5. Pokud má hráč v datech malyVzorekMinut: true, jemně na začátku ještě před prvním nadpisem ### upozorni, že jde o menší vzorek minut a čísla je potřeba brát s rezervou.${ratingRule}.
6. U brankářů vyjadřuje percentil u "Obdr. góly / 90" už obrácenou hodnotu (vyšší percentil = méně obdržených gólů). Metriky "Střely proti/90" a "xGA / 90" měří objem práce, kterému brankář čelí (ne kvalitu zákroků ani kvalitu obrany). V textu nepoužívej oddělovače ---.`;

  let systemInstruction = '';
  let prompt = '';
  let modeLabel = '';

  if (modeSnapshot === 'compare') {
    modeLabel = 'Skautingové porovnání';
    systemInstruction = `${baseRules}

TVŮJ ÚKOL: Srovnej hráče [P1] a [P2] jako taktický a typologický rozbor pro trenérský štáb. Nehledej "vítěze", ale ostrý fotbalový kontrast. Rozděl text přesně do těchto 5 sekcí pomocí ### :

### 1. Archetypový souboj (kdo je kdo)
Dej oběma hráčům jasnou, srozumitelnou herní nálepku opřenou o data (jaký typ hráče je [P1] a jaký [P2]).

### 2. Největší datové kontrasty
Nevyjmenovávej všechny metriky. Vytáhni jen 2–3 největší rozdíly v percentilech/hodnotách a přelož je do toho, co je reálně vidět na hřišti.

### 3. Taktický trade-off (co získáš vs. co obětuješ)
Konkrétně popiš, co týmu přinese nasazení hráče [P1] a za jakou cenu, a naopak co přinese [P2] — do jakého typu zápasu nebo proti jakému soupeři se který hodí víc.

### 4. Synergie: Jak fungují vedle sebe?
Zhodnoť, zda si [P1] a [P2] profilově konkurují o stejnou roli, nebo se jejich silné stránky vzájemně kryjí a dávalo by smysl postavit je v sestavě vedle sebe.

### 5. Kontext a férové srovnání
Stručné upozornění na případný rozdíl v odehraných minutách, věku nebo odlišné roli/postu, které mohou srovnání zkreslovat.`;

    prompt = `Porovnej tyto dva hráče na základě dat z jejich Pizza grafů:\n${JSON.stringify(anonymizedPlayers)}`;
  } else if (modeSnapshot === 'interview') {
    modeLabel = 'Podklad pro pohovor';
    systemInstruction = `${baseRules}

TVŮJ ÚKOL: Připrav trenérovi stručný a praktický podklad pro individuální rozvojový pohovor s hráčem [P1]. Rozděl text přesně do těchto 3 sekcí pomocí ### :

### 1. Co ocenit (budování sebevědomí)
2–3 konkrétní silné zbraně z dat, za které hráče pochválit, aby viděl měřitelný dopad své hry.

### 2. Hlavní rozvojové výzvy (1–2 priority)
Vyber maximálně dvě nejzásadnější oblasti s prostorem pro posun. Formuluj je motivačně a rozvojově, ne jako seznam chyb.

### 3. Otázky k videu pro hráče
2–3 otevřené, konkrétní otázky, které může trenér položit přímo hráči u videa, aby hráč sám přemýšlel o svém řešení situací.`;

    prompt = `Připrav podklad pro individuální pohovor s hráčem [P1] na základě těchto dat z Pizza grafu:\n${JSON.stringify(anonymizedPlayers[0])}`;
  } else {
    modeLabel = 'Skautingový profil';
    systemInstruction = `${baseRules}

TVŮJ ÚKOL: Vytvoř neutrální, manažersky bezpečný a srozumitelný datový profil hráče [P1] pro trenéry i vedení klubu. Rozděl text přesně do těchto 3 sekcí pomocí ### :

### 1. Herní typologie
2–3 věty, které přeloží tvar Pizza grafu do normální fotbalové češtiny (jaký je to herní typ podle dat).

### 2. O co se dnes opírá (silné zbraně)
3 nejvýraznější metriky opřené o konkrétní percentily a hodnoty — v čem má nadstandard oproti referenční skupině (${refLabel}).

### 3. Rozvojový potenciál a kontext k ověření
Kde má čísla nižší — formulováno čistě jako věcný podnět, co stojí za ověření na videu a v kontextu jeho herní role v týmu.`;

    prompt = `Vytvoř datový profil hráče [P1] na základě těchto dat z Pizza grafu:\n${JSON.stringify(anonymizedPlayers[0])}`;
  }

  delete PIZZA_AI_STATE.errors[key];
  PIZZA_AI_STATE.inFlight.add(key);
  syncPizzaAiUI();

  try {
    const rawAnswer = await window.callDuklaAI(prompt, systemInstruction, 'player');
    const playersDesc = active.length === 2
      ? `${active[0].position} vs. ${active[1].position}`
      : `${active[0].position}`;

    PIZZA_AI_STATE.cache[key] = {
      rawText: rawAnswer,
      nameMap: nameMap,
      metaLabel: `${modeLabel} · ${playersDesc} · ${refLabel} · min. ${refMinMins} min · vygenerováno ${aiNowTime()}`
    };
  } catch (err) {
    PIZZA_AI_STATE.errors[key] = err.message || 'Nepodařilo se získat odpověď od AI.';
  } finally {
    PIZZA_AI_STATE.inFlight.delete(key);
    if (getCurrentPizzaStateKey() === key) syncPizzaAiUI();
  }
}
// =========================================================
// C) TAKTICKÝ AI CHAT PRO ZÁLOŽKU SOUPEŘ (BETA – Robustní v2)
// =========================================================

const OPP_CONCEPT_NAMES = {
  "1": "Přímočarost a postup vpřed",
  "2": "Odvaha a hrozba kolem boxu",
  "3": "Efektivita a zakončení",
  "4": "Aktivní obrana a presing",
  "5": "Přepínání po zisku a ztrátě",
  "6": "Hernost a kontrola míče",
  "7": "Standardní situace",
  "8": "Gegenpressing a okamžitý zisk"
};

// Explicitní směr (higher = více je lépe, lower = méně je lépe, style = styl/objem bez automatického "lepší/horší")
// + poznámka k vlastnictví akce, aby model nezaměnil vlastní rohy/protiútoky za inkasované.
const OPP_METRIC_META = {
  // 1 – Přímočarost a postup vpřed
  "Progressive passes":           { dir: 'style',  note: 'celkový počet vlastních progresivních přihrávek (pokusy), úspěšnost je zvlášť v %' },
  "Progressive passes%":          { dir: 'higher', note: 'úspěšnost vlastních progresivních přihrávek' },
  "Forward passes":               { dir: 'style',  note: 'celkový počet vlastních přihrávek vpřed' },
  "Forward passes%":              { dir: 'higher' },
  "Passes to final third":        { dir: 'higher', note: 'vlastní přihrávky do finální třetiny' },
  "Passes to final third%":       { dir: 'higher' },
  "Smart passes":                 { dir: 'higher', note: 'vlastní chytré/průnikové přihrávky' },
  "Smart passes%":                { dir: 'higher' },
  "Deep completed passes":        { dir: 'higher', note: 'vlastní zkompletované přihrávky hluboko' },
  "Average pass length":          { dir: 'style',  note: 'styl: kratší kombinace vs. přímější hra' },

  // 2 – Odvaha a hrozba kolem boxu
  "Penalty area entries":         { dir: 'higher', note: 'vlastní vstupy do soupeřova vápna' },
  "Penalty area entries_runs":    { dir: 'higher', note: 'vlastní náběhy do soupeřova vápna (ne inkasované)' },
  "Penalty area entries_crosses": { dir: 'style',  note: 'vlastní vstupy do vápna přes centry' },
  "Touches in penalty area":      { dir: 'higher', note: 'vlastní dotyky v soupeřově vápně' },
  "Offensive duels":              { dir: 'style',  note: 'počet vlastních ofenzivních soubojů' },
  "Offensive duels%":             { dir: 'higher', note: 'úspěšnost vlastních ofenzivních soubojů' },
  "Crosses":                      { dir: 'style',  note: 'počet vlastních centrů (styl útoku)' },
  "Crosses%":                     { dir: 'higher' },
  "Deep completed crosses":       { dir: 'higher' },
  "Positional attacks":           { dir: 'style',  note: 'počet vlastních postupných útoků' },
  "Positional attacks%":          { dir: 'higher' },

  // 3 – Efektivita a zakončení
  "xG":                           { dir: 'higher', note: 'vlastní očekávané góly na zápas' },
  "Shots":                        { dir: 'higher', note: 'vlastní střely na zápas' },
  "On target":                    { dir: 'higher', note: 'vlastní střely na branku' },
  "Shots on target%":             { dir: 'higher' },
  "Goals":                        { dir: 'higher', note: 'vstřelené góly' },
  "Shotsfromoutside":             { dir: 'style',  note: 'počet vlastních střel z dálky' },
  "Shotsfromoutside%":            { dir: 'style',  note: 'přesnost/podíl vlastních střel z dálky' },
  "Average shot distance":        { dir: 'style',  note: 'průměrná vzdálenost vlastních střel (m)' },
  "xGA":                          { dir: 'lower',  note: 'očekávané INKASOVANÉ góly — NIŽŠÍ číslo znamená LEPŠÍ obranu' },

  // 4 & 8 – Aktivní obrana, presing, gegenpressing
  "PPDA":                         { dir: 'lower',  note: 'intenzita presinku bez míče při soupeřově rozehrávce — NIŽŠÍ číslo = intenzivnější presink' },
  "HighRecoveries":               { dir: 'higher', note: 'vlastní zisky míče vysoko na hřišti' },
  "Defensive duels":              { dir: 'style',  note: 'objem defenzivních soubojů (závisí i na držení míče)' },
  "Defensive duels%":             { dir: 'higher', note: 'úspěšnost vlastních defenzivních soubojů' },
  "Interceptions":                { dir: 'higher', note: 'týmový počet zachycených přihrávek' },
  "Aerial duels":                 { dir: 'style' },
  "Aerial duels%":                { dir: 'higher' },
  "Shots against_ontarget":       { dir: 'lower',  note: 'střely soupeřů na branku týmu [SOUPEŘ] — nižší je lepší' },
  "Shots against":                { dir: 'lower',  note: 'střely soupeřů proti týmu [SOUPEŘ] — nižší je lepší' },
  "Goals against":                { dir: 'lower',  note: 'inkasované góly — nižší je lepší' },
  "Fouls":                        { dir: 'lower',  note: 'spáchané fauly' },

  // 5 – Přepínání po zisku a ztrátě
  "Recoveries":                   { dir: 'style',  note: 'celkové zisky míče (objem)' },
  "LowRecoveries":                { dir: 'style',  note: 'zisky míče nízko u vlastního vápna' },
  "MediumRecoveries":             { dir: 'style',  note: 'zisky míče ve středu hřiště' },
  "Losses":                       { dir: 'lower',  note: 'celkové ztráty míče — nižší je lepší' },
  "LowLosses":                    { dir: 'lower',  note: 'ztráty míče hluboko na vlastní polovině — nižší je lepší' },
  "MediumLosses":                 { dir: 'lower',  note: 'ztráty míče ve středu hřiště — nižší je lepší' },
  "HighLosses":                   { dir: 'lower',  note: 'ztráty míče vysoko na útočné polovině' },
  "Counterattacks":               { dir: 'style',  note: 'vlastní protiútoky týmu [SOUPEŘ] (NE inkasované protiútoky!)' },
  "Counterattacks%":              { dir: 'higher', note: 'úspěšnost zakončení vlastních protiútoků' },
  "Average passes per possession":{ dir: 'style',  note: 'styl: kratší vs. delší držení míče' },

  // 6 – Hernost a kontrola míče
  "Possession %":                 { dir: 'style',  note: 'styl: držení míče v %' },
  "Passes":                       { dir: 'style',  note: 'objem vlastních přihrávek' },
  "Passes%":                      { dir: 'higher', note: 'celková úspěšnost přihrávek' },
  "Match tempo":                  { dir: 'style',  note: 'počet přihrávek za minutu' },
  "Lateral passes":               { dir: 'style' },
  "Lateral passes%":              { dir: 'higher' },
  "Long passes":                  { dir: 'style',  note: 'počet dlouhých přihrávek' },
  "Long passes%":                 { dir: 'higher', note: 'úspěšnost dlouhých přihrávek' },
  "Long pass%":                   { dir: 'style',  note: 'podíl dlouhých přihrávek ze všech' },
  "Back passes":                  { dir: 'style' },
  "Back passes%":                 { dir: 'higher' },
  "Clearances":                   { dir: 'style',  note: 'odkopy (styl/tlak)' },

  // 7 – Standardní situace (POZOR: vše jsou vlastní standardky!)
  "Set pieces":                   { dir: 'style',  note: 'vlastní standardní situace (NE inkasované)' },
  "Set pieces%":                  { dir: 'higher', note: 'zakončení vlastních standardních situací' },
  "Corners":                      { dir: 'style',  note: 'vlastní zahrávané rohy (NE rohy proti!)' },
  "Corners%":                     { dir: 'higher', note: 'zakončení vlastních rohů' },
  "Free kicks":                   { dir: 'style',  note: 'vlastní volné kopy (NE proti!)' },
  "Free kicks%":                  { dir: 'higher', note: 'zakončení vlastních volných kopů' },
  "Penalties":                    { dir: 'style',  note: 'vlastní zahrávané penalty' },
  "Penalties%":                   { dir: 'higher', note: 'úspěšnost vlastních penalt' },
  "Throw ins":                    { dir: 'style',  note: 'vlastní vhazování' },
  "Throw ins%":                   { dir: 'higher', note: 'úspěšnost vlastních vhazování' }
};
const OPP_SKIP_SIGNALS = new Set([
  'Throw ins', 'Throw ins%',
  'Back passes', 'Back passes%',
  'Lateral passes', 'Lateral passes%',
  'Long passes%', 'Counterattacks%',
  'Shots on target%', 'Passes to final third%',
  'Penalties', 'Penalties%',
  'Free kicks', 'Free kicks%',
  'Offensive duels', 'Defensive duels', 'Aerial duels'
]);

const OPP_STOPWORDS = new Set([
  'praha', 'brno', 'ostrava', 'plzen', 'plzeň', 'ceske', 'české', 'budejovice',
  'budějovice', 'hradec', 'kralove', 'králové', 'mlada', 'mladá', 'boleslav',
  'usti', 'ústí', 'ceska', 'česká', 'fotbal', 'club', 'sport', 'united'
]);

const OPP_CHAT_STATE = {
  opponent: '',
  sampleKey: '',
  messages: [],
  nameMap: {},
  isLoading: false
};

function oppAiEscapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function oppAiFormatNumber(val, key = '') {
  if (val === null || val === undefined || isNaN(val)) return null;
  if (key.includes('%')) return Number(val.toFixed(1));
  return Number(val.toFixed(2));
}

function oppAiGetMatchValue(m, col) {
  if (m[col] !== undefined && m[col] !== null && m[col] !== '') {
    const v = parseFloat(String(m[col]).replace(',', '.'));
    if (!isNaN(v)) return v;
  }
  const aliases = {
    'xG': 'xg',
    'xGA': 'xga',
    'PPDA': 'ppda',
    'Possession %': 'possession',
    'Shots': 'shots',
    'Goals': 'goals'
  };
  const alt = aliases[col];
  if (alt && m[alt] !== undefined && !isNaN(parseFloat(m[alt]))) return parseFloat(m[alt]);
  return NaN;
}

function oppBuildVerdict(oppVal, lgMean, lgStd, dir, col) {
  if (oppVal === null || isNaN(oppVal) || lgMean === null || isNaN(lgMean)) {
    return { text: 'bez dat', zDir: 0, bucket: 'none' };
  }
  if (!lgStd || lgStd < 1e-6) {
    return { text: 'shodné s ligovým průměrem', zDir: 0, bucket: 'avg' };
  }

  const rawZ = (oppVal - lgMean) / lgStd;
  const zDir = dir === 'lower' ? -rawZ : rawZ;
  const diff = oppVal - lgMean;
  const unit = col.includes('%') ? ' p.b.' : '';
  const diffStr = `${diff >= 0 ? '+' : ''}${col.includes('%') ? diff.toFixed(1) : diff.toFixed(2)}${unit}`;
  const minRealDiff = col.includes('%') ? 2.5 : 0;
if (Math.abs(diff) < minRealDiff) {
  return { text: `ligový průměr / v normě (${diffStr}, malý rozdíl)`, zDir, bucket: 'avg' };
}

  if (dir === 'style') {
    if (rawZ >= 0.75) return { text: `styl: výrazně VYŠŠÍ než liga (${diffStr})`, zDir: rawZ, bucket: 'style_high' };
    if (rawZ >= 0.40) return { text: `styl: mírně vyšší než liga (${diffStr})`, zDir: rawZ, bucket: 'style_mid' };
    if (rawZ <= -0.75) return { text: `styl: výrazně NIŽŠÍ než liga (${diffStr})`, zDir: rawZ, bucket: 'style_low' };
    if (rawZ <= -0.40) return { text: `styl: mírně nižší než liga (${diffStr})`, zDir: rawZ, bucket: 'style_mid' };
    return { text: `styl: kolem ligového průměru (${diffStr})`, zDir: rawZ, bucket: 'avg' };
  }

  if (zDir >= 1.05) return { text: `výrazně LEPŠÍ než liga (${diffStr})`, zDir, bucket: 'strong' };
  if (zDir >= 0.60) return { text: `mírně LEPŠÍ než liga (${diffStr})`, zDir, bucket: 'good' };
  if (zDir <= -1.05) return { text: `výrazně HORŠÍ než liga (${diffStr})`, zDir, bucket: 'weak' };
  if (zDir <= -0.60) return { text: `mírně HORŠÍ než liga (${diffStr})`, zDir, bucket: 'below' };
  return { text: `ligový průměr / v normě (${diffStr}, malý rozdíl)`, zDir, bucket: 'avg' };
}

function buildOpponentLeagueStandings() {
  const teams = {};
  if (typeof getFacrKody === 'function') {
    Object.values(getFacrKody()).forEach(name => {
      teams[name] = { pts: 0, gf: 0, ga: 0, w: 0, d: 0, l: 0, z: 0 };
    });
  }

  (FACR_MATCHES || []).forEach(m => {
    if (!m['Score'] || !String(m['Score']).includes(':')) return;
    const homeName = getTeamName(m['Home']);
    const awayName = getTeamName(m['Away']);
    const [hgStr, agStr] = String(m['Score']).split('(')[0].replace(/[^\d:]/g, '').split(':');
    const hg = parseInt(hgStr, 10);
    const ag = parseInt(agStr, 10);
    if (isNaN(hg) || isNaN(ag)) return;

    if (!teams[homeName]) teams[homeName] = { pts: 0, gf: 0, ga: 0, w: 0, d: 0, l: 0, z: 0 };
    if (!teams[awayName]) teams[awayName] = { pts: 0, gf: 0, ga: 0, w: 0, d: 0, l: 0, z: 0 };

    teams[homeName].z++; teams[homeName].gf += hg; teams[homeName].ga += ag;
    teams[awayName].z++; teams[awayName].gf += ag; teams[awayName].ga += hg;

    if (hg > ag) { teams[homeName].pts += 3; teams[homeName].w++; teams[awayName].l++; }
    else if (hg === ag) { teams[homeName].pts += 1; teams[homeName].d++; teams[awayName].pts += 1; teams[awayName].d++; }
    else { teams[awayName].pts += 3; teams[awayName].w++; teams[homeName].l++; }
  });

  const sorted = Object.entries(teams)
    .filter(([, s]) => s.z > 0)
    .sort((a, b) => (b[1].pts - a[1].pts) || ((b[1].gf - b[1].ga) - (a[1].gf - a[1].ga)));

  const map = {};
  sorted.forEach(([name, s], idx) => {
    map[name] = {
      poradi: `${idx + 1}. z ${sorted.length}`,
      zapasy: s.z,
      bilance_VRP: `${s.w}-${s.d}-${s.l}`,
      skore: `${s.gf}:${s.ga}`,
      goly_na_zapas: Number((s.gf / s.z).toFixed(2)),
      inkasovane_na_zapas: Number((s.ga / s.z).toFixed(2)),
      body: s.pts,
      ppg: Number((s.pts / s.z).toFixed(2))
    };
  });
  return map;
}

function buildOpponentAiContext(opp) {
  const myTeam = (typeof CONFIG !== 'undefined' && CONFIG.primaryTeam) ? CONFIG.primaryTeam : '';
  const isRolling = Boolean(document.getElementById('rolling-form-toggle')?.checked);
  const nameMap = {
    '[SOUPEŘ]': { label: cleanTeamName(opp), cls: 'text-brand-secondary font-bold' },
    '[NÁŠ TÝM]': { label: cleanTeamName(myTeam), cls: 'text-brand-primary font-bold' }
  };

  // 1. Tabulka a pokrytí dat
  const standings = buildOpponentLeagueStandings();
  const facrPlayed = (FACR_MATCHES || []).filter(m => {
    if (!m['Score'] || !String(m['Score']).includes(':')) return false;
    return getTeamName(m['Home']) === opp || getTeamName(m['Away']) === opp;
  });
  const allOppWyscout = (ALL_MATCHES || []).filter(m => m.team === opp);
  const oppMatches = (MATCHES || []).filter(m => m.team === opp);
  const fullSchedOpp = getFullTeamSchedule(opp);

  // 2. Doma vs. venku (z aktuálního vzorku MATCHES)
  const calcSplit = (isHomeVal) => {
    const ms = oppMatches.filter(m => m.isHome === isHomeVal);
    if (!ms.length) return { zapasy: 0 };
    const avg = (fn) => Number((ms.reduce((s, m) => s + (Number(fn(m)) || 0), 0) / ms.length).toFixed(2));
    return {
      zapasy: ms.length,
      xG: avg(m => m.xg),
      xGA: avg(m => m.xga),
      xG_rozdil: Number((avg(m => m.xg) - avg(m => m.xga)).toFixed(2)),
      strely: avg(m => m.shots),
      ppda: Number(avg(m => m.ppda).toFixed(1)),
      drzeniPct: Number(avg(m => m.possession).toFixed(1))
    };
  };

  // 3. Formace (celosezónní ALL_MATCHES)
  const formationsMap = {};
  allOppWyscout.forEach(m => {
    let f = m['Scheme'] || m['scheme'] || m['Formation'] || m['formation'];
    f = (f && typeof f === 'string' && f.trim() !== '-' && f.trim() !== '') ? f.split('(')[0].trim() : 'Neznámá';
    if (!formationsMap[f]) formationsMap[f] = { c: 0, xg: 0, xga: 0, ppda: 0 };
    formationsMap[f].c++;
    formationsMap[f].xg += (Number(m.xg) || 0);
    formationsMap[f].xga += (Number(m.xga) || 0);
    formationsMap[f].ppda += (Number(m.ppda) || 0);
  });
  const formace = Object.entries(formationsMap)
    .map(([nazev, v]) => ({
      formace: nazev,
      zapasy: v.c,
      malyVzorek: v.c < 3,
      xG: Number((v.xg / v.c).toFixed(2)),
      xGA: Number((v.xga / v.c).toFixed(2)),
      ppda: Number((v.ppda / v.c).toFixed(1))
    }))
    .sort((a, b) => b.zapasy - a.zapasy);

  // 4. Posledních 6 zápasů + oddělené vzájemné zápasy (z celé sezony, jednoznačná perspektiva!)
  const posledniZapasy = fullSchedOpp.slice(0, 6).map(m => {
    const rawScheme = m['Scheme'] || m['Formation'] || '-';
    const obj = {
      datum: m.date || '-',
      kde_hral_souper: m.isHome ? 'Doma' : 'Venku',
      vysledek_pro_souper: m.goals > m.goalsAgainst ? 'V' : (m.goals < m.goalsAgainst ? 'P' : 'R'),
      goly_souper: m.goals,
      goly_proti: m.goalsAgainst,
      maWyscout: Boolean(m.hasWyscout)
    };
    if (m.opponent === myTeam) obj.proti = '[NÁŠ TÝM]';
    if (m.hasWyscout) {
      obj.formace = rawScheme !== '-' ? String(rawScheme).split('(')[0].trim() : '-';
      obj.xG_souper = Number((Number(m.xg) || 0).toFixed(2));
      obj.xGA_souper = Number((Number(m.xga) || 0).toFixed(2));
      obj.ppda_souper = Number((Number(m.ppda) || 0).toFixed(1));
    }
    return obj;
  });

  const vzajemneZapasy = fullSchedOpp
    .filter(m => myTeam && m.opponent === myTeam)
    .map(m => {
      const base = {
        datum: m.date || '-',
        kde_hral_souper: m.isHome ? 'Doma' : 'Venku',
        vysledek_pro_souper: m.goals > m.goalsAgainst ? 'V' : (m.goals < m.goalsAgainst ? 'P' : 'R'),
        goly_souper: m.goals,
        goly_nas_tym: m.goalsAgainst
      };
      if (m.hasWyscout) {
        base.xG_souper = Number((Number(m.xg) || 0).toFixed(2));
        base.xG_nas_tym = Number((Number(m.xga) || 0).toFixed(2));
        base.shrnuti_pohled_souper = `[SOUPEŘ] ${m.goals}:${m.goalsAgainst} [NÁŠ TÝM], xG ${base.xG_souper} : ${base.xG_nas_tym}`;
      } else {
        base.shrnuti_pohled_souper = `[SOUPEŘ] ${m.goals}:${m.goalsAgainst} [NÁŠ TÝM] (bez Wyscout xG)`;
      }
      return base;
    });

  // 5. Všech 8 složek KONCEPCE s předpočítanými z-skóre a slovními verdikty
  const koncepcePorovnani = {};
  const strongSignals = [];
  const weakSignals = [];
  const styleSignals = [];
  const seenKeys = new Set();

  Object.entries(KONCEPCE || {}).forEach(([k, cols]) => {
    const catName = OPP_CONCEPT_NAMES[k] || k;
    koncepcePorovnani[catName] = cols.map(col => {
      const byTeam = {};
      (MATCHES || []).forEach(m => {
        if (!m.team) return;
        const v = oppAiGetMatchValue(m, col);
        if (isNaN(v)) return;
        if (!byTeam[m.team]) byTeam[m.team] = { s: 0, c: 0 };
        byTeam[m.team].s += v;
        byTeam[m.team].c++;
      });

      const teamAvgs = Object.values(byTeam).map(d => d.s / d.c);
      const oppRaw = byTeam[opp] ? byTeam[opp].s / byTeam[opp].c : null;
      const myRaw = byTeam[myTeam] ? byTeam[myTeam].s / byTeam[myTeam].c : null;
      const lgMean = teamAvgs.length ? teamAvgs.reduce((a, b) => a + b, 0) / teamAvgs.length : null;
      const lgStd = teamAvgs.length >= 3
        ? Math.sqrt(teamAvgs.reduce((a, b) => a + Math.pow(b - lgMean, 2), 0) / teamAvgs.length)
        : 0;

      const meta = OPP_METRIC_META[col] || { dir: 'style' };
      const verdict = oppBuildVerdict(oppRaw, lgMean, lgStd, meta.dir, col);

      const entry = {
        metrika: t(col),
        souper: oppAiFormatNumber(oppRaw, col),
        nasTym: oppAiFormatNumber(myRaw, col),
        liga: oppAiFormatNumber(lgMean, col),
        verdikt_vs_liga: verdict.text
      };
      if (meta.dir === 'lower') entry.smer = 'méně je lépe';
      if (meta.note) entry.co_to_meri = meta.note;

      // Automatické vytažení nejsilnějších / nejslabších / stylových odchylek (bez duplicit mezi sekcemi)
 if (!seenKeys.has(col) && !OPP_SKIP_SIGNALS.has(col) && oppRaw !== null && lgStd > 0) {
        seenKeys.add(col);
        const brief = `${t(col)}: [SOUPEŘ] ${entry.souper} vs. liga ${entry.liga} ([NÁŠ TÝM] ${entry.nasTym ?? '-'}) — ${verdict.text}`;
        if (verdict.bucket === 'strong' || verdict.bucket === 'good') {
          strongSignals.push({ z: verdict.zDir, text: brief });
        } else if (verdict.bucket === 'weak' || verdict.bucket === 'below') {
          weakSignals.push({ z: verdict.zDir, text: brief });
        } else if (verdict.bucket === 'style_high' || verdict.bucket === 'style_low') {
          styleSignals.push({ z: Math.abs(verdict.zDir), text: brief });
        }
      }

      return entry;
    });
  });

  strongSignals.sort((a, b) => b.z - a.z);
  weakSignals.sort((a, b) => a.z - b.z);
  styleSignals.sort((a, b) => b.z - a.z);

  // 6. Anonymizovaní klíčoví hráči a exekutoři standardek (s filtrem kategorie!)
  const teamPlayers = (PLAYERS_DATA || []).filter(p => {
    if (typeof matchesCurrentCategory === 'function' && !matchesCurrentCategory(p)) return false;
    const pTeam = String(p['Team'] || p['Team within selected timeframe'] || p['team'] || '').trim();
    return pTeam === opp.trim();
  });

  const playerTokenMap = new Map();
  let hCounter = 1;
  const registerPlayer = (p) => {
    if (!playerTokenMap.has(p.Player)) {
      const token = `[H${hCounter++}]`;
      playerTokenMap.set(p.Player, token);
      nameMap[token] = { label: p.Player, cls: 'font-bold text-gray-900 underline decoration-brand-secondary/40' };
    }
    return playerTokenMap.get(p.Player);
  };

  const getMins = p => parseInt(p['Minutes played'] || p['Minutes Played'] || p['Minutes']) || 0;
  const num = (p, keys) => {
    const v = getSafeMetric(p, keys);
    return v !== null ? v : 0;
  };
  const getLine = (p) => {
    const grp = p.ratingGroup;
    if (grp === 'GK') return 'GK';
    if (grp === 'CB' || grp === 'FB') return 'DEF';
    if (grp === 'CM' || grp === 'AMW') return 'MID';
    if (grp === 'CF') return 'ATT';
    const firstPos = String(p.Position || p.OriginalPosition || p.Pozice || '').split(',')[0].trim();
    const gen = getGeneralPosition(firstPos);
    if (gen === 'Brankář') return 'GK';
    if (gen === 'Obrana') return 'DEF';
    if (gen === 'Záloha') return 'MID';
    if (gen === 'Útok') return 'ATT';
    return 'OTHER';
  };
  const byRating = (a, b) => ((b.rating ?? -1) - (a.rating ?? -1)) || (getMins(b) - getMins(a));

  const topScorers = [...teamPlayers]
    .filter(p => getLine(p) !== 'GK')
    .sort((a, b) => (num(b, ['Goals']) - num(a, ['Goals'])) || (num(b, ['xG']) - num(a, ['xG'])) || (getMins(b) - getMins(a)))
    .slice(0, 3);
  const scorerNames = new Set(topScorers.map(p => p.Player));

  const topMids = [...teamPlayers].filter(p => getLine(p) === 'MID' && !scorerNames.has(p.Player)).sort(byRating).slice(0, 3);
  const topDefs = [...teamPlayers].filter(p => getLine(p) === 'DEF').sort(byRating).slice(0, 3);
  const topGKs = [...teamPlayers].filter(p => getLine(p) === 'GK').sort(byRating).slice(0, 2);

  const packPlayer = (p, role, extra) => {
    const mins = getMins(p);
    return {
      id: registerPlayer(p),
      role,
      post: p.Position || p.Pozice || '-',
      minuty: mins,
      zapasy: parseInt(p['Matches played'] || p['Matches']) || 0,
      malyVzorekMinut: mins < 350,
      rating: p.rating != null ? Number(p.rating.toFixed(1)) : null,
      ...extra
    };
  };

  const spEligible = teamPlayers.filter(p => getMins(p) >= 300);
  const formatSp = (arr, key, label) => arr.map(p => ({
    id: registerPlayer(p),
    post: p.Position || p.Pozice || '-',
    [label]: Number(num(p, [key]).toFixed(2))
  }));

  const hracskaData = teamPlayers.length === 0 ? { dostupna: false } : {
    dostupna: true,
    strelci: topScorers.map(p => packPlayer(p, 'Ofenzivní hrozba', {
      goly: num(p, ['Goals']),
      xG: Number(num(p, ['xG']).toFixed(2)),
      strely90: Number(num(p, ['Shots per 90']).toFixed(2)),
      vapno90: Number(num(p, ['Touches in box per 90']).toFixed(2))
    })),
    zaloznici: topMids.map(p => packPlayer(p, 'Střed / tvorba hry', {
      prihrNaStrelu90: Number(num(p, ['Shot assists per 90']).toFixed(2)),
      progrPrihr90: Number(num(p, ['Progressive passes per 90']).toFixed(2)),
      vyvezeni90: Number(num(p, ['Progressive runs per 90']).toFixed(2))
    })),
    obranci: topDefs.map(p => {
      const defType = p.ratingGroup === 'CB'
        ? 'Stoper (CB) — neoznačuj za wingbeka'
        : (p.ratingGroup === 'FB' ? 'Krajní obránce (FB)' : 'Obránce');
      return packPlayer(p, defType, {
        obrSoubojePct: Math.round(num(p, ['Defensive duels won %', 'Defensive duels won, %'])),
        hlavickyPct: Math.round(num(p, ['Aerial duels won %', 'Aerial duels won, %'])),
        progrPrihr90: Number(num(p, ['Progressive passes per 90']).toFixed(2))
      });
    }),
    brankari: topGKs.map(p => {
      let prev = num(p, ['Prevented goals per 90_GK', 'Prevented goals per 90']);
      if (Math.abs(prev) > 10) prev = prev / 1000;
      return packPlayer(p, 'Brankář', {
        saveRatePct: Math.round(num(p, ['Save rate %_GK', 'Save rate, %_GK', 'Save rate %', 'Save rate, %'])),
        zabraneneGoly90: Number(prev.toFixed(2)),
        vybehy90: Number(num(p, ['Exits per 90_GK', 'Exits per 90']).toFixed(2)),
        strelyProtiCelkem: Math.round(num(p, ['Shots against_GK', 'Shots against']))
      });
    }),
    exekutoriStandardek: {
      rohy90: formatSp(spEligible.filter(p => num(p, ['Corners per 90']) > 0).sort((a, b) => num(b, ['Corners per 90']) - num(a, ['Corners per 90'])).slice(0, 2), 'Corners per 90', 'rohy90'),
      primaky90: formatSp(spEligible.filter(p => num(p, ['Free kicks per 90']) > 0).sort((a, b) => num(b, ['Free kicks per 90']) - num(a, ['Free kicks per 90'])).slice(0, 2), 'Free kicks per 90', 'primaky90'),
      penaltyCelkem: formatSp([...teamPlayers].filter(p => num(p, ['Penalties taken']) > 0).sort((a, b) => num(b, ['Penalties taken']) - num(a, ['Penalties taken'])).slice(0, 3), 'Penalties taken', 'penalty')
    }
  };

  return {
    nameMap,
    contextData: {
      vzorekTymovychDat: isRolling ? 'Pouze posledních 5 kol s Wyscout daty' : 'Celá sezóna (všechny dostupné zápasy)',
      kategorie: (typeof CONFIG !== 'undefined' && CONFIG.category) ? CONFIG.category : '',
      postaveniVTabulce: {
        souper: standings[opp] || null,
        nasTym: standings[myTeam] || null
      },
      pokrytiWyscoutDatSouper: {
        odehraneZapasyFACR: facrPlayed.length,
        zapasySWyscoutCelkem: allOppWyscout.length,
        zapasyVAktualnimVzorku: oppMatches.length
      },
      hlavni_odchylky_souper_predpocitano_v_JS: {
        silne_stranky_vs_liga: strongSignals.slice(0, 5).map(x => x.text),
        slabe_stranky_vs_liga: weakSignals.slice(0, 5).map(x => x.text),
        stylove_rysy_vs_liga: styleSignals.slice(0, 5).map(x => x.text),
        slabe_stranky_vs_liga: weakSignals.length
  ? weakSignals.slice(0, 5).map(x => x.text)
  : ['Žádná výrazná týmová slabina nad hranicí šumu — nevymýšlej ji z drobností ani z autů.'],
      },
      domaVsVenku: {
        doma: calcSplit(1),
        venku: calcSplit(0)
      },
      vyuzivaneFormaceCelosezonni: formace,
      formacePoznamka: 'Formace jsou štítky Wyscoutu po zápasech; samotný počet formací neznamená nestabilitu základní sestavy.',
      vzajemneZapasyLetos: vzajemneZapasy,
      poslednich6Zapasu: posledniZapasy,
      koncepcePorovnaniVsLigaANasTym: koncepcePorovnani,
      klicoviHraciAStandardky: hracskaData,
      neexistujici_data_nevymyslet: [
        'rohy proti týmu [SOUPEŘ] (počet rohů, kterým čelí)',
        'inkasované góly ze standardních situací',
        'inkasované protiútoky nebo inkasované náběhy do vápna',
        'základní sestavy po zápasech a přesná role na hřišti mimo uvedený post',
        'přesný směr rozehrávky a chování za různého skóre'
      ]
    }
  };
}

function redactUserQuestion(text, nameMap) {
  let cleaned = String(text || '');
  Object.entries(nameMap).forEach(([token, info]) => {
    const label = String(info.label || '').trim();
    if (!label || label.length < 3) return;
    let parts = [];
    if (token.startsWith('[H')) {
      parts = [label, label.split(/\s+/).slice(-1)[0]];
    } else {
      parts = [label, ...label.split(/\s+/).filter(w => w.length >= 4 && !OPP_STOPWORDS.has(w.toLowerCase()))];
    }
    [...new Set(parts)].forEach(part => {
      if (part && part.length >= 4) {
        const escaped = part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        cleaned = cleaned.replace(new RegExp(escaped, 'gi'), token);
      }
    });
  });
  return cleaned;
}

function formatOppAiMessage(rawText, nameMap) {
  let html = oppAiEscapeHtml(rawText)
    .replace(/^\s*([-*_])\1{2,}\s*$/gm, '___OPP_HR___')
    .replace(/^\s*#{2,4}\s+(.*)$/gm, '___OPP_H4_START___$1___OPP_H4_END___')
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/^\s*[-*•]\s+(.*)$/gm, '• $1')
    .replace(/\n{2,}/g, '\n')
    .replace(/\n/g, '<br>')
    .replace(/(<br>)*___OPP_HR___(<br>)*/g, '<hr class="border-t border-slate-200 my-2.5">')
    .replace(/(<br>)*___OPP_H4_START___(.*?)___OPP_H4_END___(<br>)*/g,
      '<h4 class="font-black text-gray-900 uppercase text-[11px] tracking-wider mt-3 mb-1.5 border-b border-gray-200 pb-0.5">$2</h4>');

  Object.entries(nameMap).forEach(([token, info]) => {
    html = html.replaceAll(token, `<span class="${info.cls}">${oppAiEscapeHtml(info.label)}</span>`);
  });
  return html;
}

function setOpponentAiControlsEnabled(enabled) {
  const ids = ['ai-opp-input', 'ai-opp-send-btn', 'ai-opp-reset-btn'];
  ids.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.disabled = !enabled;
  });
  document.querySelectorAll('.ai-opp-chip').forEach(btn => {
    btn.disabled = !enabled;
  });
}

window.syncOpponentAiPanel = function(opp) {
  if (typeof canAccess !== 'function' || !canAccess('aiOpponent')) return;
  const isRolling = Boolean(document.getElementById('rolling-form-toggle')?.checked);
  const sampleKey = isRolling ? 'rolling5' : 'full';
  const subtitle = document.getElementById('ai-opp-subtitle');

  if (!opp) {
    OPP_CHAT_STATE.opponent = '';
    OPP_CHAT_STATE.sampleKey = sampleKey;
    OPP_CHAT_STATE.messages = [];
    OPP_CHAT_STATE.nameMap = {};
    if (subtitle) subtitle.textContent = 'Vyber soupeře v horní liště — připravím datový kontext bez odesílání jmen hráčů a klubů.';
    setOpponentAiControlsEnabled(false);
    renderOpponentChatMessages();
    return;
  }

  if (OPP_CHAT_STATE.opponent !== opp || OPP_CHAT_STATE.sampleKey !== sampleKey) {
    OPP_CHAT_STATE.opponent = opp;
    OPP_CHAT_STATE.sampleKey = sampleKey;
    OPP_CHAT_STATE.messages = [];
    OPP_CHAT_STATE.nameMap = {};
  }

  const sampleLabel = isRolling ? 'vzorek: posledních 5 kol' : 'vzorek: celá sezóna';
  if (subtitle) {
    subtitle.textContent = `Aktivní soupeř: ${cleanTeamName(opp)} (${sampleLabel}) · data odcházejí anonymně jako [SOUPEŘ] a [H1]…`;
  }
  setOpponentAiControlsEnabled(!OPP_CHAT_STATE.isLoading);
  renderOpponentChatMessages();
};

window.resetOpponentChat = function() {
  OPP_CHAT_STATE.messages = [];
  renderOpponentChatMessages();
};

window.copyOpponentAiReply = async function(idx, btnEl) {
  const msg = OPP_CHAT_STATE.messages[idx];
  if (!msg) return;
  const mapForCopy = Object.fromEntries(
    Object.entries(OPP_CHAT_STATE.nameMap).map(([k, v]) => [k, v.label])
  );
  aiCopyPlainText(msg.rawText, mapForCopy, btnEl);
};

function renderOpponentChatMessages() {
  const box = document.getElementById('ai-opp-messages');
  if (!box) return;

  if (!OPP_CHAT_STATE.opponent) {
    box.innerHTML = `<div class="text-xs text-gray-400 italic bg-gray-50 border border-dashed border-gray-200 rounded-lg p-4 text-center">Nejprve vyber soupeře v horní liště.</div>`;
    return;
  }

  if (OPP_CHAT_STATE.messages.length === 0 && !OPP_CHAT_STATE.isLoading) {
    box.innerHTML = `<div class="text-xs text-gray-500 bg-gray-50 border border-dashed border-gray-200 rounded-lg p-4 text-center">
      Kontext pro <strong>${oppAiEscapeHtml(cleanTeamName(OPP_CHAT_STATE.opponent))}</strong> je připravený. Klikni na některý rychlý dotaz výše nebo napiš vlastní otázku.
    </div>`;
    return;
  }

  let html = OPP_CHAT_STATE.messages.map((msg, idx) => {
    if (msg.role === 'user') {
      return `
        <div class="flex justify-end">
          <div class="max-w-[85%] bg-gray-900 text-white rounded-2xl rounded-tr-sm px-4 py-2.5 text-sm leading-relaxed shadow-sm">
            ${oppAiEscapeHtml(msg.displayText || msg.rawText)}
          </div>
        </div>`;
    }
    if (msg.modelError) {
      return `
        <div class="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-2.5 text-xs font-bold">
          ${oppAiEscapeHtml(msg.rawText)}
        </div>`;
    }
    return `
      <div class="bg-slate-50 border border-slate-200 rounded-xl p-4 shadow-sm space-y-1">
        <div class="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200/70 mb-1">
          <span class="text-[10px] font-black uppercase tracking-wider text-gray-500">AI Analytik · Soupeř</span>
          <button type="button" onclick="copyOpponentAiReply(${idx}, this)"
                  class="text-[11px] font-bold text-gray-500 hover:text-gray-900 px-2 py-0.5 rounded bg-white border border-gray-200 transition">
            📋 Kopírovat
          </button>
        </div>
        <div class="text-sm text-gray-800 leading-relaxed">${formatOppAiMessage(msg.rawText, OPP_CHAT_STATE.nameMap)}</div>
      </div>`;
  }).join('');

  if (OPP_CHAT_STATE.isLoading) {
    html += `
      <div class="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 animate-pulse">
        <div class="h-2.5 bg-slate-200 rounded w-1/4"></div>
        <div class="h-3 bg-slate-200 rounded w-11/12"></div>
        <div class="h-3 bg-slate-200 rounded w-4/5"></div>
      </div>`;
  }

  box.innerHTML = html;
  box.scrollTop = box.scrollHeight;
}

window.askOpponentQuickPrompt = function(text) {
  const input = document.getElementById('ai-opp-input');
  if (input) input.value = text;
  sendOpponentChatMessage();
};

window.sendOpponentChatMessage = async function() {
  if (typeof canAccess !== 'function' || !canAccess('aiOpponent')) return;
  if (OPP_CHAT_STATE.isLoading || !OPP_CHAT_STATE.opponent) return;

  const input = document.getElementById('ai-opp-input');
  const displayText = (input?.value || '').trim();
  if (!displayText) return;

  const { nameMap, contextData } = buildOpponentAiContext(OPP_CHAT_STATE.opponent);
  OPP_CHAT_STATE.nameMap = nameMap;

  const redactedText = redactUserQuestion(displayText, nameMap);
  OPP_CHAT_STATE.messages.push({ role: 'user', rawText: redactedText, displayText });
  if (input) input.value = '';

  const contents = OPP_CHAT_STATE.messages
    .filter(m => !m.modelError)
    .slice(-10)
    .map(m => ({ role: m.role, parts: [{ text: m.rawText }] }));

  const systemInstruction = `Jsi šéfanalytik soupeře pro mládežnický fotbalový tým [NÁŠ TÝM]. Pomáháš trenérskému štábu s předzápasovou přípravou proti týmu [SOUPEŘ]. Píšeš česky, přesně, věcně a bez omáčky.

ZÁVAZNÁ PRAVIDLA INTERPRETACE DAT (nikdy neporušuj):
1. Řiď se vždy předpočítaným polem "verdikt_vs_liga" a blokem "hlavni_odchylky_souper_predpocitano_v_JS". Nikdy sám neotáčej, co je lepší a co horší — u metrik s "smer: méně je lépe" (např. xGA, PPDA, ztráty, střely proti, fauly) je NIŽŠÍ číslo LEPŠÍ.
2. Pokud je u metriky "ligový průměr / v normě (malý rozdíl)", neoznačuj ji za slabinu ani zranitelnost. Zmiň ji nanejvýš jako průměr nebo srovnání vůči týmu [NÁŠ TÝM].
3. Respektuj pole "co_to_meri" a "neexistujici_data_nevymyslet". Všechny týmové standardky (Corners, Free kicks, Set pieces), protiútoky (Counterattacks), náběhy do vápna i progresivní přihrávky měří VLASTNÍ hru týmu [SOUPEŘ], nikoli hru soupeřů proti němu. Nikdy nevymýšlej počty rohů proti ani inkasované góly ze standardek.
4. Vždy porovnávej čísla s ligovým průměrem (pole "liga") a/nebo s týmem [NÁŠ TÝM] ("nasTym") — nikdy neříkej "vysoký počet ztrát" bez uvedení průměru ligy.
5. U vzájemného zápasu opisuj přesně pořadí z pole "shrnuti_pohled_souper" (nebo oddělených polí goly_souper / goly_nas_tym a xG_souper / xG_nas_tym), nikdy neotáčej skóre vůči xG.
6. U každého hráče i brankáře uveď odehrané minuty (u brankářů i strelyProtiCelkem). Pokud má "malyVzorekMinut: true", jasně napiš, že jde o malý vzorek minut a nedělej z něj silné taktické doporučení.
7. Nikdy nenazývej hráče s rolí "Stoper (CB)" wingbekem (použij pouze post uvedený v datech). Nevyvozuj z počtu formací "nestabilitu sestavy".
8. Používej výhradně přesné tokeny ([SOUPEŘ], [NÁŠ TÝM], [H1], [H2]...). Nikdy je neskloňuj (piš "u hráče [H1]", "proti týmu [SOUPEŘ]", "brankář [H2]").
9. Formát: krátké ### podnadpisy a stručné odrážky. Nepoužívej oddělovače --- ani jiné vodorovné čáry. Na závěr stručně uveď, co z vytažených odchylek ověřit na videu.
10. Pokud jsou slabiny proti lize slabé nebo prázdné, řekni to otevřeně („v týmových datech soupeř nemá výraznou defenzivní slabinu“) a místo tahání drobností se zaměř na konkrétní rozdíly: doma vs. venku, kontrast xG vs. skutečné góly u střelců (nadprodukce vs. objem), rozdíl mezi brankáři (jen při dostatku minut) a souboj s nejsilnějšími stránkami týmu [NÁŠ TÝM]. Nikdy nedoporučuj trestat metriku, ve které je [NÁŠ TÝM] horší než [SOUPEŘ].

AKTUÁLNÍ ANONYMIZOVANÁ DATA O TÝMU [SOUPEŘ]:
${JSON.stringify(contextData)}`;

  OPP_CHAT_STATE.isLoading = true;
  setOpponentAiControlsEnabled(false);
  renderOpponentChatMessages();

  try {
    const answer = await window.callDuklaAI(contents, systemInstruction, 'opponent');
    OPP_CHAT_STATE.messages.push({ role: 'model', rawText: answer });
  } catch (err) {
    OPP_CHAT_STATE.messages.push({
      role: 'model',
      rawText: `Chyba: ${err.message}`,
      modelError: true
    });
  } finally {
    OPP_CHAT_STATE.isLoading = false;
    setOpponentAiControlsEnabled(Boolean(OPP_CHAT_STATE.opponent));
    renderOpponentChatMessages();
    input?.focus();
  }
};
