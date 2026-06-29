# Activity Check-in Reminder

English | [中文](README-zh.md)

Activity Check-in Reminder is a lightweight Chromium browser extension that helps you save activity pages and get reminders before you miss a daily check-in.

It is built with Chrome Extension Manifest V3 and can be installed in Chrome, Microsoft Edge, or other Chromium-based browsers as an unpacked extension.

## Features

- Save the current activity page with its title, URL, and reminder time.
- Configure recurring reminders by weekday.
- Receive browser notifications and optional in-page prompts.
- Mark an activity as done or skipped for today.
- Import and export reminder data.

## Project Structure

```text
activity-checkin-reminder/
├── manifest.json      # Extension manifest
├── background.js      # Reminder scheduling, notifications, and storage
├── content.js         # In-page reminder script
├── popup.html         # Popup markup
├── popup.css          # Popup styles
├── popup.js           # Popup interactions
└── icons/             # Extension icon assets
```

## Installation

1. Download or clone this repository.
2. Open the extensions page in Chrome or Edge.
3. Enable Developer mode.
4. Click Load unpacked.
5. Select the project folder.
6. Open an activity page, click the extension icon, and create a reminder.

## Development

This project does not require a build step. After changing source files, reload the extension from the browser extensions page.

Main files:

- `manifest.json`: extension permissions, background worker, popup entry, and content script declarations.
- `background.js`: reminder scheduling, notifications, storage, and message handling.
- `popup.html`, `popup.css`, `popup.js`: popup UI and interactions.
- `content.js`: in-page reminder prompt logic.

## Release

The packaged source archive is available from the GitHub Releases page. Download the release ZIP, extract it, and load the extracted folder as an unpacked extension.
