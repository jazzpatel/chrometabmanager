// Service worker for background tasks
const STORAGE_KEY = 'savedTabs';

// Initialize when extension is installed
chrome.runtime.onInstalled.addListener(() => {
  console.log('Tab Manager Extension installed');
  
  // Set up side panel if supported
  if (chrome.sidePanel) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  }
  
  // Load saved tabs on browser start
  loadSavedTabs();
});

// Remove all tab change listeners
// chrome.tabs.onCreated.addListener(handleTabChange);
// chrome.tabs.onUpdated.addListener(handleTabUpdate);
// chrome.tabs.onRemoved.addListener(handleTabChange);
// chrome.tabs.onReplaced.addListener(handleTabChange);
// chrome.tabGroups.onCreated.addListener(handleTabChange);
// chrome.tabGroups.onUpdated.addListener(handleTabChange);
// chrome.tabGroups.onRemoved.addListener(handleTabChange);

// Handle tab updates
async function handleTabUpdate(tabId, changeInfo, tab) {
  if (changeInfo.status === 'complete' && tab.url) {
    await handleTabChange();
    notifySidePanel(tab);
  }
}

// Handle tab/group changes
async function handleTabChange() {
  const windows = await chrome.windows.getAll({ populate: true });
  const allTabs = windows.flatMap(win => win.tabs || []);
  const groups = await chrome.tabGroups.query({});
  
  // Store current state
  const state = {
    tabs: allTabs.map(tab => ({
      id: tab.id,
      title: tab.title,
      url: tab.url,
      favIconUrl: tab.favIconUrl,
      windowId: tab.windowId,
      groupId: tab.groupId
    })),
    groups: groups.map(group => ({
      id: group.id,
      title: group.title,
      color: group.color,
      collapsed: group.collapsed,
      windowId: group.windowId
    })),
    timestamp: new Date().toISOString()
  };
  
  // Update extension badge
  updateBadge(allTabs.length);
  
  return state;
}

// Update extension badge
function updateBadge(count) {
  chrome.action.setBadgeText({ text: count > 0 ? count.toString() : '' });
  chrome.action.setBadgeBackgroundColor({ color: '#4a90e2' });
}

// Notify side panel of tab updates
function notifySidePanel(tab) {
  chrome.runtime.sendMessage({
    action: 'tabUpdated',
    tab: tab
  }).catch(error => {
    console.log('Side panel not open:', error);
  });
}

// Save tabs to storage
async function saveTabsToStorage() {
  const state = await handleTabChange();
  await chrome.storage.local.set({ [STORAGE_KEY]: state });
  console.log('Tabs saved to storage');
  return state;
}

// Load saved tabs from storage
async function loadSavedTabs() {
  try {
    const result = await chrome.storage.local.get(STORAGE_KEY);
    if (result[STORAGE_KEY]) {
      console.log('Loaded saved tabs from storage');
      return result[STORAGE_KEY];
    }
  } catch (error) {
    console.error('Error loading saved tabs:', error);
  }
  return null;
}

// Message handling
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  switch (request.action) {
    case 'getTabs':
      handleTabChange().then(sendResponse);
      return true; // Will respond asynchronously
      
    case 'saveToStorage':
      saveTabsToStorage().then(sendResponse);
      return true;
      
    case 'loadFromStorage':
      loadSavedTabs().then(sendResponse);
      return true;
      
    case 'exportTabs':
      handleTabChange().then(sendResponse);
      return true;
      
    case 'getCurrentTab':
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        sendResponse(tabs[0]);
      });
      return true; // Keep message channel open for async response
      
    case 'tabUpdated':
      // Acknowledge receipt but don't do anything
      sendResponse({ received: true });
      return true;
      
    default:
      // Always respond to prevent connection errors
      sendResponse({ received: true });
      return true;
  }
});

// Handle extension icon click
chrome.action.onClicked.addListener(async (tab) => {
  if (chrome.sidePanel && chrome.sidePanel.open) {
    try {
      await chrome.sidePanel.open({ tabId: tab.id });
    } catch (error) {
      openFallbackWindow();
    }
  } else {
    openFallbackWindow();
  }
});

// Fallback popup window
function openFallbackWindow() {
  chrome.windows.create({
    url: 'sidepanel.html',
    type: 'popup',
    width: 400,
    height: 600,
    left: screen.width - 420,
    top: 50
  });
}

// Context menu
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "openSidePanel",
    title: "Open Page Info Panel",
    contexts: ["page"]
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === "openSidePanel") {
    // Same logic as action click
    if (chrome.sidePanel && chrome.sidePanel.open) {
      try {
        await chrome.sidePanel.open({ tabId: tab.id });
      } catch (error) {
        openFallbackWindow();
      }
    } else {
      openFallbackWindow();
    }
  }
});