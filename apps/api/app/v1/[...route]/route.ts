import {randomUUID} from 'node:crypto';
import {runtimeDb} from '@marketpro/db';
import {ZodError} from 'zod';
import {ApiError,config,fail} from '../../../src/security';
import * as api from '../../../src/auth';
import * as platform from '../../../src/platform';
import * as finance from '../../../src/finance';
import * as payments from '../../../src/payments';
import * as checkout from '../../../src/checkout';
import * as customer from '../../../src/customer';
import * as catalog from '../../../src/catalog';
import * as seller from '../../../src/seller';
export const runtime='nodejs';export const dynamic='force-dynamic';
async function handle(req:Request,{params}:{params:Promise<{route:string[]}>}){const requestId=randomUUID(), started=Date.now(), log=(status:number)=>{if(process.env.MP_MODE==='development'&&process.env.MP_LOCAL_LOGS==='true')console.info(JSON.stringify({event:'local_api_response',requestId,status,durationMs:Date.now()-started}));}, headers=new Headers({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Request-Id':requestId});try{
 config();const {route}=await params,p=route.join('/'),method=req.method;
 if(p==='health'&&method==='GET'){await runtimeDb().$queryRaw`SELECT 1`;log(200);return Response.json({status:'ready',mode:'local-development',providers:'not-production'},{headers})}
 const routes:Record<string,(r:Request)=>Promise<{body:unknown,status?:number,cookies?:string[]}>>={'POST auth/register':api.register,'POST auth/seller/register':api.registerSeller,'POST auth/login':api.login,'POST auth/verify':api.verify,'POST auth/resend':r=>api.resend(r,'VERIFY'),'POST auth/recovery':r=>api.resend(r,'RECOVER'),'POST auth/reset':api.reset,'POST auth/refresh':api.refresh,'POST auth/logout':api.logout,'GET me':api.me,'GET admin/access':api.adminScope,'GET seller/applications':seller.listApplications,'POST seller/applications':seller.application,'GET admin/sellers':seller.queue,'GET catalog':catalog.search as any,'GET catalog/taxonomy':catalog.taxonomyList,'GET catalog/fixture':catalog.fixture,'GET admin/catalog':catalog.adminList,'POST admin/categories':catalog.categories,'POST admin/brands':catalog.brandCreate,'GET admin/taxonomy':catalog.adminTaxonomy,'GET customer/cart':customer.cart,'POST customer/cart':customer.changeCart,'GET customer/wishlist':customer.wishlist,'POST customer/wishlist':customer.changeWishlist,'GET customer/addresses':customer.addresses,'POST customer/addresses':customer.saveAddress,'POST customer/preferences':customer.preferences,'POST customer/checkout/quote':checkout.quote,'GET customer/orders':checkout.buyerOrders,'POST payments/local/webhook':payments.webhook,'GET admin/payments':payments.adminPayments,'GET admin/refunds':payments.adminRefunds,'GET admin/commission':finance.adminRules,'POST admin/commission':finance.adminRule,'GET admin/withdrawals':finance.adminWithdrawals,'GET admin/reconciliation':finance.reconcile,'GET admin/overview':platform.overview,'GET admin/orders':platform.orders,'GET admin/audit':platform.auditList,'GET admin/support':r=>platform.tickets(r,'ADMIN'),'GET customer/support':r=>platform.tickets(r,'CUSTOMER'),'POST customer/support':r=>platform.ticketCreate(r,'CUSTOMER'),'GET admin/disputes':r=>platform.disputes(r,'ADMIN'),'GET customer/disputes':r=>platform.disputes(r,'CUSTOMER'),'POST customer/disputes':platform.disputeCreate,'GET admin/reviews':platform.adminReviews,'GET customer/reviews':platform.myReviews,'POST customer/reviews':platform.reviewCreate,'GET admin/marketing':r=>platform.settingList(r,'marketing'),'POST admin/marketing':r=>platform.settingSave(r,'marketing'),'GET admin/settings':r=>platform.settingList(r,'settings'),'POST admin/settings':r=>platform.settingSave(r,'settings'),'GET catalog/marketing':platform.publicMarketing,'GET admin/coupons':platform.couponList,'POST admin/coupons':platform.couponSave,'GET customer/notifications':r=>platform.notifications(r,'CUSTOMER'),'POST customer/profile':platform.profile,'GET admin/notifications':r=>platform.notifications(r,'ADMIN')};
 const handler=routes[method+' '+p];const result:{body:unknown,status?:number,cookies?:string[]}=handler?await handler(req):method==='GET'&&route.length===3&&route[0]==='sellers'&&route[2]==='access'?await api.sellerScope(req,route[1]):
 method==='GET'&&route.length===3&&route[0]==='seller'&&route[1]==='applications'?await seller.getApplication(req,route[2]):
 method==='POST'&&route.length===4&&route[0]==='seller'&&route[1]==='applications'&&route[3]==='documents'?await seller.document(req,route[2]):
 method==='POST'&&route.length===4&&route[0]==='seller'&&route[1]==='applications'&&route[3]==='resubmit'?await seller.resubmit(req,route[2]):
 method==='PATCH'&&route.length===3&&route[0]==='sellers'&&route[2]==='profile'?await seller.profile(req,route[1]):
 method==='POST'&&route.length===4&&route[0]==='admin'&&route[1]==='sellers'&&route[3]==='decision'?await seller.decision(req,route[2]):
 route[0]==='catalog'&&route.length===3&&route[2]==='reviews'&&method==='GET'?await platform.publicReviews(route[1]):
 route[0]==='admin'&&route[1]==='disputes'&&route.length===4&&route[3]==='decision'&&method==='POST'?await platform.disputeDecision(req,route[2]):
 route[0]==='admin'&&route[1]==='reviews'&&route.length===4&&route[3]==='decision'&&method==='POST'?await platform.reviewDecision(req,route[2]):
 (route[0]==='customer'||route[0]==='admin')&&route[1]==='support'&&route.length===4&&method==='POST'&&route[3]==='reply'?await platform.ticketReply(req,route[2],route[0]==='admin'?'ADMIN':'CUSTOMER'):
 (route[0]==='customer'||route[0]==='admin')&&route[1]==='support'&&route.length===4&&method==='POST'&&route[3]==='state'?await platform.ticketState(req,route[2],route[0]==='admin'?'ADMIN':'CUSTOMER'):
 (route[0]==='customer'||route[0]==='admin')&&route[1]==='notifications'&&route.length===4&&route[3]==='read'&&method==='POST'?await platform.markNotification(req,route[2],route[0]==='admin'?'ADMIN':'CUSTOMER'):
 route[0]==='sellers'&&route.length===3&&route[2]==='support'&&method==='GET'?await platform.tickets(req,'SELLER',route[1]):
 route[0]==='sellers'&&route.length===3&&route[2]==='support'&&method==='POST'?await platform.ticketCreate(req,'SELLER',route[1]):
 route[0]==='sellers'&&route.length===5&&route[2]==='support'&&route[4]==='reply'&&method==='POST'?await platform.ticketReply(req,route[3],'SELLER',route[1]):
 route[0]==='sellers'&&route.length===5&&route[2]==='support'&&route[4]==='state'&&method==='POST'?await platform.ticketState(req,route[3],'SELLER',route[1]):
 route[0]==='sellers'&&route.length===3&&route[2]==='disputes'&&method==='GET'?await platform.disputes(req,'SELLER',route[1]):
 route[0]==='sellers'&&route.length===3&&route[2]==='notifications'&&method==='GET'?await platform.notifications(req,'SELLER',route[1]):
 route[0]==='sellers'&&route.length===5&&route[2]==='notifications'&&route[4]==='read'&&method==='POST'?await platform.markNotification(req,route[3],'SELLER',route[1]):
 route[0]==='customer'&&route[1]==='orders'&&route.length===4&&route[3]==='payment'&&method==='POST'?await payments.start(req,route[2]):
 route[0]==='customer'&&route[1]==='orders'&&route.length===4&&route[3]==='refund-request'&&method==='POST'?await payments.refundRequest(req,route[2]):
 route[0]==='admin'&&route[1]==='payments'&&route.length===4&&route[3]==='cod'&&method==='POST'?await payments.cod(req,route[2]):
 route[0]==='admin'&&route[1]==='payments'&&route.length===4&&route[3]==='simulate'&&method==='POST'?await payments.simulate(req,route[2]):
 route[0]==='admin'&&route[1]==='refunds'&&route.length===4&&route[3]==='decision'&&method==='POST'?await payments.refundDecision(req,route[2]):
 route[0]==='customer'&&route[1]==='checkout'&&route[2]==='quote'&&route.length===4&&method==='GET'?await checkout.getQuote(req,route[3]):
 route[0]==='customer'&&route[1]==='checkout'&&route[2]==='quote'&&route.length===5&&method==='POST'&&route[4]==='confirm'?await checkout.confirm(req,route[3]):
 route[0]==='customer'&&route[1]==='checkout'&&route[2]==='quote'&&route.length===5&&method==='POST'&&route[4]==='release'?await checkout.releaseQuote(req,route[3]):
 route[0]==='customer'&&route[1]==='orders'&&route.length===4&&route[3]==='cancel'&&method==='POST'?await checkout.buyerCancel(req,route[2]):
 route[0]==='sellers'&&route[2]==='finance'&&route.length===3&&method==='GET'?await finance.sellerFinance(req,route[1]):
 route[0]==='sellers'&&route[2]==='finance'&&route.length===5&&route[3]==='release'&&method==='POST'?await finance.releaseEarnings(req,route[1],route[4]):
 route[0]==='sellers'&&route[2]==='withdrawals'&&route.length===3&&method==='POST'?await finance.withdrawalRequest(req,route[1]):
 route[0]==='sellers'&&route[2]==='withdrawals'&&route.length===5&&route[4]==='cancel'&&method==='POST'?await finance.withdrawalCancel(req,route[1],route[3]):
 route[0]==='admin'&&route[1]==='withdrawals'&&route.length===4&&route[3]==='review'&&method==='POST'?await finance.withdrawalReview(req,route[2]):
 route[0]==='sellers'&&route[2]==='orders'&&route.length===3&&method==='GET'?await checkout.sellerOrders(req,route[1]):
 route[0]==='sellers'&&route[2]==='orders'&&route.length===5&&route[4]==='action'&&method==='POST'?await checkout.sellerAction(req,route[1],route[3]):
 route[0]==='customer'&&route[1]==='addresses'&&route.length===3&&method==='PATCH'?await customer.saveAddress(req,route[2]):
 route[0]==='customer'&&route[1]==='addresses'&&route.length===4&&route[3]==='remove'&&method==='POST'?await customer.removeAddress(req,route[2]):
 route[0]==='sellers'&&route[2]==='catalog'&&route.length===3&&method==='GET'?await catalog.sellerList(req,route[1]):
 route[0]==='sellers'&&route[2]==='catalog'&&route.length===3&&method==='POST'?await catalog.create(req,route[1]):
 route[0]==='sellers'&&route[2]==='catalog'&&route.length===4&&method==='PATCH'?await catalog.edit(req,route[1],route[3]):
 route[0]==='sellers'&&route[2]==='catalog'&&route.length===5&&method==='POST'&&['state','variants','inventory','images'].includes(route[4])?await ({state:catalog.state,variants:catalog.variants,inventory:catalog.inventory,images:catalog.addImage} as const)[route[4] as 'state'](req,route[1],route[3]):
 route[0]==='admin'&&route[1]==='catalog'&&route.length===4&&route[3]==='decision'&&method==='POST'?await catalog.moderate(req,route[2]):
 route[0]==='catalog'&&route[1]==='images'&&route.length===3&&method==='GET'?await catalog.image(req,route[2]):
 route[0]==='catalog'&&route.length===2&&method==='GET'?await catalog.search(req,route[1]):
 method==='GET'&&route.length===2&&route[0]==='storefronts'?await seller.storefront(route[1]):fail(404,'NOT_FOUND');
 for(const c of result.cookies||[])headers.append('Set-Cookie',c);
 log(result.status||200);return Response.json(result.body,{status:result.status||200,headers});
 }catch(e){const err=e instanceof ApiError?e:e instanceof ZodError?new ApiError(400,'INVALID_INPUT','Invalid input fields'):new ApiError(503,'UNAVAILABLE','Request unavailable. Try again later.');
 log(err.status);return Response.json({error:{code:err.code,message:err.message,requestId}},{status:err.status,headers})}}
export const GET=handle;export const POST=handle;export const PATCH=handle;export const PUT=handle;export const DELETE=handle;
