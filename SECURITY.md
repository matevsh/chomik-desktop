# Security Policy

## Supported versions

Chomik Desktop is currently alpha software.

| Version | Supported |
| --- | --- |
| `0.1.x` | Yes |
| Older versions | No |

Security fixes may require upgrading to the newest release.

## Reporting a vulnerability

Do not open a public issue, pull request, or discussion for a suspected vulnerability.

Use GitHub's **Privately report a vulnerability** option in the repository Security tab. Include:

- affected version or commit;
- reproduction steps or a proof of concept;
- expected impact;
- affected files, permissions, or data;
- any suggested mitigation.

If private vulnerability reporting is temporarily unavailable, contact [@matevsh](https://github.com/matevsh) through a private contact method listed on the profile.

You should receive an initial acknowledgement within 7 days. Please allow time for investigation and coordinated remediation before public disclosure.

## Security boundaries

Reports are especially useful when they involve:

- unintended file moves, deletion, or path handling;
- abuse of Tauri IPC commands or capabilities;
- webview content injection or CSP bypass;
- exposure of typed content rather than activity-only detection;
- unexpected network communication or data collection;
- installer or release artifact integrity.

General hardening ideas without a concrete security impact can be submitted as regular issues.
