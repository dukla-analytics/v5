window.AUTH_API_URL = "https://script.google.com/macros/s/AKfycbw8xRaICuvuqo8ujF4jrscJ6Smv8KuGKVYeC0zdjyepsdJKN9WjCiB5YfrivxInWN4aZw/exec";
// Společné CSV hráčů (pokud má nějaká kategorie vlastní, stačí u ní přepsat playersCsvUrl)
const SHARED_PLAYERS_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vTtgZg75pP-MytWN3ATzxRtVhR8oh1RuozT_kc82dLyYqGKLKk_WTSCcdR_mMRYJ7aFrTbXjLel6v_B/pub?gid=108088948&single=true&output=csv";

const CATEGORIES = {
  U19: {
    category: "U19",
    title: "U19",
    subtitle: "Celostátní liga staršího dorostu · U19",
    season: "2026/27",
    primaryTeam: "Dukla Praha U19",
    ourTeam: "Dukla Praha U19",
    csvUrl: "https://docs.google.com/spreadsheets/d/e/2PACX-1vRxM778YVwjtCfQAaVDSoCylfIU7dSye9vR8lUwi9Fp7pmXJxb7F-OXM-w5rQL1e4PY-GoceT4_gRcn/pub?gid=0&single=true&output=csv",
    facrCsvUrl: "rozpis_U19.csv",
    playersCsvUrl: SHARED_PLAYERS_CSV_URL,
    facrKody: {}
  },
  U17: {
    category: "U17",
    title: "U17",
    subtitle: "Celostátní liga mladšího dorostu · U17",
    season: "2026/27",
    primaryTeam: "Dukla Praha U17",
    ourTeam: "Dukla Praha U17",
    csvUrl: "https://docs.google.com/spreadsheets/d/e/2PACX-1vRxM778YVwjtCfQAaVDSoCylfIU7dSye9vR8lUwi9Fp7pmXJxb7F-OXM-w5rQL1e4PY-GoceT4_gRcn/pub?gid=1661989325&single=true&output=csv",
    facrCsvUrl: "rozpis_U17.csv",
    playersCsvUrl: SHARED_PLAYERS_CSV_URL,
    facrKody: {}
  },
  U15: {
    category: "U15",
    title: "U15",
    subtitle: "Česká liga žáků · U15",
    season: "2026/27",
    primaryTeam: "Dukla Praha U15",
    ourTeam: "Dukla Praha U15",
    csvUrl: "https://docs.google.com/spreadsheets/d/e/2PACX-1vRxM778YVwjtCfQAaVDSoCylfIU7dSye9vR8lUwi9Fp7pmXJxb7F-OXM-w5rQL1e4PY-GoceT4_gRcn/pub?gid=1305688217&single=true&output=csv",
    facrCsvUrl: "rozpis_U15.csv",
    playersCsvUrl: SHARED_PLAYERS_CSV_URL,
    facrKody: {}
  }
};

const urlCat = (new URLSearchParams(window.location.search).get('cat') || 'U19').toUpperCase();
const activeKey = Object.keys(CATEGORIES).find(k => k.toUpperCase() === urlCat) || 'U19';
const CONFIG = { ...CATEGORIES[activeKey] };

function switchCategory(cat) {
  if (!cat || cat === activeKey) return;
  const url = new URL(window.location.href);
  url.searchParams.set('cat', cat);
  window.location.href = url.toString();
}

function applyCategoryBranding() {
    if (!document.getElementById('header-category-select') && !document.getElementById('header-subtitle')) return;
  const title = CONFIG.title || activeKey;
  document.title = `ANALYTIKA · ${title}`;

  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el && val !== undefined) el.textContent = val;
  };

  setText('header-category', title);
  setText('header-subtitle', CONFIG.subtitle);
  setText('header-season', `Sezona ${CONFIG.season}`);
  setText('footer-season', `sezona ${CONFIG.season}`);

  const select = document.getElementById('header-category-select');
  if (select) {
    select.innerHTML = Object.keys(CATEGORIES).map(cat => {
      const label = CATEGORIES[cat].title || cat;
      return `<option value="${cat}" class="text-sm font-bold text-gray-900">${label}</option>`;
    }).join('');
    select.value = activeKey;
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', applyCategoryBranding);
} else {
  applyCategoryBranding();
}