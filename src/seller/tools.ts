import {couponCode} from '../customer/delivery';
import {sellerProducts,type ProductFields} from './catalog';
import {decodeOrders,orderState} from '../customer/orders';
import {itemNet} from './analytics';
type R=Record<string,unknown>;
const rec=(x:unknown):R|null=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as R:null;
const val=(x:unknown)=>typeof x==='number'||typeof x==='string'&&x.trim()!==''?Number(x):NaN;
const whole=(x:unknown,min:number,max:number)=>{const n=val(x);return Number.isSafeInteger(n)&&n>=min&&n<=max?n:null};
const text=(x:unknown)=>typeof x==='string'?x:'';
const field=(f:FormData,name:string)=>text(f.get(name));
const day=(x:unknown)=>{if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x))return null;const n=Date.parse(x+'T00:00:00Z');return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===x?n:null};
const money=(x:number)=>'৳'+x.toLocaleString('en-BD');
export type Coupon={code:string;kind:'percent'|'fixed';value:number;min_subtotal:number;max_discount:number|null;starts_on:string;ends_on:string;max_uses:number;per_buyer_limit:number;active:boolean;revision:number};
export type CouponRow=Coupon&{uses:number};
function coupon(input:unknown,allowNew:boolean):Coupon|null{
 const x=rec(input);if(!x)return null;const code=couponCode(x.code),kind=x.kind,value=whole(x.value,1,100000000),min_subtotal=whole(x.min_subtotal,0,100000000000),max_discount=x.max_discount===null?null:whole(x.max_discount,1,100000000000),starts_on=text(x.starts_on),ends_on=text(x.ends_on),start=day(starts_on),end=day(ends_on),max_uses=whole(x.max_uses,1,100),per_buyer_limit=whole(x.per_buyer_limit,1,100),revision=whole(x.revision,allowNew?0:1,999999999999999);
 if(!/^[A-Z0-9][A-Z0-9_-]{2,19}$/.test(code)||(kind!=='percent'&&kind!=='fixed')||value===null||kind==='percent'&&value>100||min_subtotal===null||x.max_discount!==null&&max_discount===null||start===null||end===null||end<start||end-start>366*86400000||max_uses===null||per_buyer_limit===null||per_buyer_limit>max_uses||typeof x.active!=='boolean'||revision===null)return null;
 return {code,kind,value,min_subtotal,max_discount,starts_on,ends_on,max_uses,per_buyer_limit,active:x.active,revision};
}
export function newCoupon(now=Date.now()):Coupon{const dhaka=(add=0)=>new Date(now+(6+24*add)*3600000).toISOString().slice(0,10);return {code:'',kind:'percent',value:10,min_subtotal:0,max_discount:null,starts_on:dhaka(),ends_on:dhaka(30),max_uses:20,per_buyer_limit:1,active:true,revision:0}}
export function decodeCoupons(input:unknown):CouponRow[]|null{
 if(!Array.isArray(input)||input.length>50)return null;
 const out:CouponRow[]=[],seen=new Set<string>();for(const raw of input as unknown[]){const c=coupon(raw,false),uses=whole(rec(raw)?.uses,0,Number.MAX_SAFE_INTEGER);if(!c||uses===null||seen.has(c.code)||rec(raw)?.code!==c.code)return null;out.push({...c,uses});seen.add(c.code)}
 return out;
}
export function couponSave(form:FormData,editing:CouponRow|null):Coupon{
 const raw: R={};for(const k of ['code','kind','value','min_subtotal','max_discount','starts_on','ends_on','max_uses','per_buyer_limit','revision'])raw[k]=field(form,k);
 raw.max_discount=raw.max_discount===''?null:raw.max_discount;raw.active=form.has('active');
 const p=coupon(raw,true);
 if(!p)throw Error('Coupon values or dates are outside allowed limits.');
 if(editing?(p.code!==editing.code||p.revision!==editing.revision):p.revision!==0)throw Error('Coupon changed; reload and review.');
 return p;
}
export function couponReceipt(input:unknown,p:Coupon){const x=rec(input);return !!x&&x.code===p.code&&whole(x.revision,1,999999999999999)===p.revision+1}
export type Settings={hero_title:string;hero_subtitle:string;announcement:string;maintenance:boolean};
export const baseCfg:Settings={hero_title:'Discover more. Shop smarter.',hero_subtitle:'Explore our curated catalog across 24 categories.',announcement:'Discover products · Shop by category',maintenance:false};
export function websiteConfig(raw:unknown):Settings{
 const x=rec(raw)||{},r:Settings={hero_title:typeof x.hero_title==='string'?x.hero_title:baseCfg.hero_title,hero_subtitle:typeof x.hero_subtitle==='string'?x.hero_subtitle:baseCfg.hero_subtitle,announcement:typeof x.announcement==='string'?x.announcement:baseCfg.announcement,maintenance:x.maintenance===true};
 if(r.hero_subtitle==='500 sample products, 24 categories. Explore Bangladesh’s test marketplace.')r.hero_subtitle=baseCfg.hero_subtitle;
 if(r.announcement==='TEST STORE — No real payments or delivery'||r.announcement==='Catalog preview · Payments and delivery are not available')r.announcement=baseCfg.announcement;
 return r;
}
function validSettings(input:Settings):Settings{
 const p={hero_title:input.hero_title.trim(),hero_subtitle:input.hero_subtitle.trim(),announcement:input.announcement.trim(),maintenance:input.maintenance};
 if(!p.hero_title||p.hero_title.length>80||!p.hero_subtitle||p.hero_subtitle.length>160||!p.announcement||p.announcement.length>100)throw Error('Invalid website settings.');
 return p;
}
export function settingsSave(form:FormData):Settings{return validSettings({hero_title:field(form,'hero_title'),hero_subtitle:field(form,'hero_subtitle'),announcement:field(form,'announcement'),maintenance:form.has('maintenance')})}
export const settingsReceipt=(v:unknown)=>rec(v)?.site_updated===true;
export type Audit={kind:string;created_at:string};
export function auditRows(v:unknown):Audit[]{if(!Array.isArray(v))return [];return (v as unknown[]).flatMap(x=>{const r=rec(x),kind=text(r?.kind),created_at=text(r?.created_at);return kind&&created_at&&Number.isFinite(Date.parse(created_at))?[{kind,created_at}]:[]}).slice(0,40)}
export type Draft={description:string;key:string}&(
 {action:'product_edit';data:ProductFields&{id:number;revision:number}}|{action:'product_add';data:ProductFields}|{action:'product_hide';data:{id:number;revision:number;active:boolean}}|{action:'confirm'|'cancel'|'pay';data:{order_id:number}}|{action:'site_update';data:Settings});
export type AgentMessage={mine:boolean;text:string};
export function agentMessages(raw:unknown):AgentMessage[]{return Array.isArray(raw)?(raw as unknown[]).flatMap(v=>{const x=rec(v);return x&&typeof x.mine==='boolean'&&typeof x.text==='string'?[{mine:x.mine,text:x.text}]:[]}).slice(-16):[]}
export function evaluateCommand(raw:string,snapshot:unknown,settings:Settings,key:()=>string):{message:string;draft:Draft|null}{
 const data=rec(snapshot)||{},products=sellerProducts(data.products),orders=decodeOrders(data.orders,'admin');
 const q=raw.trim().toLowerCase().replace(/[০-৯]/g,c=>String('০১২৩৪৫৬৭৮৯'.indexOf(c)));
 let draft:Draft|null=null,message='';
 const m=q.match(/^(price|দাম|stock|স্টক)\s*#?(\d+)\s+(\d+)$/),a=q.match(/^(hide|show)\s*#?(\d+)$/),o=q.match(/^(confirm|cancel|pay|কনফার্ম|বাতিল)\s*#?(\d+)$/);
 if(m){
  const p=products.find(x=>x.id===Number(m[2])),isPrice=['price','দাম'].includes(m[1]),v=whole(m[3],isPrice?1:0,isPrice?100000000:100000);
  if(!p)message='Product not found.';else if(v===null)message='Invalid value.';else draft={action:'product_edit',data:{id:p.id,revision:p.revision,title:p.title,category:p.category,description:p.description,price:isPrice?v:p.price,stock:isPrice?p.stock:v},description:p.title+': '+(isPrice?'price '+money(p.price)+' → '+money(v):'stock '+p.stock+' → '+v),key:key()};
 }else if(a){
  const p=products.find(x=>x.id===Number(a[2]));if(!p)message='Product not found.';else draft={action:'product_hide',data:{id:p.id,revision:p.revision,active:a[1]==='show'},description:a[1]+' '+p.title,key:key()};
 }else if(o){
  const order=orders?.find(x=>x.id===Number(o[2])),action=(o[1]==='কনফার্ম'?'confirm':o[1]==='বাতিল'?'cancel':o[1]) as 'confirm'|'cancel'|'pay';
  if(!order)message='Order not found.';
  else{const s=orderState(order),invalid=order.fulfillment_version===1&&((action==='confirm'&&s!=='pending')||(action==='cancel'&&!['pending','confirmed','packed'].includes(s))||(action==='pay'&&(s!=='delivered'||order.paid)));
   if(invalid)message='Order status does not allow this action. Open Orders to review the fulfillment stage.';else draft={action,data:{order_id:order.id},description:action+' order #'+order.id,key:key()};}
 }else if(/^maintenance\s+(on|off)$/.test(q)){
  try{draft={action:'site_update',data:validSettings({...settings,maintenance:q.endsWith('on')}),description:q.endsWith('on')?'Pause checkout':'Resume checkout',key:key()}}catch{message='Invalid website settings.'}
 }else if(/^banner\s*:/i.test(raw)){
  const p=raw.slice(raw.indexOf(':')+1).split('|').map(x=>x.trim());
  if(p.length===2&&p[0]&&p[1]){try{draft={action:'site_update',data:validSettings({...settings,hero_title:p[0],hero_subtitle:p[1]}),description:'Set storefront banner to '+p[0],key:key()}}catch{message='Invalid website settings.'}}
  else message='Use banner: Title | Subtitle';
 }else if(/^(add|পণ্য যোগ)\s*:/i.test(raw)){
  const p=raw.slice(raw.indexOf(':')+1).split('|').map(x=>x.trim()),price=whole(p[2],1,100000000),stock=whole(p[3],0,100000);
  if(p.length===4&&p[0]&&p[0].length<=120&&p[1]&&p[1].length<=60&&price!==null&&stock!==null)draft={action:'product_add',data:{title:p[0],category:p[1],price,stock,description:'Created through Business Agent'},description:'Add '+p[0]+' at '+money(price)+' · stock '+stock,key:key()};
  else message='Use: add: Name | category | price | stock';
 }else if(/আজ|গত মাস|last month|today/.test(q))message='That reporting period is not available yet.';
 else if(/বিক্রি|sales|revenue|সেল/.test(q)){if(!orders)message='Order data unavailable. Refresh and try again.';else{const paid=orders.filter(o=>o.paid&&o.status==='confirmed');message='Recorded order value: '+money(paid.reduce((n,o)=>n+itemNet(o),0))+' · '+paid.length+' orders with payment simulations recorded.'}}
 else if(/pending|পেন্ডিং|অর্ডার/.test(q))message=orders?orders.filter(o=>o.status==='pending').length+' orders pending.':'Order data unavailable. Refresh and try again.';
 else if(/restock|রিস্টক|কিনতে/.test(q))message='Low-stock alerts are available, but there is not yet enough real sales history for reliable forecasting. No products will be bought automatically.';
 else if(/stock|স্টক|inventory/.test(q)){const low=products.filter(p=>p.active&&p.stock<=5);message='Low stock: '+low.length+' products. '+low.slice(0,8).map(p=>'#'+p.id+' '+p.title+' ('+p.stock+')').join(', ')}
 else message='I can answer sales, stock, pending orders or propose the listed product/order commands. No action was taken.';
 if(draft)message='I prepared a proposed change. Review it before approving. Nothing has changed yet.';
 return {message,draft};
}
export function agentReceipt(v:unknown,d:Draft):boolean{
 const x=rec(v);if(!x)return false;
 if(d.action==='site_update')return settingsReceipt(v);
 if(d.action==='product_add')return whole(x.product_id,1,2147483647)!==null;
 if(d.action==='product_edit'||d.action==='product_hide')return whole(x.product_id,1,2147483647)===d.data.id;
 return whole(x.order_id,1,Number.MAX_SAFE_INTEGER)===d.data.order_id&&x.action===d.action;
}
