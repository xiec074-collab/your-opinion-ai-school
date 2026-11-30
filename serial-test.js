// Temporary, browser-side Web Serial test. No receipt scoring is changed here.
const arduinoSerial = { port: null, reader: null, pending: null, busy: false, lineBuffer: '' };
const serialEncoder = new TextEncoder();
const serialDecoder = new TextDecoder();

function serialLog(message) {
  const log = document.getElementById('serial-log');
  if (!log) return;
  if (log.textContent === 'Waiting to connect…') log.textContent = '';
  log.textContent += `${message}\n`;
  log.scrollTop = log.scrollHeight;
}
function serialButtons() {
  const connected = Boolean(arduinoSerial.port?.readable && arduinoSerial.port?.writable);
  const connect = document.getElementById('serial-connect');
  const test = document.getElementById('serial-test');
  const receipt = document.getElementById('serial-receipt');
  if (connect) { connect.disabled = connected || arduinoSerial.busy; connect.textContent = connected ? 'Arduino connected' : 'Connect Arduino'; }
  if (test) test.disabled = !connected || arduinoSerial.busy;
  if (receipt) receipt.disabled = !connected || arduinoSerial.busy;
}
function serialLine(line) {
  const value = line.trim();
  if (!value) return;
  serialLog(`← ${value}`);
  if (value === 'OK' && arduinoSerial.pending) {
    const pending = arduinoSerial.pending;
    arduinoSerial.pending = null;
    clearTimeout(pending.timer);
    pending.resolve();
  }
}
async function serialReadLoop() {
  try {
    while (arduinoSerial.port?.readable) {
      const reader = arduinoSerial.port.readable.getReader();
      arduinoSerial.reader = reader;
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          arduinoSerial.lineBuffer += serialDecoder.decode(value, { stream: true });
          let index;
          while ((index = arduinoSerial.lineBuffer.indexOf('\n')) !== -1) {
            serialLine(arduinoSerial.lineBuffer.slice(0, index));
            arduinoSerial.lineBuffer = arduinoSerial.lineBuffer.slice(index + 1);
          }
        }
      } finally { reader.releaseLock(); arduinoSerial.reader = null; }
      break;
    }
  } catch (error) { serialLog(`ERROR: Serial read failed: ${error.message}`); }
  if (arduinoSerial.pending) {
    clearTimeout(arduinoSerial.pending.timer);
    arduinoSerial.pending.reject(new Error('Serial connection closed before OK'));
    arduinoSerial.pending = null;
  }
  arduinoSerial.port = null;
  serialButtons();
}
async function connectArduino() {
  if (!('serial' in navigator)) { serialLog('ERROR: Use desktop Google Chrome on http://localhost:3000. Web Serial is unavailable here.'); return; }
  arduinoSerial.busy = true;
  serialButtons();
  try {
    const port = await navigator.serial.requestPort();
    await port.open({ baudRate: 9600 });
    arduinoSerial.port = port;
    serialReadLoop();
    serialLog('Port opened at 9600 baud. Waiting for Arduino UNO reset…');
    await new Promise(resolve => setTimeout(resolve, 2500));
    serialLog('Ready. Close Arduino IDE Serial Monitor if it still owns the port.');
  } catch (error) {
    serialLog(`ERROR: ${error.message}. If the port is busy, close Arduino IDE Serial Monitor and try again.`);
  } finally { arduinoSerial.busy = false; serialButtons(); }
}
function sendOneLine(message) {
  if (!arduinoSerial.port?.writable || arduinoSerial.pending) return Promise.reject(new Error('Arduino not ready'));
  if (!/^[A-Z0-9_=]+$/.test(message) || serialEncoder.encode(`${message}\n`).length > 40) return Promise.reject(new Error('Message must be a short ASCII line'));
  return new Promise(async (resolve, reject) => {
    const timer = setTimeout(() => {
      if (arduinoSerial.pending?.timer === timer) arduinoSerial.pending = null;
      reject(new Error(`No OK for ${message} within 5 seconds. Transfer stopped.`));
    }, 5000);
    arduinoSerial.pending = { resolve, reject, timer };
    let writer;
    try {
      writer = arduinoSerial.port.writable.getWriter();
      serialLog(`→ ${message}`);
      await writer.write(serialEncoder.encode(`${message}\n`));
    } catch (error) {
      clearTimeout(timer);
      arduinoSerial.pending = null;
      reject(error);
    } finally { writer?.releaseLock(); }
  });
}
function receiptSerialLines() {
  const data=receiptData();
  return [
    `SESSION=${data.sessionId}`,
    `BROWSE_S=${state.activeSeconds}`,
    `CHANGES=${data.opinionChanges}`,
    `FASTEST_S=${data.fastestChange===null?'NA':Math.max(0,Math.round(data.fastestChange))}`,
    `FINAL=${{S:'SUPPORT',N:'NEUTRAL',O:'OPPOSE'}[data.finalDecision]}`,
    ...data.timeline.map((position,i)=>`P${String(i+1).padStart(2,'0')}=${position}`)
  ];
}
async function serialBatch(messages) {
  if (arduinoSerial.busy) return;
  arduinoSerial.busy = true;
  serialButtons();
  try {
    for (const message of messages) await sendOneLine(message);
    serialLog(`Done: ${messages.length} line${messages.length === 1 ? '' : 's'} acknowledged.`);
  } catch (error) { serialLog(`ERROR: ${error.message}`); }
  finally { arduinoSerial.busy = false; serialButtons(); }
}
function initSerialTestPanel() {
  document.getElementById('serial-connect')?.addEventListener('click', connectArduino);
  document.getElementById('serial-test')?.addEventListener('click', () => serialBatch(['HELLO_ARDUINO']));
  document.getElementById('serial-receipt')?.addEventListener('click', () => serialBatch(receiptSerialLines()));
  serialButtons();
}
