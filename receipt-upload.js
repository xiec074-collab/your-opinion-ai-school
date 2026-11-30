const RECEIPT_ENDPOINT='https://oidtqdacjzupqtxxzhwm.supabase.co/functions/v1/submit-receipt';
const RECEIPT_PUBLIC_KEY='sb_publishable_2YUOq_-7EXPlnJeXeDyroA_dIhqik2I';
function completedReceiptSnapshot(){
  if(!state.choice)return null;
  if(!state.receiptSessionId){state.receiptSessionId=crypto.randomUUID();persist()}
  if(!state.receiptSnapshot){
    const data=receiptData();
    state.receiptSnapshot={sessionId:state.receiptSessionId,displaySessionId:String(data.sessionId).padStart(4,'0'),browseSeconds:state.activeSeconds,timeline:data.timeline,opinionChanges:data.opinionChanges,fastestChange:data.fastestChange===null?null:Math.max(0,Math.round(data.fastestChange)),finalDecision:data.finalDecision};
    persist();
  }
  return state.receiptSnapshot;
}
async function submitCompletedReceipt(){
  const snapshot=completedReceiptSnapshot(),status=document.getElementById('upload-status');
  if(!snapshot||state.receiptUploaded||!status)return;
  status.textContent='Submitting your receipt…';
  try{
    const response=await fetch(RECEIPT_ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json',apikey:RECEIPT_PUBLIC_KEY},body:JSON.stringify(snapshot)});
    const result=await response.json();
    if(!response.ok||!result.accepted)throw Error(result.error||`HTTP ${response.status}`);
    state.receiptUploaded=true;persist();status.textContent='Receipt submitted. You can close this page.';
    document.getElementById('upload-retry')?.remove();
  }catch(error){status.textContent='Could not submit your receipt. Check your connection and retry.';document.getElementById('upload-retry')?.removeAttribute('hidden');console.error('Receipt submission failed:',error)}
}
function initReceiptUpload(){
  if(state.view!=='result')return;
  const stage=document.querySelector('.receipt-stage');
  if(!stage)return;
  stage.insertAdjacentHTML('beforeend',`<div class="upload-feedback" role="status" aria-live="polite"><span id="upload-status">${state.receiptUploaded?'Receipt submitted. You can close this page.':'Preparing receipt…'}</span><button id="upload-retry" hidden>Retry submission</button></div>`);
  document.getElementById('upload-retry').onclick=submitCompletedReceipt;
  submitCompletedReceipt();
}
