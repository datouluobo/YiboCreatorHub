# YiboCreatorHub

[Project website](https://datouluobo.github.io/YiboCreatorHub/) · [中文使用指南](README.zh-CN.md) · [API and privacy](docs/API.md)

YiboCreatorHub is a Windows dashboard for an author who maintains World of Warcraft addons across several platforms. It brings download counts, rewards, feedback and daily reports together on one PC. The desktop interface is in Simplified Chinese.

![Desktop dashboard with four platform summaries, a download ranking and source status](docs/dashboard.png)

*Version 0.1.1 with fictional projects and sample data.*

## Reports

| Source | What the app reads |
| --- | --- |
| CurseForge | Projects on the current page, download statistics, estimated revenue and reward balance |
| Wago Addons | Daily, weekly, cumulative and per-addon downloads |
| NewBeeBox | Seven-day downloads, favorites and earnings, plus the current content comment list |
| Microsoft Store | Installs, views and conversion for YiboClock in the Chinese Partner Center's one-month view |

Compare rankings by platform, group matching titles and correct aliases manually. Daily reports use the last successful snapshot per source and local date. The dashboard keeps download counts and Store installs separate.

## CurseForge API proposal

The current collector reads signed-in Chrome pages. Direct API access is **planned** for the author's own addon metadata and download counts. The proposed integration would batch requests where supported and run approximately hourly. It would never download, install or redistribute addon files. See [API scope and retention](docs/API.md).

## Build and run

Use Windows x64, .NET 10 SDK, Microsoft Edge WebView2 Runtime and Chrome. From the repository root in PowerShell, run

```powershell
dotnet publish -c Release -r win-x64 --self-contained false -o publish
.\publish\YiboCreatorHub.exe
```

1. Review the [configured reports](extension/sites.json). The Store adapter targets a specific product.
2. In **同步设置** (Sync settings), copy the generated extension directory, normally `%LOCALAPPDATA%\YiboCreatorHub\Chrome`. It contains the local pairing file.
3. In the Chrome profile used for the reports, open `chrome://extensions`, enable developer mode and choose **Load unpacked**. Select the generated directory.
4. Keep Chrome and the app running. The extension checks for work once a minute and collects reports hourly by default. Click its icon to request a run. Check each source's timestamp in **同步设置**.
5. Close the window to minimize to the system tray. Choose **退出** to quit. Reload the extension in Chrome after upgrading.

## Local checks

Use Node.js 18+ and the published Windows build.

```powershell
node test.cjs
node worker-test.cjs
Start-Process .\publish\YiboCreatorHub.exe -ArgumentList '--self-test' -Wait
Get-Content .\publish\test-state\result.txt
```

The desktop test uses an isolated database and port 57329. It writes screenshots and a result file under `test-state`. Tests cover parsing, a simulated Chrome workflow, the local listener and desktop rendering. Live sync still requires a configured browser profile.
