const STORAGE_KEY = 'savedTabs';

let currentTab = null;
let currentState = null;

// Initialize the side panel
document.addEventListener('DOMContentLoaded', async () => {
  // Set up event listeners
  document.getElementById('collect-links-btn').addEventListener('click', collectAllTabLinks);
  document.getElementById('save-to-storage').addEventListener('click', saveTabsToStorage);
  document.getElementById('export-json').addEventListener('click', exportTabsToFile);
  document.getElementById('import-json').addEventListener('click', () => {
    document.getElementById('import-file').click();
  });
  document.getElementById('import-file').addEventListener('change', importTabsFromFile);
  
  // Load saved tabs on startup
  await loadTabsFromStorage();
  
  // Removed auto-refresh on tab updates
});

// Save tabs to browser storage
async function saveTabsToStorage() {
  try {
    const state = await chrome.runtime.sendMessage({ action: 'saveToStorage' });
    showNotification('Tabs saved to browser storage');
    return state;
  } catch (error) {
    console.error('Error saving tabs to storage:', error);
    showNotification('Error saving tabs', 'error');
    return null;
  }
}

// Load tabs from browser storage
async function loadTabsFromStorage() {
  try {
    const state = await chrome.runtime.sendMessage({ action: 'loadFromStorage' });
    if (state) {
      currentState = state;
      displayTabLinks(state);
      showNotification('Tabs loaded from storage');
      return state;
    }
  } catch (error) {
    console.error('Error loading tabs from storage:', error);
  }
  return null;
}

// Export tabs to JSON file
async function exportTabsToFile() {
  try {
    const state = await chrome.runtime.sendMessage({ action: 'exportTabs' });
    if (!state) throw new Error('No tabs to export');
    
    const dataStr = JSON.stringify(state, null, 2);
    const dataUri = 'data:application/json;charset=utf-8,' + encodeURIComponent(dataStr);
    
    const exportName = `tabs-${new Date().toISOString().slice(0, 10)}.json`;
    
    const link = document.createElement('a');
    link.setAttribute('href', dataUri);
    link.setAttribute('download', exportName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    showNotification('Tabs exported successfully');
  } catch (error) {
    console.error('Error exporting tabs:', error);
    showNotification('Error exporting tabs', 'error');
  }
}

// Import tabs from JSON file
async function importTabsFromFile(event) {
  const file = event.target.files[0];
  if (!file) return;
  
  const reader = new FileReader();
  
  reader.onload = async (e) => {
    try {
      const state = JSON.parse(e.target.result);
      if (!state.tabs || !Array.isArray(state.tabs)) {
        throw new Error('Invalid file format');
      }
      
      // Store the imported state
      currentState = state;
      
      // Display the imported tabs
      displayTabLinks(state);
      
      // Save to storage
      await chrome.storage.local.set({ [STORAGE_KEY]: state });
      
      showNotification('Tabs imported successfully');
    } catch (error) {
      console.error('Error importing tabs:', error);
      showNotification('Error importing tabs', 'error');
    } finally {
      // Reset file input
      event.target.value = '';
    }
  };
  
  reader.onerror = () => {
    console.error('Error reading file');
    showNotification('Error reading file', 'error');
    event.target.value = '';
  };
  
  reader.readAsText(file);
}

// Show notification
function showNotification(message, type = 'success') {
  const notification = document.createElement('div');
  notification.className = `notification ${type}`;
  notification.textContent = message;
  
  document.body.appendChild(notification);
  
  setTimeout(() => {
    notification.classList.add('show');
    setTimeout(() => {
      notification.classList.remove('show');
      setTimeout(() => {
        notification.remove();
      }, 300);
    }, 3000);
  }, 100);
}

// Collect links from all tabs grouped by tab groups
async function collectAllTabLinks() {
  const container = document.getElementById('tab-links-container');
  const collectBtn = document.getElementById('collect-links-btn');
  
  // Show loading state
  const originalHTML = collectBtn.innerHTML;
  collectBtn.innerHTML = '<span class="button-icon">⏳</span>';
  collectBtn.disabled = true;
  
  try {
    const state = await chrome.runtime.sendMessage({ action: 'getTabs' });
    if (state) {
      currentState = state;
      displayTabLinks(state);
    }
  } catch (error) {
    console.error('Error collecting tab links:', error);
    container.innerHTML = '<div class="error">Error collecting tab links. Please try again.</div>';
  } finally {
    // Restore original button state
    collectBtn.innerHTML = originalHTML;
    collectBtn.disabled = false;
  }
}

// Display collected tab links
function displayTabLinks(state) {
  const container = document.getElementById('tab-links-container');
  
  if (!state || !state.tabs || state.tabs.length === 0) {
    container.innerHTML = '<div class="empty-state">No tabs found</div>';
    return;
  }
  
  // Create a map of groups for quick lookup
  const groupsMap = new Map((state.groups || []).map(g => [g.id, g]));
  
  // First, get all unique group IDs in the order they appear in the tabs
  const groupOrder = [];
  const seenGroups = new Set();
  
  // Add ungrouped tabs first
  groupOrder.push('ungrouped');
  seenGroups.add('ungrouped');
  
  // Then add other groups in the order they first appear
  for (const tab of state.tabs) {
    const groupId = tab.groupId || 'ungrouped';
    if (!seenGroups.has(groupId)) {
      groupOrder.push(groupId);
      seenGroups.add(groupId);
    }
  }
  
  // Group tabs by their group ID while maintaining order
  const groupedTabs = new Map();
  
  // Initialize groups map with empty arrays
  for (const groupId of groupOrder) {
    groupedTabs.set(groupId, {
      group: groupsMap.get(parseInt(groupId)) || { 
        id: groupId,
        title: groupId === 'ungrouped' ? 'Ungrouped' : `Group ${groupId}`,
        color: 'grey'
      },
      tabs: []
    });
  }
  
  // Populate tabs in their respective groups while maintaining order
  for (const tab of state.tabs) {
    const groupId = tab.groupId || 'ungrouped';
    const group = groupedTabs.get(groupId);
    if (group) {
      group.tabs.push(tab);
    }
  }
  
  let html = '';
  
  // Process each group in order
  for (const [groupId, groupData] of groupedTabs) {
    const { group, tabs } = groupData;
    if (!tabs || tabs.length === 0) continue;
    
    const groupName = group?.title || (groupId === 'ungrouped' ? 'Ungrouped' : `Group ${groupId}`);
    const tabCount = tabs.length;
    const groupClass = groupId === 'ungrouped' ? 'ungrouped' : '';
    const groupColor = group?.color || 'grey';
    
    html += `
      <div class="tab-group">
        <div class="tab-header ${groupClass}" data-group-id="${groupId}" style="border-left-color: ${groupColor};">
          <div class="tab-header-content">
            <span class="tab-title">${groupName}</span>
            <span class="tab-count">${tabCount} tab${tabCount !== 1 ? 's' : ''}</span>
          </div>
          <div class="tab-actions">
            <button class="open-all-btn" title="Open all tabs in this group" data-group-id="${groupId}">
              <span class="button-icon">↗️</span>
            </button>
          </div>
        </div>
        <div class="tab-content" id="group-${groupId}">
    `;
    
    // Add each tab's links
    for (const tab of tabs) {
      if (!tab) continue;
      
      const domain = tab.url ? new URL(tab.url).hostname.replace('www.', '') : '';
      
      html += `
        <div class="tab-item">
          <img class="favicon" src="${tab.favIconUrl || 'chrome://favicon/' + tab.url}" onerror="this.src='data:image/svg+xml,<svg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 16 16\'><rect width=\'16\' height=\'16\' fill=\'%23999\' rx=\'2\'/><text x=\'8\' y=\'12\' text-anchor=\'middle\' font-family=\'Arial\' font-size=\'10\' fill=\'white\'>${tab.title ? tab.title.charAt(0).toUpperCase() : '?'}</text></svg>'" />
          <span class="link-text" title="${tab.title || 'Untitled'}">${tab.title || 'Untitled'}</span>
          <span class="link-domain" title="${domain}">${domain}</span>
          <button class="tab-close" data-tab-id="${tab.id}" title="Close tab">×</button>
        </div>
      `;
    }
    
    html += `
        </div>
      </div>
    `;
  }
  
  container.innerHTML = html;
  
  // Add click handlers for tab group headers to toggle collapse/expand
  document.querySelectorAll('.tab-group > .tab-header').forEach(header => {
    const content = header.nextElementSibling;
    
    // Set initial state - expanded by default
    header.classList.add('expanded');
    content.style.display = 'block';
    
    header.addEventListener('click', (e) => {
      // Don't toggle if clicking on the open-all button
      if (e.target.closest('.open-all-btn')) {
        return;
      }
      
      const isExpanded = header.classList.toggle('expanded');
      content.style.display = isExpanded ? 'block' : 'none';
    });
  });
  
  // Add click handlers for open all buttons
  document.querySelectorAll('.open-all-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const groupId = parseInt(btn.getAttribute('data-group-id'));
      if (isNaN(groupId)) return;

      try {
        // Get the tab group info
        const group = currentState.groups?.find(g => g.id === groupId);
        if (!group) return;

        // Check if a tab group with this name already exists in the browser
        const existingGroups = await chrome.tabGroups.query({ title: group.title });
        if (existingGroups && existingGroups.length > 0) {
          // Group exists, activate it
          const existingGroup = existingGroups[0];
          const tabsInGroup = await chrome.tabs.query({ groupId: existingGroup.id });
          
          // Focus the first tab in the existing group
          if (tabsInGroup.length > 0) {
            await chrome.tabs.update(tabsInGroup[0].id, { active: true });
            await chrome.windows.update(tabsInGroup[0].windowId, { focused: true });
          }
          return;
        }

        // If we get here, the group doesn't exist, so create all the tabs
        const tabs = currentState.tabs.filter(tab => tab.groupId === groupId);
        const createdTabs = [];
        
        // Create all tabs first
        for (const tab of tabs) {
          if (tab.url) {
            const newTab = await chrome.tabs.create({ 
              url: tab.url,
              active: false 
            });
            createdTabs.push(newTab);
          }
        }
        
        // If we have at least one tab and a group title, create a group
        if (createdTabs.length > 0 && group.title) {
          const tabIds = createdTabs.map(tab => tab.id);
          const newGroupId = await chrome.tabs.group({ tabIds });
          await chrome.tabGroups.update(newGroupId, { 
            title: group.title,
            color: group.color || 'grey'
          });
        }
        
      } catch (error) {
        console.error('Error opening all tabs:', error);
      }
    });
  });
  
  // Add click handlers for tab items to open links
  document.querySelectorAll('.link-item').forEach(item => {
    item.addEventListener('click', (e) => {
      e.stopPropagation();
      const url = item.getAttribute('data-url');
      if (url) {
        chrome.tabs.create({ url });
      }
    });
  });
  
  // Add click handlers for close buttons
  document.querySelectorAll('.tab-close').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const tabId = parseInt(btn.getAttribute('data-tab-id'));
      if (!isNaN(tabId)) {
        try {
          await chrome.tabs.remove(tabId);
          // Remove the tab from the UI
          const tabElement = btn.closest('.tab-item');
          if (tabElement) {
            tabElement.remove();
            // Update the tab count
            const groupHeader = tabElement.closest('.tab-group').querySelector('.tab-count');
            if (groupHeader) {
              const remainingTabs = tabElement.parentElement.querySelectorAll('.tab-item').length;
              groupHeader.textContent = `${remainingTabs} tab${remainingTabs !== 1 ? 's' : ''}`;
            }
          }
        } catch (error) {
          console.error('Error closing tab:', error);
        }
      }
    });
  });
}

// Get links from a specific tab
async function getTabLinks(tab) {
  try {
    // Skip chrome:// and similar URLs
    if (tab.url.startsWith('chrome://') || 
        tab.url.startsWith('chrome-extension://') || 
        tab.url.startsWith('edge://') ||
        tab.url.startsWith('about:') ||
        tab.url.startsWith('moz-extension://')) {
      return [];
    }
    
    // Execute content script to get links
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractPageLinks
    });
    
    return results[0]?.result || [];
  } catch (error) {
    console.error(`Error getting links from tab ${tab.id}:`, error);
    return [];
  }
}

// Function to inject into pages to extract links
function extractPageLinks() {
  const links = Array.from(document.getElementsByTagName('a'));
  return links.map(link => ({
    href: link.href,
    text: link.textContent.trim(),
    title: link.title || '',
    isExternal: link.hostname !== window.location.hostname
  }));
}

// Toggle tab links visibility
function toggleTabLinks(tabId) {
  const content = document.getElementById(`tab-${tabId}-content`);
  if (content) {
    content.classList.toggle('expanded');
  }
}

// Open a link in new tab
function openLink(url) {
  chrome.tabs.create({ url });
}

// Show temporary button state
function showButton(button, text, color, duration) {
  const originalText = button.textContent;
  const originalBg = button.style.background;
  
  button.textContent = text;
  button.style.background = color;
  
  setTimeout(() => {
    button.textContent = originalText;
    button.style.background = originalBg;
  }, duration);
}

// Refresh all data
async function refreshAll() {
  // Show refresh animation
  const collectBtn = document.getElementById('collect-links-btn');
  showButton(collectBtn, 'Refreshed!', '#4caf50', 1000);
}