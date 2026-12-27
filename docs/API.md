# Data access and privacy

[Project overview](../README.md) · [Website](https://datouluobo.github.io/YiboCreatorHub/)

## Proposed CurseForge API integration

I maintain World of Warcraft addons on [CurseForge](https://www.curseforge.com/members/datouluobo/projects). My goal is to check how my own projects are doing without opening every report individually. This is a personal, non-commercial tool.

| Question | Proposed behavior |
| --- | --- |
| Which projects? | An explicit list of my own World of Warcraft project IDs. |
| Which fields? | Project ID, name, canonical project link and download count. |
| How often? | About once per hour while the app runs. Batch IDs where supported and back off on rate limits. |
| What about addon files? | No file downloads, installation, mirroring or redistribution. |
| Who sees the results? | The local user. The public website displays fictional data. |
| What gets saved? | The default proposal is display only. Any retention of API-derived data, including daily totals, requires prior written authorization. |

Direct access is pending approval and implementation. The proposed reader must remain separate from the existing snapshot writer unless retention is authorized. No API key is included in the repository.

[CurseForge REST API](https://docs.curseforge.com/rest-api/) · [Third-party API terms](https://support.curseforge.com/support/solutions/articles/9000207405-curseforge-3rd-party-api-terms-and-conditions)

## Current desktop implementation

The Chrome extension opens the configured dashboard pages in background tabs. It reads visible fields and sends selected results to the local desktop app. The code does not export login cookies or passwords. Dashboard access depends on the user's existing browser session. Use only accounts and reports you are authorized to access and check the applicable platform rules.

- **Permissions.** Alarms schedule checks. Scripting reads the configured reports and operates the report menu and pagination. Host permissions cover the four dashboard domains and loopback. See the [manifest](../extension/manifest.json) and [collector](../extension/worker.js).
- **Connection.** The desktop app listens on `127.0.0.1:57328` and checks a locally generated pairing value. Treat the generated extension directory as private.
- **Storage.** SQLite keeps report snapshots by local date, including financial fields and any collected comment text. The WebView profile stores aliases, imported feedback and read status. These records stay in `%LOCALAPPDATA%\YiboCreatorHub` until removed by the user. Protect the Windows account and backups.
- **Controls.** Select manual sync in settings to stop scheduled collection. Disable the extension and exit the tray app to stop both components. Share only sanitized screenshots when reporting issues.

The public project site serves static files. It has no dashboard connection, login form or analytics script.
