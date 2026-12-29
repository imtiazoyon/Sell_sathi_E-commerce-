// Structured, limited memory. No free text, personal details, order records or transcripts.
export const TOPICS=Object.freeze(['product','price','stock','variant','comparison','checkout','delivery','returns','support']);
export const SHARED_CONSENT='public-context-audio-google-v1';
const idsOf=ids=>Array.isArray(ids)?[...new Set(ids.filter(n=>Number.isSafeInteger(n)&&n>0&&n<=2147483647))].slice(0,3):[];
export const safeContext=c=>({product_ids:idsOf(c?.product_ids),topic:TOPICS.includes(c?.topic)?c.topic:null});
export function contextSuffix(c){
 const m=safeContext(c);
 if(!m.product_ids.length&&!m.topic)return '';
 return ' Prior same-customer public product context (not a current purchase request, authorization, quantity, price or stock): '+JSON.stringify(m)+'. Use only to understand a follow-up. Always do a fresh read-only catalog lookup before answering a product question; never use this context to assume an order or infer quantities.';
}
export function structuredTurn(message,found){
 const q=String(message||'').slice(0,1200);
 let topic=null;
 const patterns=[
 ['returns',/return|refund|exchange|ফেরত|রিফান্ড|বদল/i],['delivery',/delivery|shipping|ডেলিভারি|পাঠাব/i],
 ['checkout',/buy|checkout|purchase|order|অর্ডার|কিনতে|কিনব/i],
 ['comparison',/compare|versus|তুলনা|পার্থক্য/i],
 ['variant',/size|color|colour|variant|সাইজ|রং|রঙ/i],
 ['stock',/stock|available|availability|স্টক|আছে কি/i],
 ['price',/price|cost|দাম|মূল্য|কত টাকা/i],['support',/support|help|সাহায্য/i]];
 for(const [name,pattern] of patterns)if(pattern.test(q)){topic=name;break;}
 const product_ids=idsOf([...found.keys()]);
 return {product_ids,topic:topic||(product_ids.length?'product':null)};
}
export const contextHasData=c=>safeContext(c).product_ids.length>0||!!safeContext(c).topic;
export function voiceProductQuery(value){
 if(typeof value!=='string')return null;
 const q=value.normalize('NFKC').trim().replace(/[০-৯]/g,c=>String('০১২৩৪৫৬৭৮৯'.indexOf(c)));
 // Search a public catalog title/category or exact SKU, not anything resembling
 // an address, contact details, authentication data, arbitrary URL or long number.
 // Bengali words use combining vowel signs and conjunct marks. Permit those
 // only after a Bengali letter; do not accept invisible format characters,
 // isolated marks, or loosen the existing private-input boundaries.
 const catalogChars=/^(?:(?=\p{L})\p{Script_Extensions=Bengali}(?:(?=\p{M})\p{Script_Extensions=Bengali})*|[\p{L}\p{N} .,&()+#'’-])+$/u;
 const privateBangla=['পাসওয়ার্ড','ঠিকানা','ওটিপি'].some(word=>q.includes(word.normalize('NFKC')));
 if(!q||q.length>80||!catalogChars.test(q)||privateBangla||/\d{11,}|\b(?:otp|password|pin|address|email|phone|order id)\b/i.test(q))return null;
 return q;
}
export function checkVoiceAction(body){
 if(!body||typeof body!=='object'||Array.isArray(body))return null;
 const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
 if(!uuid(body.routeId)||!uuid(body.deviceId))return null;
 const allowed=['routeId','deviceId','action',...(body.action==='catalog'?['query','mode','maxPrice']:body.action==='search'?['query']:body.action==='remember'?['productIds','topic']:[])];
 if(Object.keys(body).some(k=>!allowed.includes(k)))return null;
 if(body.action==='catalog'){
  const q=voiceProductQuery(body.query);
  if(!q||!['search','suggest'].includes(body.mode)||('maxPrice' in body&&(!Number.isSafeInteger(body.maxPrice)||body.maxPrice<1||body.maxPrice>100000000)))return null;
  return {action:'catalog',query:q,mode:body.mode,maxPrice:body.maxPrice??null};
 }
 if(body.action==='search'){const q=voiceProductQuery(body.query);return q?{action:'search',query:q}:null;}
 if(body.action==='remember'&&Array.isArray(body.productIds)&&body.productIds.length<=3&&body.productIds.every(n=>Number.isSafeInteger(n)&&n>0&&n<=2147483647)&&TOPICS.includes(body.topic))return {action:'remember',productIds:idsOf(body.productIds),topic:body.topic};
 return null;
}
export function publicVoiceProducts(value){
 if(!Array.isArray(value))return [];
 return value.filter(p=>Number.isSafeInteger(p?.id)&&p.id>0&&p.id<=2147483647&&typeof p.name==='string'&&Number.isSafeInteger(p.price_bdt)&&p.price_bdt>0&&Number.isSafeInteger(p.stock)&&p.stock>=0)
 .slice(0,5).map(p=>({id:p.id,name:p.name.slice(0,120),category:String(p.category||'').slice(0,80),price_bdt:p.price_bdt,stock:p.stock}));
}

// Only explicitly public fields, never image blobs, customer data or arbitrary keys.
export function catalogVoiceProducts(value){
 const text=(s,n)=>String(s??'').slice(0,n).replace(/https?:\/\/\S+|[\w.+-]+@[\w.-]+\.[A-Za-z]+|(?:\+?\d[\d .-]{9,}\d)/g,'[redacted]');
 return publicVoiceProducts(value).map(p=>{const v=value.find(x=>x.id===p.id);return {...p,name:text(p.name,120),category:text(p.category,80),description:text(v.description,300),variant_size:text(v.variant_size,40),variant_color:text(v.variant_color,40)}});
}
