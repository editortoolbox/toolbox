// Firebase login + Firestore sync for tools the user added
(()=>{
if(!window.firebase||!location.protocol.startsWith('http'))return;
firebase.initializeApp({apiKey:"AIzaSyCherU3Z9tDh4BMXGRBpUk0yz2dwt_0x8M",authDomain:"editor-toolbox-app.firebaseapp.com",projectId:"editor-toolbox-app",storageBucket:"editor-toolbox-app.firebasestorage.app",messagingSenderId:"552604269908",appId:"1:552604269908:web:e6fd61c0590bae55acdcc1"});
const auth=firebase.auth(),fs=firebase.firestore(),Bytes=firebase.firestore.Blob,SIZE=900000;
const bar=$('bar'),btn=document.createElement('button'),msg=document.createElement('span');bar.append(btn,msg);
let busy=false,again=false;
const col=()=>fs.collection('users').doc(auth.currentUser.uid).collection('tools');
const server={source:'server'};

async function upload(u){
  const ref=col().doc(u.id),bytes=new TextEncoder().encode(u.html),n=Math.ceil(bytes.length/SIZE);
  for(let i=0;i<n;i++)await ref.collection('parts').doc(String(i)).set({data:Bytes.fromUint8Array(bytes.slice(i*SIZE,(i+1)*SIZE))});
  await ref.set({name:u.name,cat:u.cat,icon:u.icon,n,ver:u.ver||0,deleted:false});
}
async function download(id,m){
  const parts=[];
  for(let i=0;i<m.n;i++){const d=await col().doc(id).collection('parts').doc(String(i)).get(server);parts.push(d.data().data.toUint8Array())}
  return{id,ver:m.ver||0,name:m.name,cat:m.cat,icon:m.icon,html:await new Blob(parts).text()};
}
async function run(){
  const uid=auth.currentUser.uid;
  for(const d of load('del',[]).filter(d=>d.owner==uid)){
    const ref=col().doc(d.id),p=await ref.collection('parts').get(server);
    await ref.set({deleted:true});
    for(const x of p.docs)await x.ref.delete();
    save('del',load('del',[]).filter(x=>x.id!=d.id));
  }
  const cloud=new Map((await col().get(server)).docs.map(d=>[d.id,d.data()]));
  const local=await db('readonly',s=>s.getAll());
  for(const u of local){
    if(u.owner&&u.owner!=uid)continue; // belongs to another account
    const m=cloud.get(u.id);
    if(m&&m.deleted&&!u.restored){await db('readwrite',s=>s.delete(u.id));continue}
    if(!m||m.deleted||(u.ver||0)>(m.ver||0))await upload(u);
    else if((m.ver||0)>(u.ver||0)){Object.assign(u,await download(u.id,m));frames[u.id]?.remove();delete frames[u.id]}
    delete u.restored;u.owner=uid;await db('readwrite',s=>s.put(u));
  }
  const have=new Set(local.map(u=>u.id)),gone=new Set(load('del',[]).map(d=>d.id));
  for(const[id,m]of cloud)if(!m.deleted&&!have.has(id)&&!gone.has(id)){
    const u=await download(id,m);u.owner=uid;await db('readwrite',s=>s.put(u));
  }
}
window.sync=async()=>{
  if(!auth.currentUser)return;
  if(busy){again=true;return}
  busy=true;msg.textContent='Syncing…';
  try{do{again=false;await run()}while(again);await refresh();msg.textContent='Synced'}
  catch(e){console.error(e);msg.textContent='Sync failed: '+(e.code||e.message)}
  busy=false;
};
btn.onclick=()=>auth.currentUser?auth.signOut():auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()).catch(e=>alert('Sign in failed: '+e.code));
auth.onAuthStateChanged(u=>{btn.textContent=u?'Sign out':'Sign in with Google';msg.textContent='';if(u)sync()});
addEventListener('online',()=>sync());
document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});
})();
