function el(id){return document.getElementById(id)}

// Simple password hash using crypto.subtle.digest
async function hashPassword(pwd) {
  const encoder = new TextEncoder();
  const data = encoder.encode(pwd);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

document.addEventListener('DOMContentLoaded', () => {
  chrome.storage.local.get('enabled', data => {
    el('enabled').checked = data.enabled ?? true;
  });

  let pendingNewState = null;
  let originalState = null;

  el('enabled').addEventListener('change', async (e) => {
    originalState = !e.target.checked; // Store the state before this change
    const newState = e.target.checked;
    pendingNewState = newState;

    // Check if password is set
    chrome.storage.local.get('passwordHash', data => {
      if (!data.passwordHash) {
        // No password, allow toggle
        chrome.storage.local.set({ enabled: newState });
        return;
      }

      // Password is set, require verification
      el('passwordPrompt').classList.add('active');
      el('passwordInput').value = '';
      el('passwordError').textContent = '';
      el('passwordInput').focus();
    });
  });

  el('confirmBtn').addEventListener('click', async () => {
    const pwd = el('passwordInput').value.trim();
    el('passwordError').textContent = '';

    if (!pwd) {
      el('passwordError').textContent = 'Password cannot be empty';
      return;
    }

    // Verify password
    chrome.storage.local.get('passwordHash', data => {
      hashPassword(pwd).then(hash => {
        if (hash === data.passwordHash) {
          // Password correct, apply toggle
          chrome.storage.local.set({ enabled: pendingNewState }, () => {
            el('passwordPrompt').classList.remove('active');
          });
        } else {
          el('passwordError').textContent = 'Incorrect password';
          el('passwordInput').value = '';
          el('enabled').checked = originalState; // Revert checkbox if password wrong
        }
      });
    });
  });

  el('passwordInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') el('confirmBtn').click();
  });
});
