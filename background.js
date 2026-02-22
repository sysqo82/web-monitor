chrome.runtime.onInstalled.addListener(() => {
  // Only set defaults for keys that don't already exist — don't overwrite user lists on reload/update
  chrome.storage.local.get(['enabled','blacklist','whitelist','keywords'], (data) => {
    const toSet = {};
    if (typeof data.enabled === 'undefined') toSet.enabled = true;
    if (!('blacklist' in data)) toSet.blacklist = [];
    if (!('whitelist' in data)) toSet.whitelist = [];
    if (!('keywords' in data)) toSet.keywords = [];
    if (Object.keys(toSet).length) {
      chrome.storage.local.set(toSet, () => {
        if (chrome.runtime.lastError) console.error('[SiteBlocker] onInstalled storage set error', chrome.runtime.lastError);
      });
    }
  });
});

// track tabs currently being processed to avoid duplicate handling
const blockingInProgress = new Set();

function isBlockedUrl(url, blacklist, keywords, whitelist) {
  try {
    const urlObj = new URL(url);
    let hostname = urlObj.hostname.toLowerCase();
    
    // Normalize domain: remove www. prefix for comparison
    const hostBase = hostname.replace(/^www\./, '');
    
    // Check whitelist first
    if (whitelist && whitelist.length > 0) {
      for (const wh of whitelist) {
        const whNorm = (wh || '').toLowerCase().replace(/^www\./, '');
        if (whNorm && (hostname === whNorm || hostBase === whNorm)) {
          return false;
        }
      }
    }
    
    // Check blacklist (also normalize entries)
    if (blacklist && blacklist.length > 0) {
      for (const bh of blacklist) {
        const bhNorm = (bh || '').toLowerCase().replace(/^www\./, '');
        if (bhNorm && (hostname === bhNorm || hostBase === bhNorm)) {
          console.debug('[SiteBlocker] BLOCKED by blacklist:', bh, 'matched', hostname);
          return true;
        }
      }
    }
    
    // Check keywords in URL path and hostname
    if (keywords && keywords.length > 0) {
      const lowerUrl = url.toLowerCase();
      for (const keyword of keywords) {
        if (keyword && lowerUrl.includes(keyword.toLowerCase())) {
          console.debug('[SiteBlocker] BLOCKED by keyword:', keyword, 'in', url);
          return true;
        }
      }
    }
    
    return false;
  } catch (e) {
    console.error('[SiteBlocker] isBlockedUrl error', e);
    return false;
  }
}

function openBlockedInSameWindow(originalTabId, originalWindowId, redirectUrl) {
  if (blockingInProgress.has(originalTabId)) return;
  blockingInProgress.add(originalTabId);
  try {
    const validWindowId = (typeof originalWindowId === 'number' && !Number.isNaN(originalWindowId));
    const validTabId = (typeof originalTabId === 'number' && !Number.isNaN(originalTabId));

    if (!validTabId) {
      console.warn('[SiteBlocker] openBlockedInSameWindow: invalid originalTabId', originalTabId);
      blockingInProgress.delete(originalTabId);
      return;
    }

    if (!validWindowId || typeof chrome.windows.get !== 'function') {
      if (!validWindowId) {
        console.debug('[SiteBlocker] openBlockedInSameWindow: window id unavailable, falling back to tabs.update');
      } else {
        console.debug('[SiteBlocker] openBlockedInSameWindow: windows.get not available, falling back to tabs.update');
      }
      chrome.tabs.update(originalTabId, { url: redirectUrl }, () => {
        blockingInProgress.delete(originalTabId);
      });
      return;
    }

    chrome.windows.get(originalWindowId, (win) => {
      if (chrome.runtime.lastError || !win) {
        console.warn('[SiteBlocker] window.get failed or inaccessible', chrome.runtime.lastError);
        chrome.tabs.update(originalTabId, { url: redirectUrl }, () => {
          blockingInProgress.delete(originalTabId);
        });
        return;
      }

      chrome.tabs.create({ url: redirectUrl, windowId: originalWindowId, active: true }, (newTab) => {
        if (chrome.runtime.lastError || !newTab) {
          console.error('[SiteBlocker] tabs.create error', chrome.runtime.lastError);
          chrome.tabs.update(originalTabId, { url: redirectUrl }, () => {
            blockingInProgress.delete(originalTabId);
          });
          return;
        }

        chrome.tabs.remove(originalTabId, () => {
          if (chrome.runtime.lastError) console.warn('[SiteBlocker] tabs.remove error', chrome.runtime.lastError);
          blockingInProgress.delete(originalTabId);
        });
        setTimeout(() => { if (blockingInProgress.has(originalTabId)) blockingInProgress.delete(originalTabId); }, 5000);
      });
    });
  } catch (err) {
    console.error('[SiteBlocker] openBlockedInSameWindow error', err);
    try {
      chrome.tabs.update(originalTabId, { url: redirectUrl }, () => {
        blockingInProgress.delete(originalTabId);
      });
    } catch (e) {
      blockingInProgress.delete(originalTabId);
    }
  }
}

// Also listen to webNavigation to intercept navigations earlier
if (chrome.webNavigation && chrome.webNavigation.onCommitted) {
  chrome.webNavigation.onCommitted.addListener((details) => {
    // only top-level frame
    if (details.frameId !== 0) return;
    const url = details.url;
    if (!url) return;
    if (url.startsWith(chrome.runtime.getURL('blocked.html'))) return;

    chrome.storage.local.get(['enabled', 'blacklist', 'whitelist', 'keywords'], data => {
      const enabled = data.enabled ?? true;
      if (!enabled) return;
      const blacklist = data.blacklist || [];
      const whitelist = data.whitelist || [];
      const keywords = data.keywords || [];
      console.debug('[SiteBlocker] onCommitted url=', url, 'enabled=', enabled, 'blacklist_len=', blacklist.length, 'blacklist=', blacklist);
      if (!enabled) return;
      try {
        const blocked = isBlockedUrl(url, blacklist, keywords, whitelist);
        console.debug('[SiteBlocker] onCommitted isBlocked=', blocked, 'for', url);
        if (blocked) {
          const redirect = chrome.runtime.getURL('blocked.html') + '?url=' + encodeURIComponent(url);
          openBlockedInSameWindow(details.tabId, details.windowId, redirect);
        }
      } catch (e) { console.error('[SiteBlocker] onCommitted error', e); }
    });
  });
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message && message.action === 'allowSite' && message.url) {
    console.debug('[SiteBlocker] allowSite message received for', message.url);
    chrome.storage.local.get('whitelist', data => {
      const whitelist = data.whitelist || [];
      try {
        const host = new URL(message.url).hostname.toLowerCase();
        if (!whitelist.includes(host)) {
          whitelist.push(host);
          console.debug('[SiteBlocker] added', host, 'to whitelist');
          chrome.storage.local.set({ whitelist }, () => {
            if (chrome.runtime.lastError) console.error('[SiteBlocker] allowSite set error', chrome.runtime.lastError);
            else console.debug('[SiteBlocker] whitelist saved');
          });
        } else {
          console.debug('[SiteBlocker] host already in whitelist:', host);
        }
      } catch (e) { console.error('[SiteBlocker] allowSite error', e); }
      sendResponse({ ok: true });
    });
    return true; // will respond asynchronously
  }
});
