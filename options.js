function el(id){return document.getElementById(id)}

// Simple password hash using crypto.subtle.digest
async function hashPassword(pwd) {
  const encoder = new TextEncoder();
  const data = encoder.encode(pwd);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

function parseHostsText(text){
  const lines = text.split(/\r?\n/);
  const domains = new Set();
  for (let raw of lines){
    let line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#')) continue;
    // remove inline comments
    const hashIdx = line.indexOf('#');
    if (hashIdx !== -1) line = line.slice(0, hashIdx).trim();
    // split by whitespace
    const parts = line.split(/\s+/);
    // last token is usually the domain in hosts files, or alone
    const candidate = parts.length ? parts[parts.length-1] : '';
    // strip protocol if present
    const domain = candidate.replace(/^https?:\/\//i, '').replace(/\/.*/,'').toLowerCase();
    // remove leading wildcards
    const cleaned = domain.replace(/^\*\./,'');
    if (cleaned && !/[^a-z0-9.\-]/i.test(cleaned) && cleaned.indexOf('.')!==-1) domains.add(cleaned);
  }
  return Array.from(domains).sort();
}

function showStatus(msg, timeout=2500){
  const s = el('status');
  s.textContent = msg;
  if (timeout>0) setTimeout(()=>{ if (s.textContent===msg) s.textContent=''; }, timeout);
}

// Password authentication
function setupPasswordAuth() {
  const authForm = el('authForm');
  const content = el('content');
  const authTitle = el('authTitle');
  const passwordInput = el('passwordInput');
  const passwordConfirm = el('passwordConfirm');
  const authBtn = el('authBtn');
  const authError = el('authError');

  chrome.storage.local.get('passwordHash', data => {
    const hasPassword = !!data.passwordHash;
    
    if (!hasPassword) {
      // Setup mode
      authTitle.textContent = 'Set Password';
      passwordConfirm.style.display = 'block';
      authBtn.textContent = 'Set Password';
    } else {
      // Login mode
      authTitle.textContent = 'Enter Password';
      passwordConfirm.style.display = 'none';
      authBtn.textContent = 'Login';
    }

    authBtn.addEventListener('click', async () => {
      const pwd = passwordInput.value.trim();
      authError.textContent = '';

      if (!pwd) {
        authError.textContent = 'Password cannot be empty';
        return;
      }

      if (!hasPassword) {
        // Setup mode: confirm password
        const confirm = passwordConfirm.value.trim();
        if (pwd !== confirm) {
          authError.textContent = 'Passwords do not match';
          return;
        }
        // Hash and store
        const hash = await hashPassword(pwd);
        chrome.storage.local.set({ passwordHash: hash }, () => {
          authForm.classList.remove('active');
          content.classList.add('active');
          loadOptionsContent();
        });
      } else {
        // Login mode: verify password
        const hash = await hashPassword(pwd);
        if (hash === data.passwordHash) {
          authForm.classList.remove('active');
          content.classList.add('active');
          loadOptionsContent();
        } else {
          authError.textContent = 'Incorrect password';
          passwordInput.value = '';
        }
      }
    });

    passwordInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') authBtn.click();
    });
  });
}

function loadOptionsContent() {
  // load current blacklist into textarea
  chrome.storage.local.get('blacklist', data => {
    const list = data.blacklist || [];
    console.debug('[Options] loaded blacklist length=', list.length);
    el('hosts').value = list.join('\n');
  });

  el('loadFile').addEventListener('click', () => {
    const f = el('file').files[0];
    if (!f) { showStatus('No file selected'); return; }
    const reader = new FileReader();
    reader.onload = () => { el('hosts').value = reader.result; };
    reader.readAsText(f);
  });

  el('file').addEventListener('change', () => {
    // automatically load into textarea when chosen
    const f = el('file').files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => { el('hosts').value = reader.result; };
    reader.readAsText(f);
  });

  el('clear').addEventListener('click', () => { el('hosts').value=''; });

  el('save').addEventListener('click', () => {
    const text = el('hosts').value || '';
    const domains = parseHostsText(text);
    chrome.storage.local.set({ blacklist: domains }, () => {
      if (chrome.runtime.lastError) console.error('[Options] save error', chrome.runtime.lastError);
      console.debug('[Options] saved blacklist length=', domains.length);
      showStatus('Saved ' + domains.length + ' domains');
    });
  });

  el('export').addEventListener('click', () => {
    chrome.storage.local.get('blacklist', data => {
      const list = data.blacklist || [];
      const blob = new Blob([list.join('\n')], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'blacklist.txt';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showStatus('Export started');
    });
  });

  el('importSave').addEventListener('click', () => {
    const f = el('file').files[0];
    if (!f) { showStatus('No file selected'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseHostsText(reader.result || '');
      const append = el('append').checked;
      if (append) {
        chrome.storage.local.get('blacklist', data => {
          const existing = new Set(data.blacklist || []);
          parsed.forEach(d => existing.add(d));
          const combined = Array.from(existing).sort();
          chrome.storage.local.set({ blacklist: combined }, () => {
            if (chrome.runtime.lastError) console.error('[Options] import merge set error', chrome.runtime.lastError);
            console.debug('[Options] imported merged count=', combined.length);
            el('hosts').value = combined.join('\n');
            showStatus('Imported ' + parsed.length + ' domains (merged)');
          });
        });
      } else {
        chrome.storage.local.set({ blacklist: parsed }, () => {
          if (chrome.runtime.lastError) console.error('[Options] import set error', chrome.runtime.lastError);
          console.debug('[Options] imported replace count=', parsed.length);
          el('hosts').value = parsed.join('\n');
          showStatus('Imported ' + parsed.length + ' domains (replaced)');
        });
      }
    };
    reader.readAsText(f);
  });
}

document.addEventListener('DOMContentLoaded', () => {
  setupPasswordAuth();
});
