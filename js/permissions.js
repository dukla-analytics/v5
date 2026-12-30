// =========================================================
// js/permissions.js – Správa uživatelských rolí a oprávnění
// =========================================================

(function() {
  // Pro klubové nasazení vždy 'coach' (fail-closed: než se ověří role, nic citlivého neproblikne).
  // Ve vlastní soukromé kopii bez auth-guardu si tady stačí přepsat na 'admin'.
  const DEFAULT_ROLE = 'coach';

  window.ROLE_PERMISSIONS = {
    admin:      { odds: true,  scouting: true,  xpts: true,  ratings: true,  aiTeam: true,  aiOpponent: true,  aiPlayer: true },
    management: { odds: false, scouting: true,  xpts: true,  ratings: true,  aiTeam: true,  aiOpponent: true,  aiPlayer: true },
    coach:      { odds: false, scouting: false, xpts: false, ratings: false, aiTeam: false, aiOpponent: false, aiPlayer: true }
  };

  window.CURRENT_ROLE = DEFAULT_ROLE;
  window.scoutingTabInitialized = window.scoutingTabInitialized || false;

  function normalizeUserRole(rawRole) {
    const r = String(rawRole || '').trim().toLowerCase();
    return Object.prototype.hasOwnProperty.call(window.ROLE_PERMISSIONS, r) ? r : DEFAULT_ROLE;
  }

  window.canAccess = function(feature) {
    const perms = window.ROLE_PERMISSIONS[window.CURRENT_ROLE] || window.ROLE_PERMISSIONS[DEFAULT_ROLE];
    return Boolean(perms && perms[feature]);
  };

  window.applyRolePermissions = function() {
    // 1. Záložky v navigaci a jejich sekce
    document.getElementById('tab-btn-odds')?.classList.toggle('hidden', !canAccess('odds'));
    document.getElementById('tab-btn-scouting')?.classList.toggle('hidden', !canAccess('scouting'));
    if (!canAccess('odds')) document.getElementById('tab-odds')?.classList.add('hidden');
    if (!canAccess('scouting')) document.getElementById('tab-scouting')?.classList.add('hidden');

    // 2. Bloky označené atributem data-role-feature (xpts, aiTeam, aiOpponent...)
    document.querySelectorAll('[data-role-feature]').forEach(el => {
      const feat = el.getAttribute('data-role-feature');
      el.classList.toggle('hidden', !canAccess(feat));
    });

    // 3. Pojistka, kdyby byla otevřená zakázaná záložka
    const activeSection = document.querySelector('.tab-content:not(.hidden)');
    if (activeSection) {
      const isForbidden =
        (activeSection.id === 'tab-odds' && !canAccess('odds')) ||
        (activeSection.id === 'tab-scouting' && !canAccess('scouting'));
      if (isForbidden && typeof switchTab === 'function') {
        const firstAllowedBtn = Array.from(document.querySelectorAll('nav button'))
          .find(btn => !btn.classList.contains('hidden') && btn.id?.startsWith('tab-btn-'));
        if (firstAllowedBtn) switchTab(firstAllowedBtn.id.replace('tab-btn-', ''));
      }
    }
  };

  window.refreshRoleSensitiveUI = function() {
    applyRolePermissions();

    if (typeof renderHybridXPtsTable === 'function') renderHybridXPtsTable();

    if (
      canAccess('scouting') &&
      !window.scoutingTabInitialized &&
      typeof PLAYERS_DATA !== 'undefined' && PLAYERS_DATA.length > 0 &&
      typeof initScoutingTab === 'function'
    ) {
      initScoutingTab();
      window.scoutingTabInitialized = true;
    }

    if (typeof PLAYERS_DATA !== 'undefined' && PLAYERS_DATA.length > 0) {
      const opp = document.getElementById('global-opponent')?.value || '';
      const ourCompareTeam = document.getElementById('our-compare-team-select')?.value || '';
      const oppCompareTeam = document.getElementById('compare-team-select')?.value || '';
      const ourTeam = typeof CONFIG !== 'undefined' ? CONFIG.ourTeam : '';
      const pState = typeof globalPizzaState !== 'undefined' ? globalPizzaState : { mins: 0, sp: false, gk: false };

      const refillKeepSelection = (teamName, selectId) => {
        if (!teamName || typeof fillPlayerDropdown !== 'function') return;
        const el = document.getElementById(selectId);
        if (!el) return;
        const prev = el.value;
        fillPlayerDropdown(teamName, selectId, pState.mins, pState.sp, pState.gk);
        if (prev && Array.from(el.options).some(o => o.value === prev)) el.value = prev;
      };

      refillKeepSelection(ourTeam, 'our-player-select');
      refillKeepSelection(opp, 'opponent-player-select');
      refillKeepSelection(ourCompareTeam, 'our-compare-player-select');
      refillKeepSelection(oppCompareTeam, 'compare-player-select');

      if (typeof renderOpponentKeyPlayers === 'function') {
        if (ourTeam) renderOpponentKeyPlayers(ourTeam, 'our-key-players-container', 'our-');
        if (opp) renderOpponentKeyPlayers(opp, 'opponent-key-players-container', '');
      }

      const redrawPizzaIfSelected = (selectId, teamName, canvasId, cardId) => {
        const player = document.getElementById(selectId)?.value;
        if (player && teamName && typeof renderPizzaChart === 'function') {
          renderPizzaChart(player, teamName, canvasId, cardId);
        }
      };
      redrawPizzaIfSelected('our-player-select', ourTeam, 'our-pizza-canvas', 'our-player-card');
      redrawPizzaIfSelected('opponent-player-select', opp, 'opponent-pizza-canvas', 'opponent-player-card');
      redrawPizzaIfSelected('our-compare-player-select', ourCompareTeam, 'our-compare-pizza-canvas', 'our-compare-player-card');
      redrawPizzaIfSelected('compare-player-select', oppCompareTeam, 'compare-pizza-canvas', 'compare-player-card');
    }

    if (canAccess('aiTeam') && typeof window.syncTeamBriefingUI === 'function') window.syncTeamBriefingUI();
    if (canAccess('aiOpponent') && typeof window.syncOpponentAiPanel === 'function') {
      window.syncOpponentAiPanel(document.getElementById('global-opponent')?.value || '');
    }
    if (canAccess('aiPlayer') && typeof window.syncPizzaAiUI === 'function') window.syncPizzaAiUI();
  };

  window.addEventListener('duklaAuthReady', (e) => {
    window.CURRENT_ROLE = normalizeUserRole(e?.detail?.role);
    window.refreshRoleSensitiveUI();
  });

  document.addEventListener('DOMContentLoaded', () => {
    if (window.CURRENT_AUTH_ROLE) {
      window.CURRENT_ROLE = normalizeUserRole(window.CURRENT_AUTH_ROLE);
    }
    window.applyRolePermissions();
  });
})();