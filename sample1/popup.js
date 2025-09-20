/* popup.js */
document.addEventListener('DOMContentLoaded', async () => {
  // Get current tab information
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  
  // Update popup with tab info
  document.getElementById('page-title').textContent = tab.title;
  document.getElementById('page-url').textContent = tab.url;
  
  // Get last visit time from storage
  const result = await chrome.storage.local.get([tab.url]);
  const lastVisit = result[tab.url] || 'First visit';
  document.getElementById('last-visit').textContent = lastVisit;
  
  // Save current visit time
  const now = new Date().toLocaleString();
  await chrome.storage.local.set({ [tab.url]: now });
  
  // Handle save to favorites button
  document.getElementById('save-page').addEventListener('click', async () => {
    const favorites = await chrome.storage.local.get(['favorites']) || { favorites: [] };
    const favList = favorites.favorites || [];
    
    const pageInfo = {
      title: tab.title,
      url: tab.url,
      savedAt: new Date().toLocaleString()
    };
    
    // Check if already saved
    if (!favList.some(fav => fav.url === tab.url)) {
      favList.push(pageInfo);
      await chrome.storage.local.set({ favorites: favList });
      
      // Show confirmation
      const button = document.getElementById('save-page');
      button.textContent = 'Saved!';
      button.style.background = '#34a853';
      
      setTimeout(() => {
        button.textContent = 'Save to Favorites';
        button.style.background = '#4285f4';
      }, 2000);
    } else {
      alert('Page already in favorites!');
    }
  });
});
