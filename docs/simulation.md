# Demonstrating the dispatch decision

Open [Geographical Dispatch Lab](http://127.0.0.1:4173/#Geographical%20lab). Pan, zoom and select B2 on either map. Nearest first considers B1 first. Garden is closer than River and has the only specialist space. The optimizer sends B1 to River, leaving Garden and V2 for B2. On the installed road graph the plans cover 5.57 km and 20.36 km respectively. Select Distance to reproduce the recorded straight-line comparison of 4.01 km and 16.27 km. Sign in as admin before demonstrating Operations. This is not evidence that every workload improves.

Edit the scenario. Increase Garden to two slots or close River. Vary availability, categories, priorities, positions and speed. Compare the updated totals. Reset restores the default. Connection loss and routing unavailable presets illustrate estimate use, without disrupting the real network. Repeat reports deliberately remain separate in this stress case. Use the operational Review workflow to merge actual demonstration duplicates.

Run Rescue Simulation plays 11 scenes in 77 seconds at normal speed. The local pack comes from python -m tools.scenes using the same planner and domain transitions. Replay offers a demonstration or retained board events. Each event receives equal playback time. Movement is interpolated, never recorded GPS. Replaying or editing cannot change operational reservations.

## 90-second presentation script

| Time | Action and narration |
|---|---|
| 0–5 | Open Home. During Uttarayan two injured birds need help in Ahmedabad. |
| 5–12 | Show both maps. Two volunteers and two centres are available. Only Garden accepts the raptor. |
| 12–17 | Select B2. Nearest first gives Garden to the small bird and leaves the raptor waiting. |
| 17–26 | Follow both routes. KiteRelay plans across the queue. The extra distance makes the second assignment possible. |
| 26–35 | Select the raptor in Operations. Blue is pickup and green is the transfer. Dashes mean estimates. |
| 35–44 | Toggle density and coverage. Moving a volunteer changes which areas are within reach. |
| 44–56 | Play movement and confirm an assignment. One slot is held until verified handover. |
| 56–66 | Pin a fictional report in the citizen map. Disconnect and submit. The device saves it and retries on reconnect. |
| 66–74 | Open Replay. The history plays without changing reservations. |
| 74–90 | Run the accelerated simulation. The solver protects the specialist slot and both handovers finish. All services run locally. |

The captioned recording is KiteRelay-Command.mp4 in the working tree. Its caption timings are in [geo-demo.srt](../geo-demo.srt). Use npx playwright test -c command.config.ts and python tools/render_demo.py to reproduce with FFmpeg and ffprobe installed. The encoder refuses to replace an existing MP4.
