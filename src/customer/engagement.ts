import {variantLabel} from '../catalog/model';
export const feedbackLabels={overall:'Overall experience',as_expected:'As expected',quality:'Product quality',value:'Value for money',packaging:'Packaging',needs_improvement:'Needs improvement'} as const;
export type Feedback=keyof typeof feedbackLabels;
type R=Record<string,unknown>;
const rec=(v:unknown):R|null=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as R:null;
const number=(v:unknown)=>typeof v==='number'||typeof v==='string'&&v.trim()!==''?Number(v):NaN;
const integer=(v:unknown,min:number,max=Number.MAX_SAFE_INTEGER)=>{const n=number(v);return Number.isSafeInteger(n)&&n>=min&&n<=max?n:null};
export const productId=(v:unknown)=>integer(v,1,2147483647);
export type Ratings={count:number;average:number|null;feedback:Partial<Record<Feedback,number>>};
export type Personal={saved:boolean;eligible_orders:number[];reviewed_count:number};
export type WishlistItem={id:number;title:string;price:number;stock:number;variant:string};
export function decodeRatings(v:unknown):Ratings|null{
 const x=rec(v),count=integer(x?.count,0);
 if(!x||count===null)return null;
 if(!count)return {count,average:null,feedback:{}};
 const mean=number(x.average),f=rec(x.feedback);
 if(!Number.isFinite(mean)||mean<1||mean>5||!f)return null;
 const feedback:Ratings['feedback']={};let sum=0;
 for(const k of Object.keys(feedbackLabels) as Feedback[]){if(!Object.hasOwn(f,k))continue;const n=integer(f[k],0,count);if(n===null)return null;if(n){feedback[k]=n;sum+=n}}
 if(sum!==count)return null;
 return {count,average:mean,feedback};
}
export function decodePersonal(v:unknown):Personal|null{
 const x=rec(v),reviewed_count=integer(x?.reviewed_count,0);
 if(!x||typeof x.saved!=='boolean'||reviewed_count===null||!Array.isArray(x.eligible_orders))return null;
 const eligible_orders:number[]=[];for(const raw of x.eligible_orders as unknown[]){const n=integer(raw,1);if(n===null||eligible_orders.includes(n))return null;eligible_orders.push(n)}
 return {saved:x.saved,eligible_orders,reviewed_count};
}
export function decodeWishlist(v:unknown,catalog:unknown):WishlistItem[]|null{
 if(!Array.isArray(v)||v.length>100)return null;
 const products=Array.isArray(catalog)?catalog as unknown[]:[],rows:WishlistItem[]=[],seen=new Set<number>();
 for(const raw of v as unknown[]){const x=rec(raw),id=productId(x?.id),price=integer(x?.price,1,100000000),stock=integer(x?.stock,0,100000);
  if(!x||id===null||price===null||stock===null||seen.has(id)||typeof x.title!=='string'||!x.title)return null;
  const match=products.find(p=>productId(rec(p)?.id)===id);rows.push({id,title:x.title,price,stock,variant:variantLabel(match)});seen.add(id);
 }
 return rows;
}
export function wishlistRequest(id:unknown,save:unknown){
 const p_product_id=productId(id);
 if(p_product_id===null||(save!=='true'&&save!=='false'))throw Error('Invalid wishlist item.');
 return {p_product_id,p_saved:save==='true'};
}
export function reviewRequest(id:unknown,form:FormData,eligible:number[]){
 const p_product_id=productId(id),p_order_id=integer(form.get('order_id'),1),p_rating=integer(form.get('rating'),1,5),p_feedback=form.get('feedback');
 if(p_product_id===null||p_order_id===null||!eligible.includes(p_order_id)||p_rating===null||typeof p_feedback!=='string'||!Object.hasOwn(feedbackLabels,p_feedback))throw Error('Choose a delivered sample order, rating and feedback topic.');
 return {p_product_id,p_order_id,p_rating,p_feedback:p_feedback as Feedback};
}
export function engagementReceipt(v:unknown,id:number,saved:boolean){const x=rec(v);return !!x&&productId(x.product_id)===id&&x.saved===saved}
