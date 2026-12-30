import {createRoot,type Root} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {buildCatalogModel,publicProducts,pretty,variantLabel,type Product,type Role,type CatalogQuery} from '../catalog/model';

type HeroArt={laptop:string;phone:string;watch:string};
type StoreProps={products:unknown;role:Role;query:CatalogQuery;config:{maintenance:boolean;hero_title:string;hero_subtitle:string};art:HeroArt};
const money=(n:number)=>'৳'+Number(n).toLocaleString('en-BD');
function ProductImage({product:p}:{product:Product}){
 return p.image?<img loading="lazy" referrerPolicy="no-referrer" src={p.image} alt={p.title}/>:<span className="placeholder">📦</span>;
}
function ProductCard({product:p,role}:{product:Product;role:Role}){
 const variant=variantLabel(p);
 return <article className="card"><button className="imagebtn" data-product={p.id} aria-label={p.title}><ProductImage product={p}/>{p.discount!==0&&<span className="badge">-{p.discount}%</span>}</button>
  <div className="cardbody"><a className="title" href={'#product-'+p.id} data-product={p.id}>{p.title}</a>{variant&&<small className="muted">{variant}</small>}<div className="price">{money(p.price)}</div>
  <div className="rate">★ {Number(p.rating).toFixed(1)} <span>· Illustrative rating</span></div>
  <div className="cardfooter"><small>{p.stock>0?'In stock: '+p.stock:'Sold out'}</small><button className="add" data-add={p.id} disabled={p.stock<=0||role!=='buyer'}>+ Cart</button></div></div></article>;
}
function Cards({rows,role}:{rows:Product[];role:Role}){return <>{rows.map(p=><ProductCard key={p.id} product={p} role={role}/>)}</>;}
export function Storefront({products,role,query,config,art}:StoreProps){
 const {all,cats,rows,shown,featured,remaining}=buildCatalogModel(products,query);
 return <>
  {config.maintenance&&<div className="callout"><b>Maintenance mode:</b> browsing is available but checkout is paused.</div>}
  {!role&&<div className="callout row" style={{justifyContent:'space-between'}}><span>Welcome to SalesSathi Market. Sign in to save your orders and contact support.</span><button className="primary" data-nav="login">Sign in</button></div>}
  {!query.q&&!query.cat&&<>
   <div className="hero-wrap"><aside className="category-list"><b>SHOP BY CATEGORY</b>{cats.slice(0,8).map(c=><button data-category={c} key={c}>{pretty(c)} <span>›</span></button>)}</aside>
    <section className="hero"><div className="hero-copy"><span className="hero-kicker">DISCOVER THE MARKET</span><h1>{config.hero_title}</h1><p>{config.hero_subtitle}</p><button data-jump="products">Shop the collection →</button></div>
    <div className="hero-visual" aria-label="Featured electronics and accessories"><div className="hero-disc"/><div className="hero-laptop"><img src={art.laptop} alt="Laptop"/></div><div className="hero-phone"><img src={art.phone} alt="Smartphone"/></div><div className="hero-watch"><img src={art.watch} alt="Watch"/></div><span className="hero-label">EXPLORE THE MARKET</span></div></section></div>
   <div className="features"><div><i>✓</i> Product catalog</div><div><i>🚚</i> Order preview</div><div><i>🛡</i> Secure accounts</div><div><i>⚡</i> Customer support</div></div>
   <div className="section-head"><h2>⚡ Flash deals</h2><small>Illustrative product offers</small></div><section className="flash"><div className="flashbar"><span>On sale now</span><button className="secondary" data-jump="products">Shop all</button></div><div className="grid"><Cards rows={featured} role={role}/></div></section>
   <div className="section-head"><h2>Categories</h2><small>{cats.length} available</small></div><div className="category-grid">{cats.map(c=>{const p=all.find(x=>x.category===c);return <button data-category={c} key={c}>{p?<ProductImage product={p}/>: '📦'}<span>{pretty(c)}</span></button>})}</div>
  </>}
  <div className="section-head" id="products"><div><h2>{query.q?'Search results for “'+query.q+'”':query.cat?pretty(query.cat):'Just for you'}</h2><p className="muted">{rows.length} products</p></div><div className="filters">
   {(query.q||query.cat)&&<button data-clear="">Clear filters</button>}
   {/* Legacy document-level change handler owns state; keyed uncontrolled selects
       preserve that event path and reapply state when navigation changes filters. */}
   <select id="categoryFilter" aria-label="Filter category" defaultValue={query.cat} key={'category:'+query.cat}><option value="">All categories</option>{cats.map(c=><option value={c} key={c}>{pretty(c)}</option>)}</select>
   <select id="sort" aria-label="Sort products" defaultValue={query.sort} key={'sort:'+query.sort}><option value="">Recommended</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option><option value="rating">Top rated</option></select>
  </div></div><div className="grid"><Cards rows={shown} role={role}/></div>
  {!rows.length&&<div className="panel">No matching products. Try another search.</div>}
  {remaining>0&&<div className="center"><button className="secondary" data-more="">Load more · {Math.min(remaining,24)} products</button></div>}
 </>;
}
let storeRoot:Root|null=null,storeHost:HTMLElement|null=null;
let relatedRoot:Root|null=null;
export function unmountStorefront():void{if(storeRoot){storeRoot.unmount();storeRoot=null;storeHost=null;}}
export function mountStorefront(host:HTMLElement,props:StoreProps):void{
 if(!storeRoot||host!==storeHost){unmountStorefront();storeRoot=createRoot(host);storeHost=host;}
 const root=storeRoot;flushSync(()=>root.render(<Storefront {...props}/>));
}
export function unmountRelated():void{if(relatedRoot){relatedRoot.unmount();relatedRoot=null;}}
export function mountRelated(host:HTMLElement,input:unknown,role:Role):void{
 unmountRelated();const rows=publicProducts(input);relatedRoot=createRoot(host);const root=relatedRoot;
 flushSync(()=>root.render(rows.length?<Cards rows={rows} role={role}/>:<p>No related items.</p>));
}
