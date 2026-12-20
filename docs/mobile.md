# Android volunteer access over Wi-Fi

These instructions cover the volunteer website. No app installation is required.

The laptop dashboard stays on [Operations](http://127.0.0.1:4173/#Operations). The optional HTTPS listener serves a separate volunteer page. Use it only on trusted Wi-Fi. No cloud service, tunnel, mobile debugging or public DNS is required.

## Laptop

1. Follow [local setup](zero-cost-setup.md) to run the API and preview. The development requirements include the local certificate dependency. Keep the latest production build in dist.
2. From a separate PowerShell terminal in the project run `./tools/start-mobile.ps1`. For another adapter pass `-InterfaceAlias 'Wi-Fi 2'`. The script selects that adapter's IPv4 address, checks the local API and prints the HTTPS URL and public certificate path. The default listener uses TCP 8443. The direct equivalent is `python -m tools.mobile 192.168.1.6/24` with the current laptop IP and prefix.
3. If Windows blocks inbound access, use a trusted network and a temporary inbound firewall rule limited to the phone IP, the laptop Wi-Fi address and TCP 8443. Remove the rule after the session. The launcher changes no firewall or network profile settings. Guest network client isolation can block device-to-device traffic.
4. Sign in as dispatcher. Select the GPS badge next to Asha or Dev below the Operations map to follow updates. The details show the latest rounded coordinates, timestamp and device-reported accuracy. Simulation previews cannot replace a shared location. A stale roster may require admin reconfirmation before assignments.

## Android

The browser [location API](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation/watchPosition) requires a trusted secure context. Transfer only **KiteRelay-Android.crt** directly from the laptop. Never transfer server.key or the credential handoff. Install the public certificate as a temporary user CA in Android security settings. [Google's certificate instructions](https://support.google.com/pixelphone/answer/2844832?hl=en) explain installation and removal. The CA signing key is discarded during generation. The server certificate covers one IP for 30 days. An IP change or expiry requires the new certificate. Do not bypass browser warnings.

Open the printed URL in Chrome, sign in with the individual asha or dev account and opt in to sharing. Allow precise location while using the site. The page requests a [screen wake lock](https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API) while sharing. Look for **Screen kept awake**. You can turn it off or retry if the browser releases it. This can use more battery. Keep the tab visible. A wake lock cannot override a manual screen lock or prevent app switching.

If the page is hidden, the GPS signal fails or connectivity drops, check the in-app warning and last successful update. Returning to the visible page with connectivity requests a new reading under the same consent for up to one hour. The website does not upload a backlog. **Stop sharing** cancels further retries for location updates and requires a new opt-in to restart. See [consent and expiry](privacy.md).

The app accepts worldwide readings with accuracy within 250 m. Outside Ahmedabad only tracking is available. See [mobile data](remote.md) for separate networks. It sends coordinates rounded to three decimal places, so movements under roughly 100 metres may leave the marker unchanged. A stationary phone requests fresh readings. The server expires old readings even if the device disappears.

Stop sharing, sign out, close the listener with Ctrl+C and remove the temporary Android CA after testing. The gateway accepts volunteer logins, own assignment actions and location controls. It blocks access to the operational board and replay. See [retention and access](privacy.md).

## Automated checks

Run `python -m pytest` and `npm test` with the virtual environment active, a current build and DynamoDB Local running. The mobile browser test normally binds loopback. To test the Wi-Fi interface, set KR_MOBILE_CIDR to the laptop address and prefix in the test process. It temporarily listens on port 8444 against the isolated browser-test database and generated test credentials. Node validates the certificate chain and IP. Chromium pins the test certificate public key and uses a Pixel 7 browser profile with simulated coordinates. This does not exercise Android certificate installation, a physical GPS radio or a second device crossing the firewall.
