// Where the large model files live. The engine folder (programs, Python environments, caches) always stays on the
// internal disk; the folders below hold only downloaded weights and may live on another drive, e.g. an external SSD.
// Each becomes a link in the engine folder, so every reader keeps using <engine folder>/gguf and so on, and the
// links themselves are the setting. (adapters stays inside: instrumental-lora.mjs refuses links, and it is 140 MB.)
import {mkdir,readdir,readlink,lstat,stat,statfs,symlink,rename,rm,cp} from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';

export const MODEL_FOLDERS=Object.freeze(['gguf','models','stems','downloads','huggingface']);
/** Folder made inside the one the user picks, so models never mix with other files there. */
export const STORAGE_NAME='Boks Music Models';
const info=file=>lstat(file).catch(error=>{if(['ENOENT','ENOTDIR'].includes(error.code))return null;throw error;});
const isFolder=file=>stat(file).then(row=>row.isDirectory(),()=>false);
const within=(root,file)=>{const relative=path.relative(root,file);return relative===''||!relative.startsWith('..'+path.sep)&&relative!=='..'&&!path.isAbsolute(relative);};
const filled=async folder=>(await readdir(folder).catch(()=>[])).some(name=>name!=='.DS_Store');

/** {external, path, connected, freeGB}: path is the folder that holds the models. */
export async function inspectModelStorage(engineRoot){
  let base='';
  for(const name of MODEL_FOLDERS){const link=path.join(engineRoot,name);if((await info(link))?.isSymbolicLink()){base=path.dirname(path.resolve(engineRoot,await readlink(link)));break;}}
  const location=base||engineRoot;
  // Every folder must answer: a drive that is unplugged leaves the links pointing at nothing.
  const connected=!base||(await Promise.all(MODEL_FOLDERS.map(name=>isFolder(path.join(engineRoot,name))))).every(Boolean);
  let freeGB=null;if(connected)try{const disk=await statfs(location);freeGB=Math.floor(disk.bavail*disk.bsize/2**30);}catch{}
  return {external:!!base,path:location,connected,freeGB};
}
export function storageProblem(state){
  return state?.external&&!state.connected?`모델이 저장된 드라이브를 찾을 수 없습니다: ${state.path}. 외장 SSD를 연결한 뒤 다시 시도하세요.`:'';
}

/** Total size and every file's size, by path relative to the folder. Links count as entries, not contents. */
async function listing(folder){
  const files=new Map();let bytes=0;
  const walk=async(current,prefix)=>{for(const entry of await readdir(current,{withFileTypes:true})){
    const file=path.join(current,entry.name),key=path.join(prefix,entry.name);
    if(entry.isDirectory())await walk(file,key);
    else if(entry.isSymbolicLink())files.set(key,'link');
    else if(entry.name!=='.DS_Store'){const {size}=await stat(file);files.set(key,size);bytes+=size;}
  }};
  await walk(folder,'');return {files,bytes};
}

/**
 * Moves the model folders to <target>/Boks Music Models, or back into the engine folder (target null). Everything is
 * copied and checked before anything is switched, and the originals go last, so a failure leaves the old place working.
 * A target that already holds models is used as it is when there are none here (a drive used before).
 */
export async function moveModelStorage(engineRoot,target,{onProgress=()=>{}}={}){
  const before=await inspectModelStorage(engineRoot);
  if(target!==null&&(typeof target!=='string'||!path.isAbsolute(target)))throw new Error('모델을 저장할 폴더를 선택하세요.');
  if(target!==null&&!await isFolder(target))throw new Error('선택한 폴더를 찾을 수 없습니다.');
  const base=target===null?engineRoot:path.basename(target)===STORAGE_NAME?path.resolve(target):path.join(path.resolve(target),STORAGE_NAME);
  if(target!==null&&within(engineRoot,base))throw new Error('앱의 엔진 폴더 안은 선택할 수 없습니다. 다른 폴더를 선택하세요.');
  if(before.external===(target!==null)&&path.resolve(before.path)===base&&before.connected)return before;
  if(target===null&&!before.connected)throw new Error(storageProblem(before));
  await mkdir(engineRoot,{recursive:true});

  const plan=[];let needed=0;
  for(const name of MODEL_FOLDERS){
    const link=path.join(engineRoot,name),source=path.join(before.path,name),destination=target===null?path.join(engineRoot,`.${name}.${randomUUID()}.incoming`):path.join(base,name);
    const content=await isFolder(source)?await listing(source):{files:new Map(),bytes:0};
    if(content.files.size&&target!==null&&await filled(destination))throw new Error(`선택한 위치에 이미 다른 모델 파일이 있습니다: ${destination}. 다른 폴더를 선택하세요.`);
    plan.push({name,link,source,destination,content});needed+=content.bytes;
  }
  if(target!==null)await mkdir(base,{recursive:true});
  const disk=await statfs(base);
  if(disk.bavail*disk.bsize<needed+2**30)throw new Error(`저장 공간이 부족합니다. 모델을 옮기려면 약 ${Math.ceil(needed/2**30)+1} GB가 필요합니다.`);

  const copied=[];
  try{
    for(const row of plan){
      if(!row.content.files.size){if(!await isFolder(row.destination)){await mkdir(row.destination,{recursive:true});copied.push(row.destination);}continue;}
      onProgress({stage:`모델 옮기는 중 · ${row.name}`});
      copied.push(row.destination);
      await cp(row.source,row.destination,{recursive:true,preserveTimestamps:true,verbatimSymlinks:true,errorOnExist:true,force:false});
      const {files}=await listing(row.destination);
      for(const [file,size] of row.content.files)if(files.get(file)!==size)throw new Error(`복사한 모델 파일이 원본과 다릅니다: ${path.join(row.name,file)}`);
    }
  }catch(error){for(const folder of copied)await rm(folder,{recursive:true,force:true}).catch(()=>{});throw error;}

  // The switch: the old entry steps aside, the new one takes its name; a failure puts every old entry back.
  const switched=[];
  try{
    for(const row of plan){
      const old=await info(row.link),aside=old?path.join(engineRoot,`.${row.name}.${randomUUID()}.old`):'';
      if(old)await rename(row.link,aside);
      switched.push({...row,aside});
      if(target===null)await rename(row.destination,row.link);else await symlink(row.destination,row.link,process.platform==='win32'?'junction':'dir');
    }
  }catch(error){
    for(const row of switched.reverse()){
      if(target===null){if(await info(row.link))await rename(row.link,row.destination).catch(()=>{});}else await rm(row.link,{force:true}).catch(()=>{});
      if(row.aside)await rename(row.aside,row.link).catch(()=>{});
    }
    for(const folder of copied)await rm(folder,{recursive:true,force:true}).catch(()=>{});
    throw error;
  }
  // Originals: the folder set aside (it was inside), or the copied folders on the drive the links pointed at.
  for(const row of switched){
    if(row.aside)await rm(row.aside,{recursive:true,force:true}).catch(()=>{});
    if(before.external&&row.content.files.size)await rm(row.source,{recursive:true,force:true}).catch(()=>{});
  }
  return inspectModelStorage(engineRoot);
}
