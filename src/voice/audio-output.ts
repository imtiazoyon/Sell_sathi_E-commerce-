// The browser may expose speakers/headsets, or only its system default.
// Neither "default" nor "communications" proves which physical speaker is used.
type Choice={id:string;label:string;speaker:boolean;earpiece:boolean};
type Mode='speaker'|'earpiece';
type Device={kind?:unknown;deviceId?:unknown;label?:unknown};
type Sink={sinkId?:unknown;setSinkId?:(id:string)=>Promise<unknown>;addEventListener?:(event:string,fn:()=>void)=>void;removeEventListener?:(event:string,fn:()=>void)=>void};
type Devices={enumerateDevices?:()=>Promise<Device[]>;selectAudioOutput?:()=>Promise<{deviceId:string;kind?:unknown;label?:unknown}>;addEventListener?:(event:string,fn:()=>void)=>void;removeEventListener?:(event:string,fn:()=>void)=>void};
export function outputChoices(devices:readonly Device[]|null|undefined){
 const seen=new Set<string>(),out:Choice[]=[{id:'',label:'System default',speaker:false,earpiece:false}];
 for(const d of devices||[]){
  if(d?.kind!=='audiooutput'||typeof d.deviceId!=='string'||!d.deviceId||d.deviceId==='default'||d.deviceId==='communications'||seen.has(d.deviceId))continue;
  seen.add(d.deviceId);
  const label=String(d.label||'').trim().slice(0,150);
  const external=/headphone|headset|earbud|bluetooth/i.test(label);
  const earpiece=!!label&&!external&&/earpiece|handset|phone receiver|built.in receiver/i.test(label);
  const speaker=!!label&&!external&&!earpiece&&/speaker|loudspeaker|speakerphone/i.test(label);
  out.push({id:d.deviceId,label:label||'Audio output '+out.length,speaker,earpiece});
 }
 return out;
}
export const actualSink=(ctx:Sink|null|undefined)=>typeof ctx?.sinkId==='string'?ctx.sinkId:'';
export function speakerCandidate(choices:Choice[]){return uniqueCandidate(choices,'speaker');}
export function uniqueCandidate(choices:Choice[],mode:unknown){
 if(mode!=='speaker'&&mode!=='earpiece')return null;
 const matches=choices.filter(d=>d[mode]);return matches.length===1?matches[0]:null;
}
export async function routeAudio(ctx:Sink|null|undefined,id:string){
 if(typeof ctx?.setSinkId!=='function'||typeof ctx.sinkId!=='string')throw Error('Output selection unavailable.');
 await ctx.setSinkId(id);
 if(ctx.sinkId!==id&&!(id===''&&ctx.sinkId==='default'))throw Error('Output was not switched.');
 return true;
}
export const systemHelp='Your phone/browser controls its speaker and earpiece. Use the phone’s media output or audio/Bluetooth settings to switch.';
export const outputIcons={
 speaker:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14"/></svg>',
 earpiece:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="3"/><path d="M10 5h4M11 19h2"/></svg>',
 mic:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11v1a7 7 0 0 0 14 0v-1M12 19v3M9 22h6"/></svg>',
 mute:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 9V6a3 3 0 0 1 6 0v6M5 11v1a7 7 0 0 0 12 5M12 19v3M9 22h6M3 3l18 18"/></svg>',
 end:'<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 9c5-4 13-4 18 0 1 .8 1 2.2.3 3.1l-1.7 1.8c-.6.6-1.5.8-2.2.4l-2.5-1.3c-.7-.4-1-1-1.1-1.7l-.1-1.1a14 14 0 0 0-3.4 0l-.1 1.1c-.1.8-.4 1.3-1.1 1.7l-2.5 1.3c-.7.4-1.6.2-2.2-.4l-1.7-1.8C2 11.2 2 9.8 3 9z"/></svg>'
};
export function routePanelMarkup(){return '<div class="ss-output-panel" data-route-panel hidden><p data-route-status role="status"></p><div data-route-list hidden><label>Audio output<select data-route-select aria-label="Audio output"></select></label><button type="button" data-route-apply>Apply</button></div><button type="button" data-route-native hidden>Choose audio device</button><button type="button" data-route-default hidden>Use system default</button><button type="button" data-route-close>Done</button></div>';}
 // One router per call; any asynchronous result after hang-up is ignored.
export function attachAudioRouter({root,sink,buttons,active,devices=navigator.mediaDevices}:{root:HTMLElement;sink:()=>Sink|null|undefined;buttons:Partial<Record<Mode,HTMLButtonElement>>;active:()=>boolean;devices?:Devices}){
 function q(s:'[data-route-select]'):HTMLSelectElement;
 function q(s:'[data-route-native]'|'[data-route-default]'|'[data-route-apply]'):HTMLButtonElement;
 function q(s:string):HTMLElement;
 function q(s:string):HTMLElement{const e=root.querySelector(s);if(!(e instanceof HTMLElement))throw Error('Missing output control.');if(s==='[data-route-select]'&&!(e instanceof HTMLSelectElement))throw Error('Invalid output selector.');if(['[data-route-native]','[data-route-default]','[data-route-apply]'].includes(s)&&!(e instanceof HTMLButtonElement))throw Error('Invalid output button.');return e}
 const routeLabel=root.querySelector<HTMLElement>('[data-route-current]'),panel=q('[data-route-panel]'),message=q('[data-route-status]'),list=q('[data-route-list]'),select=q('[data-route-select]'),native=q('[data-route-native]'),def=q('[data-route-default]');
 let choices=outputChoices([]),busy=false,closed=false,known=false,refreshSeq=0,refreshQueued=false;
 const ready=()=>!closed&&active();
 const supported=()=>typeof sink()?.setSinkId==='function'&&typeof sink()?.sinkId==='string';
 const normalized=()=>actualSink(sink())==='default'?'':actualSink(sink());
 const current=()=>choices.find(d=>d.id===normalized());
 const missing=()=>supported()&&!!normalized()&&!current();
 const missingMessage=()=>known?'Selected audio device disconnected or unavailable. Choose a new device or use system default.':'Selected audio output could not be identified. Choose a new device or use system default.';
 function render(){
  if(!ready())return;
  for(const [mode,b] of Object.entries(buttons) as [Mode,HTMLButtonElement][]){
   b.disabled=busy;
   b.setAttribute('aria-pressed',String(supported()&&!!current()?.[mode]));
  }
  if(routeLabel){routeLabel.hidden=false;routeLabel.textContent='Audio: '+(missing()?(known?'Selected device unavailable':'Selected device unverified'):supported()&&current()?.id?current()?.label:'System default · phone controls output');}
  list.hidden=!supported()||choices.length<2;
  native.hidden=!supported()||typeof devices?.selectAudioOutput!=='function';
  def.hidden=!supported();
  for(const b of [native,def,q('[data-route-apply]')])b.disabled=busy;
  select.disabled=busy;
  select.replaceChildren(...choices.map(d=>new Option(d.label,d.id)));
  select.value=choices.some(d=>d.id===normalized())?normalized():'';
 }
 function show(text:string){if(ready()){panel.hidden=false;message.textContent=text;render();}}
 async function refresh(extra:Device[]=[]){
  const seq=++refreshSeq;
  try{
   const canEnumerate=typeof devices?.enumerateDevices==='function';
   const found=canEnumerate?await devices.enumerateDevices?.()??[]:[];
   if(ready()&&seq===refreshSeq){choices=outputChoices([...found,...extra]);known=canEnumerate||extra.length>0;}
  }catch(e){if(ready()&&seq===refreshSeq){choices=outputChoices([]);known=false;}throw e;}
 }
 async function route(id:string){
  if(!ready()||!choices.some(d=>d.id===id))return;
  await routeAudio(sink(),id);
  if(!ready())return;
  const d=current();
  if(missing()){show(missingMessage());return;}
  show(d?.speaker?'Loudspeaker selected.':d?.earpiece?'Earpiece selected.':id?'Audio output selected: '+(d?.label||'Selected device')+'.':'Using the system default output. '+systemHelp);
 }
 async function run(work:()=>Promise<unknown>){
  if(!ready()||busy)return;
  busy=true;render();
  try{await work();}
  catch{if(ready())show('Audio output could not be changed. '+systemHelp);}
  finally{busy=false;if(ready()){render();if(refreshQueued){refreshQueued=false;changed();}}}
 }
 function choose(mode:Mode){return run(async()=>{
  if(!supported()){show(systemHelp);return;}
  await refresh();if(!ready())return;
  const candidate=uniqueCandidate(choices,mode);
  if(candidate){await route(candidate.id);return;}
  show((mode==='speaker'?'Loudspeaker':'Earpiece')+' is not separately identifiable in this browser. '+(choices.length>1?'Choose an available output below. ': '')+systemHelp);
 });}
 const handlers:[HTMLElement,()=>void][]=[];
 function on(node:HTMLElement,fn:()=>void){node.addEventListener('click',fn);handlers.push([node,fn]);}
 for(const [mode,b] of Object.entries(buttons) as [Mode,HTMLButtonElement][])on(b,()=>void choose(mode));
 on(q('[data-route-apply]'),()=>{const id=select.value;void run(async()=>{await refresh();if(!ready())return;if(!choices.some(d=>d.id===id)){show('Audio device is no longer available. '+systemHelp);return;}await route(id);});});
 on(native,()=>void run(async()=>{if(!supported())return;const picked=await devices.selectAudioOutput?.();if(!picked||!ready())return;await refresh([picked]);if(!ready())return;const id=picked.deviceId==='default'?'':picked.deviceId;if(!choices.some(d=>d.id===id)){show(systemHelp);return;}await route(id);}));
 on(def,()=>void run(()=>route('')));
 on(q('[data-route-close]'),()=>{panel.hidden=true;});
 function changed(){if(!ready())return;if(busy){refreshQueued=true;return;}void refresh().then(()=>{if(!ready())return;render();if(missing()){show(missingMessage());return;}if(!panel.hidden)message.textContent=current()?.speaker?'Loudspeaker selected.':current()?.earpiece?'Earpiece selected.':'Audio devices changed. '+systemHelp;}).catch(()=>{if(ready()){render();if(missing())show(missingMessage());}});}
 devices?.addEventListener?.('devicechange',changed);
 const initialSink=sink();initialSink?.addEventListener?.('sinkchange',changed);
 render();void refresh().then(()=>{if(ready()){render();if(missing())show(missingMessage());}}).catch(()=>{if(ready()){render();if(missing())show(missingMessage());}});
 return {render,close(){closed=true;for(const [node,fn] of handlers)node.removeEventListener('click',fn);devices?.removeEventListener?.('devicechange',changed);initialSink?.removeEventListener?.('sinkchange',changed);panel.hidden=true;if(routeLabel)routeLabel.hidden=true;for(const b of Object.values(buttons)){b.setAttribute('aria-pressed','false');b.disabled=true;}}};
}

// Web-only single loudspeaker action. Never infer physical speaker from the
// default sink label, and never switch to a headset or earpiece by guesswork.
export async function selectLoudspeaker(sink:Sink|null|undefined,active:()=>boolean,devices:Devices|undefined=navigator.mediaDevices):Promise<boolean>{
 if(!active()||typeof sink?.setSinkId!=='function'||typeof sink.sinkId!=='string'||typeof devices?.enumerateDevices!=='function')return false;
 try{const found=await devices.enumerateDevices();if(!active())return false;const choice=speakerCandidate(outputChoices(found));if(!choice)return false;await routeAudio(sink,choice.id);return active();}catch{return false;}
}
export const loudspeakerHelp='Loudspeaker is controlled by your phone. Choose speaker in the device’s media output and turn up media volume.';
