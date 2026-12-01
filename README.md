# opnion — AI at school

Public mobile site: https://xiec074-collab.github.io/your-opinion-print-zoey/

GitHub Pages deploys the root of the `main` branch automatically. To publish future edits from this folder, commit and push them to `main` (`git add .`, `git commit -m "Describe change"`, `git push`). This static version keeps browsing, likes, and comments on each visitor's own device; it cannot share comments or send receipt data to the Arduino. The Mac's local `server.js` and the future Supabase integration are separate from GitHub Pages. The Arduino test panel is available in desktop Chrome by adding `?arduino-test` to the public URL or localhost URL.

Run `node server.js` in this folder, then open `http://localhost:3000`.

Visitor comments are saved in `visitor-comments.json` in this folder and appear to the next visitor using the same server. To share the site across devices, host this Node server on a reachable computer or hosting provider with persistent storage. Opening `index.html` directly remains a local preview; comments in that mode stay on that browser only.

Each visitor's browsing position stays on their device. The receipt divides each visitor’s active feed-viewing time into nine equal segments and shows exactly nine numbered position bars. A post like or comment like adds five points, a new comment adds eight, and each second on the most visible post adds one. A tie or empty segment becomes neutral. The decision prompts appear after posts 8, 16, and 24. Support or Oppose opens the receipt immediately; Undecided continues the feed. The final choice remains at the bottom for those who continue.

Post text includes transcriptions supplied for this classroom project and fictional additions. Usernames and many preset comments are fictional.

## Arduino UNO USB test (temporary)

1. Keep the Arduino connected over USB, with the 9600 baud sketch already uploaded. Close Arduino IDE's Serial Monitor and Serial Plotter so Chrome can open the port.
2. In Terminal, `cd` into this folder and run `node server.js`. Open `http://localhost:3000` in desktop Google Chrome. Do not open `index.html` as a file for the Web Serial test.
3. Browse the feed and choose Support or Oppose at a checkpoint, or choose at the bottom, to reach the receipt.
4. In the Arduino USB test panel, click **Connect Arduino**, select the UNO's USB port, and wait for the reset delay and “Ready” log entry.
5. Click **Send Test**. The log should show `→ HELLO_ARDUINO`, `← RECEIVED: HELLO_ARDUINO`, and `← OK`.
6. Click **Send Receipt Data**. It sends 14 short newline-terminated lines, each waiting for `OK`: session ID, active browsing seconds, changes in cumulative observed stance, fastest measured stance change (or `NA`), final opinion, and `P01` through `P09` (`S` support, `N` neutral, `O` oppose). The debug log shows every outbound line and reply.

The UNO commonly resets when Chrome opens its serial port, so the panel waits 2.5 seconds before enabling sending. A missing `OK` stops the batch after five seconds. The browser owns the port during this test; Arduino IDE Serial Monitor cannot use it at the same time. No printer is involved.
