# Security boundaries

## Local rescue desk

Accounts are provisioned from the workstation and salted password hashes are stored outside the project. The application validates origin and local access on account endpoints. Cookie-backed sessions, explicit role checks, volunteer assignment checks and consent-scoped GPS protect the local workflow. GPS fixes expire and are available only to authorized roles. The HTTPS volunteer portal has separate opt-in configuration. See [privacy](privacy.md), [mobile](mobile.md) and [remote](remote.md).

The local access, throttling and GPS lifecycle assume a single process. A public operational deployment requires durable session revocation and throttle state, safe cross-instance consent and position ordering, opaque tracking authorization for any real cases, retention policies and hosted concurrency tests. These remain open.

## Public simulation candidate

The build copies a small allowlist of Python modules and the simulated frontend bundle. It serves no account, command, operational board or GPS endpoint. It limits scenario input size and entity counts, protects MIME handling, sets a same-origin content security policy and disables browser geolocation, camera and microphone privileges. The service worker lists its static assets explicitly and excludes API responses. Serve only synthetic data. No keys or real records are needed in deployment or CI.
