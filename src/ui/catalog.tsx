import {useState,memo} from 'react';
import {detailModel,cartCount,cartModel,quantityOf,canChoose,type CheckoutLine} from '../catalog/shopping';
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
export function unmountStorefront():void{if(storeRoot){storeRoot.unmount();storeRoot=null;storeHost=null;}}
export function mountStorefront(host:HTMLElement,props:StoreProps):void{
 if(!storeRoot||host!==storeHost){unmountStorefront();storeRoot=createRoot(host);storeHost=host;}
 const root=storeRoot;flushSync(()=>root.render(<Storefront {...props}/>));
}
const detailSections=[['overview','Overview'],['ratings','Ratings'],['details','Product Details'],['recommendations','Recommendations']] as const;
type DetailProps={model:NonNullable<ReturnType<typeof detailModel>>;role:Role;maintenance:boolean;cart:unknown};
// Existing asynchronous engagement module owns only this stable island. No
// HTML from the provider or customer is injected by the React view.
const EngagementHost=memo(function EngagementHost({id}:{id:number}){
 return <section className="panel engagement" data-engagement-product={id}><h3>Verified demo order reviews</h3><p className="muted">Loading ratings and available actions…</p></section>;
});
function ProductDetail({model,role,maintenance,cart}:DetailProps){
 const {product:p,choices,related}=model,available=p.stock>0,enabled=role==='buyer'&&available;
 const [quantity,setQuantity]=useState('1');
 const qty=quantityOf(quantity),total=qty!==null&&canChoose(p,qty)?money(qty*p.price):'Check quantity';
 return <div className="product-page">
  <div className="product-page-top"><div className="product-toolbar"><span data-modal-close-slot=""/><form data-form="detail-search" className="product-search"><input name="q" placeholder="Search in SalesSathi" aria-label="Search products"/><button aria-label="Search" type="submit">⌕</button></form><button type="button" className="product-icon" data-product-share={p.id} aria-label="Copy product link">↗</button><button className="product-icon" type="button" data-nav="cart" aria-label="Cart">🛒<small>{cartCount(cart)}</small></button></div>
  <nav className="product-tabs" aria-label="Product sections">{detailSections.map(([id,label],i)=><button key={id} type="button" data-detail-section={id} aria-current={i===0?'true':'false'}>{label}</button>)}</nav></div>
  <section className="product-section" id="detail-overview"><div className="detail-grid product-overview"><div className="product-media"><ProductImage product={p}/>{p.image&&<span className="product-photo-label">Photo · 1/1</span>}</div><div className="product-overview-copy"><p className="price product-price">{money(p.price)}</p><h2>{p.title}</h2><p className="muted product-category">{pretty(p.category)} · SKU #{p.id}</p><p className="product-stock">{available?'In stock: '+p.stock:'Sold out'}</p><p className="product-rating">★ {p.rating.toFixed(1)} <small>Illustrative catalog rating</small></p>
   {p.variant_family&&<fieldset className="variant-choices"><legend>Choose size / color</legend><p className="muted">{p.variant_family} · Each option has its own price and stock.</p><div className="row">{choices.map(x=><button key={x.id} type="button" className={x.id===p.id?'primary':'secondary'} data-variant-sku={x.id} aria-pressed={x.id===p.id} disabled={x.id===p.id}>{[x.variant_size?'Size: '+x.variant_size:'',x.variant_color?'Color: '+x.variant_color:''].filter(Boolean).join(' · ')} · {money(x.price)} · {x.stock>0?'Stock '+x.stock:'Sold out'}</button>)}</div><small>Selected SKU #{p.id}</small></fieldset>}
   <label className="product-qty">Quantity <input id="detailQty" type="number" min="1" max={Math.max(1,Math.min(p.stock,99))} value={quantity} aria-label="Quantity" disabled={!available} onChange={e=>setQuantity(e.currentTarget.value)}/></label>
   {!role&&<button className="secondary product-signin" data-nav="login">Sign in to order</button>}<aside className="product-preview-notice"><b>Preview store</b><p>No real payment or delivery is available.</p></aside></div></div></section>
  <section className="product-section" id="detail-ratings"><h3>Ratings &amp; Reviews</h3><EngagementHost id={p.id}/><button className="product-support" data-nav="chat" data-product-question={p.id}>💬 Ask a question about this product</button></section>
  <section className="product-section" id="detail-details"><h3>Product Details</h3><dl className="product-specs"><div><dt>Category</dt><dd>{pretty(p.category)}</dd></div><div><dt>SKU</dt><dd>#{p.id}</dd></div>{p.variant_family&&<div><dt>Variant</dt><dd>{variantLabel(p)}</dd></div>}</dl><h4>Description</h4><p className="product-description">{p.description||'No description supplied.'}</p></section>
  <section className="product-section" id="detail-recommendations"><h3>Related products</h3><p className="muted">More from this category</p><div className="grid related" data-related-products="">{related.length?<Cards rows={related} role={role}/>:<p>No related items.</p>}</div></section>
  <div className="product-actions"><p className="product-feedback" data-product-status="" role="status"/><button className="product-utility" type="button" data-detail-store="">⌂<small>Store</small></button><button className="product-utility" type="button" data-nav="chat" data-product-question={p.id}>💬<small>Chat</small></button>
  <button className="product-buy" type="button" data-buy-detail={p.id} disabled={maintenance||!enabled}>Buy Now<small data-buy-price="">{available?total:money(p.price)}</small></button><button className="primary product-cart" type="button" data-add-detail={p.id} disabled={!enabled}>Add to Cart</button></div></div>;
}
let detailRoot:Root|null=null;
export function unmountProductDetail(){if(detailRoot){detailRoot.unmount();detailRoot=null;}}
export function mountProductDetail(host:HTMLElement,props:DetailProps){
 unmountProductDetail();detailRoot=createRoot(host);const root=detailRoot;
 flushSync(()=>root.render(<ProductDetail {...props}/>));
}
function CartPage({products,cart,maintenance}:{products:unknown;cart:unknown;maintenance:boolean}){
 const {rows,total,unavailable}=cartModel(products,cart);
 return <div className="panel"><h1>Shopping cart</h1><p className="muted">Preview checkout only. No payment will be charged or delivery arranged.</p>
  {rows.map(({product:p,id,quantity,available})=><div className="cartrow" key={id}>{p?<ProductImage product={p}/>:<span className="placeholder">📦</span>}<div className="info"><b>{p?.title??'Unavailable product #'+id}</b>{p&&variantLabel(p)&&<small className="muted">{variantLabel(p)} · SKU #{id}</small>}<p className="muted">{p?money(p.price)+' each · Stock '+p.stock:'Remove this item before checkout.'}</p>{p&&!available&&<small className="muted">Check available stock.</small>}</div><input key={id+':'+quantity} type="number" min="1" max="99" data-qty={id} defaultValue={quantity} aria-label="Quantity" disabled={!p}/><button className="danger" data-remove={id}>Remove</button></div>)}
  {rows.length?<><div className="section-head"><h2>Total {money(total)}</h2><button className="primary" data-checkout="" disabled={maintenance||unavailable}>Proceed to checkout</button></div>{unavailable&&<p role="status" className="muted">Cart changed. Review quantities or remove unavailable items.</p>}</>:<><p style={{margin:'15px 0'}}>Your cart is empty.</p><button className="primary" data-nav="store">Continue shopping</button></>}</div>;
}
let cartRoot:Root|null=null,cartHost:HTMLElement|null=null;
export function unmountCart(){if(cartRoot){cartRoot.unmount();cartRoot=null;cartHost=null;}}
export function mountCart(host:HTMLElement,props:{products:unknown;cart:unknown;maintenance:boolean}){
 if(!cartRoot||host!==cartHost){unmountCart();cartRoot=createRoot(host);cartHost=host;}
 const root=cartRoot;flushSync(()=>root.render(<CartPage {...props}/>));
}
let checkoutRoot:Root|null=null;
export function unmountCheckoutLines(){if(checkoutRoot){checkoutRoot.unmount();checkoutRoot=null;}}
export function mountCheckoutLines(host:HTMLElement,lines:CheckoutLine[]){
 unmountCheckoutLines();checkoutRoot=createRoot(host);const root=checkoutRoot;
 flushSync(()=>root.render(<>{lines.map(i=><div className="checkout-line" key={i.id}><span>{i.title}{i.variant_family&&<small className="muted"> · {[i.variant_size,i.variant_color].filter(Boolean).join(' / ')}</small>} × {i.quantity}</span><b>{money(i.price*i.quantity)}</b></div>)}</>));
}
