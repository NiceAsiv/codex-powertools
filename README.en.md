# Codex PowerTools

[简体中文](README.md) · English　|　[Windows installer](https://github.com/NiceAsiv/codex-powertools/releases/latest) · [User guide in Chinese](desktop/README.md) · [Changelog](CHANGELOG.md)

Codex PowerTools shows context usage and reply speed beside the model selector in Codex for Windows. Open **PowerTools** in the sidebar to compare token usage, cache hit rates, and estimated costs across local sessions by time, project, model, and source.

**v0.10.12** estimates speed while a reply streams and uses local log timing once it finishes. **Requests** now separates reply speed from request throughput. Closing the usage panel or context popover lets PowerTools release idle analytics and tokenizer workers. [See the changelog](CHANGELOG.md#v01012)

This community-maintained project supports the Microsoft Store edition of Codex on Windows 10 and 11. Some versions appear as ChatGPT. The code is available under the [MIT license](LICENSE).

![Context breakdown and cache reuse on the left, session statistics and speed chart on the right](desktop/metrics-en.png)

*Figure 1. Two views of the same session, opened separately. Hover for details, click to pin, and press Esc to close. All screenshots use sample data.*

## Installation and upgrades

1. Open the [latest stable release](https://github.com/NiceAsiv/codex-powertools/releases/latest) and download the Windows x64 file ending in `-Setup.exe`. No extraction or PowerShell session is required.
2. Double-click the installer, choose whether the tray helper should start at sign-in, and select **Install**. It installs for the current user. If the tray helper is running, quit PowerTools from the tray and select **Retry**. Codex can stay open.
3. If **PowerTools** is missing from the sidebar, choose **Reopen once after quitting** from the tray, save your work and press **Ctrl+Q**. The helper reopens the same Store app.

<img src="desktop/setup-en.png" alt="Windows installer and sign-in option" width="484">

The installer is unsigned. Download it from this repository’s Releases and use the matching `.sha256` file to check its digest. If you opt out of starting at sign-in, double-click `PowerTools.Tray.exe` in `%LOCALAPPDATA%\CodexPowerTools` to start the helper manually.

**Upgrading to v0.10.12**　This version updates the native Windows tray helper. If you use v0.10.11 or earlier, quit PowerTools from the tray and run the new installer. Codex can stay open. For later compatible interface updates, select **Settings → System → Check for updates** and let PowerTools apply the update when sessions are idle. Automatic installation is off by default.

<details>
<summary>ZIP installation and on-demand use</summary>

The updater also uses the `-Windows.zip` archive. Verify the SHA-256 digest against its matching `.sha256` file and extract the entire archive. Run this command from the extracted folder to enable the tray helper.

```powershell
powershell.exe -NoProfile -File .\install.ps1 -EnableTray
```

For on-demand use, double-click `install.cmd` in the extracted folder. This path invokes Windows PowerShell. After fully quitting Codex, run `powershell.exe -NoProfile -File "$env:LOCALAPPDATA\CodexPowerTools\start.ps1"`.

</details>

## Composer indicators

**Reply speed** shows an estimate marked ≈ while text appears. PowerTools samples long replies less frequently and uses the logged text token count and duration once the reply finishes. Tool calls retain the last reliable reading. Interrupting a reply removes its estimate. Estimates stay out of history. Compare the two rates in **Requests** or in **More statistics** in the speed popover.

With the default settings, the ring and percentage stay green through 60% of the context window, shift gradually to amber at 80%, and reach red at 95%. Adjust **Warning threshold** in **Settings → Status bar**. This visual warning does not trigger compaction. The speed icon and value keep their color when the panel opens.

<img src="desktop/context-ramp.png" width="490" alt="Context colors at 42%, 70%, 80%, 90%, and 98% usage in dark and light themes">

During generation, the popover keeps the last complete breakdown until the new counts and categories agree. Expanded rows and scroll position stay in place. Switching sessions or compacting the context clears the previous breakdown.

Under **Settings → Status bar**, charts are on by default. The Dubias shortcut and bottom toolbar are off by default. Each has its own switch. Hiding charts keeps the numbers and expandable categories visible.

## Usage overview

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="desktop/overview-en-dark.png">
  <img src="desktop/overview-en.png" alt="Local requests, token usage, estimated cost, the usage heatmap, and model health">
</picture>

*Figure 2. Overview includes every indexed session in the selected interval. Switching chats preserves the interval.*

The default interval is the current weekly quota cycle. When no valid weekly snapshot is available, it starts on Monday. The panel displays cached statistics first and processes changes in the background. It distinguishes projects with the same name by working directory. Usage from different accounts on the same device may still be combined.

Under **Settings → Usage & cost**, choose whether to include CLI sessions, subagents, and background reviews independently. To inspect a single chat, select **Current session** in **Requests** or **Errors**. Totals cover the full selection across all 40-row pages.

### Measurements and interpretation

| Measure | Data and method | Limitations |
| --- | --- | --- |
| Context usage | Latest recorded token count relative to the context window. Category sizes use o200k tokenization. | Category sizes are estimates. Compaction can change the total. |
| Completed reply speed | Text tokens divided by text generation time in seconds. The mean divides total eligible tokens by total text generation time. | Completed replies need separate text timing, at least 32 tokens and at least 0.5 seconds. A dash indicates no qualifying reply yet. |
| Request throughput | In **Session statistics → More statistics**, output tokens per request interval excluding identifiable tool time. | Includes reasoning and tool call output. Queuing, network latency and logging delays can affect this estimate. |
| Requests and caching | Deduplication by request identifier. Cache hit rates are weighted by known input token counts. | The log may omit requests and errors. |
| Limits and cost | Local quota snapshots and per-request estimates based on model, service tier, input length, cache reads and writes, and output. Prices come from [OpenAI](https://developers.openai.com/api/docs/pricing) or local overrides. | Totals exclude unpriced requests. Estimates do not determine the subscription bill. |

### Data integrity

Expand **Data integrity** in **Overview** to see the sample size behind each rate.

- **Request success** is estimated by dividing distinct usage records by the sum of those records and explicit request errors. Retries, standalone connection issues, and tool failures are excluded.
- **Turn and tool success** use separate counts of known outcomes. Cancellations, declined operations, and unknown results are excluded. A dash indicates no eligible samples.
- **Coverage** reports priced requests and tokens, cache reads, throughput timing, and time-to-first-token measurements for the selected period and sources. File checks cover the full local index. Quota projections pause when usage records are incomplete or the snapshot is stale.

![Data integrity expanded to show sample sizes, coverage, and local file checks](desktop/integrity-en.png)

*Figure 3. The example contains 681 usage records and one explicit request error. The estimated success rate is 681 / 682. Three retries are counted separately.*

### Errors

**Grouped** combines consecutive events in the same category, session, and model when the gap between them is at most three minutes. Command failures must also share an exit code. A disconnection and its automatic retries can appear together. A new usage record starts a fresh sequence.

![An expanded group containing one disconnection and two automatic retries](desktop/errors-en.png)

*Figure 4. Two retries follow a disconnection. “Later usage observed” means the same session and model produced a usage record within three minutes. The original request may still have failed.*

Expand a group for its ten most recent events or choose **Details** to inspect every entry. Use **Turn-only failure** when the log records a failed turn without a matching request error. When both events can be matched, the error appears once.

### Cost estimates

**Pricing** compares rates by speed and context length. Selecting a rate only changes the table. Estimates use the service tier recorded for each request, then the session setting for the same model, then Standard. Hover over a cost in **Requests** to inspect the source and cache counts.

Ordinary input excludes cache reads and writes. [Prompt cache](https://developers.openai.com/api/docs/guides/prompt-caching) writes are priced separately for 30-minute and 12-hour lifetimes. When the log provides only a write total, estimates assume 30 minutes. Under **Settings → Usage & cost → Cache write lifetime**, choose 12 hours or skip those requests.

Custom rate drafts stay in the current window when you switch service tiers. Estimates use saved rates until you save the draft.

<details>
<summary>View rates by service tier, context length, and cache lifetime</summary>

![Pricing controls and rates for input, output, cache reads, and 30-minute and 12-hour writes](desktop/price-preview-en.png)

</details>

## Dubias model fingerprinting

Open **Settings → Model test → Dubias**. If you enabled the Dubias shortcut, you can also open it from the context popover. Check the last applied model, reasoning effort, and service tier. The test requires a local session with a recorded OpenAI provider and an active ChatGPT sign-in in Codex.

Selecting **Run test** submits three independent numerical prompts in sequence through the bundled Codex CLI. **These requests consume account quota**. You can stop the test at any time. Requests already sent may still incur charges. Opening the dashboard or switching languages does not start a test.

![Dubias settings and candidate ranking](desktop/detection-en.png)

*Figure 5. Simulated candidate ranking. Reference A–C are illustrative labels.*

[lmfpd-sdk](https://www.npmjs.com/package/lmfpd-sdk) scores new responses locally against a reference set. The panel reports usable samples, reference date, scores, and relative weights. The rankings depend on the models represented in the reference set, generation settings, and sampling variability. Relative weights apply only to the candidate set. They cannot establish which model produced a previous reply.

## Settings and startup

Press **Ctrl+F** in Settings to search labels, descriptions and menu choices. **Modified** lists preferences that differ from their defaults and lets you reset them individually.

![Six settings groups with search and a status bar preview](desktop/settings-preview-en.png)

**Settings → Appearance → Language** defaults to **Match Codex**. Chinese locales use Simplified Chinese. Other locales use English. A manual selection applies to the dashboard, composer indicators, detail panels, and tray.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="desktop/tray-en-dark.png">
  <img src="desktop/tray-en-light.png" width="288" alt="PowerTools tray menu when connected">
</picture>

On first install, select **Open Codex with PowerTools at Windows sign-in** to start Codex once per sign-in. The helper reuses a compatible client and leaves ordinary windows open by default. Upgrades preserve existing sign-in preferences.

If closing a window leaves Codex in the background, use its original taskbar icon to return. After **Ctrl+Q**, the original icon starts an ordinary window. With **Auto-connect** on, double-click the helper’s tray icon while Codex is stopped to start it with PowerTools. If Codex is running, double-clicking only restores its window.

> **Reopen and connect** can briefly interrupt a newly opened idle window. Choose **Keep ordinary windows open** and leave both advanced force-quit options off to avoid automatic restarts.

## Data and network access

With **Reopen and connect** enabled and forced exit off, the helper checks the new process’s local startup log for a ready main window before checking focus and session activity. If readiness cannot be confirmed within 45 seconds, the window stays open. Choose **Reopen once after quitting** in the tray and press **Ctrl+Q** to reconnect manually.

- Analytics index plain and Zstandard-compressed logs under `CODEX_HOME/sessions` in the background. Subsequent scans process changed files only. The index under `%LOCALAPPDATA%\CodexPowerTools\cache` excludes message bodies, raw errors and credentials.
- A read-only query of event metadata in `CODEX_HOME/logs_2.sqlite` supplements retry and connection counts while those records are retained.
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

Run `npm run test:desktop` to test analytics, locale switching, and responsive layouts. Browser tests require Chrome. The model tests use a real challenge generator and simulated CLI responses and scores. They issue no model requests. Run `.\scripts\package.ps1` to generate the Windows installer, update ZIP, both SHA-256 digests, and release notes in `dist`.

Run `npm run docs:desktop` to regenerate the overview, integrity, event, pricing, settings, and popover screenshots with synthetic data in an offline Chrome session.

### Publishing a Windows release

Create and push a new tag on a published commit, for example `git tag v0.10.12` followed by `git push origin v0.10.12`. The tag sets the version in the installer, tray, and dashboard. Add a matching section to `CHANGELOG.md` for custom notes. Otherwise GitHub generates them.

The [workflow](https://github.com/NiceAsiv/codex-powertools/actions/workflows/release.yml) runs tests, verifies the downloaded artifacts, then publishes the release. Tags with a suffix such as `-rc.1` create prereleases. Use `vX.Y.Z-dry-run.N` to exercise packaging and verification without publishing. Manual runs and pushes to `main` only build and test. Enable workflows on the Actions tab when using a new fork.

## Attribution

This fork builds on [citizenll/codex-powertools](https://github.com/citizenll/codex-powertools) v0.6.1, including its context classification and Dubias implementation. [Agy Powertools](https://github.com/WhiteBr1ck/agy-powertools) informed the interface and [Codex++](https://github.com/BigPizzaV3/CodexPlusPlus) informed the Windows startup logic. The interface uses Phosphor Icons, Inter, and Noto Sans SC. See [third-party licenses](desktop/licenses) and the `licenses` directory in the Windows package.
