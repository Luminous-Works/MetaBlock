const storage = typeof chrome !== 'undefined' && chrome.storage ? chrome.storage : (typeof browser !== 'undefined' && browser.storage ? browser.storage : null);
const tabsApi = typeof chrome !== 'undefined' && chrome.tabs ? chrome.tabs : (typeof browser !== 'undefined' && browser.tabs ? browser.tabs : null);

// Load initial list from storage
if (storage && storage.local) {
  storage.local.get(['metablock_list'], (result) => {
    if (result.metablock_list) {
      document.getElementById('usernames').value = result.metablock_list
        .map(item => item.username)
        .join('\n');
    }
  });
}

document.getElementById('blockBtn').addEventListener('click', () => {
  const rawUsernames = document.getElementById('usernames').value.split('\n').filter(u => u.trim());
  
  // Create block items for storage
  const newItems = rawUsernames.map(u => ({
    id: Math.random().toString(36).substr(2, 9),
    username: u.trim().replace('@', ''),
    platform: 'threads', // Default for popup
    addedAt: Date.now()
  }));

  // Update shared storage (this will sync with the dashboard if open)
  if (storage && storage.local) {
    storage.local.get(['metablock_list'], (result) => {
      const currentList = result.metablock_list || [];
      const updatedList = [...newItems, ...currentList].slice(0, 500); // Limit size
      storage.local.set({ metablock_list: updatedList });
    });
  }

  // Send message to content script
  if (tabsApi) {
    tabsApi.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        tabsApi.sendMessage(tabs[0].id, {
          action: "startBlocking",
          usernames: rawUsernames
        });
      }
    });
  }
});
