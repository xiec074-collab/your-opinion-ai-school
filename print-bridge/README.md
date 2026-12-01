# Your Opinion — Mac print bridge

This folder is separate from the public GitHub Pages website. The existing ArduinoReceiptLive sketch already accepts the real 14-line protocol and prints only after all fields arrive. Its rectangle layout is unchanged.

## Setup (once)

1. In Terminal: `cd "/Users/zoey/Documents/ChatGPT/studio final/opnion-ai-school/print-bridge"`.
2. Check `node --version` (Node 22 is installed on this Mac). Install dependencies with `npm ci --cache /tmp/your-opinion-npm-cache`.
3. Copy `.env.example` to `.env`. In the Supabase dashboard, open **Your Opinion → Project Settings → API Keys**. Copy the server-only **secret key** into `SUPABASE_SECRET_KEY` in `.env` on this Mac. Do not send this value in chat, put it in the browser, or commit `.env`. A legacy service_role key can also work if your project does not offer the newer secret key.
4. Connect the UNO by USB, close Arduino IDE Serial Monitor/Plotter and close any Chrome Web Serial test connection. Run `node bridge.js ports` and copy the `/dev/cu.usbmodem...` path into `SERIAL_PORT` in `.env`. Keep the printer's separate power supply connected.

## First run: one chosen job

Open **Your Opinion → Table Editor → print_jobs**, choose one row with `status = queued`, and copy its **session_id UUID** (not the four-digit display_session_id). Commands below never print historical jobs unless you explicitly choose one.

1. Read-only: `node --env-file=.env bridge.js dry-run YOUR_SESSION_UUID`. This prints the exact 14 messages; it does not claim the job or open USB.
2. Compare `P01`–`P09`, `CHANGES`, `FASTEST_S`, and `FINAL` with that session's website Results. The website's short session number is sent as `SESSION`.
3. With the UNO connected: `node --env-file=.env bridge.js once YOUR_SESSION_UUID`. It claims **only that queued row**, waits 2.5 seconds after opening the UNO, sends one line at a time at 9600 baud, verifies `RECEIVED: <line>` and `OK`, then waits up to 120 seconds for `PRINTED` before marking the row `printed`.
4. Inspect the physical receipt and check `status` in Supabase Table Editor. `uncertain` means the final line may have triggered printing without a confirmed `PRINTED`; inspect paper **before** any manual requeue. `failed` means transmission stopped before the final line. Neither status is retried automatically.

Stop a running bridge with **Ctrl+C**. All progress and errors appear in that Terminal window. If Node reports a busy serial port, close Arduino IDE Serial Monitor and the website's Arduino test panel, then retry explicitly.

## Continuous mode (only after the single-job test)

`node --env-file=.env bridge.js continuous`

This polls every `POLL_SECONDS` (default three seconds), one job at a time, and only claims rows created **after continuous mode starts**. Existing queued jobs stay queued for explicit review. One bridge should run on this Mac. If the program crashes while printing, its row stays `printing`; do not blindly requeue it because the receipt may already be on paper. Check the receipt and mark it for review before retrying. The five-minute lease is recorded for later recovery logic; this bridge deliberately does not automatically reclaim expired `printing` rows.

The Mac needs internet to reach Supabase. The phone can close after the submission confirmation. The database secret remains only in `.env`; `.gitignore` excludes it.
