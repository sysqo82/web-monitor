function qs(name){ const u = new URL(location.href); return u.searchParams.get(name); }
const blockedUrl = qs('url');
const domainEl = document.getElementById('domain');

let hostDisplay = blockedUrl ? (new URL(blockedUrl)).hostname : 'this site';
domainEl.textContent = hostDisplay;
