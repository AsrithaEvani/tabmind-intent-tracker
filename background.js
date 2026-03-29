// Create a 1-minute alarm for tracking screen time
chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create("screenTimeTracker", { periodInMinutes: 1 });
});

// Keep track of tabs that were newly created but haven't loaded a real website yet
const pendingPopupTabs = new Set();

// Auto-open popup when a new tab is created
chrome.tabs.onCreated.addListener((tab) => {
  // Mark this tab as a newly created tab that hasn't shown the popup yet
  pendingPopupTabs.add(tab.id);
});

// Clean up if a tab is closed before it loads
chrome.tabs.onRemoved.addListener((tabId) => {
  pendingPopupTabs.delete(tabId);
});

// Alarm triggered every minute
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === "screenTimeTracker") {
    const result = await chrome.storage.local.get({ savedTabs: [] });
    if (!result.savedTabs || result.savedTabs.length === 0) return;

    // Get currently active tabs across all normal windows
    chrome.tabs.query({ active: true, windowType: 'normal' }, async (activeTabs) => {
      const activeUrls = activeTabs.map(t => t.url);
      let updated = false;

      const newTabs = result.savedTabs.map(tab => {
        // If the saved tab's URL is currently active
        if (activeUrls.includes(tab.url)) {
          tab.screenTime = (tab.screenTime || 0) + 1;
          updated = true;

          // Notify every 10 minutes
          if (tab.screenTime > 0 && tab.screenTime % 10 === 0) {
            chrome.notifications.create(`notify_${tab.id}_${tab.screenTime}`, {
              type: 'basic',
              iconUrl: 'icons/icon128.png', 
              title: 'TabMind: Screen Time Reminder',
              message: `You've been on this tab for ${tab.screenTime} minutes.\nReason: ${tab.reason}`,
              priority: 2,
              requireInteraction: true
            });
          }
        }
        return tab;
      });

      if (updated) {
        await chrome.storage.local.set({ savedTabs: newTabs });
      }
    });
  }
});

// Notification clicked - open the tab or focus it
chrome.notifications.onClicked.addListener(async (notificationId) => {
  if (notificationId.startsWith('notify_')) {
    const parts = notificationId.split('_');
    if (parts.length >= 2) {
      const tabId = parts[1];
      const result = await chrome.storage.local.get({ savedTabs: [] });
      const tab = result.savedTabs.find(t => t.id === tabId);
      
      if (tab) {
        chrome.tabs.create({ url: tab.url });
      }
    }
    chrome.notifications.clear(notificationId);
  }
});

// Track navigation to update intent URL dynamically
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url) {
    // If this is a newly opened tab navigating to a real website for the first time
    if (pendingPopupTabs.has(tabId) && !tab.url.startsWith('chrome://') && !tab.url.startsWith('edge://') && !tab.url.startsWith('about:')) {
      pendingPopupTabs.delete(tabId);
      if (chrome.action && chrome.action.openPopup) {
        chrome.action.openPopup({ windowId: tab.windowId }).catch(() => {});
      }
    }

    const result = await chrome.storage.local.get({ savedTabs: [] });
    let updated = false;

    const newTabs = result.savedTabs.map(t => {
      // If the intent was saved on this specific Chrome Tab ID
      // and it's not the same URL, update it.
      if (t.chromeTabId === tabId && t.url !== tab.url) {
        t.url = tab.url;
        t.title = tab.title || tab.url;
        updated = true;
      }
      return t;
    });

    if (updated) {
      await chrome.storage.local.set({ savedTabs: newTabs });
    }
  }
});
