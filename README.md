# OmniFocus AI Capture

[中文说明](README.zh-CN.md) · [Releases](https://github.com/luckykong/raycast-omnifocus-ai/releases/latest) · [Report an issue](https://github.com/luckykong/raycast-omnifocus-ai/issues)

Turn a message, meeting note or email into editable OmniFocus tasks from Raycast on macOS. You decide when to run the command and which tasks to save.

> Send the revised project brief by January 12 at 5 pm. Join the design review on January 14 at 10 am.

The first action gets a **deadline**. The meeting gets a **planned time**. Review both in one form, add a shared note if needed, then save the selected tasks. A possible duplicate gets a separate warning.

## Install

Use a current version of Raycast on macOS and [OmniFocus Pro](https://www.omnigroup.com/omnifocus/features/) with planned dates enabled (OmniFocus 4.7+ and a compatible database). You need access to Raycast AI or an OpenAI-compatible Chat Completions endpoint.

1. Download the [v1.0.0 source](https://github.com/luckykong/raycast-omnifocus-ai/archive/refs/tags/v1.0.0.zip) and extract it. Run **Import Extension** in Raycast and choose the folder containing `package.json`. You can also use the [CLI installation steps](#build-from-source) below.
2. Search Raycast for **Capture Tasks with AI** or `ofai`. Assign a hotkey in Settings → Extensions. No global shortcut is installed for you.
3. Allow Raycast to control OmniFocus if macOS prompts. If reading selected text fails, check Privacy & Security → Accessibility or use clipboard-only mode.

## Capture and review

- Select text or copy it. Run the command. By default an unavailable or empty selection falls back to your current clipboard. Change **Text Source** to restrict this.
- Review the source, dates and reminders. Add a note or leave it blank. For multiple tasks, uncheck any to skip and use **Edit this task** to adjust details. Press **⌘⇧E** to expand or collapse all.
- Press **⌘↩** to save or **Esc** to cancel before saving. Saving rechecks unfinished tasks locally and warns about likely duplicates. Matching is approximate.
- If a batch stops partway through, check OmniFocus before retrying. Earlier tasks may have been saved.

The `.rayext` release asset is a build artifact. Some Raycast versions cannot open it directly. Use the source folder for installation.

The form and note headings support English and Simplified Chinese. The model is asked to keep titles and summaries in the language of the source.

## Dates and reminders

Explicit work and meeting times take precedence. If only a deadline is given, automatic planning prefers 9 am two calendar days before it. Otherwise it picks the next whole hour between 9 am and 5 pm local time, respecting defer dates and imminent deadlines. It does not check your calendar. Date-only deadlines default to 5 pm and date-only plans to 9 am. Always check inferred dates.

The default reminder is 48 hours before the deadline. Without a deadline the extension uses a fixed time before the planned date. Past reminders are skipped and labeled. You can change these choices in the preview.

## Data and permissions

Before the first request, review the provider disclosure. The selected provider receives the source text, local time and time zone, extraction rules and, by default, active project paths and tag names for matching. Switch **Projects and Tags** to **Match Names Locally** or **Inbox Only** to keep those names local. The command asks again when the provider origin, text source or AI matching setting changes.

- The command reads text only on demand. There is no clipboard watcher, analytics service or automatic provider fallback.
- Existing task titles used for duplicate checks, local IDs and notes you type during review stay out of the model request.
- By default, each saved task contains the full original text. Change **Original Text** to omit it. Saved notes follow your OmniFocus sync settings.
- For a custom API, set **Custom Base URL**, **Custom Model** and, if required, **Custom API Key** in Raycast preferences. The key uses a password field. Use an HTTPS URL like `https://example.org/v1` or a full `/chat/completions` path. HTTP is allowed for loopback servers such as `http://127.0.0.1:11434/v1`. Redirects are refused. Check your provider's data policy before sending sensitive material.

## Build from source

Use Node.js 26 and npm. A normal build targets `dist/`. Tests run with synthetic data and a simulated host.

```sh
git clone https://github.com/luckykong/raycast-omnifocus-ai.git
cd raycast-omnifocus-ai
npm ci
npm run lint
npm test
npm run install:local
```

The final command installs the local build in Raycast and replaces any local development extension with the same ID. Use `npm run dev` for development or `npm run bundle` to produce an archive.

An independent project by [luckykong](https://github.com/luckykong). MIT licensed.
