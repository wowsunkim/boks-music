// ACE Music V1 Flash installation (Windows, NVIDIA): the pinned acemusic.exe, its uv-managed Python environment
// (vLLM + PyTorch) and the model folders, all under the engine folder, plus the shared Stem and lyric runtimes.
// The weights are downloaded from the official repository on this PC; the app ships none of them.
import {spawn,execFile} from 'node:child_process';import {promisify} from 'node:util';import {createInterface} from 'node:readline';import {mkdir,writeFile,rm,access,readdir,copyFile,chmod,symlink,stat} from 'node:fs/promises';import path from 'node:path';
import {aceCatalog,aceCatalogFor,aceRoots,aceEnvironment,acePathProblem} from './ace-catalog.mjs';
import {readAceReceipt,releaseAce,sweepAceSongs,acePythonPath,endTree} from './ace-engine.mjs';
import {downloadVerified} from './download.mjs';
import {ensureSpace} from './store.mjs';
import {installStemRuntime,installCoverParts} from './installer.mjs';
import {lyricItems,macSpaceProblem} from './compatibility.mjs';
import {inspectModelStorage,storageProblem} from './model-storage.mjs';
import {validateArchiveEntries} from './macos-installer.mjs';
import {aceSpace} from './install-space.mjs';

const GB=2**30;
// Hardware-based plan shown before the install button (no guessing: the reasons name the measured values).
export function aceInstallOption(system={},{installed=false,parts=null,platform=process.platform,modelPath='',storage}={}){
  if(platform==='darwin')return macInstallOption(system,{installed,parts,storage});
  const vramGB=Number(system.vramMB||0)/1024,free=parseFloat(String(system.freeSpace||''));
  const disk=aceSpace(parts,platform),requiredDiskGB=disk.requiredGB;
  const base={id:'ace-music',name:`ACE Music V1 Flash ${aceCatalog.version}`,requiredDiskGB,disk,installed,link:aceCatalog.link,
    description:'48 kHz 스테레오로 최대 10분 길이의 곡을 만드는 음악 엔진입니다. 한국어를 포함한 여러 언어의 가사를 부르고, 선택한 곡 길이를 상한으로 만듭니다.',
    hardware:[system.gpu||'GPU 확인 불가',system.vram||'VRAM 확인 불가'].join(' / ')+' 감지',
    items:[
      {label:'Music',value:`ACE Music V1 Flash ${aceCatalog.version}`},
      {label:'Audio Decoder',value:'ACE Music 전용 디코더'},
      {label:'Cover',value:'SheetSage2 Q8_0'},
      {label:'Backend',value:'Windows CUDA / vLLM + PyTorch'},
      {label:'Stem',value:'BS-RoFormer CUDA'},...lyricItems]};
  const refuse=reason=>({...base,supported:false,reason});
  if(platform!=='win32')return refuse('현재 버전은 Windows NVIDIA GPU와 Apple Silicon Mac에서 설치할 수 있습니다.');
  if(system.gpuVendor!=='NVIDIA')return refuse(`NVIDIA GPU가 필요합니다. (감지된 GPU: ${system.gpu||'없음'})`);
  if(vramGB<aceCatalog.minimumVramGB-0.3)return refuse(`NVIDIA VRAM이 ${aceCatalog.minimumVramGB} GB 이상 필요합니다. (현재 ${vramGB.toFixed(1)} GB)`);
  const capability=parseFloat(system.computeCapability||'');
  if(Number.isFinite(capability)&&capability<7.5)return refuse(`GPU 연산 능력(Compute Capability) 7.5 이상이 필요합니다. (현재 ${capability})`);
  const tooLong=modelPath&&acePathProblem(modelPath);if(tooLong)return refuse(tooLong);
  if(!installed&&Number.isFinite(free)&&free<requiredDiskGB)return refuse(`저장 공간이 약 ${requiredDiskGB} GB 필요합니다. (남은 공간 ${free} GB)`);
  // ACE Music itself picks the language-model precision and memory use for the GPU it finds (acemusic hardware).
  const plan={label:vramGB<aceCatalog.stagedBelowGB?'vLLM + PyTorch CUDA · 모델을 하나씩 불러오는 저메모리 실행':'vLLM + PyTorch CUDA · GPU에 맞춘 정밀도 자동 선택'};
  const explanation=vramGB<aceCatalog.lowVramBelowGB-0.3?`VRAM이 ${aceCatalog.lowVramBelowGB} GB보다 작아 메모리를 아끼는 방식으로 실행합니다. 생성이 더 느릴 수 있습니다.`:'VRAM에 맞는 정밀도를 ACE Music이 자동으로 고릅니다. 생성 품질은 설치 후 직접 들어 확인하세요.';
  return {...base,supported:true,plan,explanation,reason:`${system.gpu} · VRAM ${vramGB.toFixed(1)} GB → ${plan.label}`};
}
function macInstallOption(system,{installed,parts,storage}){
  const catalog=aceCatalogFor('darwin'),disk=aceSpace(parts,'darwin'),requiredDiskGB=disk.requiredGB;
  const memory=Number(system.unifiedMemoryGB)||0,version=Number.parseInt(system.macOSVersion,10),free=Number.parseFloat(system.freeSpace);
  const base={id:'ace-music',name:`ACE Music V1 Flash ${catalog.version}`,requiredDiskGB,disk,installed,link:catalog.link,
    description:'48 kHz 스테레오로 최대 10분 길이의 곡을 만드는 음악 엔진입니다. 한국어를 포함한 여러 언어의 가사를 부르고, 선택한 곡 길이를 상한으로 만듭니다.',
    hardware:[system.gpu||'GPU 확인 불가',memory?`통합 메모리 ${memory.toFixed(0)} GB`:'메모리 확인 불가'].join(' / ')+' 감지',
    items:[
      {label:'Music',value:`ACE Music V1 Flash ${catalog.version} · 4비트`},
      {label:'Audio Decoder',value:'ACE Music 전용 디코더'},
      {label:'Backend',value:'Apple MLX (공식 엔진)'}]};
  const refuse=reason=>({...base,supported:false,reason});
  if(system.translated||system.arch!=='arm64')return refuse('Apple Silicon Mac에서 arm64 앱으로 실행해야 합니다.');
  if(!Number.isFinite(version)||version<14)return refuse('macOS 14 이상이 필요합니다.');
  if(memory<catalog.minimumMemoryGB-0.5)return refuse(`통합 메모리가 ${catalog.minimumMemoryGB} GB 이상 필요합니다. (현재 ${memory.toFixed(0)} GB)`);
  if(!installed&&requiredDiskGB){const problem=Number.isFinite(free)?macSpaceProblem({requiredDiskGB,disk},free,storage):'저장 공간을 확인하지 못했습니다. 시스템 재검사를 실행하세요.';if(problem)return refuse(problem);}
  const plan={label:'MLX · 4비트 언어 모델'};
  return {...base,supported:true,plan,explanation:'작곡이 끝난 뒤 소리를 만드는 순서로 실행해 메모리를 아낍니다. Cover, Stem, 가사 분석은 이 설치에 들어 있지 않습니다.',reason:`${system.gpu} · 통합 메모리 ${memory.toFixed(0)} GB → ${plan.label}`};
}
// Runs acemusic.exe (setup, download, hardware) with every location redirected into the runtime folder;
// JSON progress is not part of its CLI, so each step reports its own stage and its output goes to the job log.
function runAceCommand(executable,args,{env,cwd,signal,log,timeoutMs=3*60*60*1000}){
  return new Promise((resolve,reject)=>{
    if(signal?.aborted)return reject(new Error('설치가 취소되었습니다.'));
    const child=spawn(executable,args,{cwd,env,windowsHide:true,shell:false,detached:process.platform!=='win32',stdio:['ignore','pipe','pipe']});let tail='';
    const keep=data=>{const text=String(data);tail=(tail+text).slice(-4000);log?.(text.trimEnd());};
    createInterface({input:child.stdout}).on('line',keep);createInterface({input:child.stderr}).on('line',keep);
    const stop=()=>void endTree(child);
    const timer=setTimeout(stop,timeoutMs);signal?.addEventListener('abort',stop,{once:true});
    child.on('error',error=>{clearTimeout(timer);signal?.removeEventListener('abort',stop);reject(error);});
    child.on('close',code=>{clearTimeout(timer);signal?.removeEventListener('abort',stop);if(signal?.aborted)reject(new Error('설치가 취소되었습니다. 받아 둔 파일은 다시 설치할 때 재사용됩니다.'));else if(code!==0)reject(new Error(`${path.basename(executable,'.exe')} ${args[0]} 실패 (${code}): ${tail.trim().split(/\r?\n/).slice(-3).join(' ')}`));else resolve(tail);});
  });
}
const expand=(archive,destination,context)=>runAceCommand('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-Command',`Expand-Archive -LiteralPath $env:ACE_ARCHIVE -DestinationPath $env:ACE_DESTINATION -Force`],{...context,env:{...process.env,ACE_ARCHIVE:archive,ACE_DESTINATION:destination}});
const exists=async file=>{try{await access(file);return true;}catch{return false;}};
// Covers (SheetSage2) and Stem separation are shared by every music engine; the lyric runtime follows in main.
async function installSharedParts({settings,engineDirectory,context}){
  context.onProgress({stage:'Cover 구성 확인 중'});await installCoverParts({modelPath:settings.modelPath,engineDirectory,context});
  context.onProgress({stage:'필수 Stem 구성 확인 중'});return installStemRuntime({settings,engineDirectory,context});
}
// Layout (short names, see aceCatalog.maxEngineRootLength): ace\acemusic.exe, ace\v (the Python environment the
// service runs, ACEMUSIC_PYTHON), ace\r (acemusic setup's runtime: uv and the bundled project), ace\py (Python),
// ace\c (caches). `acemusic setup` brings uv and the project matching the program; its own environment
// (r\<64-character revision>\venv) is too deep for MAX_PATH in most folders, so the same locked packages
// (uv.lock, --frozen) are installed into ace\v and the deep one is removed.
const exec=promisify(execFile);
const folderBytes=async folder=>{let total=0;for(const entry of await readdir(folder,{recursive:true,withFileTypes:true}).catch(()=>[]))if(entry.isFile())total+=await stat(path.join(entry.parentPath,entry.name)).then(info=>info.size,()=>0);return total;};
// Mac: the pinned acemusic program, the MLX environment its own setup makes, and the models it picks. The models go
// where the user keeps them (model-storage.mjs); the rest stays on the internal disk.
async function installMacAce({option,settings,signal,onProgress,log}){
  if(process.arch!=='arm64')throw new Error('ACE Music은 Apple Silicon Mac에서만 설치할 수 있습니다.');
  if(option.ready)return {settings:{}};
  const program=aceCatalog.program,roots=aceRoots(settings.modelPath),downloads=path.join(settings.modelPath,'downloads');
  const storage=await inspectModelStorage(settings.modelPath),problem=storageProblem(storage);if(problem)throw new Error(problem);
  await releaseAce({force:true});
  await Promise.all([roots.root,roots.models,roots.temp,roots.home,downloads].map(folder=>mkdir(folder,{recursive:true})));
  const missing=Math.max(0,aceCatalog.models.bytes-await folderBytes(roots.models)),runtimeBytes=aceCatalog.runtimeGB*GB;
  await ensureSpace(roots.models,missing+(storage.external?0:runtimeBytes));await ensureSpace(roots.root,runtimeBytes);
  const record=data=>writeFile(roots.receipt,JSON.stringify({id:'ace-music',version:aceCatalog.version,platform:'darwin',arch:'arm64',...data},null,2));
  await record({status:'installing',startedAt:new Date().toISOString()});
  const context={env:aceEnvironment(settings.modelPath),cwd:roots.root,signal,log};
  try{
    const archive=path.join(downloads,`acemusic-${aceCatalog.version}-${program.sha256.slice(0,16)}.tar.gz`);
    await downloadVerified({...program,filename:path.basename(archive)},archive,{signal,onProgress:event=>onProgress({...event,stage:'ACE Music 프로그램 다운로드·검증 중'})});
    const {stdout}=await exec('/usr/bin/tar',['-tzf',archive],{signal});
    const entry=validateArchiveEntries(stdout).find(name=>path.posix.basename(name)===program.executable);if(!entry)throw new Error('ACE Music 압축 파일에 실행 파일이 없습니다.');
    const unpacked=path.join(roots.temp,'program');await rm(unpacked,{recursive:true,force:true});await mkdir(unpacked,{recursive:true});
    await exec('/usr/bin/tar',['-xzf',archive,'-C',unpacked,entry],{signal});
    await rm(roots.executable,{force:true});await copyFile(path.join(unpacked,entry),roots.executable);await chmod(roots.executable,0o755);await rm(unpacked,{recursive:true,force:true});
    onProgress({stage:'ACE Music 실행 환경 준비 중 · Python과 MLX를 받습니다'});
    await runAceCommand(roots.executable,['setup'],context);
    let environment='';for(const name of await readdir(roots.runtime))if(/^[a-f\d]{64}$/i.test(name)&&await exists(path.join(roots.runtime,name,'venv','bin','python')))environment=path.join('r',name,'venv');
    if(!environment)throw new Error('ACE Music 실행 환경을 준비하지 못했습니다. 인터넷 연결을 확인하고 다시 설치하세요.');
    await rm(roots.venv,{recursive:true,force:true});await symlink(environment,roots.venv,'dir');
    onProgress({stage:'ACE Music Python 환경 확인 중'});
    const check=await runAceCommand(roots.python,['-I','-c','import acemusic.engine, numpy, scipy, soundfile, transformers, mlx_lm, mlx_dspark\nimport mlx.core as mx\nprint("metal", mx.metal.is_available())'],context);
    if(!/metal True/.test(check))throw new Error('ACE Music 환경에서 Metal GPU를 사용할 수 없습니다.');
    const total=aceCatalog.models.bytes;let measuring=false;
    const measure=async()=>{if(measuring)return;measuring=true;const bytes=await folderBytes(roots.models);measuring=false;if(!signal?.aborted)onProgress({stage:'ACE Music 모델 다운로드·검증 중',progress:Math.min(99,bytes/total*100),downloadedBytes:Math.min(bytes,total),totalBytes:total});};
    await measure();const timer=setInterval(()=>void measure().catch(()=>{measuring=false;}),1500);
    try{await runAceCommand(roots.executable,['download','--models',roots.models,'--source','huggingface','--precision','int4','--quiet'],context);}finally{clearInterval(timer);}
    // The packages are installed; the program archive and the download cache would only take the space again.
    await Promise.all([rm(roots.uvCache,{recursive:true,force:true}),rm(archive,{force:true})]).catch(()=>{});
    if(signal?.aborted)throw new Error('설치가 취소되었습니다.');
    await record({status:'installed',installedAt:new Date().toISOString(),plan:'Apple MLX · 4비트',serviceArgs:aceCatalog.serviceArgs});
    await sweepAceSongs(settings.modelPath);
    return {settings:{}};
  }catch(error){await record({status:signal?.aborted?'cancelled':'failed',error:error.message});throw error;}
}
export async function installAce({option,settings,engineDirectory,signal,onProgress=()=>{},log=()=>{}}){
  if(!option?.supported)throw new Error(option?.reason||'이 PC에는 ACE Music을 설치할 수 없습니다.');
  if(process.platform==='darwin')return installMacAce({option,settings,signal,onProgress,log});
  if(process.platform!=='win32')throw new Error('ACE Music 설치는 Windows와 macOS에서만 지원합니다.');
  const tooLong=acePathProblem(settings.modelPath);if(tooLong)throw new Error(tooLong);
  // ACE Music itself is in place (an install stopped halfway, or one made before covers): only the missing parts are added.
  if(option.ready){await ensureSpace(settings.modelPath,Math.max(1,option.requiredDiskGB)*GB);return {settings:await installSharedParts({settings,engineDirectory,context:{signal,onProgress,log}})};}
  const program=aceCatalog.program,roots=aceRoots(settings.modelPath),downloads=path.join(settings.modelPath,'downloads');
  await releaseAce({force:true});
  await ensureSpace(settings.modelPath,Math.max(1,option.requiredDiskGB)*GB);
  await Promise.all([roots.root,roots.models,roots.temp,roots.home,downloads].map(folder=>mkdir(folder,{recursive:true})));
  const record=data=>writeFile(roots.receipt,JSON.stringify({id:'ace-music',version:aceCatalog.version,platform:'win32',arch:'x64',...data},null,2));
  await record({status:'installing',startedAt:new Date().toISOString()});
  const env=aceEnvironment(settings.modelPath),context={env,cwd:roots.root,signal,log};
  // The same path corrections the service runs with (an engine folder under a Korean name).
  env.PYTHONPATH=await acePythonPath(settings.modelPath);
  try{
    const archive=path.join(downloads,`acemusic-${aceCatalog.version}-${program.sha256.slice(0,16)}.zip`);
    await downloadVerified({...program,filename:path.basename(archive)},archive,{signal,onProgress:event=>onProgress({...event,stage:'ACE Music 프로그램 다운로드·검증 중'})});
    onProgress({stage:'ACE Music 프로그램 설치 중'});
    const unpacked=path.join(roots.temp,'program');await rm(unpacked,{recursive:true,force:true});await expand(archive,unpacked,context);
    const found=(await readdir(unpacked,{recursive:true})).find(name=>path.basename(name).toLowerCase()===program.executable);if(!found)throw new Error('ACE Music 압축 파일에 실행 파일이 없습니다.');
    await copyFile(path.join(unpacked,found),roots.executable);await rm(unpacked,{recursive:true,force:true});
    onProgress({stage:'ACE Music 실행 환경 준비 중 · Python과 PyTorch·vLLM(약 4 GB)을 받습니다'});
    // Its final import check fails when its own environment is too deep; what it prepared (uv, project) is used either way.
    try{await runAceCommand(roots.executable,['setup'],context);}catch(error){if(signal?.aborted)throw error;log(`acemusic setup: ${error.message} (짧은 경로의 환경으로 계속합니다)`);}
    const uv=path.join(roots.runtime,'tools','uv.exe');
    const revision=(await readdir(roots.runtime,{withFileTypes:true}).catch(()=>[])).find(entry=>entry.isDirectory()&&/^[a-f\d]{64}$/i.test(entry.name))?.name;
    if(!await exists(uv)||!revision||!await exists(path.join(roots.runtime,revision,'project','uv.lock')))throw new Error('ACE Music 실행 환경을 준비하지 못했습니다. 인터넷 연결을 확인하고 다시 설치하세요.');
    onProgress({stage:'ACE Music Python 환경 설치 중'});
    await runAceCommand(uv,['sync','--python','3.13','--managed-python','--no-dev','--no-editable','--frozen','--extra','vllm'],{...context,cwd:path.join(roots.runtime,revision,'project'),env:{...env,UV_PROJECT_ENVIRONMENT:roots.venv,UV_PYTHON_DOWNLOADS:'automatic'}});
    await rm(path.join(roots.runtime,revision,'venv'),{recursive:true,force:true});
    // Tuning tables for Mamba models, which ACE Music is not: 196 characters deep, too long to copy the app folder.
    await rm(path.join(roots.venv,'Lib','site-packages','vllm','model_executor','layers','mamba','ops','configs'),{recursive:true,force:true}).catch(()=>{});
    onProgress({stage:'ACE Music Python 환경 확인 중'});
    const check=await runAceCommand(roots.python,['-c','import acemusic.engine, numpy, scipy, soundfile, transformers, torch, vllm\nprint("cuda", torch.cuda.is_available(), torch.version.cuda, torch.__version__)'],context);
    if(!/cuda True/.test(check))throw new Error('ACE Music 환경에서 CUDA GPU를 사용할 수 없습니다. NVIDIA 드라이버를 최신으로 업데이트한 뒤 다시 설치하세요.');
    onProgress({stage:'ACE Music 모델 다운로드 중 · 약 9 GB (받은 파일은 확인 후 다시 받지 않습니다)'});
    await runAceCommand(roots.executable,['download','--models',roots.models,'--source','huggingface'],context);
    const plan=await runAceCommand(roots.executable,['hardware','--json'],context).then(text=>{try{return JSON.parse(text.slice(text.indexOf('{')));}catch{return null;}}).catch(()=>null);
    const stemSettings=await installSharedParts({settings,engineDirectory,context:{signal,onProgress,log}});
    // The packages are installed (hard links); the download cache would only double a copied app folder.
    await rm(roots.uvCache,{recursive:true,force:true}).catch(()=>{});
    const precision=plan?.recommended?.precision||plan?.precision;
    await record({status:'installed',installedAt:new Date().toISOString(),plan:precision?`NVIDIA GPU · 언어 모델 ${String(precision).toUpperCase()}`:'NVIDIA GPU',hardware:plan});
    await sweepAceSongs(settings.modelPath);
    return {settings:stemSettings};
  }catch(error){await record({status:signal?.aborted?'cancelled':'failed',error:error.message});throw error;}
}
