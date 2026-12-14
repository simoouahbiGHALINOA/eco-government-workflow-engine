<!-- ECO-SYS LICENSE BRANDING START -->
<p align="center">
  <a href="https://docs.github.com/en/site-policy"><img src="./public/assets/GIT.png"
         alt="Git"
         width="116"
         height="61"
         style="object-fit:contain; vertical-align:middle; margin:12px 30px;"></a>
  &nbsp;&nbsp;&nbsp;&nbsp;
  <a href="https://www.0661619230.com"><img src="./public/assets/LOGOO.png"
         alt="ECO-SYS"
         width="116"
         height="116"
         style="object-fit:scale-down; vertical-align:middle; margin:0px 0px;"></a>
  &nbsp;&nbsp;&nbsp;&nbsp;
  <a href="https://opensource.org/licenses/MIT"><img src="./public/assets/MIT.png"
         alt="MIT License"
         width="116"
         height="61"
         style="object-fit:contain; vertical-align:middle; margin:12px 30px;"></a>
</p>
<!-- ECO-SYS LICENSE BRANDING END -->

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

## Source language metrics

<!-- language-metrics:start -->
| Language | Equal starter share | Measured source share | Files | File types | Starter |
|----------|---------------------|-----------------------|-------|------------|---------|
| 🦀 Rust | 12.5% | 0.8% | 1 | `.rs` | [Open](./starters/rust/README.md) |
| 🐹 Go | 12.5% | 0.7% | 2 | `.go` | [Open](./starters/go/README.md) |
| 🐍 Python | 12.5% | 1.6% | 4 | `.py` | [Open](./starters/python/README.md) |
| 🔷 TypeScript | 12.5% | 53.2% | 28 | `.ts, .tsx` | [Open](./starters/typescript/README.md) |
| ⚡ JavaScript | 12.5% | 18.1% | 8 | `.js, .mjs, .cjs` | [Open](./starters/javascript/README.md) |
| 🗃️ SQL | 12.5% | 0.5% | 5 | `.sql` | [Open](./starters/sql/README.md) |
| 🎨 CSS | 12.5% | 24.6% | 7 | `.css` | [Open](./starters/css/README.md) |
| 🌐 HTML | 12.5% | 0.5% | 2 | `.html, .htm` | [Open](./starters/html/README.md) |
<!-- language-metrics:end -->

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

<!-- ECO-SYS PROFILE START -->
## 🌿 Government Workflow Engine

**About 🧭:** Government permit and service-request approval workflows with dependencies, 🔁 exception resolution, and audit history. | ECO-SYS

⚙️ **Website:** [https://simoouahbighalinoa.github.io/eco-government-workflow-engine/](https://simoouahbighalinoa.github.io/eco-government-workflow-engine/)

**Contribute 🧰:** Developers, researchers, educators, and community members are invited to explore, share feedback, improve documentation, and propose practical changes through issues and pull requests. 🥨

🐢 **Guiding values:** Open collaboration | clear documentation | reliable, useful software.
<!-- ECO-SYS PROFILE END -->
