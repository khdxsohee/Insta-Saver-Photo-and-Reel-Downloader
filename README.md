# Insta-Saver Photo and Reel Downloader

[![GitHub Stars](https://img.shields.io/github/stars/khdxsohee/Insta-Saver-Photo-and-Reel-Downloader?style=for-the-badge)](https://github.com/khdxsohee/Insta-Saver-Photo-and-Reel-Downloader/stargazers)
[![GitHub Forks](https://img.shields.io/github/forks/khdxsohee/Insta-Saver-Photo-and-Reel-Downloader?style=for-the-badge)](https://github.com/khdxsohee/Insta-Saver-Photo-and-Reel-Downloader/network/members)
[![GitHub Issues](https://img.shields.io/github/issues/khdxsohee/Insta-Saver-Photo-and-Reel-Downloader?style=for-the-badge)](https://github.com/khdxsohee/Insta-Saver-Photo-and-Reel-Downloader/issues)
[![GitHub Last Commit](https://img.shields.io/github/last-commit/khdxsohee/Insta-Saver-Photo-and-Reel-Downloader?style=for-the-badge)](https://github.com/khdxsohee/Insta-Saver-Photo-and-Reel-Downloader/commits/main)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](https://opensource.org/licenses/MIT)
![JavaScript](https://img.shields.io/badge/JavaScript-Vanilla-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![CSS3](https://img.shields.io/badge/CSS3-Custom%20UI-1572B6?style=for-the-badge&logo=css3&logoColor=white)
![Browser Extension](https://img.shields.io/badge/Browser%20Extension-Manifest%20V3-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white)

A lightweight, modular browser extension built with vanilla JavaScript and custom CSS to save Instagram photos and Reels directly from the browser interface.

---

## Table of Contents

- [Overview](#overview)
- [Key Features](#key-features)
- [Architecture & Project Structure](#architecture--project-structure)
- [How It Works](#how-it-works)
- [Installation (Local / Developer Mode)](#installation-local--developer-mode)
- [Usage Guide](#usage-guide)
- [Configuration & Permissions](#configuration--permissions)
- [Troubleshooting & Limitations](#troubleshooting--limitations)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [Disclaimer](#disclaimer)
- [License](#license)

---

## Overview

**Insta-Saver-Photo-and-Reel-Downloader** is designed as a clean, framework-free browser extension that integrates seamlessly with Instagram's web interface. Rather than relying on heavy external dependencies or third-party wrapper sites, the extension organizes responsibilities across dedicated scripts for DOM interaction, page-context injection, message bridging, background lifecycle handling, and custom styling.

---

## Key Features

- **Photo & Reel Saving:** Streamlined workflow for downloading photos and Reels directly from supported Instagram views.
- **Native-Feel UI Integration:** Custom styles (`content.css`) tailored to blend naturally with Instagram's layout without cluttering the feed.
- **Decoupled Execution Contexts:** Separates isolated extension scripts, injected page scripts, message bridging, and background tasks for cleaner maintainability.
- **Zero Heavy Framework Overhead:** Built with standard HTML/CSS/JavaScript and Web Extension APIs (`manifest.json`).
- **Open Source (MIT):** Free to inspect, modify, and extend under the MIT License.

---

## Architecture & Project Structure

```text
Insta-Saver-Photo-and-Reel-Downloader/
├── background.js    # Background service worker / extension lifecycle & background tasks
├── bridge.js        # Communication bridge between injected page scripts and extension scripts
├── content.css      # Custom styles for injected UI elements and download controls
├── content.js       # Content script interacting with the Instagram DOM
├── inject.js        # Script injected into the page context for media/data access
├── manifest.json    # Extension configuration, permissions, scripts, and manifest metadata
├── LICENSE          # MIT License file
└── README.md        # Project documentation

```

### File Responsibilities

| File | Role | Summary |
| --- | --- | --- |
| `manifest.json` | Extension Manifest | Defines extension metadata, permissions, host matches, and script registration. |
| `content.js` | Content Script | Observes and interacts with the Instagram DOM and mounts UI triggers. |
| `content.css` | Stylesheet | Styles download buttons, overlays, or indicators injected onto the page. |
| `inject.js` | Page Script | Runs in the page context to access runtime data/media URLs unavailable to isolated content scripts. |
| `bridge.js` | Message Relay | Passes structured messages safely between `inject.js` and `content.js` / `background.js`. |
| `background.js` | Background Worker | Handles background events, downloads, or extension-level state coordination. |

---

## How It Works

1. **DOM Detection (`content.js` & `content.css`):** Watches active posts and Reels in the browser and injects styled save/download controls where applicable.
2. **Context Bridging (`inject.js` & `bridge.js`):** Coordinates data/media URL resolution between the web page context and the extension's execution environment.
3. **Download / Action Execution (`background.js`):** Processes save/download triggers and manages browser-level actions cleanly.

---

## Installation (Local / Developer Mode)

Because this repository contains source files ready for local loading, you can install it in Chromium-based browsers (such as Google Chrome, Microsoft Edge, or Brave) in Developer Mode:

1. **Clone or Download the Repository**
```bash
git clone [https://github.com/khdxsohee/Insta-Saver-Photo-and-Reel-Downloader.git](https://github.com/khdxsohee/Insta-Saver-Photo-and-Reel-Downloader.git)

```


*(Or download the ZIP archive from GitHub and extract it to a local folder.)*
2. **Open Extensions Management**
* Navigate to `chrome://extensions/` (or `edge://extensions/` / `brave://extensions/`).


3. **Enable Developer Mode**
* Toggle **Developer mode** ON (usually located in the top-right corner).


4. **Load the Unpacked Extension**
* Click **Load unpacked**.
* Select the root folder of `Insta-Saver-Photo-and-Reel-Downloader` (the folder containing `manifest.json`).


5. **Verify Installation**
* Confirm that **Insta-Saver-Photo-and-Reel-Downloader** appears in your extensions list with no manifest or runtime errors.



---

## Usage Guide

1. Open [Instagram](https://www.instagram.com/) in a browser where the extension is loaded and enabled.
2. Navigate to a supported **photo post** or **Reel**.
3. Use the injected download/save control added by the extension to save the media.
4. Check your browser's default **Downloads** folder (or configured save location) for the downloaded file.

---

## Configuration & Permissions

Review `manifest.json` before loading or modifying the extension to verify:

* **Manifest Version:** Extension manifest configuration (`manifest_version`).
* **Host Permissions:** Target domains matched for script injection.
* **Permissions:** Any browser APIs requested (such as downloads, scripting, or storage, depending on your `manifest.json` setup).

---

## Troubleshooting & Limitations

* **Instagram UI / Layout Updates:** Instagram frequently updates its DOM structure, class names, and internal data structures, which can affect button placement or media extraction.
* **Private or Restricted Content:** Access is limited to content viewable in your authenticated browser session and may still be restricted by platform privacy rules or media headers.
* **Extension Not Appearing:** Ensure the selected folder contains `manifest.json` at the top level and click the **Reload** icon on the extension card after editing code.
* **Content Security Policy (CSP) / Script Errors:** Check **Inspect views / DevTools Console** on the page or extension background worker to diagnose runtime errors.

---

## Roadmap

* [ ] Add GIF / short demo previews in the `README.md`
* [ ] Publish formal versioned releases under GitHub **Releases**
* [ ] Improve resilience against Instagram DOM and layout changes
* [ ] Expand support for multi-item carousel posts and batch saving workflows

---

## Contributing

Contributions, bug reports, and feature suggestions are welcome!

1. **Fork** the repository.
2. **Create a feature branch:**
```bash
git checkout -b feature/improve-reel-detection

```


3. **Commit your changes:**
```bash
git commit -m "Improve Reel media detection and UI styling"

```


4. **Push to your fork:**
```bash
git push origin feature/improve-reel-detection

```


5. **Open a Pull Request** describing your changes clearly.

---

## Disclaimer

This project is provided for educational and personal use only. Please respect copyright laws, intellectual property rights, creator permissions, and the terms of service of any platform you interact with. The author is not responsible for misuse of this software.

---

## License

This project is licensed under the **MIT License** — see the [LICENSE](https://www.google.com/search?q=LICENSE) file for full details.



```
