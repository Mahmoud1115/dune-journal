const backupRepo = 'Mahmoud1115/dune-journal-backups';
const backupApi = 'https://api.github.com/repos/' + backupRepo;
const gitKey = 'dune.journal.git.';
const gitStatus = document.getElementById('gitStatus');
let backupTimer, syncing = false, queued = false;
function queueGitBackup() {
  if (!localStorage.getItem(gitKey+'token')) return;
  queued = true;
  clearTimeout(backupTimer);
  gitStatus.textContent = 'GitHub backup pending';
  backupTimer = setTimeout(syncBackup, 900);
}
async function github(path, token, update) {
  return fetch(backupApi + path, {
    method: update ? 'PUT' : 'GET', cache: 'no-store',
    headers: {Authorization:'Bearer '+token, Accept:'application/vnd.github+json', ...(update && {'Content-Type':'application/json'})},
    ...(update && {body:JSON.stringify(update)})
  });
}
async function backupError(response) {
  const code=response.status;
  if(code===401)return Error('GitHub rejected the saved token (401). Paste the full, unexpired token value and tap Connect.');
  if(code===404)return Error('GitHub cannot find this repository with your token (404). Select Mahmoud1115 as resource owner and grant access to dune-journal-backups.');
  if(code===429 || response.headers.get('x-ratelimit-remaining')==='0')return Error('GitHub rate limit reached. Retry the backup later.');
  const detail=await response.json().catch(()=>({}));
  if(code===403)return Error('GitHub denied access (403). '+(detail.message||'')+' Check Contents read and write for dune-journal-backups.');
  return Error('GitHub returned '+code+'. '+(detail.message||'Retry the backup.'));
}
async function syncBackup() {
  if (syncing) return;
  const token = localStorage.getItem(gitKey+'token');
  if (!token) return;
  syncing = true;
  queued = false;
  try {
    const info = await github('',token);
    if (!info.ok) throw await backupError(info);
    if (!(await info.json()).private) throw Error('Backup paused because the repository is public.');
    let device=localStorage.getItem(gitKey+'device');
    if (!device) {device=crypto.randomUUID();localStorage.setItem(gitKey+'device',device)}
    const path='/contents/devices/'+device+'.json';
    const current=await github(path,token);
    if (!current.ok && current.status!==404) throw await backupError(current);
    const remote=current.ok?await current.json():null;
    const payload=JSON.stringify({app:backupType,version:1,records});
    const bytes=new TextEncoder().encode(payload);
    const content=btoa(Array.from(bytes,b=>String.fromCharCode(b)).join(''));
    if (remote?.content.replace(/\s/g,'')!==content) {
      const result=await github(path,token,{message:'Save Dune journal',content,...(remote && {sha:remote.sha})});
      if (!result.ok) throw await backupError(result);
    }
    gitStatus.textContent='Private GitHub backup saved';
  } catch(error) {
    gitStatus.textContent=navigator.onLine?error.message:'Offline · backup pending';
  } finally {syncing=false;if(queued)queueGitBackup()}
}
byId('connectGit').onclick=()=>{
  const token=byId('gitToken').value.trim();if(!token)return;
  localStorage.setItem(gitKey+'token',token);byId('gitToken').value='';
  byId('retryGit').hidden=false;byId('disconnectGit').hidden=false;queueGitBackup();
};
byId('disconnectGit').onclick=()=>{
  localStorage.removeItem(gitKey+'token');clearTimeout(backupTimer);queued=false;
  byId('retryGit').hidden=true;byId('disconnectGit').hidden=true;gitStatus.textContent='GitHub disconnected';
};
byId('disconnectGit').hidden=!localStorage.getItem(gitKey+'token');
byId('retryGit').hidden=byId('disconnectGit').hidden;
byId('retryGit').onclick=queueGitBackup;
gitStatus.textContent=byId('disconnectGit').hidden?'GitHub backup is not connected.':'Checking GitHub backup…';
window.addEventListener('online',queueGitBackup);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)queueGitBackup()});
queueGitBackup();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');
