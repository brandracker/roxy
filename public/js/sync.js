// public/js/sync.js — Roxy Snooker Club Offline-First & Auto-Sync Engine
// Handles offline session recording, local persistence, and background cloud synchronization.

(function() {
  'use strict';

  const QUEUE_STORAGE_KEY    = 'roxy_sync_queue_v1';
  const SESSIONS_STORAGE_KEY = 'roxy_offline_sessions_v1';
  const ENTRIES_STORAGE_KEY  = 'roxy_offline_entries_v1';

  let isOnline = navigator.onLine;
  let isSyncing = false;

  // ── 1. NETWORK STATUS MONITORING ────────────────────────────
  function updateOnlineStatus(online) {
    const prev = isOnline;
    isOnline = online;
    renderStatusBadge();

    if (!prev && isOnline) {
      toast('🌐 Internet reconnected! Syncing offline records...', 'info');
      processSyncQueue();
    } else if (prev && !isOnline) {
      toast('⚠️ Offline Mode: Data will be saved locally and synced later.', 'warning');
    }
  }

  window.addEventListener('online', () => updateOnlineStatus(true));
  window.addEventListener('offline', () => updateOnlineStatus(false));

  // Periodic heartbeat every 20s to detect network connectivity
  setInterval(async () => {
    if (!navigator.onLine) {
      if (isOnline) updateOnlineStatus(false);
      return;
    }
    try {
      const res = await fetch('/manifest.json?t=' + Date.now(), { method: 'HEAD', cache: 'no-store' });
      const onlineNow = res.status < 500;
      if (onlineNow !== isOnline) updateOnlineStatus(onlineNow);
      if (onlineNow && getQueue().length > 0 && !isSyncing) {
        processSyncQueue();
      }
    } catch(e) {
      if (isOnline) updateOnlineStatus(false);
    }
  }, 20000);

  // ── 2. QUEUE MANAGEMENT ─────────────────────────────────────
  function getQueue() {
    try {
      return JSON.parse(localStorage.getItem(QUEUE_STORAGE_KEY) || '[]');
    } catch(e) {
      return [];
    }
  }

  function saveQueue(queue) {
    try {
      localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(queue));
      renderStatusBadge();
    } catch(e) {
      console.error('Failed to persist sync queue:', e);
    }
  }

  function enqueueAction(action) {
    const queue = getQueue();
    action.id = 'act_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
    action.queued_at = new Date().toISOString();
    queue.push(action);
    saveQueue(queue);
    renderStatusBadge();
    return action;
  }

  // ── 3. LOCAL SNAPSHOT HELPERS ───────────────────────────────
  function getLocalActiveSessions() {
    try {
      return JSON.parse(localStorage.getItem(SESSIONS_STORAGE_KEY) || '[]');
    } catch(e) {
      return [];
    }
  }

  function saveLocalActiveSessions(sessions) {
    try {
      localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(sessions || []));
    } catch(e){}
  }

  function getLocalEntries() {
    try {
      return JSON.parse(localStorage.getItem(ENTRIES_STORAGE_KEY) || '[]');
    } catch(e) {
      return [];
    }
  }

  function saveLocalEntries(entries) {
    try {
      localStorage.setItem(ENTRIES_STORAGE_KEY, JSON.stringify(entries || []));
    } catch(e){}
  }

  // ── 4. STATUS BADGE RENDERING ───────────────────────────────
  function renderStatusBadge() {
    let badge = document.getElementById('roxy-sync-status-badge');
    const queue = getQueue();
    const pendingCount = queue.length;

    if (!badge) {
      badge = document.createElement('div');
      badge.id = 'roxy-sync-status-badge';
      badge.style.cssText = `
        position: fixed;
        bottom: 72px;
        right: 16px;
        z-index: 85;
        display: none;
        align-items: center;
        gap: 6px;
        font-size: 0.75rem;
        font-weight: 700;
        padding: 5px 12px;
        border-radius: 20px;
        transition: all 0.3s ease;
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
        cursor: pointer;
        box-shadow: 0 4px 14px rgba(0,0,0,0.3);
      `;
      document.body.appendChild(badge);
      badge.onclick = () => {
        if (getQueue().length > 0) {
          toast(`Pending offline actions: ${getQueue().length}. Retrying sync...`, 'info');
          processSyncQueue();
        } else {
          toast(isOnline ? 'System is Online & Synced with Cloud 🟢' : 'Offline Mode: Local Storage Active ⚡', isOnline ? 'success' : 'warning');
        }
      };
    }

    if (isOnline) {
      if (pendingCount > 0) {
        badge.style.display = 'flex';
        badge.style.background = 'rgba(255, 140, 0, 0.25)';
        badge.style.border = '1px solid var(--neon-gold, #ffaa00)';
        badge.style.color = 'var(--neon-gold, #ffaa00)';
        badge.innerHTML = `<i class="fa-solid fa-cloud-arrow-up fa-spin"></i> Syncing ${pendingCount}...`;
      } else {
        // Normal online: hide floating badge so header stays clean and uncluttered!
        badge.style.display = 'none';
      }
    } else {
      badge.style.display = 'flex';
      badge.style.background = 'rgba(255, 59, 92, 0.3)';
      badge.style.border = '1px solid var(--neon-red, #ff3b5c)';
      badge.style.color = '#ff6b85';
      badge.innerHTML = `<i class="fa-solid fa-wifi-slash"></i> Offline (${pendingCount} queued)`;
    }
  }

  // ── 5. PROCESS SYNC QUEUE ───────────────────────────────────
  async function processSyncQueue() {
    if (isSyncing) return;
    const queue = getQueue();
    if (queue.length === 0) {
      renderStatusBadge();
      return;
    }

    isSyncing = true;
    renderStatusBadge();

    const token = getToken();
    const authHeaders = {
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {})
    };

    let successfulCount = 0;
    const remainingQueue = [];

    for (const item of queue) {
      try {
        const fetchUrl = item.url.startsWith('/api') ? item.url : `/api${item.url}`;
        const response = await fetch(fetchUrl, {
          method: item.method || 'POST',
          headers: authHeaders,
          body: item.body ? JSON.stringify(item.body) : undefined
        });

        const data = await response.json().catch(() => ({}));
        if (response.ok || (data && data.success)) {
          successfulCount++;
        } else if (response.status >= 400 && response.status < 500 && data.message?.includes('already')) {
          // Already handled or conflict, discard from queue safely
          successfulCount++;
        } else {
          remainingQueue.push(item);
        }
      } catch (err) {
        // Network still flaky, keep in queue
        remainingQueue.push(item);
      }
    }

    saveQueue(remainingQueue);
    isSyncing = false;
    renderStatusBadge();

    if (successfulCount > 0) {
      toast(`✓ ${successfulCount} Offline record(s) synced with live database! 🚀`, 'success');
      if (typeof window.renderTables === 'function') {
        window.renderTables();
      }
    }
  }

  // ── 6. OPTIMISTIC OFFLINE HANDLER ───────────────────────────
  function handleOptimisticOffline(url, method, body) {
    enqueueAction({ url, method, body, action_name: url });

    // 1. Session Start
    if (url.includes('/sessions/start')) {
      const active = getLocalActiveSessions();
      const newSid = 'off_' + Date.now();
      const tids = body.table_ids || [body.table_id];
      const newS = {
        id: newSid,
        table_id: body.table_id || (tids.length > 0 ? tids[0] : 1),
        table_ids: tids,
        customer_name: body.customer_name || body.player1_name || 'Offline Customer',
        match_type: body.match_type || 'solo',
        player1_name: body.player1_name || '',
        player2_name: body.player2_name || '',
        start_time: new Date().toISOString(),
        single_frames: 0,
        double_frames: 0,
        century_minutes: 0,
        century_is_running: false,
        per_table_plays: {},
        canteen_items: [],
        status: 'active'
      };
      active.push(newS);
      saveLocalActiveSessions(active);
      if (window.activeSessions) window.activeSessions = active;
      return { success: true, message: `Session started locally (Offline Mode) ⚡`, data: newS, is_offline: true };
    }

    // 2. Add Frame / Play
    if (url.includes('/add-table-play')) {
      const active = getLocalActiveSessions();
      const parts = url.split('/');
      const sid = parts[parts.indexOf('sessions') + 1];
      const s = active.find(item => String(item.id) === String(sid));
      if (s) {
        s.per_table_plays = s.per_table_plays || {};
        const tid = body.table_id || s.table_id;
        s.per_table_plays[tid] = s.per_table_plays[tid] || { single_frames: 0, double_frames: 0 };
        if (body.play_type === 'single') s.per_table_plays[tid].single_frames += (body.count || 1);
        if (body.play_type === 'double') s.per_table_plays[tid].double_frames += (body.count || 1);
        saveLocalActiveSessions(active);
        if (window.activeSessions) window.activeSessions = active;
      }
      return { success: true, message: `Added frame locally (Offline) ⚡`, is_offline: true };
    }

    // 3. Century Start / Stop
    if (url.includes('/start-century') || url.includes('/stop-century')) {
      const active = getLocalActiveSessions();
      const parts = url.split('/');
      const sid = parts[parts.indexOf('sessions') + 1];
      const isStart = url.includes('/start-century');
      const s = active.find(item => String(item.id) === String(sid));
      if (s) {
        s.century_is_running = isStart;
        if (isStart) s.century_started_at = new Date().toISOString();
        else s.century_is_running = false;
        saveLocalActiveSessions(active);
        if (window.activeSessions) window.activeSessions = active;
      }
      return { success: true, message: isStart ? `Century stopwatch started locally (Offline) ⚡` : `Century stopped locally (Offline) ⚡`, is_offline: true };
    }

    // 4. Session Checkout
    if (url.includes('/checkout')) {
      const active = getLocalActiveSessions();
      const parts = url.split('/');
      const sid = parts[parts.indexOf('sessions') + 1];
      const remaining = active.filter(item => String(item.id) !== String(sid));
      saveLocalActiveSessions(remaining);
      if (window.activeSessions) window.activeSessions = remaining;
      return { success: true, message: `Bill checked out & saved locally (Offline) ⚡`, is_offline: true };
    }

    return { success: true, message: 'Action saved offline! Will auto-sync when online ⚡', is_offline: true };
  }

  // ── 7. EXPORT ENGINE GLOBALLY ───────────────────────────────
  window.RoxySyncEngine = {
    isOnline: () => isOnline,
    getQueue,
    enqueueAction,
    processSyncQueue,
    getLocalActiveSessions,
    saveLocalActiveSessions,
    getLocalEntries,
    saveLocalEntries,
    handleOptimisticOffline,
    renderStatusBadge
  };

  // Initial render when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', renderStatusBadge);
  } else {
    renderStatusBadge();
  }

})();
