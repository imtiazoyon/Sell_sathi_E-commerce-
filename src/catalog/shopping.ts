// View and quote-selection policy only. Server RPCs remain the authority for
// price, stock, purchaser identity, coupon and sample-order confirmation.
import {asPublicProduct,publicProducts,type Product} from './model';
type RecordData=Record<string,unknown>;
function record(v:unknown):RecordData|null{return v!==null&&typeof v==='object'&&!Array.isArray(v)?v as RecordData:null}
function idOf(v:unknown):number|null{
 const n=typeof v==='number'?v:typeof v==='string'&&/^[1-9]\d{0,9}$/.test(v)?Number(v):NaN;
 return Number.isSafeInteger(n)&&n>=1&&n<=2147483647?n:null;
}
export function quantityOf(v:unknown):number|null{
 const n=typeof v==='number'?v:typeof v==='string'&&v.trim()!==''?Number(v):NaN;
 return Number.isSafeInteger(n)&&n>=1&&n<=99?n:null;
}
export function readCart(value:unknown):Record<string,number>{
 const data=record(value),result:Record<string,number>={};
 if(!data)return result;
 for(const [key,raw] of Object.entries(data)){
  const id=idOf(key),qty=quantityOf(raw);
  // Only canonical numeric keys and positive whole number quantities survive
  // local storage recovery. Existing valid cart selections are unchanged.
  if(id!==null&&String(id)===key&&qty!==null&&typeof raw==='number')result[key]=qty;
 }
 return result;
}
export function cartCount(cart:unknown):number{return Object.values(readCart(cart)).reduce((sum,n)=>sum+n,0)}
export function exactProduct(products:unknown,id:unknown):Product|null{
 const key=idOf(id);if(key===null||!Array.isArray(products))return null;
 const matches=(products as unknown[]).filter(p=>idOf(record(p)?.id)===key);
 return matches.length===1?asPublicProduct(matches[0]):null;
}
export function canChoose(product:Product|null,qty:unknown,existing=0):boolean{
 const n=quantityOf(qty);
 return product!==null&&n!==null&&Number.isSafeInteger(existing)&&existing>=0&&existing+n<=Math.min(product.stock,99);
}
export function detailModel(input:unknown,products:unknown){
 const seed=asPublicProduct(input),p=seed&&exactProduct(products,seed.id);
 if(!p)return null;
 const counts=new Map<number,number>();
 if(Array.isArray(products))for(const raw of products as unknown[]){const id=idOf(record(raw)?.id);if(id!==null)counts.set(id,(counts.get(id)??0)+1);}
 const all=publicProducts(products).filter(x=>counts.get(x.id)===1);
 const choices=p.variant_family?all.filter(x=>x.variant_family&&x.variant_family.toLowerCase()===p.variant_family.toLowerCase()).sort((a,b)=>a.id-b.id):[];
 const related=all.filter(x=>x.id!==p.id&&x.category===p.category).sort((a,b)=>b.rating-a.rating).slice(0,8);
 return {product:p,choices,related};
}
export interface CartLine {id:number;quantity:number;product:Product|null;available:boolean}
export function cartModel(products:unknown,cart:unknown){
 const rows:CartLine[]=Object.entries(readCart(cart)).map(([id,quantity])=>{
  const p=exactProduct(products,id);return {id:Number(id),quantity,product:p,available:canChoose(p,quantity)};
 });
 const total=rows.reduce((n,x)=>n+(x.product?.price??0)*x.quantity,0);
 return {rows,total,unavailable:rows.some(x=>!x.available)};
}
export interface CheckoutLine {id:number;quantity:number;price:number;title:string;variant_family:string|null;variant_size:string|null;variant_color:string|null}
function label(v:unknown):string|null{
 if(v===undefined||v===null)return null;
 if(typeof v==='string')return v;
 throw Error('Cart changed. Review your items.');
}
function line(raw:RecordData,quantity:number):CheckoutLine{
 const id=idOf(raw.id);
 if(id===null||typeof raw.price!=='number'||!Number.isSafeInteger(raw.price)||raw.price<1||raw.price>100000000||typeof raw.title!=='string'||!raw.title.trim())throw Error('Cart changed. Review your items.');
 return {id,quantity,price:raw.price,title:raw.title,variant_family:label(raw.variant_family),variant_size:label(raw.variant_size),variant_color:label(raw.variant_color)};
}
function draftLines(draft:RecordData):CheckoutLine[]{
 if(!Array.isArray(draft.items)||draft.items.length<1||draft.items.length>3)throw Error('Order draft is unavailable. Ask AI for a fresh quote.');
 const rows:CheckoutLine[]=[],seen=new Set<number>();
 for(const value of draft.items as unknown[]){
  const p=record(value),qty=quantityOf(p?.quantity);
  if(!p||qty===null||typeof p.quantity!=='number')throw Error('Order draft is unavailable. Ask AI for a fresh quote.');
  const item=line(p,qty);if(seen.has(item.id))throw Error('Order draft is unavailable. Ask AI for a fresh quote.');
  seen.add(item.id);rows.push(item);
 }
 return rows;
}
export function checkoutLines(products:unknown,cart:unknown,quick:unknown,draft:unknown):CheckoutLine[]{
 // AI draft is a frozen, separate selection; never merge it with cart or
 // quietly replace a recorded SKU/price/variant with a different catalog item.
 if(draft!==null&&draft!==undefined){const d=record(draft);if(!d)throw Error('Order draft is unavailable.');return draftLines(d);}
 const q=quick===null||quick===undefined?null:record(quick);
 if(quick!=null&&!q)throw Error('Product price changed. Open the product and review again.');
 const c=record(cart);
 if(!q&&!c)throw Error('Cart changed. Review your items.');
 const entries=q?[[q.id,q.quantity]]:Object.entries(c??{});
 if(!Array.isArray(products))throw Error('Cart changed. Review your items.');
 return entries.map(([id,v])=>{
  const key=idOf(id),qty=quantityOf(v),p=exactProduct(products,key);
  if(key===null||qty===null||typeof v!=='number'||!canChoose(p,qty))throw Error('Cart changed. Review your items.');
  const raw=(products as unknown[]).map(record).find(x=>idOf(x?.id)===key);
  if(!raw)throw Error('Cart changed. Review your items.');
  if(q&&raw.price!==q.price)throw Error('Product price changed. Open the product and review again.');
  return line(raw,qty);
 });
}
