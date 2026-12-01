import { SerialPort, ReadlineParser } from 'serialport';
import { createClient } from '@supabase/supabase-js';
import os from 'node:os';
import crypto from 'node:crypto';
import { stat } from 'node:fs/promises';

const args = process.argv.slice(2);
const mode = args[0];
const session = args[1];
const log = (...parts) => console.log(new Date().toISOString(), ...parts);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const uuid = value => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value || '');
const usage = () => { console.log('Usage: node --env-file=.env bridge.js ports | dry-run <SESSION_UUID> | once <SESSION_UUID> | continuous'); process.exit(1); };
if (mode === 'ports') { console.table(await SerialPort.list()); process.exit(0); }
if (!['dry-run','once','continuous'].includes(mode) || (mode !== 'continuous' && !uuid(session)) || (mode === 'continuous' && session)) usage();
const { SUPABASE_URL, SUPABASE_SECRET_KEY, SERIAL_PORT } = process.env;
if (!SUPABASE_URL || !SUPABASE_SECRET_KEY || ((mode === 'once' || mode === 'continuous') && !SERIAL_PORT)) throw Error('Complete .env before running this mode');
const db = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession:false, autoRefreshToken:false } });
const worker = `${os.hostname()}-${crypto.randomUUID()}`;
const fields = 'session_id,display_session_id,browse_seconds,timeline,opinion_changes,fastest_change,final_decision,status,created_at';

function messages(job) {
  if (!/^\d{4}$/.test(job.display_session_id) || !Array.isArray(job.timeline) || job.timeline.length !== 9 || !job.timeline.every(x => ['S','N','O'].includes(x))) throw Error('Invalid receipt job');
  return [`SESSION=${job.display_session_id}`,`BROWSE_S=${job.browse_seconds}`,`CHANGES=${job.opinion_changes}`,`FASTEST_S=${job.fastest_change ?? 'NA'}`,`FINAL=${{S:'SUPPORT',N:'NEUTRAL',O:'OPPOSE'}[job.final_decision]}`,...job.timeline.map((v,i)=>`P${String(i+1).padStart(2,'0')}=${v}`)];
}
async function update(job, status, errorMessage=null) {
  const {data,error}=await db.from('print_jobs').update({status,printed_at:status==='printed'?new Date().toISOString():null,error_message:errorMessage,lease_expires_at:null}).eq('session_id',job.session_id).eq('status','printing').eq('claimed_by',worker).select('session_id');
  if(error || data?.length!==1) throw Error(`Cannot set ${status}: ${error?.message||'claim lost'}`);
  log(job.session_id,status,errorMessage||'');
}
async function claim(id=null,after=null) {
  const {data,error}=await db.rpc('claim_print_job',{p_worker:worker,p_session:id,p_after:after});
  if(error) throw Error(`Claim failed: ${error.message}`);
  return data?.[0]||null;
}
async function print(job) {
  const lines=messages(job);
  const port=new SerialPort({path:SERIAL_PORT,baudRate:9600,autoOpen:false});
  port.on('error',error=>log('SERIAL ERROR',error.message));
  const parser=port.pipe(new ReadlineParser({delimiter:'\n'}));
  let awaiting=null, echo=null, gotPrinted=false, printedWaiters=[];
  parser.on('data', raw=>{
    const line=raw.trim();log('←',line);
    if(line==='PRINTED'){gotPrinted=true;printedWaiters.splice(0).forEach(x=>x());return}
    if(line.startsWith('ERROR:') && awaiting){awaiting.reject(Error(line));awaiting=null;return}
    if(line.startsWith('RECEIVED: ')){echo=line.slice(10);return}
    if(line==='OK' && awaiting){const current=awaiting;awaiting=null;echo===current.line?current.resolve():current.reject(Error(`Echo mismatch for ${current.line}: ${echo}`));echo=null}
  });
  const waitPrinted=()=>gotPrinted?Promise.resolve():new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('No PRINTED within 120 seconds')),120000);printedWaiters.push(()=>{clearTimeout(timer);resolve()})});
  let finalSent=false;
  try {
    await new Promise((resolve,reject)=>port.open(err=>err?reject(err):resolve()));
    log('Serial opened; waiting 2.5 seconds for UNO reset');await sleep(2500);
    for(let i=0;i<lines.length;i++){
      const line=lines[i];if(!/^[A-Z0-9_=]+$/.test(line)||line.length>39)throw Error('Serial line invalid');
      log('→',line);
      const ack=new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>{awaiting=null;reject(Error(`No OK for ${line}`))},5000);
        awaiting={line,resolve:()=>{clearTimeout(timer);resolve()},reject:e=>{clearTimeout(timer);reject(e)}};
      });
      if(i===lines.length-1) finalSent=true;
      port.write(`${line}\n`,err=>{if(err&&awaiting){awaiting.reject(err);awaiting=null}});
      await ack;
    }
    await waitPrinted();return 'printed';
  }catch(error){log('ERROR',error.message);return finalSent?'uncertain':'failed'}
  finally{if(port.isOpen)await new Promise(resolve=>port.close(()=>resolve()))}
}

if(mode==='dry-run'){
  const {data,error}=await db.from('print_jobs').select(fields).eq('session_id',session).single();
  if(error)throw Error(error.message);
  log('DRY RUN: database unchanged; serial not opened',JSON.stringify(data));
  log('Would send:',...messages(data));
}else{
  if(mode==='continuous'){
    const {error}=await db.from('print_jobs').select('session_id',{head:true,count:'exact'}).limit(1);
    if(error)throw Error(`Supabase connection failed: ${error.message}`);
    let device;
    try { device=await stat(SERIAL_PORT); } catch { throw Error(`Arduino port ${SERIAL_PORT} is not available. Run: node bridge.js ports`); }
    if(!device.isCharacterDevice())throw Error(`Serial path is not a device: ${SERIAL_PORT}`);
    log(`Supabase connected; Arduino port found: ${SERIAL_PORT}. Serial opens when a new job arrives.`);
    log('Only jobs created after this startup will be claimed. Existing queued jobs remain untouched. Press Ctrl+C to stop.');
  }
  const after=mode==='continuous'?new Date().toISOString():null;
  let running=true;process.on('SIGINT',()=>{running=false;log('Stopping after current job…')});
  let lastIdleLog=0;
  while(running){
    try{
      const job=await claim(mode==='once'?session:null,after);
      if(!job){if(mode==='once'){log('No queued job with that UUID');break}if(Date.now()-lastIdleLog>30000){log('Waiting for new print jobs…');lastIdleLog=Date.now()}await sleep(Math.max(2,Number(process.env.POLL_SECONDS)||3)*1000);continue}
      log('Claimed',job.session_id,job.display_session_id);
      const status=await print(job);
      await update(job,status,status==='uncertain'?'Last serial line may have triggered printing; inspect paper before retrying':status==='failed'?'Failed before last serial line; inspect connection':null);
    }catch(error){log('ERROR',error.message);if(mode==='once')process.exitCode=1;else await sleep(5000)}
    if(mode==='once')break;
  }
}
