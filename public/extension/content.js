const runtimeApi = typeof chrome !== 'undefined' && chrome.runtime ? chrome.runtime : (typeof browser !== 'undefined' && browser.runtime ? browser.runtime : null);

// This script runs on the page
console.log("MetaBlock content script loaded.");

if (runtimeApi && runtimeApi.onMessage) {
  runtimeApi.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "startBlocking") {
      const list = request.usernames;
      console.log("MetaBlock: Starting block sequence for:", list);
      
      // Example logic for Threads
      if (window.location.hostname.includes('threads.net')) {
        alert("MetaBlock: Starting automation on Threads. Please stay on this tab.");
        startThreadsBlocker(list);
      } else {
        alert("MetaBlock: This script is currently optimized for Threads.net. Manual block required for other platforms.");
      }
    }
  });
}

async function startThreadsBlocker(usernames) {
  for (const user of usernames) {
    console.log("Processing:", user);
    // 1. Search for user or navigate to profile
    // 2. Find the '...' menu
    // 3. Click 'Block'
    // 4. Confirm
    // Note: Meta uses obfuscated class names. Selectors must be updated frequently.
    await new Promise(r => setTimeout(r, 3000)); 
  }
}
