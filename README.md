<div align="center">

# eco-government-workflow-engine

**ECO-SYS | Government Workflow Engine**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://github.com/simoouahbiGHALINOA/eco-government-workflow-engine/blob/main/LICENSE.md)
[![Technology: React and TypeScript](https://img.shields.io/badge/Technology-React%20and%20TypeScript-informational.svg)](https://github.com/simoouahbiGHALINOA/eco-government-workflow-engine)

</div>

---

## Overview

**eco-government-workflow-engine** is the ECO-SYS project for workflow orchestration. It is maintained as
an independent repository, with its own source, project identity, and release
history. This README describes this repository specifically; it does not
replace its project or claim features that are not implemented here.

## Project layout

- src/ - application or library source.
- public/ - static assets, when used by this project.
- .github/workflows/ - repository automation and CI.
- LICENSE.md - the license terms applying to this repository.

## Development

The primary implementation technology is **React and TypeScript**.

```powershell
npm ci
npm run dev
npm run build
```

Run the project-specific CI workflow before publishing changes. Add required
credentials only through the host's secret manager; do not commit secrets.

## ECO-SYS integration

This repository includes an ecosystem config and an AES-256-GCM sealed config. The
GitHub Actions workflow uses the repository secret `ECO_ENCRYPTION_KEY` to create
and verify the encrypted artifact. Keep that key in repository Actions secrets;
never commit the key itself.

## License

This repository's license is documented in [MIT](https://github.com/simoouahbiGHALINOA/eco-government-workflow-engine/blob/main/LICENSE.md).
See the [ECO-SYS ecosystem](https://github.com/simoouahbiGHALINOA/HYPERSCALE-ecosystem)
for related projects and shared tooling.

---

<div align="center">

[Repository](https://github.com/simoouahbiGHALINOA/eco-government-workflow-engine) | [README](https://github.com/simoouahbiGHALINOA/eco-government-workflow-engine#readme) | [License](https://github.com/simoouahbiGHALINOA/eco-government-workflow-engine/blob/main/LICENSE.md)

</div>
