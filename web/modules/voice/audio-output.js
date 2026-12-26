// Only classify device labels supplied by the browser, not guessed routes.
// "default" and "communications" are aliases; neither proves loudspeaker use.
export function outputChoices(devices){
 const seen=new Set(),out=[{id:'',label:'System default',speaker:false}];
 for(const d of devices||[]){
  if(d?.kind!=='audiooutput'||typeof d.deviceId!=='string'||!d.deviceId||d.deviceId==='default'||d.deviceId==='communications'||seen.has(d.deviceId))continue;
  seen.add(d.deviceId);
  const label=String(d.label||'').trim().slice(0,150);
  const speaker=!!label&&/speaker|loudspeaker|speakerphone/i.test(label)&&!/headphone|headset|earpiece|earbud|receiver|bluetooth/i.test(label);
  out.push({id:d.deviceId,label:label||'Audio output '+out.length,speaker});
 }
 return out;
}
export const actualSink=ctx=>typeof ctx?.sinkId==='string'?ctx.sinkId:'';
export function speakerCandidate(choices){
 const speakers=choices.filter(d=>d.speaker);
 return speakers.length===1?speakers[0]:null;
}
export async function routeAudio(ctx,id){
 if(typeof ctx?.setSinkId!=='function')throw Error('Output selection unavailable.');
 await ctx.setSinkId(id);
 if(typeof ctx.sinkId==='string'&&ctx.sinkId!==id&&!(id===''&&ctx.sinkId==='default'))throw Error('Output was not switched.');
 return true;
}
