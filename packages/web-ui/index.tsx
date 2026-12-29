import React from 'react';
import Link from 'next/link';
import {color,radius,size} from '@marketpro/design';
import {sellerSections,adminSections,products} from '@marketpro/prototype';
type Section = readonly [string,string,string];
export type Audience='seller'|'admin';
export const sections=(role:Audience):readonly Section[]=>role==='seller'?sellerSections:adminSections;
export const defaultSection=(role:Audience)=>role==='seller'?'dashboard':'overview';
const paths:Record<string,string>={
 dashboard:'M3 3h7v7H3z M14 3h7v4h-7z M3 14h7v7H3z M14 11h7v10h-7z',
 onboarding:'M5 3h10l4 4v14H5z M15 3v5h4 M8 12h8 M8 16h8',
 verification:'M12 3l8 4v6c0 4-3 7-8 9-5-2-8-5-8-9V7z M8 12l3 3 5-6',
 profile:'M4 20v-3a5 5 0 015-5h6a5 5 0 015 5v3 M12 9a3 3 0 100-6 3 3 0 000 6z',
 products:'M4 7l8-4 8 4v10l-8 4-8-4z M4 7l8 4 8-4 M12 11v10',
 inventory:'M4 4h16v16H4z M4 9h16 M4 14h16',
 orders:'M6 3h12l2 18H4z M9 8V5 M15 8V5 M8 13h8 M8 17h8',
 analytics:'M4 20V4 M4 20h16 M7 15l4-5 4 2 5-6',
 wallet:'M4 6h15v14H4z M4 6l12-3v3 M14 10h7v6h-7z',
 withdrawals:'M12 20V4 M6 10l6-6 6 6 M4 20h16',
 payouts:'M4 6h16v12H4z M4 10h16 M7 15h4',
 support:'M4 5h16v12H9l-5 4z M8 10h8 M8 13h5',
 sellers:'M3 9l3-5h12l3 5 M4 9v11h16V9 M9 20v-7h6v7',
 finance:'M5 20V4h14v16z M8 8h8 M8 12h8 M8 16h4',
 reconciliation:'M4 7h16 M4 12h16 M4 17h16 M8 5v4 M16 10v4',
 categories:'M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z',
 marketing:'M3 9l16-5v16L3 15z M7 15l2 5 M19 9l2 1v4l-2 1',
 disputes:'M12 4l9 16H3z M12 9v4 M12 16h.01',
 reviews:'M12 3l3 6 6 .9-4.5 4.3 1 6.3-5.5-3-5.5 3 1-6.3L3 9.9 9 9z',
 settings:'M4 7h16 M4 12h16 M4 17h16 M8 5v4 M15 10v4 M10 15v4',
 security:'M6 11h12v10H6z M8 11V7a4 4 0 118 0v4 M12 14v4',
 audit:'M5 4h14v16H5z M8 8h8 M8 12h8 M8 16h5'};
function NavIcon({name}:{name:string}){return <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name==='overview'?'dashboard':name]||paths.audit}/></svg>}
const theme={...Object.fromEntries(Object.entries(color).map(([k,v])=>['--'+k,v])),'--card-radius':radius.card+'px','--touch-min':size.touchPreferred+'px'} as React.CSSProperties;
export function Pill({children,tone='neutral'}:{children:React.ReactNode;tone?:'neutral'|'ok'|'pending'}){return <span className={'mp-pill '+tone}>{children}</span>}
export function Card({title,subtitle,children}:{title:string;subtitle?:string;children:React.ReactNode}){return <section className="mp-card"><h2>{title}</h2>{subtitle&&<p className="mp-muted">{subtitle}</p>}{children}</section>}
export function Empty({title='No connected records',description='This design preview is not connected to the marketplace database.'}:{title?:string;description?:string}){return <div className="mp-empty" role="status"><span className="mp-empty-icon" aria-hidden="true">◇</span><h3>{title}</h3><p>{description}</p></div>}
export function Loading(){return <div role="status" aria-label="Loading preview" className="mp-loading"><div/><div/><div/><span>Loading preview…</span></div>}
export function Button({children,disabled=false}:{children:React.ReactNode;disabled?:boolean}){return <button type="button" className="mp-button" disabled={disabled}>{children}</button>}
function Sidebar({role,section}:{role:Audience;section:string}){return <nav aria-label={role+' navigation'} className="mp-nav">{sections(role).map(([key,title])=><Link key={key} href={'/'+key} aria-current={section===key?'page':undefined} className={'mp-nav-item '+(section===key?'active':'')}><span aria-hidden="true" className="mp-nav-icon"><NavIcon name={key}/></span>{title}</Link>)}</nav>}
export function Shell({role,section,children}:{role:Audience;section:string;children:React.ReactNode}){const item=sections(role).find(x=>x[0]===section);return <div className="mp-shell" style={theme}><a href="#main-content" className="mp-skip">Skip to main content</a><aside className="mp-sidebar"><Link href={'/'+defaultSection(role)} className="mp-brand"><span className="mp-mark">S</span><span>SalesSathi <small>MARKETPRO / {role.toUpperCase()}</small></span></Link><p className="mp-side-label">{role==='seller'?'SELLER WORKSPACE':'MARKETPLACE OPERATOR'}</p><Sidebar role={role} section={section}/><footer className="mp-side-footer"><span className="mp-avatar" aria-hidden="true">{role==='seller'?'SN':'OP'}</span><div><strong>{role==='seller'?'Seller preview':'Operator preview'}</strong><small>Local fixture · no login</small></div></footer></aside><div className="mp-main"><header className="mp-header"><div><strong>SalesSathi MarketPro</strong><small>{role==='seller'?'Seller workspace':'Admin dashboard'}</small></div><Link href="/login" className="mp-session-link">Local sign-in</Link><Pill>Design preview</Pill></header><details className="mp-mobile-nav"><summary>Menu · {item?.[1]||'Overview'}</summary><Sidebar role={role} section={section}/></details><main id="main-content" tabIndex={-1}><div className="mp-breadcrumb">{role==='seller'?'Workspace':'Administration'} <span aria-hidden="true">/</span> {item?.[1]||'Overview'}</div><div className="mp-preview" role="note"><strong>Prototype only</strong><span>Illustrative business content. Local test sign-in is separate; no real balances, transactions or settings changes.</span></div>{children}</main><footer className="mp-footer">SalesSathi MarketPro · Phase 2 design system · No production connection</footer></div></div>}
const metrics=(role:Audience)=>role==='seller'?[['Net sales','No sales source'],['Open orders','No order source'],['Available balance','No ledger source'],['Low stock','No inventory source']]:[['GMV','No payment source'],['Platform commission','No ledger source'],['Active sellers','No seller source'],['Pending payouts','No payout source']];
const rows=(role:Audience)=>role==='seller'?[['Draft listing','Catalog editor','Prototype'],['Inventory movement','Stock adjustment','Prototype'],['Assigned suborder','Fulfillment','Prototype']]:[['Seller application','Verification','Prototype'],['Product moderation','Catalog quality','Prototype'],['Withdrawal request','Finance','Prototype']];
function Table({columns,items}:{columns:string[];items:string[][]}){return <div className="mp-table-wrap" tabIndex={0} aria-label="Scrollable preview table"><table><thead><tr>{columns.map(c=><th scope="col" key={c}>{c}</th>)}</tr></thead><tbody>{items.map((row,i)=><tr key={i}>{row.map((v,j)=><td key={j}>{j===row.length-1?<Pill>{v}</Pill>:v}</td>)}</tr>)}</tbody></table></div>}
export function Page({role,section}:{role:Audience;section:string}){const item=sections(role).find(x=>x[0]===section)||sections(role)[0]!;const isDash=item[0]===defaultSection(role);let title=item[1],desc=item[2];if(isDash)return <><div className="mp-pagehead"><div><p className="mp-kicker">WORKSPACE OVERVIEW</p><h1>{role==='seller'?'Your store, at a glance.':'Marketplace overview.'}</h1><p>{desc}. All figures intentionally blank until a verified data source is connected.</p></div><Button disabled>Refresh data · unavailable</Button></div><div className="mp-metrics">{metrics(role).map(([name,note])=><Card key={name} title={name}><strong className="mp-value">—</strong><span className="mp-muted">{note}</span></Card>)}</div><div className="mp-panels"><Card title={role==='seller'?'Sales performance':'Commerce performance'} subtitle="Chart empty state · no fabricated metrics"><div className="mp-chart"><span>—</span><div className="mp-chart-grid" aria-hidden="true"/></div><Empty title="No source data"/><div className="mp-period"><Pill>7 days</Pill><Pill>30 days</Pill><Pill>90 days</Pill></div></Card><Card title="Start here" subtitle="Navigate the proposed modules"><div className="mp-quick">{sections(role).slice(1,5).map(([k,n,d])=><Link key={k} href={'/'+k}><span><strong>{n}</strong><small>{d}</small></span><span aria-hidden="true">›</span></Link>)}</div></Card></div><Card title="Workflow preview" subtitle="Illustrative queue labels only — not existing records"><Table columns={['Workflow','Area','Status']} items={rows(role)}/></Card></>;
const fields=section==='onboarding'?[['Business name','Example store'],['Business type','Not selected'],['Country','Bangladesh'],['Verification document','No document uploaded']]:section==='profile'?[['Store name','Example seller'],['Store description',''],['Location','']]:section==='settings'?[['Default currency','BDT'],['Locale','English'],['Payment provider','Not configured'],['Shipping zones','Not configured']]:section==='security'?[['Operator role','Not assigned'],['Permission scope','Not assigned']]:null;
return <><div className="mp-pagehead"><div><p className="mp-kicker">{role.toUpperCase()} / SCREEN PREVIEW</p><h1>{title}</h1><p>{desc}. This route is a responsive, non-mutating design prototype.</p></div><Button disabled>{fields?'Save · unavailable':'Create · unavailable'}</Button></div><div className="mp-panels"><Card title={fields?'Form layout':section==='products'?'Catalog preview':'Records'} subtitle={fields?'Fields are read-only sample values.':'No real account/data is connected.'}>{fields?<form className="mp-form">{fields.map(([label,val])=><label key={label}>{label}<input value={val} placeholder="Not configured" readOnly aria-readonly="true"/></label>)}<Button disabled>Submit · next phase</Button></form>:section==='products'?<Table columns={['Sample SKU','Product','Status']} items={products.slice(0,4).map(p=>[p.id,p.title,'Illustrative'])}/>:<Empty/>}</Card><Card title="Workflow states" subtitle="Reusable components and feedback"><div className="mp-state"><Pill tone="pending">Pending</Pill><Pill tone="ok">Success preview</Pill><Pill>Empty</Pill></div><Loading/><div className="mp-error" role="status">Preview service unavailable. No action has been submitted.</div><Button disabled>Retry · prototype</Button></Card></div><Card title="Access and business rules"><p className="mp-muted">{role==='seller'?'Future endpoints will require an approved seller membership and server-side access to the selected seller’s own records.':'Future operator endpoints will check separate staff permissions, audited state transitions and explicit confirmations.'} Phase 3 introduces real authentication and authorization.</p></Card></>}
export {AuthPanel} from './auth-panel';
export {SellerRegistration,SellerOnboarding,AdminSellerQueue} from './seller-onboarding';
export {CatalogWorkspace,PublicCatalog} from './catalog';
export {SellerOrders} from './seller-orders';
export {PaymentWorkspace} from './payment-workspace';
export {SellerFinance} from './seller-finance';
export {AdminFinance} from './admin-finance';
export {PlatformOverview,PlatformReadOnly,SupportWorkspace,ReviewWorkspace} from './platform-admin';
export {PlatformSettings} from './platform-settings';
