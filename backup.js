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
async function syncBackup() {
  if (syncing) return;
  const token = localStorage.getItem(gitKey+'token');
  if (!token) return;
  syncing = true;
  queued = false;
  try {
    const info = await github('',token);
    if (!info.ok) throw Error('Reconnect GitHub and check the token permissions.');
    if (!(await info.json()).private) throw Error('Backup paused because the repository is public.');
    let device=localStorage.getItem(gitKey+'device');
    if (!device) {device=crypto.randomUUID();localStorage.setItem(gitKey+'device',device)}
    const path='/contents/devices/'+device+'.json';
    const current=await github(path,token);
    if (!current.ok && current.status!==404) throw Error('Could not read the backup repository.');
    const remote=current.ok?await current.json():null;
    const payload=JSON.stringify({app:backupType,version:1,records});
    const bytes=new TextEncoder().encode(payload);
    const content=btoa(Array.from(bytes,b=>String.fromCharCode(b)).join(''));
    if (remote?.content.replace(/\s/g,'')!==content) {
      const result=await github(path,token,{message:'Save Dune journal',content,...(remote && {sha:remote.sha})});
      if (!result.ok) throw Error('GitHub backup pending. Check connection and Contents write permission.');
    }
    gitStatus.textContent='Private GitHub backup saved';
  } catch(error) {
    gitStatus.textContent=navigator.onLine?error.message:'Offline · backup pending';
  } finally {syncing=false;if(queued)queueGitBackup()}
}
byId('connectGit').onclick=()=>{
  const token=byId('gitToken').value.trim();if(!token)return;
  localStorage.setItem(gitKey+'token',token);byId('gitToken').value='';
  byId('disconnectGit').hidden=false;queueGitBackup();
};
byId('disconnectGit').onclick=()=>{
  localStorage.removeItem(gitKey+'token');clearTimeout(backupTimer);queued=false;
  byId('disconnectGit').hidden=true;gitStatus.textContent='GitHub disconnected';
};
byId('disconnectGit').hidden=!localStorage.getItem(gitKey+'token');
gitStatus.textContent=byId('disconnectGit').hidden?'GitHub backup is not connected.':'Checking GitHub backup…';
window.addEventListener('online',queueGitBackup);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)queueGitBackup()});
queueGitBackup();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');
