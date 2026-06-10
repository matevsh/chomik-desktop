# Contributing

Thanks for contributing to Chomik Desktop. Bug reports, focused feature proposals, documentation fixes, and code changes are welcome.

## Before you start

- Search existing issues and pull requests before opening a duplicate.
- Use a GitHub issue to discuss substantial features or architecture changes.
- Never report a security vulnerability in a public issue. Follow [SECURITY.md](SECURITY.md).
- Follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Development setup

Use Node.js 24, pnpm 11, Rust stable, Microsoft C++ Build Tools, and WebView2.

```powershell
corepack enable
pnpm install --frozen-lockfile
pnpm tauri:dev
```

Run the complete verification suite before submitting a pull request:

```powershell
pnpm check
```

For native behavior, also run `pnpm tauri:dev` and manually verify the affected flow on Windows.

## Pull requests

- Keep the change focused and avoid unrelated refactors.
- Add or update tests for behavior changes.
- Update README, security notes, or changelog entries when relevant.
- Explain user-visible behavior, risks, and manual verification in the PR description.
- Keep generated lockfiles in sync with their manifests.
- Do not commit `node_modules`, `dist`, `src-tauri/target`, or `workbench`.

Maintainers may ask for changes before merging. Approval does not guarantee immediate release.

## Assets

Only submit graphics, audio, animation sources, or other media that can legally be redistributed under the MIT License. State the author, source, and rights in the pull request. Do not submit extracted third-party assets without explicit redistribution and sublicensing rights.

Generated runtime spritesheets belong under `public/assets/hamster`. Intermediate extraction output belongs under the ignored `workbench/` directory.

## Reporting bugs

Use the bug report form and include:

- Windows version and CPU architecture;
- Chomik Desktop version or commit;
- exact reproduction steps;
- expected and actual behavior;
- relevant logs or screenshots with private data removed.

## Feature proposals

Describe the user problem first, then the proposed behavior. Public API proposals should also cover input shape, failure behavior, security implications, and backward compatibility.
