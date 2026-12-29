import {createDb} from './index';
const url=new URL(process.env.DATABASE_URL||'');
if(process.env.MP_MODE!=='development'||url.hostname!=='127.0.0.1'||url.pathname!=='/marketpro_dev'||url.username!=='marketpro_dev_owner')throw Error('Synthetic preview only');
const db=createDb(url.toString());const id=(n:number)=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
try{await db.$transaction(async tx=>{
 if(await tx.order.count()!==0||await tx.product.count()!==2||await tx.user.count()!==8)throw Error('Fresh fixture database required');
 for(const i of [0,1]){
  await tx.seller.update({where:{id:id(20+i)},data:{publicName:'Synthetic preview store '+(i+1),storefrontPublished:true}});
  await tx.product.update({where:{id:id(30+i)},data:{title:'Synthetic preview product '+(i+1),status:'ACTIVE',moderationState:'APPROVED'}});
 }
 await tx.address.create({data:{userId:id(1),label:'Synthetic QA address',country:'BD',region:'Synthetic region',city:'Synthetic city',addressLine:'Local fixture only'}});
});console.log('PASS explicit preview-only two published synthetic offers and one synthetic address; no orders or payments');}finally{await db.$disconnect()}
