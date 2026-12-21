# Codex PowerTools

[简体中文](README.md) · English　|　[Download v0.10.9 for Windows](https://github.com/NiceAsiv/codex-powertools/releases/download/v0.10.9/Codex-PowerTools-v0.10.9-Windows.zip) · [SHA-256](https://github.com/NiceAsiv/codex-powertools/releases/download/v0.10.9/Codex-PowerTools-v0.10.9-Windows.zip.sha256) · [Release notes](https://github.com/NiceAsiv/codex-powertools/releases/tag/v0.10.9) · [User guide in Chinese](desktop/README.md)

Codex PowerTools shows context usage and estimated generation speed beside the model selector in Codex for Windows. Open **PowerTools** in the sidebar to compare token usage, cache hit rates, and estimated costs across local sessions by time, project, and model.

This community-maintained project supports the Microsoft Store edition of Codex on Windows 10 and 11. Some versions appear as ChatGPT. The code is available under the [MIT license](LICENSE).

![Context breakdown and cache reuse on the left, session statistics and the last 14 requests on the right](desktop/metrics-en.png)

*Figure 1. Two views of the same session, opened separately. Hover for details, click to pin, and press Esc to close. All screenshots use sample data.*

## Installation and upgrades

1. Download the Windows ZIP and the matching `.sha256` file above. Run `Get-FileHash .\Codex-PowerTools-v0.10.9-Windows.zip -Algorithm SHA256` in PowerShell and compare the hash with the first field in the checksum file.
2. If the hashes match, extract the entire archive. Open PowerShell in the extracted folder and run this command to install PowerTools with the tray helper.

```powershell
powershell.exe -NoProfile -File .\install.ps1 -EnableTray
```

3. If a standard window is already running, choose **Reopen once after quitting** from the tray, save your work, and press **Ctrl+Q**. The helper reopens the same Store app. Select **PowerTools** in the sidebar.

**Upgrading from v0.10.7 or earlier** requires one manual installation of v0.10.9. For subsequent releases, select **Settings → System → Check for updates**. Compatible interface and analytics changes can apply while sessions are idle. Automatic installation is off by default. Changes to the native tray or launcher require a new installation.

For on-demand use without a login helper, run `install.cmd` instead. After fully quitting the client, run `powershell.exe -NoProfile -File "$env:LOCALAPPDATA\CodexPowerTools\start.ps1"`.

## Composer indicators

With the default settings, the ring and percentage stay green through 60% of the context window, shift gradually to amber at 80%, and reach red at 95%. Adjust **Warning threshold** in **Settings → Usage & metrics**. This visual warning does not trigger compaction. The speed icon and value keep their color when the panel opens.

<img src="desktop/context-ramp.png" width="490" alt="Context colors at 42%, 70%, 80%, 90%, and 98% usage in dark and light themes">

During generation, the popover keeps the last complete breakdown until the new counts and categories agree. Expanded rows and scroll position stay in place. Switching sessions or compacting the context clears the previous breakdown.

Under **Settings → Usage & metrics → Metric popovers**, charts are on by default. The Dubias shortcut and bottom toolbar are off by default. Each has its own switch. Hiding charts keeps the numbers and expandable categories visible.

## Measurements and interpretation

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="desktop/overview-en-dark.png">
  <img src="desktop/overview-en.png" alt="Local requests, token usage, estimated cost, the usage heatmap, and model health">
</picture>

*Figure 2. Overview aggregates local sessions in the selected interval. Switching conversations preserves the interval.*

| Measure | Data and method | Limitations |
| --- | --- | --- |
| Context usage | Latest recorded token count relative to the context window. Category sizes use o200k tokenization. | Category sizes are estimates. Compaction can change the total. |
| Generation speed | Output tokens per interval between requests, excluding identifiable tool time. | Queuing, network latency, and logging delays can affect the estimate. |
| Requests and caching | Deduplication by request identifier. Cache hit rates are weighted by known input token counts. | The log may omit requests and errors. |
| Limits and cost | Local quota snapshots and per-request estimates based on model, service tier, input length, cache reads and writes, and output. Prices come from [OpenAI](https://developers.openai.com/api/docs/pricing) or local overrides. | Totals exclude unpriced requests. Estimates do not determine the subscription bill. |

**Overview** defaults to the current weekly quota cycle. If no valid weekly limit is available, the interval starts on Monday. Filter **Requests** or **Errors** to inspect the current session. CLI sessions, subagents, and background reviews can be included independently.

The panel shows cached statistics first and processes new log records in the background. It displays up to 60,000 recent events. Projects with identical folder names and sessions from different accounts on the same machine may be grouped together.

**Pricing** compares rates by speed and context length. Selecting a rate only changes the table. Estimates use the service tier recorded for each request, then the session setting for the same model, then Standard. Hover over a cost in **Requests** to inspect the source and cache counts.

Ordinary input excludes cache reads and writes. [Prompt cache](https://developers.openai.com/api/docs/guides/prompt-caching) writes are priced separately for 30-minute and 12-hour lifetimes. When the log provides only a write total, estimates assume 30 minutes. Under **Settings → Usage & metrics → Cache write lifetime**, choose 12 hours or skip those requests.

<details>
<summary>View rates by service tier, context length, and cache lifetime</summary>

![Pricing controls and rates for input, output, cache reads, and 30-minute and 12-hour writes](desktop/price-preview-en.png)

</details>

## Dubias model fingerprinting

Open **Settings → Usage & metrics → Dubias**. If you enabled the Dubias shortcut, you can also open it from the context popover. Check the last applied model, reasoning effort, and service tier. The test requires a local session with a recorded OpenAI provider and an active ChatGPT sign-in in Codex.

Selecting **Run test** submits three independent numerical prompts in sequence through the bundled Codex CLI. **These requests consume account quota**. You can stop the test at any time. Requests already sent may still incur charges. Opening the dashboard or switching languages does not start a test.

![Dubias settings and candidate ranking](desktop/detection-en.png)

*Figure 3. Simulated candidate ranking. Reference A–C are illustrative labels.*

[lmfpd-sdk](https://www.npmjs.com/package/lmfpd-sdk) scores new responses locally against a reference set. The panel reports usable samples, reference date, scores, and relative weights. The rankings depend on the models represented in the reference set, generation settings, and sampling variability. Relative weights apply only to the candidate set. They cannot establish which model produced a previous reply.

## Language and startup

**Settings → Appearance → Language** defaults to **Match Codex**. Chinese locales use Simplified Chinese. Other locales use English. A manual selection applies to the dashboard, composer indicators, detail panels, and tray.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="desktop/tray-en-dark.png">
  <img src="desktop/tray-en-light.png" width="288" alt="Tray menu with a single Auto-connect switch and a Startup options submenu">
</picture>

**Auto-connect** controls future connections. Pausing it preserves the current window and individual preferences. Under **Startup options**, enable **Reconnect on launch** to connect when you start Codex from the taskbar. Launching ChatGPT at sign-in and handling startup conflicts are optional. The helper keeps the original taskbar icon.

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
