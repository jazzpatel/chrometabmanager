// Content script that runs on web pages
console.log('Page Info Extension: Content script loaded');

// Example: Count links on page
const linkCount = document.querySelectorAll('a').length;
console.log(`This page has ${linkCount} links`);

// Example: Highlight external links
document.querySelectorAll('a[href^="http"]').forEach(link => {
  if (!link.href.includes(window.location.hostname)) {
    link.style.border = '1px solid #ff6b6b';
    link.title = 'External link';
  }
});

// Listen for messages from side panel
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'getPageStats') {
    const stats = {
      links: document.querySelectorAll('a').length,
      images: document.querySelectorAll('img').length,
      paragraphs: document.querySelectorAll('p').length,
      headings: document.querySelectorAll('h1, h2, h3, h4, h5, h6').length
    };
    sendResponse(stats);
    return true; // Keep message channel open
  }
  
  // Always respond to prevent connection errors
  sendResponse({ received: true });
  return true;
});