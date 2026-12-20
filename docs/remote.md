# Volunteer GPS over mobile data

The remote listener is off by default. [Local Wi-Fi mode](mobile.md) remains available separately. The optional [Cloudflare Quick Tunnel](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) is for temporary testing. It needs no domain or Cloudflare account. Cloudflare handles HTTPS and can process sign-in traffic, volunteer assignments and location updates. Only use the service with informed volunteers. Carrier data charges may apply.

## Running a future test

Start the [local API and preview](zero-cost-setup.md). Leave the laptop online and awake. Open [Operations](http://127.0.0.1:4173/#Operations) locally and sign in as dispatcher. From the repository in a new PowerShell session, verify the installation without creating a link.

~~~powershell
.venv/Scripts/python.exe -m tools.remote --check
~~~

Only when ready to make the volunteer sign-in page publicly reachable, run the following.

~~~powershell
.venv/Scripts/python.exe -m tools.remote --publish
~~~

The launcher binds a separate loopback socket and prints a temporary HTTPS address. Give each volunteer the link and their own credentials separately. Never share first-login.txt. Only asha and dev can sign in through this listener. The dashboard, database, Vite and OSRM remain on the laptop. The gateway checks the assigned hostname, HTTPS forwarding and browser origin. It permits only the volunteer actions documented in [privacy](privacy.md). Anyone who knows the link can load the sign-in page. This is a development setup with limited login throttling.

For screen-off updates, open the [Android companion](android.md) and enter the temporary HTTPS URL. The phone can use cellular data and ordinary Chrome without installing a test certificate. Keep the tab open and grant precise location after opting in. The dashboard GPS badge opens a local map for Ahmedabad or a world overview with rounded coordinates elsewhere. Only Ahmedabad supports dispatch and road routing. GPS updates never move citizen report pins. Positions are approximate and expire after 60 seconds by default. Network changes or loss of consent can stop sharing. A suspended browser cannot guarantee background updates.

Use Stop sharing and sign out. Press Ctrl+C in the launcher to close the link. A restart creates a different address. Closing the link does not itself log out every account. If a device disconnects, existing fixes still expire. Restarting the local API clears all sessions.

## Installed connector

Windows x64 uses [cloudflared 2026.12.2](https://github.com/cloudflare/cloudflared/releases/tag/2026.12.2). For another installation, save cloudflared-windows-amd64.exe as `%LOCALAPPDATA%/KiteRelay/cloudflared-2026.12.2.exe`. The launcher verifies the digest against the pinned release before starting. No connector binary or credentials are stored in Git.

## Later AWS deployment

No AWS resources are created here. The current SAM template handles signed requests and does not provide distributed volunteer sessions. A later deployment needs a stable HTTPS origin, identity and role enforcement, shared session and consent records, expiration checks on reads, deletion on withdrawal and sanitized logs. Replace the single-process notification mechanism or use authenticated polling. Keep OSRM private. Review retention, regional access and costs before enabling real users. Deploying the existing Lambda template alone will not activate mobile tracking.
