// Gemini Live: mono, little-endian PCM signed 16-bit input; 24 kHz output.
export const MODEL='models/gemini-live-1';
export const END_CALL_TOOL='end_demo_call';
export const MAX_CALL_MS=300_000;
const WS='wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained';
export function voiceSocketURL(token){
 if(typeof token!=='string'||!/^auth_tokens\/[A-Za-z0-9_-]{12,256}$/.test(token))throw Error('Invalid demo token.');
 return WS+'?access_token='+encodeURIComponent(token);
}
export function encodePcm(samples){
 const bytes=new Uint8Array(samples.length*2),view=new DataView(bytes.buffer);
 for(let i=0;i<samples.length;i++){const x=Math.max(-1,Math.min(1,Number(samples[i])||0));view.setInt16(i*2,Math.round(x*(x<0?32768:32767)),true);}
 let str='';for(let i=0;i<bytes.length;i++)str+=String.fromCharCode(bytes[i]);return btoa(str);
}
export function decodePcm(base64){
 if(typeof base64!=='string'||base64.length>1_400_000)throw Error('Invalid provider audio.');
 const raw=atob(base64);if(raw.length%2)throw Error('Invalid PCM size.');
 const floats=new Float32Array(raw.length/2);
 for(let i=0;i<floats.length;i++){let x=raw.charCodeAt(i*2)|(raw.charCodeAt(i*2+1)<<8);if(x&0x8000)x-=65536;floats[i]=x/32768;}
 return floats;
}
export function audioFrame(samples,rate){
 if(!Number.isInteger(rate)||rate<8000||rate>96000||!samples?.length||samples.length>rate)throw Error('Unsupported microphone format.');
 return {realtimeInput:{audio:{mimeType:'audio/pcm;rate='+rate,data:encodePcm(samples)}}};
}
const TOPICS=['product','price','stock','variant','comparison','checkout','delivery','returns','support'];
export function readProviderMessage(message,allowShared=false,allowIdle=false,allowCatalog=false){
 if(!message||typeof message!=='object')return {};
 const content=message.serverContent??message.server_content??{};
 const parts=(content.modelTurn??content.model_turn)?.parts||[];
 const audio=[];
 for(const part of parts){
  const item=part.inlineData??part.inline_data;
  if(!item)continue;
  const mime=item.mimeType??item.mime_type??'';
  if(typeof mime!=='string'||!/^audio\/pcm(?:\s*;\s*rate\s*=\s*24000)?\s*$/i.test(mime))continue;
  audio.push(decodePcm(item.data));
 }
 const rawCalls=(message.toolCall??message.tool_call)?.functionCalls??(message.toolCall??message.tool_call)?.function_calls;
 let endRequest=null,sharedRequest=null,waitRequest=null,catalogRequests=null,unsupportedTool=false;
 if(rawCalls!==undefined){
  if(allowCatalog&&Array.isArray(rawCalls)&&rawCalls.length>=2&&rawCalls.length<=3&&rawCalls.every(x=>x?.name==='find_market_products')){
   const parsed=rawCalls.map(fc=>readProviderMessage({toolCall:{functionCalls:[fc]}},false,false,true));
   if(parsed.every(p=>p.sharedRequest&&!p.unsupportedTool)&&new Set(parsed.map(p=>p.sharedRequest.id)).size===parsed.length)catalogRequests=parsed.map(p=>p.sharedRequest);
   else unsupportedTool=true;
  }else if(Array.isArray(rawCalls)&&rawCalls.length===1){
   const fc=rawCalls[0];
   if(fc?.name===END_CALL_TOOL&&typeof fc.id==='string'&&/^[A-Za-z0-9_.:-]{1,256}$/.test(fc.id)&&(fc.args===undefined||fc.args&&typeof fc.args==='object'&&!Array.isArray(fc.args)&&Object.keys(fc.args).length===0))endRequest={id:fc.id,name:END_CALL_TOOL};
   else if(allowIdle&&fc?.name==='wait_demo_call'&&typeof fc.id==='string'&&/^[A-Za-z0-9_.:-]{1,256}$/.test(fc.id)&&(fc.args===undefined||fc.args&&typeof fc.args==='object'&&!Array.isArray(fc.args)&&Object.keys(fc.args).length===0))waitRequest={id:fc.id,name:'wait_demo_call'};
   else if(allowCatalog&&fc?.name==='find_market_products'&&typeof fc.id==='string'&&/^[A-Za-z0-9_.:-]{1,256}$/.test(fc.id)&&fc.args&&typeof fc.args==='object'&&!Array.isArray(fc.args)&&Object.keys(fc.args).every(k=>['query','mode','maxPrice'].includes(k))&&typeof fc.args.query==='string'&&fc.args.query.length>0&&fc.args.query.length<=80&&['search','suggest'].includes(fc.args.mode)&&(!Object.hasOwn(fc.args,'maxPrice')||Number.isSafeInteger(fc.args.maxPrice)&&fc.args.maxPrice>0&&fc.args.maxPrice<=100000000))sharedRequest={id:fc.id,name:fc.name,args:{query:fc.args.query,mode:fc.args.mode,...(Object.hasOwn(fc.args,'maxPrice')?{maxPrice:fc.args.maxPrice}:{})}};
   else if(allowShared&&typeof fc?.id==='string'&&/^[A-Za-z0-9_.:-]{1,256}$/.test(fc.id)&&fc.args&&typeof fc.args==='object'&&!Array.isArray(fc.args)){
    if(fc.name==='search_public_catalog'&&Object.keys(fc.args).length===1&&typeof fc.args.query==='string'&&fc.args.query.length>0&&fc.args.query.length<=80)sharedRequest={id:fc.id,name:fc.name,args:{query:fc.args.query}};
    else if(fc.name==='remember_public_context'&&Object.keys(fc.args).length===2&&Array.isArray(fc.args.productIds)&&fc.args.productIds.length<=3&&fc.args.productIds.every(n=>Number.isSafeInteger(n)&&n>0&&n<=2147483647)&&TOPICS.includes(fc.args.topic))sharedRequest={id:fc.id,name:fc.name,args:{productIds:fc.args.productIds,topic:fc.args.topic}};
    else unsupportedTool=true;
   }else unsupportedTool=true;
  }else unsupportedTool=true;
 }
 return {endRequest,...(waitRequest?{waitRequest}:{}),...(sharedRequest?{sharedRequest}:{}),...(catalogRequests?{catalogRequests}:{}),unsupportedTool,ready:Object.hasOwn(message,'setupComplete')||Object.hasOwn(message,'setup_complete'),interrupted:!!content.interrupted,turnComplete:!!(content.turnComplete??content.turn_complete),goAway:!!(message.goAway??message.go_away),error:!!message.error,audio};
}
