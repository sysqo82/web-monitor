# Adult Site Monitor & Blocker

A Chrome extension that monitors visited sites and blocks access to user-configured blacklisted domains. Features password-protected settings, custom blocked page UI, and flexible blacklist management.

## Features

- **Domain Blocking**: Intercepts navigation to blacklisted sites and displays a custom blocked page
- **Whitelist Support**: Exceptions list to allow specific domains even if blacklisted
- **Hosts-Style Import**: Import blacklists in standard `hosts` file format or plain domain lists
- **Export**: Download current blacklist as a `.txt` file for backup or sharing
- **Password Protection**: 
  - Protect access to the options page with a password
  - Require password to enable/disable the extension from the popup
- **Enable/Disable Toggle**: Quick on/off switch with optional password protection
- **Custom Blocked Page**: User-friendly blocking notification instead of generic error
- **Local Storage**: All data stored locally; no external calls or data collection

## Installation

### Developer Mode (Unpacked Extension)

1. Open Chrome and navigate to `chrome://extensions`
2. Enable **Developer mode** (toggle in top-right corner)
3. Click **Load unpacked**
4. Select this project folder
5. The extension will appear in your extensions list

### Using the Extension

**Popup (Quick Access):**
- Click the extension icon to toggle enable/disable
- If password-protected, you'll be prompted to authenticate

**Options Page (Full Management):**
- Right-click extension icon → "Options" or access from settings
- Set/confirm password on first visit
- Import hosts files or paste domain lists
- Save, append, or export your blacklist
- All actions require password authentication

## File Structure

```
├── manifest.json           # Extension configuration
├── background.js           # Service worker (monitoring & blocking logic)
├── popup.html/js          # Extension icon popup (quick toggle)
├── options.html/js        # Settings page (blacklist management)
├── blocked.html/js        # Custom blocked page UI
└── README.md              # This file
```

## How It Works

1. Extension monitors all page navigations via `chrome.webNavigation`
2. Checks each URL against the blacklist (domain + optional keyword matching)
3. If match found, redirects to a custom blocked page
4. All settings (blacklist, whitelist, password) stored in `chrome.storage.local`
5. No external connections; fully local and private

## Configuration

### Setting a Password

First time opening options → Set your password → Confirm → Access options

This password is used to:
- Protect the options page
- Require verification when toggling on/off in the popup

### Importing Blacklist

1. Open options page
2. Upload a `.txt` file or paste domains
3. Supported formats:
   - Plain list: `example.com` (one per line)
   - Hosts file: `0.0.0.0 example.com`
   - Comments: Lines starting with `#` are ignored
4. Click **Import & Save** (or check "Append on import" to merge)

### Blacklist Rules

- Domains are normalized (www. prefix stripped for matching)
- Keyword matching also checks URL paths
- Whitelist takes priority over blacklist

## Limitations

- **Chrome only**: Manifest V3 extension; not compatible with Firefox or other browsers
- **User can uninstall**: Chrome's security model allows users to uninstall extensions anytime
- **No sync across devices**: Data stored locally only
- **No cloud backup**: Consider exporting your list for backup

## Privacy

✓ All data stored locally on your device  
✓ No external servers or tracking  
✓ No data collection  
✓ No telemetry  

## Future Enhancements

- Backend integration for uninstall notifications
- Regex pattern support in blacklist
- Per-site override rules
- Statistics dashboard

## License

Unlicensed. Use as-is for personal/educational purposes.
