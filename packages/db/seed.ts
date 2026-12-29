import {randomBytes,scrypt} from 'node:crypto';
import {createDb} from './index';
const url=process.env.DATABASE_URL||'',pw=process.env.MP_FIXTURE_PASSWORD||'';
const u=new URL(url);
if(process.env.MP_MODE!=='development'||u.hostname!=='127.0.0.1'||u.pathname!=='/marketpro_dev'||!u.username.startsWith('marketpro_dev_owner')||pw.length<16)throw Error('Local synthetic seed only');
const db=createDb(url);
const hash=async()=>{const salt=randomBytes(16);const key=await new Promise<Buffer>((resolve,reject)=>scrypt(pw,salt,32,{N:32768,r:8,p:1,maxmem:64*1024*1024},(e,k)=>e?reject(e):resolve(k)));return 'scrypt$v1$'+salt.toString('hex')+'$'+key.toString('hex')};
const stable=(n:number)=>`10000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
async function main(){
 for(const c of ['BDT','USD','GBP','EUR','AED'])await db.currency.upsert({where:{code:c},create:{code:c,scale:2},update:{}});
 const names=['buyer1','buyer2','seller1','seller2','pending','operator','restricted','unverified'];const users:Record<string,string>={};
 for(let i=0;i<names.length;i++){const name=names[i],email=name+'@example.invalid',passwordHash=await hash(),verified=name==='unverified'?null:new Date();const user=await db.user.upsert({where:{email},create:{id:stable(1+i),email,passwordHash,displayName:'Synthetic '+name,emailVerifiedAt:verified},update:{passwordHash,emailVerifiedAt:verified,status:'ACTIVE'}});users[name]=user.id;if(['buyer1','buyer2','unverified'].includes(name))await db.customerProfile.upsert({where:{userId:user.id},create:{userId:user.id,locale:'en',currencyCode:'BDT'},update:{}})}
 await db.brand.upsert({where:{slug:'synthetic-brand'},create:{slug:'synthetic-brand',name:'Synthetic Brand'},update:{}});
 const category=await db.category.upsert({where:{slug:'fixture'},create:{id:stable(10),slug:'fixture',name:'SYNTHETIC CATEGORY'},update:{}});
 for(let i=0;i<3;i++){const n=['seller1','seller2','pending'][i],id=stable(20+i),seller=await db.seller.upsert({where:{id},create:{id,slug:'synthetic-'+n,businessName:'Synthetic '+n,businessType:'fixture',country:'BD',status:i===2?'PENDING':'APPROVED'},update:{status:i===2?'PENDING':'APPROVED'}});
 await db.sellerMember.upsert({where:{sellerId_userId:{sellerId:seller.id,userId:users[n]}},create:{sellerId:seller.id,userId:users[n],role:'OWNER'},update:{active:true}});
 if(i===2)continue;
 const product=await db.product.upsert({where:{id:stable(30+i)},create:{id:stable(30+i),sellerId:id,categoryId:category.id,slug:'fixture-item',title:'Synthetic '+n+' product',description:'QA only',status:'DRAFT',moderationState:'PENDING'},update:{}});
 const v=await db.productVariant.upsert({where:{id:stable(40+i)},create:{id:stable(40+i),productId:product.id,sellerId:id,sku:'TEST-SKU',label:'Fixture',currencyCode:'BDT',priceMinor:'12345'},update:{}});
 await db.inventory.upsert({where:{variantId:v.id},create:{variantId:v.id,sellerId:id,onHand:5,reserved:0},update:{}});
 await db.sellerWalletAccount.upsert({where:{sellerId_currencyCode:{sellerId:id,currencyCode:'BDT'}},create:{sellerId:id,currencyCode:'BDT'},update:{}})
 }
 for(const [n,perm] of [['operator','overview.read'],['operator','seller.review'],['operator','catalog.moderate'],['operator','catalog.manage'],['operator','payment.manage'],['operator','payment.refund'],['operator','commission.manage'],['operator','withdrawal.review'],['operator','finance.reconcile'],['operator','support.manage'],['operator','dispute.manage'],['operator','review.manage'],['operator','marketing.manage'],['operator','settings.manage'],['operator','orders.read'],['operator','audit.read'],['restricted','audit.read']]){
 const a=await db.admin.upsert({where:{userId:users[n]},create:{userId:users[n]},update:{active:true}});
 const r=await db.role.upsert({where:{name:'synthetic-'+n},create:{name:'synthetic-'+n},update:{}});
 const p=await db.permission.upsert({where:{code:perm},create:{code:perm},update:{}});
 await db.adminRole.upsert({where:{adminId_roleId:{adminId:a.id,roleId:r.id}},create:{adminId:a.id,roleId:r.id},update:{}});
 await db.rolePermission.upsert({where:{roleId_permissionId:{roleId:r.id,permissionId:p.id}},create:{roleId:r.id,permissionId:p.id},update:{}})
 }
 for(const [index,country,region,currencyCode] of [[0,'BD','Synthetic region','BDT'],[1,'US','Synthetic zone','USD']] as const){
 const zone=await db.shippingZone.upsert({where:{id:stable(60+index)},create:{id:stable(60+index),country,region,active:true},update:{}});
 await db.shippingRate.upsert({where:{id:stable(62+index)},create:{id:stable(62+index),zoneId:zone.id,currencyCode,method:'LOCAL_COD_SIMULATION',kind:'FLAT',rateMinor:'500',freeThresholdMinor:'1000000'},update:{}});
 await db.taxRule.upsert({where:{id:stable(64+index)},create:{id:stable(64+index),country,region,rateBps:500,displayMode:'EXCLUSIVE',effectiveFrom:new Date('2020-01-01T00:00:00Z')},update:{}});
 }
 await db.coupon.upsert({where:{scopeKey_code:{scopeKey:'platform',code:'QA10'}},create:{scopeKey:'platform',code:'QA10',kind:'PERCENT',rateBps:1000,startsAt:new Date('2020-01-01T00:00:00Z'),endsAt:new Date('2099-01-01T00:00:00Z'),usageLimit:100},update:{}});
 for(const currencyCode of ['BDT','USD','GBP','EUR','AED'])for(const [code,kind] of [['LOCAL_SIM_CASH_CLEARING','ASSET'],['LOCAL_SIM_ORDER_FUNDS','LIABILITY'],['LOCAL_COMMISSION_REVENUE','REVENUE'],['LOCAL_TAX_LIABILITY','LIABILITY'],['LOCAL_SHIPPING_LIABILITY','LIABILITY'],['LOCAL_PROMO_EXPENSE','EXPENSE']])await db.ledgerAccount.upsert({where:{code_currencyCode:{code,currencyCode}},create:{code,kind,currencyCode},update:{}});
 for(const [i,sellerId,rateBps] of [[0,null,1000],[1,stable(20),800],[2,stable(21),1200]] as const)await db.commissionRule.upsert({where:{id:stable(80+i)},create:{id:stable(80+i),sellerId,rateBps,base:'MERCHANDISE_NET_SELLER_DISCOUNT_EXCL_TAX_SHIPPING',effectiveFrom:new Date('2020-01-01T00:00:00Z')},update:{}});
 console.log('PASS synthetic seed: currencies, 8 identities, 3 seller statuses/memberships, 2 isolated SKU/inventory fixtures, 2 operator scopes, no real records.');
}
main().finally(()=>db.$disconnect());
