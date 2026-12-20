# Research and acknowledgements

The [Winter brief](https://www.wemakedevs.org/aws/winter) and [tour rules](https://www.wemakedevs.org/aws/rules) informed the build. [Jivdaya Charitable Trust](https://www.jivdayatrust.org/contact/) describes existing helpline, hospital and volunteer support during Uttarayan. The project explores what could happen after an intake call. Duplicate rates, specialist scarcity and dispatch improvements are hypothetical. No organization provided data, endorsed this work or participated in the simulation.

[Repository metadata](repositories.txt) records GitHub project name, last push date, detected SPDX license, archive flag and description at evaluation. None was archived. Recent activity alone cannot guarantee compatibility. Direct web dependencies are locked in package-lock.json, Python packages in requirements-dev.txt and runtime constraints in requirements.txt. Installed versions passed the local build and integration checks. The following decisions apply to this project.

| Area | Selection and alternatives |
|---|---|
| Frontend | React MIT with TypeScript Apache-2.0 and Vite MIT. Lucide React ISC with bundled Feather notices for controls. Native forms and short typed dictionaries fit the small interface. shadcn/ui, Radix, TanStack Query, React Hook Form and react-i18next (MIT) would duplicate limited controls, polling or localization. |
| Maps | Original SVG schematic avoids tile connections. MapLibre GL JS (BSD terms), Leaflet (BSD-2-Clause) and D3 (ISC) would add machinery for nine fixed positions. |
| Server | FastAPI, Pydantic and Mangum (MIT), Uvicorn (BSD), Boto3 and Botocore (Apache-2.0). NetworkX (BSD-3-Clause) and OR-Tools (Apache-2.0) are unnecessary in the runtime because the factorized solver fits the bounded problem. NetworkX is a transitive development dependency of infrastructure tooling. |
| Infrastructure | AWS SAM template, cfn-lint and official DynamoDB Local Docker image. SAM CLI (Apache-2.0) is an optional packaging tool. Powertools (MIT-0) would add dependencies for a single handler with an existing atomic receipt design. DynamoDB Local is AWS-distributed software and is pulled separately subject to its terms. |
| Quality | Playwright (Apache-2.0) with axe-core (MPL-2.0), Ruff and pytest (MIT). Vitest (MIT) omitted since UI behavior is exercised directly in Chromium. |
| Offline | Dexie (Apache-2.0) wraps IndexedDB. A small same-origin service worker caches only built assets. |
| Typography | Fraunces, Inter, Noto Sans Gujarati and Noto Sans Devanagari via Fontsource (SIL OFL). |

See [bundled frontend notices](../public/notices.txt) for license texts. The homepage linocut-style illustration was generated for KiteRelay with OpenAI ImageGen. The folded kite, bird glyphs, routing diagram and workflow were designed for this simulation. OpenAI Codex assisted throughout, including code generation and debugging, with Impeccable for interface review. No online AI service is used in the application.
