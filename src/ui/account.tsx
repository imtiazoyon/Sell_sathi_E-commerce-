import {isPrivateAI} from '../core/ai-provider.js';
import {createRoot,type Root} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {type ReactNode} from 'react';
import {type AuthMode,type AuthTask,type AccountRole} from '../customer/account';
import {type Order,orderActions,orderState,orderLabel,orderTime,orderAmount,orderUpdates,itemCaption} from '../customer/orders';
export {authTask,authSubmission,accountIdentity} from '../customer/account';
export {decodeOrders,orderActions,orderState,orderLabel,orderTime,orderAmount,itemCaption} from '../customer/orders';
const money=(n:number)=>'৳'+n.toLocaleString('en-BD');
function Password({name,label,autoComplete='new-password'}:{name:string;label:string;autoComplete?:string}){
 // Own the wrapper in React: the existing legacy password-eye observer can
 // mask/paint it without moving any React-managed node or adding duplicates.
 return <div className="password-eye-field"><label>{label}<input name={name} type="password" autoComplete={autoComplete} minLength={8} maxLength={128} required/></label><button className="password-eye" type="button" aria-label="Show password" title="Show password" aria-pressed="false" onClick={e=>{e.preventDefault();e.stopPropagation();const b=e.currentTarget,i=b.parentElement?.querySelector('input');if(!i||i.disabled)return;const start=i.selectionStart,end=i.selectionEnd,show=i.type==='password';i.type=show?'text':'password';if(start!==null&&end!==null)i.setSelectionRange(start,end);b.setAttribute('aria-pressed',String(show));b.setAttribute('aria-label',show?'Hide password':'Show password');b.title=show?'Hide password':'Show password';}}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/><path className="password-eye-slash" d="M3 3l18 18"/></svg></button></div>
}
const Email=()=> <label>Email address<input name="email" type="email" autoComplete="email" maxLength={254} placeholder="Your email address" required/></label>;
const Back=()=> <button className="auth-text" data-auth-mode="login" type="button">Back to sign in</button>;
const Form=({task,button,children}:{task:AuthTask;button:string;children:ReactNode})=><form className="form account-form" data-form={task} onSubmitCapture={e=>{e.currentTarget.querySelectorAll<HTMLInputElement>('.password-eye-field input').forEach(i=>{i.type='password';const b=i.closest('.password-eye-field')?.querySelector('button');if(b){b.setAttribute('aria-pressed','false');b.setAttribute('aria-label','Show password');b.title='Show password'}})}}>{children}<button className="primary" type="submit">{button}</button></form>;
function Portal({title,subtitle,notice,children}:{title:string;subtitle:string;notice:string;children:ReactNode}){
 return <section className="portal panel auth-portal"><div className="auth-brand"><span className="auth-mark">S</span><small>SALESSATHI MARKET</small></div><h1>{title}</h1><p className="muted">{subtitle}</p>{notice&&<div className="callout" role="status">{notice}</div>}{children}</section>
}
type Login={mode:AuthMode;notice:string;recovery:boolean};
function LoginView({mode,notice,recovery}:Login){
 if(recovery)return <Portal title="Set a new password" subtitle="Choose a new password for your account." notice={notice}><Form task="account-reset" button="Save new password"><Password name="password" label="New password"/><Password name="confirm" label="Confirm password"/></Form></Portal>;
 if(mode==='register')return <Portal title="Create your account" subtitle="Register and verify your email to start shopping." notice={notice}><Form task="account-register" button="Create account"><label>Full name<input name="name" autoComplete="name" maxLength={100} required/></label><Email/><Password name="password" label="Password"/><Password name="confirm" label="Confirm password"/></Form><Back/></Portal>;
 if(mode==='forgot'||mode==='resend')return <Portal title={mode==='forgot'?'Reset your password':'Resend verification'} subtitle="Enter the email address linked to your account." notice={notice}><Form task={mode==='forgot'?'account-forgot':'account-resend'} button={mode==='forgot'?'Send reset link':'Send verification link'}><Email/></Form><Back/></Portal>;
 return <Portal title="Customer login" subtitle="Welcome back. Sign in to your SalesSathi Market account." notice={notice}><Form task="account-login" button="Sign in"><Email/><Password name="password" label="Password" autoComplete="current-password"/></Form><div className="auth-links"><button className="auth-text" data-auth-mode="forgot">Forgot password?</button><button className="auth-text" data-auth-mode="resend">Resend verification</button></div><div className="auth-register"><span>New to SalesSathi Market?</span><button className="secondary" data-auth-mode="register">Create account</button></div></Portal>
}
const steps=['pending','confirmed','packed','shipped','delivered'];
function Timeline({o}:{o:Order}){
 if(!o.fulfillment_events.length)return null;const end=steps.indexOf(orderState(o));
 return <>{end>=0&&<ol className="fulfillment-steps" aria-label="Order tracking">{steps.map((s,i)=><li key={s} className={i<=end?'done':''} aria-current={i===end?'step':undefined}>{orderLabel(s)}</li>)}</ol>}<details className="order-delivery order-history"><summary>Order updates ({o.fulfillment_events.length})</summary><ol>{o.fulfillment_events.map((e,i)=><li key={i}><strong>{orderLabel(e.event)}</strong> <time>{orderTime(e.at)}</time></li>)}</ol></details></>
}
function Delivery({o}:{o:Order}){
 const a=o.delivery_address;if(!a)return null;
 return <details className="order-delivery"><summary>Delivery details · {o.payment_method==='online_preview'?'Online payment simulation':'Cash on delivery'}</summary><p>{a.name} · {a.phone}</p><p>{[a.street,a.area,a.district,a.postal].filter(Boolean).join(', ')}</p>{a.notes&&<p>Notes: {a.notes}</p>}<small>No actual shipment or payment.</small></details>
}
function Orders({orders,role}:{orders:Order[]|null;role:AccountRole}){
 if(!orders)return <p className="muted" role="status">Order data unavailable. Use Refresh orders.</p>;
 if(!orders.length)return <p className="muted">No orders yet.</p>;
 const entries=orderUpdates(orders),attention=orders.filter(o=>o.fulfillment_version===1&&['pending','return_requested'].includes(orderState(o))).length;
 return <>{entries.length>0&&<section className="order-updates"><div className="order-updates-head"><h3>Order updates</h3>{role==='admin'&&<span className="pill">{attention} need action</span>}</div><p className="muted">Updates appear here while viewing orders. No SMS, email or push is sent.</p><ul>{entries.map((e,i)=><li key={i}><span>Order #{e.id} · {orderLabel(e.event)}</span><time>{orderTime(e.at)}</time></li>)}</ul></section>}
 {orders.map(o=>{const s=orderState(o);return <article key={o.id} className="order fulfillment-order"><div><b>Order #{o.id}</b> <span className={'pill '+(['confirmed','delivered'].includes(s)?'success':'')}>{o.fulfillment_version===1?orderLabel(s):s}</span>{o.source_channel==='chat_ai'&&<small className="pill">AI-assisted order</small>}{role==='admin'&&o.buyer_name&&<p className="muted">Buyer: {o.buyer_name}</p>}<p className="muted">{o.items.map(i=>itemCaption(i)+' × '+i.quantity).join(', ')}</p>
 {o.fulfillment_version===1&&<p>Subtotal {money(o.total)}{o.discount_amount>0?' · Coupon '+o.coupon_code+' −'+money(o.discount_amount):''} · Delivery {money(o.delivery_fee)}</p>}
 <p><strong>{money(orderAmount(o))}</strong> · {o.paid?'Payment simulated':'Not paid'}{o.refund_status==='pending_preview'?' · Refund pending':o.refund_status==='refunded_preview'?' · Refund recorded':''}</p>{o.tracking_number&&<p className="order-track"><strong>Tracking:</strong> {o.tracking_number} · {o.courier_name}</p>}<Delivery o={o}/><Timeline o={o}/></div><div className="row order-actions">{orderActions(o,role).map(b=><button key={b.action} type="button" data-order={o.id} data-action={b.action} className={b.danger?'danger':undefined}>{b.label}</button>)}</div></article>})}</>
}
type Account={role:AccountRole;name:string;email:string;orders:Order[]|null};
function AccountView({role,name,email,orders}:Account){
 return <><div className="panel"><h1>My account</h1><h2>{name}</h2><p className="muted">{email} · Verified email</p>{isPrivateAI()&&<p className="muted" style={{fontSize:12}}>Connected to the shared database. Use fictional details; changes may be visible on the other website.</p>}<div className="row"><button className="secondary" data-nav={role==='admin'?'admin':'wishlist'}>{role==='admin'?'Seller Center':'Wishlist'}</button><button className="danger" data-logout>Logout</button></div></div>{role==='buyer'&&<div data-saved-address-panel-host/>}<div className="panel"><div className="section-head"><h2>My orders</h2><button data-refresh>Refresh orders</button></div><p className="muted">Recorded orders are simulated; no actual payment or shipment.</p><Orders role={role} orders={orders}/></div></>
}
let root:Root|null=null,host:HTMLElement|null=null;
export function unmountAccount(){if(root){root.unmount();root=null;host=null}}
export function paintLogin(el:HTMLElement,v:Login){if(host!==el||!root){unmountAccount();root=createRoot(el);host=el}const r=root;flushSync(()=>r.render(<LoginView key={v.recovery?'recovery':v.mode+':'+v.notice} {...v}/>))}
export function paintAccount(el:HTMLElement,v:Account,identity:string){if(host!==el||!root){unmountAccount();root=createRoot(el);host=el}const r=root;flushSync(()=>r.render(<AccountView key={identity} {...v}/>))}
let orderRoot:Root|null=null,orderHost:HTMLElement|null=null;
export function unmountOrders(){if(orderRoot){orderRoot.unmount();orderRoot=null;orderHost=null}}
export function paintOrders(el:HTMLElement,orders:Order[]|null,role:AccountRole){if(orderHost!==el||!orderRoot){unmountOrders();orderRoot=createRoot(el);orderHost=el}const r=orderRoot;flushSync(()=>r.render(<Orders orders={orders} role={role}/>))}
