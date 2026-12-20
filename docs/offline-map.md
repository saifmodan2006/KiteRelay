# What works offline

1. Run the [production preview](zero-cost-setup.md) and visit it once. Let the service worker install. Keep one origin throughout. The manifest, icons, fonts, hashed application chunks, MapLibre worker, GeoJSON and solver-generated presets are locally available. The smaller hero image substitutes for the desktop image if necessary.
2. Disconnect external internet access while keeping the local servers running. The API, optimizer, storage, replay and local vector maps continue to work. No public tile service is contacted by default.
3. For a full browser outage use Chromium DevTools Offline after installation. Open the geographic lab, replay the demo, reload and submit a fictional report. IndexedDB retains the same request key across retries. Reconnect and wait for a receipt. A lost response can be retried manually.
4. While fully disconnected, edited scenarios require the solver. Unmodified presets and demo replay are bundled. A mounted board can remain visible as stale. Private state and codes are deliberately excluded from service-worker caching. Reloading an operator page requires reconnection. Updates are applied after old controlled tabs close.

Optional XYZ tiles require both VITE_TILE_URL with {z}/{x}/{y} placeholders and VITE_TILE_CREDIT at build time. Only enable the layer through Map tools with permission from the provider. Viewport requests reveal the approximate area to that provider. No tile bulk download or external tile cache is included. Failure returns to local assets. Use the list or manual coordinates when both renderers fail.
