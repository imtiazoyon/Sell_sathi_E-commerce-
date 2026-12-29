import {runtimeDb} from '@marketpro/db';
import {Register,SellerRegister,Login,Verify,EmailAction,Reset,Refresh,Logout,ProfileUpdate,uuid,type Audience,type ClientType} from '@marketpro/contracts';
import {digest,opaque,hashPassword,checkPassword,context,publicContext,devMail,rate,cookie,cookieName,authCookies,clearCookies,infer,fail,readJSON} from './security';
import {z} from 'zod';
const db=runtimeDb;const now=()=>new Date();
type Result={body:unknown,status?:number,cookies?:string[]};
const generic={accepted:true};
const safeUser=(u:{id:string;email:string;displayName:string;emailVerifiedAt:Date|null})=>({id:u.id,email:u.email,displayName:u.displayName,verified:!!u.emailVerifiedAt});
const validUser=(u:{status:string;emailVerifiedAt:Date|null}|null)=>u?.status==='ACTIVE'&&!!u.emailVerifiedAt;
const synthetic=(email:string)=>{if(!email.endsWith('@example.invalid'))fail(422,'SYNTHETIC_EMAIL_ONLY','Local development only; use example.invalid test addresses')};
async function challenge(userId:string,email:string,purpose:'VERIFY'|'RECOVER'){
 const raw=opaque();
 await db().$transaction(async tx=>{await tx.$queryRaw`SELECT id FROM "User" WHERE id=${userId}::uuid FOR UPDATE`;await tx.authChallenge.updateMany({where:{userId,purpose,consumedAt:null},data:{consumedAt:now()}});const row=await tx.authChallenge.create({data:{userId,purpose,tokenHash:digest(raw),expiresAt:now()},select:{id:true}});await tx.$executeRaw`UPDATE "AuthChallenge" SET "expiresAt"=clock_timestamp()+make_interval(secs=>${purpose==='VERIFY'?3600:900}) WHERE id=${row.id}::uuid`});
 await devMail(email,purpose,raw)
}
async function roles(userId:string,audience:Audience){
 if(audience==='CUSTOMER'){const p=await db().customerProfile.findUnique({where:{userId},select:{locale:true,currencyCode:true}});return p?{profile:p}:null}
 if(audience==='SELLER'){const [m,applicant]=await Promise.all([db().sellerMember.findMany({where:{userId,active:true},select:{role:true,seller:{select:{id:true,slug:true,businessName:true,status:true}}}}),db().sellerApplicant.findUnique({where:{userId},select:{id:true,sellerId:true}})]);return m.length||applicant?{memberships:m,applicant:applicant?{enrolled:true,submitted:!!applicant.sellerId}:null}:null}
 const a=await db().admin.findUnique({where:{userId},select:{active:true,backAdminRoleAdmin:{select:{role:{select:{backRolePermissionRole:{select:{permission:{select:{code:true}}}}}}}}}});if(!a?.active)return null;
 const permissions=[...new Set(a.backAdminRoleAdmin.flatMap(r=>r.role.backRolePermissionRole.map(x=>x.permission.code)))];return permissions.length?{permissions}:null
}
async function loginEvent(userId:string|null,subject:string,audience:Audience,result:string){await db().loginEvent.create({data:{userId,subjectHash:digest(subject),audience,result}})}
export async function register(req:Request):Promise<Result>{
 publicContext(req);const b=Register.parse(await readJSON(req));synthetic(b.email);await rate('register-global','all',100,60);await rate('register',b.email,4,900);
 const passwordHash=await hashPassword(b.password);
 let created:{id:string;email:string}|null=null;
 try{created=await db().$transaction(async tx=>{const exist=await tx.user.findUnique({where:{email:b.email},select:{id:true}});if(exist)return null;
 const u=await tx.user.create({data:{email:b.email,passwordHash,displayName:b.name},select:{id:true,email:true}});await tx.customerProfile.create({data:{userId:u.id,locale:b.locale,currencyCode:'BDT'}});return u})}catch(e:any){if(e?.code!=='P2002')throw e}
 if(created)await challenge(created.id,created.email,'VERIFY');
 return {body:{verificationPending:true},status:202}
}
export async function registerSeller(req:Request):Promise<Result>{
 context(req,'SELLER','WEB');const b=SellerRegister.parse(await readJSON(req));synthetic(b.email);await rate('seller-register-global','all',100,60);await rate('seller-register',b.email,4,900);
 const passwordHash=await hashPassword(b.password);let created:{id:string;email:string}|null=null;
 try{created=await db().$transaction(async tx=>{if(await tx.user.findUnique({where:{email:b.email},select:{id:true}}))return null;
 const u=await tx.user.create({data:{email:b.email,passwordHash,displayName:b.name},select:{id:true,email:true}});await tx.sellerApplicant.create({data:{userId:u.id}});return u})}catch(e:any){if(e?.code!=='P2002')throw e}
 if(created)await challenge(created.id,created.email,'VERIFY');
 return {body:{verificationPending:true,synthetic:true},status:202}
}
export async function resend(req:Request,purpose:'VERIFY'|'RECOVER'):Promise<Result>{
 publicContext(req);const b=EmailAction.parse(await readJSON(req));synthetic(b.email);await rate(purpose+'-global','all',120,60);await rate(purpose,b.email,4,900);
 const u=await db().user.findUnique({where:{email:b.email},select:{id:true,email:true,status:true,emailVerifiedAt:true}});
 if(u?.status==='ACTIVE'&&(purpose==='VERIFY'?!u.emailVerifiedAt:!!u.emailVerifiedAt))await challenge(u.id,u.email,purpose);
 return {body:generic,status:202}
}
export async function verify(req:Request):Promise<Result>{
 publicContext(req);const b=Verify.parse(await readJSON(req));await rate('verify-global','all',150,60);await rate('verify',digest(b.token),8,900);
 const ok=await db().$transaction(async tx=>{const c=await tx.authChallenge.findUnique({where:{tokenHash:digest(b.token)},include:{user:{select:{status:true}}}});
 if(!c||c.purpose!=='VERIFY'||c.consumedAt||c.user.status!=='ACTIVE')return false;
 const consumed=await tx.$queryRaw<{id:string}[]>`UPDATE "AuthChallenge" SET "consumedAt"=clock_timestamp() WHERE id=${c.id}::uuid AND "consumedAt" IS NULL AND "expiresAt">clock_timestamp() RETURNING id`;if(consumed.length!==1)return false;await tx.user.update({where:{id:c.userId},data:{emailVerifiedAt:now()}});return true});
 if(!ok)fail(400,'TOKEN_INVALID','Verification token expired or already used');return {body:{verified:true}}
}
export async function reset(req:Request):Promise<Result>{
 publicContext(req);const b=Reset.parse(await readJSON(req));await rate('reset-global','all',100,60);await rate('reset',digest(b.token),6,900);
 const passwordHash=await hashPassword(b.password);
 const ok=await db().$transaction(async tx=>{const c=await tx.authChallenge.findUnique({where:{tokenHash:digest(b.token)},include:{user:{select:{status:true,emailVerifiedAt:true}}}});
 if(!c||c.purpose!=='RECOVER'||c.consumedAt||!validUser(c.user))return false;
 const consumed=await tx.$queryRaw<{id:string}[]>`UPDATE "AuthChallenge" SET "consumedAt"=clock_timestamp() WHERE id=${c.id}::uuid AND "consumedAt" IS NULL AND "expiresAt">clock_timestamp() RETURNING id`;if(consumed.length!==1)return false;
 await tx.user.update({where:{id:c.userId},data:{passwordHash}});await tx.authChallenge.updateMany({where:{userId:c.userId,purpose:'RECOVER',consumedAt:null},data:{consumedAt:now()}});await tx.session.updateMany({where:{userId:c.userId,revokedAt:null},data:{revokedAt:now()}});await tx.auditLog.create({data:{actorId:c.userId,role:'ACCOUNT',scope:'auth',action:'PASSWORD_RESET',result:'SUCCESS'}});return true});
 if(!ok)fail(400,'TOKEN_INVALID','Recovery token expired or already used');return {body:{reset:true}}
}
export async function login(req:Request):Promise<Result>{
 const b=Login.parse(await readJSON(req));context(req,b.audience,b.clientType);synthetic(b.email);await rate('login-global','all',180,60);await rate('login',b.email,12,300);
 const u=await db().user.findUnique({where:{email:b.email}});
 const pass=await checkPassword(b.password,u?.passwordHash);
 if(!u||!pass||!validUser(u)){await loginEvent(u?.id||null,b.email,b.audience,'DENIED');return fail(401,'LOGIN_DENIED','Invalid credentials or account not verified')}
 const grants=await roles(u!.id,b.audience);if(!grants){await loginEvent(u!.id,b.email,b.audience,'ROLE_DENIED');return fail(403,'ROLE_DENIED','This account cannot access the selected workspace')}
 const access=opaque(),refresh=opaque();
 await db().$transaction(async tx=>{const row=await tx.session.create({data:{userId:u!.id,audience:b.audience,clientType:b.clientType,accessHash:digest(access),refreshHash:digest(refresh),accessExpiresAt:now(),refreshExpiresAt:now()},select:{id:true}});await tx.$executeRaw`UPDATE "Session" SET "accessExpiresAt"=clock_timestamp()+interval '15 minutes',"refreshExpiresAt"=clock_timestamp()+interval '7 days' WHERE id=${row.id}::uuid`});
 await loginEvent(u!.id,b.email,b.audience,'SUCCESS');
 const profile={user:safeUser(u!),audience:b.audience,...grants,expiresIn:900};
 return b.clientType==='MOBILE'?{body:{...profile,accessToken:access,refreshToken:refresh}}:{body:profile,cookies:authCookies(b.audience,access,refresh)}
}
export async function authenticate(req:Request){
 const c=infer(req);if(!c.access)fail(401,'SESSION_REQUIRED');await rate('access-global','all',600,60);await rate('access',digest(c.access!),120,60);
 const hash=digest(c.access!);const eligible=await db().$queryRaw<{id:string}[]>`SELECT id FROM "Session" WHERE "accessHash"=${hash} AND "audience"=${c.audience} AND "clientType"=${c.client} AND "revokedAt" IS NULL AND "accessExpiresAt">clock_timestamp() AND "refreshExpiresAt">clock_timestamp()`;if(eligible.length!==1)return fail(401,'SESSION_EXPIRED');
 const session=await db().session.findUnique({where:{id:eligible[0].id},include:{user:true}});
 if(!session||session.accessHash!==hash||session.revokedAt||session.audience!==c.audience||session.clientType!==c.client||!validUser(session.user))return fail(401,'SESSION_EXPIRED');
 const grants=await roles(session.userId,c.audience);if(!grants)return fail(403,'ROLE_DENIED');
 return {session,user:session.user,audience:c.audience,client:c.client,grants}
}
export async function me(req:Request):Promise<Result>{const a=await authenticate(req);return {body:{user:safeUser(a.user),audience:a.audience,...a.grants}}}
export async function refresh(req:Request):Promise<Result>{
 const b=Refresh.parse(await readJSON(req));context(req,b.audience,b.clientType);if(b.clientType==='WEB'&&b.refreshToken)fail(400,'COOKIE_ONLY');
 const raw=b.clientType==='MOBILE'?b.refreshToken:cookie(req,cookieName(b.audience,'refresh'));if(!raw)return fail(401,'SESSION_REQUIRED');
 const hash=digest(raw!);await rate('refresh-global','all',180,60);await rate('refresh',hash,12,300);const access=opaque(),next=opaque();
 // Return denial rather than throw inside tx so detected refresh reuse revocation commits.
 const result=await db().$transaction(async tx=>{
 const s=await tx.session.findUnique({where:{refreshHash:hash},include:{user:true}});
 if(!s){const used=await tx.sessionRefreshUse.findUnique({where:{tokenHash:hash},include:{session:true}});if(used&&used.session.audience===b.audience&&used.session.clientType===b.clientType)await tx.session.updateMany({where:{id:used.sessionId,revokedAt:null},data:{revokedAt:now()}});return null;}
 if(s.revokedAt||s.audience!==b.audience||s.clientType!==b.clientType||!validUser(s.user))return null;
 const remaining=await tx.$queryRaw<{ttl:number}[]>`SELECT floor(extract(epoch FROM ("refreshExpiresAt"-clock_timestamp())))::int AS ttl FROM "Session" WHERE id=${s.id}::uuid AND "refreshExpiresAt">clock_timestamp()`;if(!remaining.length||remaining[0].ttl<=0)return null;
 const updated=await tx.session.updateMany({where:{id:s.id,refreshHash:hash,version:s.version,revokedAt:null},data:{accessHash:digest(access),refreshHash:digest(next),version:{increment:1}}});
 if(updated.count!==1){await tx.session.updateMany({where:{id:s.id,revokedAt:null},data:{revokedAt:now()}});return null}
 await tx.$executeRaw`UPDATE "Session" SET "accessExpiresAt"=least("refreshExpiresAt",clock_timestamp()+interval '15 minutes') WHERE id=${s.id}::uuid`;await tx.sessionRefreshUse.create({data:{sessionId:s.id,tokenHash:hash}});return {userId:s.userId,ttl:remaining[0].ttl,id:s.id}
 });
 if(!result)return fail(401,'SESSION_EXPIRED');const grants=await roles(result.userId,b.audience);if(!grants){await db().session.updateMany({where:{id:result.id},data:{revokedAt:now()}});return fail(403,'ROLE_DENIED')}
 return b.clientType==='MOBILE'?{body:{accessToken:access,refreshToken:next,expiresIn:900}}:{body:{expiresIn:900},cookies:authCookies(b.audience,access,next,Math.min(7*86400,result.ttl))}
}
export async function logout(req:Request):Promise<Result>{
 const b=Logout.parse(await readJSON(req));context(req,b.audience,b.clientType);
 let hash:string|undefined,kind:'accessHash'|'refreshHash'='accessHash';
 if(b.clientType==='MOBILE'){const bearer=req.headers.get('authorization');const m=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(bearer||'');if(b.refreshToken){hash=digest(b.refreshToken);kind='refreshHash'}else if(m)hash=digest(m[1])}
 else{if(b.refreshToken)fail(400,'COOKIE_ONLY');const value=cookie(req,cookieName(b.audience,'refresh'));if(value){hash=digest(value);kind='refreshHash'}}
 if(hash){const n=await db().session.updateMany({where:{[kind]:hash,audience:b.audience,clientType:b.clientType,revokedAt:null},data:{revokedAt:now()}});if(n.count===0&&kind==='refreshHash'){const used=await db().sessionRefreshUse.findUnique({where:{tokenHash:hash},include:{session:true}});if(used?.session.audience===b.audience&&used.session.clientType===b.clientType)await db().session.updateMany({where:{id:used.sessionId,revokedAt:null},data:{revokedAt:now()}})}}
 return {body:{loggedOut:true},cookies:b.clientType==='WEB'?clearCookies(b.audience):undefined}
}
export async function sellerScope(req:Request,id:string):Promise<Result>{
 const a=await authenticate(req);if(a.audience!=='SELLER')fail(403,'SELLER_REQUIRED');const sellerId=uuid.parse(id);
 // Membership is checked *again* in the same transaction that sets tenant scope, before any tenant read.
 const result=await db().$transaction(async tx=>{
 const m=await tx.sellerMember.findUnique({where:{sellerId_userId:{sellerId,userId:a.user.id}},select:{active:true,role:true,seller:{select:{id:true,slug:true,status:true,businessName:true}}}});
 if(!m?.active)return null;
 if(m.seller.status!=='APPROVED')return {seller:m.seller,role:m.role,approved:false,products:[]};
 await tx.$queryRaw`SELECT set_config('marketpro.seller_id',${sellerId},true)`;
 const rows=await tx.product.findMany({where:{sellerId},select:{id:true,title:true,status:true},orderBy:{createdAt:'desc'},take:20});return {seller:m.seller,role:m.role,approved:true,products:rows}
 });if(!result){await db().auditLog.create({data:{actorId:a.user.id,role:a.audience,scope:'seller',action:'SCOPE_DENIED',result:'DENIED'}});return fail(404,'SCOPE_UNAVAILABLE')}return {body:result}
}
export async function adminScope(req:Request):Promise<Result>{
 const a=await authenticate(req);if(a.audience!=='ADMIN'||!('permissions' in a.grants)||!a.grants.permissions?.includes('overview.read')){await db().auditLog.create({data:{actorId:a.user.id,role:a.audience,scope:'admin',action:'PERMISSION_DENIED',result:'DENIED'}});return fail(403,'ADMIN_PERMISSION_REQUIRED')}
 return {body:{authorized:true,permissions:a.grants.permissions}}
}
