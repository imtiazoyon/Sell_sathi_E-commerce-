import type {readCart as ReadCart} from '../catalog/shopping.js';
import type {Role,Sort} from '../catalog/model.js';
type Data=Record<string,unknown>&{products:unknown[];orders:unknown[];audit:unknown[]};
export type MarketState={role:Role;data:Data;page:string;adminTab:string;q:string;cat:string;sort:Sort;limit:number;adminQ:string;adminLimit:number;busy:boolean;cart:Record<string,number>;chat:unknown[];draft:unknown;pendingReq:{finger:string;key:string}|null;chatOrderDraft:unknown;quickBuy:unknown;productQuestion:unknown;toastTimer:number|undefined};
export function createMarketState(p:{key:string;storage:()=>Storage;readCart:typeof ReadCart}){
 let legacy:unknown={},cart:Record<string,number>={};
 try{legacy=JSON.parse(p.storage().getItem(p.key)||'{}')}catch{}
 try{cart=p.readCart(JSON.parse(p.storage().getItem(p.key+'-cart')||'{}'))}catch{}
 const legacyToken=legacy&&typeof legacy==='object'&&Boolean((legacy as Record<string,unknown>).token);
 if(legacyToken)cart={};
 try{p.storage().removeItem(p.key);if(legacyToken)p.storage().removeItem(p.key+'-cart')}catch{}
 const state:MarketState={role:null,data:{products:[],orders:[],audit:[]},page:'store',adminTab:'products',q:'',cat:'',sort:'',limit:24,adminQ:'',adminLimit:20,busy:false,cart,chat:[],draft:null,pendingReq:null,chatOrderDraft:null,quickBuy:null,productQuestion:null,toastTimer:undefined};
 function persist(){try{p.storage().setItem(p.key+'-cart',JSON.stringify(state.cart))}catch{}}
 return {state,persist};
}
