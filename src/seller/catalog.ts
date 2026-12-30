import {asPublicProduct,variantLabel,type Product} from '../catalog/model';
import {decodeOrders,orderAmount,type Order} from '../customer/orders';
type R=Record<string,unknown>;
const rec=(x:unknown):R|null=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as R:null;
const whole=(x:unknown,min:number,max:number)=>{if((typeof x!=='number'&&typeof x!=='string')||String(x).trim()==='')return null;const n=Number(x);return Number.isSafeInteger(n)&&n>=min&&n<=max?n:null};
export type SellerProduct=Omit<Product,'active'>&{active:boolean;revision:number};
export function sellerProduct(value:unknown):SellerProduct|null{
 const x=rec(value);if(!x||typeof x.active!=='boolean'||x.deleted_at)return null;
 const p=asPublicProduct({...x,active:true}),revision=whole(x.revision,1,2147483647);
 return p&&revision!==null?{...p,active:x.active,revision}:null;
}
export function sellerProducts(value:unknown):SellerProduct[]{
 if(!Array.isArray(value))return [];
 const seen=new Set<number>(),out:SellerProduct[]=[];
 for(const raw of value as unknown[]){const p=sellerProduct(raw);if(p&&!seen.has(p.id)){seen.add(p.id);out.push(p)}}
 return out;
}
export const sellerTabs=['products','orders','analytics','coupons','agent','maintenance'] as const;
export type SellerTab=typeof sellerTabs[number];
export const sellerTab=(x:unknown):x is SellerTab=>typeof x==='string'&&(sellerTabs as readonly string[]).includes(x);
export function sellerSearch(products:SellerProduct[],query:string,limit:number){
 const q=query.trim().toLowerCase();
 const rows=products.filter(p=>!q||[p.title,p.category,String(p.id),variantLabel(p)].some(t=>t.toLowerCase().includes(q)));
 return {rows:rows.slice(0,Number.isSafeInteger(limit)&&limit>0?limit:20),count:rows.length};
}
export function sellerMetrics(products:SellerProduct[],rawOrders:unknown){
 const active=products.filter(p=>p.active),orders=decodeOrders(rawOrders,'admin');
 const net=(o:Order)=>orderAmount(o)-o.delivery_fee;
 return {active:active.length,stock:active.reduce((n,p)=>n+p.stock,0),pending:orders?orders.filter(o=>o.status==='pending').length:null,recorded:orders?orders.filter(o=>o.paid&&o.status==='confirmed').reduce((n,o)=>n+net(o),0):null};
}
export function variantFamilies(products:SellerProduct[]):string[]{return [...new Map(products.filter(p=>p.variant_family).map(p=>[p.variant_family.toLowerCase(),p.variant_family])).values()].sort()}
const read=(form:FormData,key:string)=>{const v=form.get(key);return typeof v==='string'?v:''};
export type ProductFields={title:string;category:string;description:string;price:number;stock:number};
export function productFields(form:FormData):ProductFields{
 const title=read(form,'title').trim(),category=read(form,'category').trim(),description=read(form,'description'),price=whole(read(form,'price'),1,100000000),stock=whole(read(form,'stock'),0,100000);
 if(!title||title.length>120||!category||category.length>60||description.length>500||price===null||stock===null)throw Error('Invalid product details. Check name, category, price and stock.');
 return {title,category,description,price,stock};
}
export function exactProductRevision(p:SellerProduct|null,id:unknown,revision:unknown):boolean{return !!p&&p.id===whole(id,1,2147483647)&&p.revision===whole(revision,1,2147483647)}
export function variantRequest(p:unknown,form:FormData){
 const x=rec(p),p_id=whole(x?.id,1,2147483647),p_revision=whole(x?.revision,1,2147483647);
 if(p_id===null||p_revision===null)throw Error('Market admin and product revision required.');
 const p_family=read(form,'variant_family').trim(),p_size=read(form,'variant_size').trim(),p_color=read(form,'variant_color').trim();
 if((!p_family&&(p_size||p_color))||(p_family&&!p_size&&!p_color)||p_family.length>80||p_size.length>40||p_color.length>40||[p_family,p_size,p_color].some(v=>/[\u0000-\u001f\u007f-\u009f]/.test(v)))throw Error('Enter a family with at least one size/color, or clear all fields.');
 return {p_id,p_revision,p_family,p_size,p_color};
}
export function productReceipt(input:unknown,id:number|null,deleted=false):boolean{const x=rec(input),pid=whole(x?.product_id,1,2147483647);return pid!==null&&(id===null||pid===id)&&(!deleted||x?.deleted===true)}
export function variantReceipt(input:unknown,request:ReturnType<typeof variantRequest>):boolean{
 const x=rec(input),revision=whole(x?.revision,1,2147483647);
 return !!x&&whole(x.product_id,1,2147483647)===request.p_id&&revision!==null&&[request.p_revision,request.p_revision+1].includes(revision)&&(['family','size','color'] as const).every(k=>(x['variant_'+k]??'')===request[`p_${k}`]);
}
export function photoAllowed(file:File):boolean{return file.size>0&&file.size<=10*1024*1024&&file.type.startsWith('image/')}
