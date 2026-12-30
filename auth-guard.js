const DEFAULT_AUTH_API_URL = "https://script.google.com/macros/s/AKfycbw8xRaICuvuqo8ujF4jrscJ6Smv8KuGKVYeC0zdjyepsdJKN9WjCiB5YfrivxInWN4aZw/exec";
function getAuthApiUrl() {
  return window.AUTH_API_URL || DEFAULT_AUTH_API_URL;
}

let CURRENT_USER = null;
window.CLOUD_SHORTLIST = [];
let _duklaAuthDone = false;
let _duklaAuthErrorMsg = '';

function authEscapeHtml(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Schová obsah stránky a zobrazí spinner místo prázdné bílé plochy
document.documentElement.classList.add('dukla-auth-pending');
(function injectAuthStyles() {
  const style = document.createElement('style');
  style.textContent = `
    html.dukla-auth-pending body > :not(#dukla-auth-loader) { visibility: hidden !important; }
    #dukla-auth-loader {
      position: fixed; inset: 0; z-index: 99999;
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px;
      background: #f3f4f6; color: #1f2937; font-family: Roboto, sans-serif; padding: 24px; text-align: center;
    }
    #dukla-auth-loader .dukla-spinner {
      width: 34px; height: 34px; border: 3px solid #d1d5db;
      border-top-color: var(--brand-secondary, #7a1527);
      border-radius: 9999px; animation: duklaSpin 0.8s linear infinite;
    }
    @keyframes duklaSpin { to { transform: rotate(360deg); } }
    @media print {
      #dukla-user-badge, #dukla-auth-loader { display: none !important; }
    }
  `;
  document.head.appendChild(style);
})();

function renderAuthLoader(errorMsg = '') {
  if (_duklaAuthDone) return;
  if (!document.body) return;

  let loader = document.getElementById('dukla-auth-loader');
  if (!loader) {
    loader = document.createElement('div');
    loader.id = 'dukla-auth-loader';
    document.body.appendChild(loader);
  }

  if (errorMsg) {
    loader.innerHTML = `
      <div style="max-width:360px;background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:20px;box-shadow:0 4px 16px rgba(0,0,0,0.08);">
        <div style="font-size:15px;font-weight:700;color:#111827;margin-bottom:6px;">Nepodařilo se ověřit přístup</div>
        <div style="font-size:13px;color:#4b5563;margin-bottom:16px;">${authEscapeHtml(errorMsg)}</div>
        <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
          <button onclick="retryPageAccess()" style="background:var(--brand-secondary,#7a1527);color:#fff;border:none;border-radius:8px;padding:8px 14px;font-size:12px;font-weight:700;cursor:pointer;">↻ Zkusit znovu</button>
          <button onclick="window.location.replace('index.html')" style="background:#f3f4f6;color:#374151;border:1px solid #d1d5db;border-radius:8px;padding:8px 14px;font-size:12px;font-weight:700;cursor:pointer;">Zpět na přihlášení</button>
        </div>
      </div>`;
  } else {
    loader.innerHTML = `
      <div class="dukla-spinner"></div>
      <div style="font-size:13px;font-weight:600;color:#4b5563;">Ověřuji přístup…</div>`;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  if (!_duklaAuthDone) renderAuthLoader(_duklaAuthErrorMsg);
});

window.retryPageAccess = function() {
  _duklaAuthErrorMsg = '';
  renderAuthLoader('');
  verifyPageAccess();
};

async function verifyPageAccess() {
  const token = localStorage.getItem('dukla_auth_token');
  if (!token) {
    window.location.replace('index.html');
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch(getAuthApiUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'verify', token }),
      signal: controller.signal
    });
    const data = await res.json();

if (data.ok) {
      _duklaAuthDone = true;
      CURRENT_USER = data.username;
      window.CLOUD_SHORTLIST = data.userData?.shortlist || [];
      window.CURRENT_AUTH_ROLE = data.role;
      document.documentElement.classList.remove('dukla-auth-pending');
      document.getElementById('dukla-auth-loader')?.remove();
      renderUserBadge(CURRENT_USER);
      window.dispatchEvent(new CustomEvent('duklaAuthReady', { detail: data }));
    }
    else {
      localStorage.removeItem('dukla_auth_token');
      window.location.replace('index.html');
    }
  } catch (e) {
    console.error('Chyba ověření:', e);
    _duklaAuthErrorMsg = e?.name === 'AbortError'
      ? 'Server neodpověděl včas (může jít o studený start nebo slabý signál).'
      : 'Zkontroluj připojení k internetu a zkus to znovu.';
    renderAuthLoader(_duklaAuthErrorMsg);
  } finally {
    clearTimeout(timer);
  }
}

function renderUserBadge(username) {
  const attach = () => {
    if (document.getElementById('dukla-user-badge')) return;
    const badge = document.createElement('div');
    badge.id = 'dukla-user-badge';
    badge.className = 'no-print';
    badge.style.cssText = 'position:fixed;bottom:12px;right:12px;z-index:9000;display:flex;align-items:center;gap:8px;background:rgba(17,24,39,0.92);color:#fff;padding:6px 12px;border-radius:999px;font-size:12px;font-family:Roboto,sans-serif;box-shadow:0 2px 10px rgba(0,0,0,0.22);';
    badge.innerHTML = `
      <span style="opacity:0.9;">👤 <strong>${authEscapeHtml(username)}</strong></span>
      <button onclick="logoutDukla()" style="background:#b91c1c;color:#fff;border:none;border-radius:999px;padding:2px 9px;font-size:11px;font-weight:700;cursor:pointer;">Odhlásit</button>
    `;
    document.body.appendChild(badge);
  };

  if (document.body) attach();
  else document.addEventListener('DOMContentLoaded', attach);
}

window.logoutDukla = async function() {
  const token = localStorage.getItem('dukla_auth_token');
  localStorage.removeItem('dukla_auth_token');
  if (token) {
    try {
      await fetch(getAuthApiUrl(), {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'logout', token })
      });
    } catch (e) {}
  }
  window.location.replace('index.html');
};

window.syncShortlistToCloud = async function(shortlistArray) {
  const token = localStorage.getItem('dukla_auth_token');
  if (!token) return;
  try {
    await fetch(getAuthApiUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'save', token, shortlist: shortlistArray })
    });
  } catch (e) {
    console.error('Chyba při ukládání shortlistu:', e);
  }
};

window.callDuklaAI = async function(promptOrContents, systemInstruction = '', mode = '') {
  const token = localStorage.getItem('dukla_auth_token');
  if (!token) throw new Error('Uživatel není přihlášen.');

  const body = Array.isArray(promptOrContents)
    ? { action: 'askAI', token, contents: promptOrContents, systemInstruction, mode: mode || 'chat' }
    : { action: 'askAI', token, prompt: promptOrContents, systemInstruction, mode: mode || 'single' };

  const res = await fetch(getAuthApiUrl(), {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body)
  });
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || 'Chyba AI rozhraní.');
  return data.answer;
};

verifyPageAccess();