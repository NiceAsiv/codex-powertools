# Codex PowerTools

[简体中文](README.md) · English　|　[Windows releases](https://github.com/NiceAsiv/codex-powertools/releases/latest) · [User guide in Chinese](desktop/README.md) · [Changelog](CHANGELOG.md)

Codex PowerTools is an open-source measurement tool for Codex Desktop on Windows. It reconstructs request sequences from local session logs, displays context usage and generation speed in the composer, and aggregates usage by time interval, project, and model. An optional Dubias test compares the response patterns of fresh samples against a model reference set.

This community-maintained project supports the Microsoft Store edition of Codex on Windows 10 and 11. Some versions appear as ChatGPT. The code is available under the [MIT license](LICENSE).

![Overview of local requests, tokens, estimated cost, usage heatmap and model health](desktop/overview-en.png)

*Figure 1. Local session usage over the selected interval. All screenshots use illustrative data.*

## Installation and upgrades

Download the Windows ZIP and its `.sha256` file from [GitHub Releases](https://github.com/NiceAsiv/codex-powertools/releases/latest). Verify the archive with `Get-FileHash` and extract it. To install the tray helper, open PowerShell in the extracted directory and run the following command.

```powershell
powershell.exe -NoProfile -File .\install.ps1 -EnableTray
```

If the standard client is running, choose **Reopen once after quitting** from the tray, save your work, and press **Ctrl+Q**. The helper reopens the same Store app. Select **PowerTools** in the sidebar. For on-demand use without a login helper, run `install.cmd` instead and launch `%LOCALAPPDATA%\CodexPowerTools\start.ps1` in PowerShell after fully quitting the client.

- This guide covers the **main branch**. Version 0.10.8 introduced in-app updates. Version 0.10.9 adds model fingerprinting, a bilingual interface, and a simplified tray menu. Check the release notes for the features in each download. To try unreleased changes, [build from source](#building-from-source).
- For updates, select **Settings → System → Check for updates**. Compatible interface and analytics modules can update while sessions are idle. Changes to the native tray or launcher require a new installation. Users on v0.10.7 or earlier need one manual upgrade.

## Measurements and interpretation

Hover over a composer indicator for details, click to pin the panel, and press Esc to dismiss it.

| Measure | Data and method | Limitations |
| --- | --- | --- |
| Context usage | Latest recorded token count relative to the context window. Category sizes use o200k tokenization. | Category sizes are estimates. Compaction can change the total. |
| Generation speed | Output tokens per interval between requests, excluding identifiable tool time. | Queuing, network latency, and logging delays can affect the estimate. |
| Requests and caching | Deduplication by request identifier. Cache hit rates are weighted by known input token counts. | The log may omit requests and errors. |
| Limits and cost | Local quota snapshots and per-request estimates based on model, input length, cache usage, and output. Prices come from [OpenAI](https://developers.openai.com/api/docs/pricing) or local overrides. | Totals exclude unpriced requests. Estimates do not determine the subscription bill. |

**Overview** aggregates all local sessions in the selected interval. The default interval follows the current weekly quota cycle. Switching conversations preserves that scope. Filter **Requests** or **Errors** to inspect the current session. CLI sessions, subagents, and background reviews can be included independently.

The panel shows cached statistics first and processes new log records in the background. It displays up to 60,000 recent events. Projects with identical folder names and sessions from different accounts on the same machine may be grouped together.

## Dubias model fingerprinting

Open **Settings → Usage & metrics → Dubias** or the **Model fingerprinting** link in the context panel. Check the last applied model, reasoning effort, and service tier. The test requires a local session with a recorded OpenAI provider and an active ChatGPT sign-in in Codex.

Selecting **Run test** submits three independent numerical prompts in sequence through the bundled Codex CLI. **These requests consume account quota**. You can stop the test at any time. Requests already sent may still incur charges. Opening the dashboard or switching languages does not start a test.

![Dubias settings and candidate ranking](desktop/detection-en.png)

*Figure 2. Simulated candidate ranking. Reference A–C are illustrative labels.*

[lmfpd-sdk](https://www.npmjs.com/package/lmfpd-sdk) scores new responses locally against a reference set. The panel reports usable samples, reference date, scores, and relative weights. The rankings depend on the models represented in the reference set, generation settings, and sampling variability. Relative weights apply only to the candidate set. They cannot establish which model produced a previous reply.

## Language and startup

**Settings → Appearance → Language** defaults to **Match Codex**. Chinese locales use Simplified Chinese. Other locales use English. A manual selection applies to the dashboard, composer indicators, detail panels, and tray.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="desktop/tray-en-dark.png">
  <img src="desktop/tray-en-light.png" width="288" alt="Tray menu with a single Auto-connect switch and a Startup options submenu">
</picture>

**Auto-connect** controls future connections. Pausing it preserves the current window and individual preferences. **Startup options** groups normal launch, sign-in, and conflict handling. The helper keeps the original taskbar icon.

> Optional normal-launch handling waits for idle sessions, then closes and reopens a standard window. If normal shutdown times out, the helper may terminate a hidden process after checking its identity and session state. Save unsaved work before enabling this option.

## Data and network access

- Analytics read `CODEX_HOME/sessions` and store statistics and file offsets under `%LOCALAPPDATA%\CodexPowerTools\cache`. The index excludes message bodies and credentials.
- Price refreshes use public OpenAI documentation. Version checks use this repository's GitHub Releases. Dubias retrieves reference data from `lm.ikale.io` or `cdn.jsdmirror.com` on demand. It runs ephemeral sessions in a temporary directory with a read-only sandbox. Test prompts exclude the current conversation and project files.
- Enhanced mode opens a loopback debugging port. Other local processes may access it. Use this mode on trusted machines only. Fully quitting the client closes the port.

## Building from source

Use Node.js 22.14 or later. Run these commands from the repository root.

```powershell
npm ci
npm run build
npm run build:desktop
powershell.exe -NoProfile -File .\desktop\dist\install.ps1 -EnableTray
```

Run `npm run test:desktop` to test analytics, locale switching, and responsive layouts. Browser tests require Chrome. The model tests use a real challenge generator and simulated CLI responses and scores. They issue no model requests. Run `.\scripts\package.ps1` to generate the Windows ZIP, SHA-256 digest, and release notes in `dist`.

## Attribution

This fork builds on [citizenll/codex-powertools](https://github.com/citizenll/codex-powertools) v0.6.1, including its context classification and Dubias implementation. [Agy Powertools](https://github.com/WhiteBr1ck/agy-powertools) informed the interface and [Codex++](https://github.com/BigPizzaV3/CodexPlusPlus) informed the Windows startup logic. The interface uses Phosphor Icons, Inter, and Noto Sans SC. See [third-party licenses](desktop/licenses) and the `licenses` directory in the Windows package.
