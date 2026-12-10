<img width="350" height="350" alt="Rainbow Q Rocket Logo" src="https://github.com/user-attachments/assets/cfaa8cef-4902-405e-9cbb-e64eee5d4663" />


## QuickLaunch

**Your favorite websites, one click away.**

A clean, minimal, and customizable shortcut manager for Google Chrome.

QuickLaunch helps you access your favorite websites quickly through a simple, organized dashboard. Save frequently visited websites, manage your shortcuts, and open them instantly in new browser tabs.

---

## ✨ Features

- **Quick Website Access** — Open your favorite websites with a single click.
- **Custom Shortcuts** — Add and manage your own website shortcuts.
- **Website Favicons** — Display website-specific icons for easy recognition.
- **Local Storage** — Save shortcut information using Chrome Storage API.

### **🚀 NEW TAB COMPATIBILITY**
### **Preserve Chrome's original New Tab page.**

QuickLaunch does not replace or override Chrome's default New Tab page.

| Browser Action | Expected Behavior |
|---|---|
| Press `Ctrl + T` | Opens Chrome's default New Tab |
| Click the `+` button | Opens Chrome's default New Tab |
| Click the QuickLaunch extension icon | Opens the QuickLaunch dashboard in a new tab |
| Click a saved website shortcut | Opens the website in a new tab |

**Our Core Promise:** Your New Tab belongs to Chrome. Your shortcuts belong to QuickLaunch.

---

## 🛠️ Technology Stack

- HTML5
- CSS3
- JavaScript
- Chrome Extension Manifest V3
- Chrome Storage API
- Chrome Tabs API

## 📁 Project Structure

```text
QuickLaunch/
├── manifest.json
├── background.js
├── index.html
├── README.md
├── .gitignore
│
├── css/
│   └── style.css
│
├── js/
│   ├── app.js
│   ├── shortcuts.js
│   └── storage.js
│
└── assets/
    ├── branding/
    │   └── quicklaunch-logo.png
    │
    └── icons/
        ├── icon16.png
        ├── icon32.png
        ├── icon48.png
        └── icon128.png
```

## 📥 Installation

### Install QuickLaunch Locally

1. Clone or download this repository.
2. Extract the project folder.
3. Open Google Chrome.
4. Navigate to `chrome://extensions/`.
5. Enable **Developer mode**.
6. Click **Load unpacked**.
7. Select the QuickLaunch project folder.
8. Pin QuickLaunch to your Chrome toolbar.

Click the QuickLaunch extension icon to open your dashboard.

## 💡 Usage

1. Open QuickLaunch using its Chrome toolbar icon.
2. Add your frequently visited websites.
3. Manage your saved shortcuts.
4. Click any shortcut to open the corresponding website in a new tab.

Your shortcuts remain available through Chrome's local storage.

## 🔒 Privacy

QuickLaunch is designed to store shortcut information locally using Chrome's storage capabilities.

- No user account required for core functionality.
- No backend server required.
- No unnecessary personal information required.

Refer to the actual extension implementation and permissions for complete privacy details.

## 🗺️ Roadmap

- [ ] Custom shortcut management
- [ ] Website favicon integration
- [ ] Improved shortcut organization
- [ ] UI and accessibility improvements
- [ ] Performance improvements
- [ ] Chrome Web Store publication

## 🤝 Contributing

Suggestions, feedback, and bug reports are welcome.

Please open an issue to discuss proposed improvements.

---

<div align="center">

**QuickLaunch**

*Your favorite websites, one click away.*

</div>
