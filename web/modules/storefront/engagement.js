import {variantLabel} from './variants.js';
import {state} from '../core/state.js';
import {session} from '../core/account-session.js';
import {rpc} from '../core/api.js';
import {esc,money,run,toast} from '../core/ui.js';

const feedbackLabels=Object.freeze({
  overall:'Overall experience',
  as_expected:'As expected',
  quality:'Product quality',
  value:'Value for money',
  packaging:'Packaging',
  needs_improvement:'Needs improvement',
});
let epoch=0;
const buyer=()=>state.role==='buyer'&&!!session&&!session.recovery;
const activeId=v=>Number.isSafeInteger(Number(v))&&Number(v)>0;
export function resetEngagement(){epoch++;}
const snapshot=()=>({epoch,email:state.data?.email,role:state.role});
const current=s=>s.epoch===epoch&&s.email===state.data?.email&&s.role===state.role;
const panel=id=>[...document.querySelectorAll('[data-engagement-product]')].find(e=>+e.dataset.engagementProduct===+id);
const connected=(node,s)=>!!node?.isConnected&&current(s);
const validCount=n=>Number.isInteger(Number(n))&&Number(n)>=0?Number(n):0;

export function engagementPanel(p){
  if(!activeId(p?.id)||p.active!==true)return '';
  return '<section class="panel engagement" data-engagement-product="'+esc(p.id)+'"><h3>Verified demo order reviews</h3><p class="muted">Loading ratings and available actions…</p></section>';
}
function reviewSummary(data){
  const count=validCount(data?.count), mean=Number(data?.average);
  if(!count||!Number.isFinite(mean)||mean<1||mean>5)
    return '<p class="muted">No verified demo ratings yet.</p>';
  return '<div class="engagement-rating"><strong>★ '+esc(mean.toFixed(1))+' / 5</strong><span>'+count+' verified demo order '+(count===1?'rating':'ratings')+'</span></div>'+
    '<ul class="engagement-tags">'+Object.entries(feedbackLabels).filter(([k])=>validCount(data.feedback?.[k])).map(([k,label])=>'<li>'+esc(label)+' · '+validCount(data.feedback[k])+'</li>').join('')+'</ul>';
}
function reviewForm(id,data){
  const eligible=Array.isArray(data?.eligible_orders)?data.eligible_orders.filter(activeId):[];
  if(!eligible.length)return '<p class="muted">'+(validCount(data?.reviewed_count)?'Your feedback is saved. You can review another delivered sample order for this product.':'You can leave a rating after your own sample order is delivered.')+'</p>';
  return '<form class="form engagement-review" data-form="demo-review" data-product-id="'+esc(id)+'"><h4>Leave sample-order feedback</h4><label>Delivered sample order<select name="order_id" required>'+
    eligible.map(order=>'<option value="'+esc(order)+'">Order #'+esc(order)+'</option>').join('')+'</select></label>'+
    '<label>Rating<select name="rating" required><option value="">Choose 1–5</option>'+
    [5,4,3,2,1].map(n=>'<option value="'+n+'">'+n+' / 5</option>').join('')+'</select></label>'+
    '<label>Feedback topic<select name="feedback">'+Object.entries(feedbackLabels).map(([key,label])=>'<option value="'+esc(key)+'">'+esc(label)+'</option>').join('')+'</select></label>'+
    '<p class="muted">Your rating and selected topic will be public without your name or order number. No real delivery or payment is represented.</p><button class="primary">Submit demo review</button></form>';
}
// Product detail invokes this after showModal() mounts the stable React engagement island.
// Node identity + epoch/role/email prevent late responses writing private data into a different view/account.
export async function mountEngagement(id){
  const node=panel(id);if(!node)return;
  const before=snapshot(), signedBuyer=buyer();
  const title='<h3>Verified demo order reviews</h3>';
  try{
    const [ratings,personal]=await Promise.all([
      rpc('market_demo_reviews',{p_product_id:Number(id)}),
      signedBuyer?rpc('market_engagement_state',{p_product_id:Number(id)},true):Promise.resolve(null),
    ]);
    if(!connected(node,before)||panel(id)!==node||(signedBuyer&&!buyer()))return;
    const actions=signedBuyer?'<div class="engagement-wishlist"><button type="button" class="secondary" data-wishlist-id="'+esc(id)+'" data-wishlist-save="'+(!personal.saved)+'" aria-pressed="'+!!personal.saved+'">'+(personal.saved?'♥ Saved in wishlist · Remove':'♡ Save to wishlist')+'</button></div>'+reviewForm(id,personal):(!state.role?'<p class="muted">Sign in to save this product or rate your delivered sample order.</p>':'');
    node.innerHTML=title+reviewSummary(ratings)+'<p class="muted">These are actual submitted sample-order ratings, separate from the illustrative catalog stars.</p>'+actions;
  }catch{
    if(connected(node,before)&&panel(id)===node)node.innerHTML=title+'<p class="muted">Ratings and wishlist are temporarily unavailable.</p><button type="button" class="secondary" data-engagement-retry="'+esc(id)+'">Retry</button>';
  }
}
export function wishlistView(){
  if(!buyer())return '<section class="panel"><h2>Wishlist</h2><p>Sign in with a buyer account first.</p><button class="primary" data-nav="login">Sign in</button></section>';
  return '<section class="panel engagement" id="wishlist-region"><div class="engagement-heading"><h2>Wishlist</h2><button type="button" class="secondary" data-nav="store">Continue shopping</button></div><p class="muted">Loading your saved products…</p></section>';
}
export async function mountWishlist(){
  const node=document.getElementById('wishlist-region');if(!node||!buyer()||state.page!=='wishlist')return;
  const before=snapshot();
  const head='<div class="engagement-heading"><h2>Wishlist</h2><button type="button" class="secondary" data-nav="store">Continue shopping</button></div>';
  try{
    const rows=await rpc('market_wishlist_list',{},true);
    if(!connected(node,before)||state.page!=='wishlist'||!buyer()||document.getElementById('wishlist-region')!==node)return;
    if(!Array.isArray(rows))throw Error('Wishlist unavailable');
    node.innerHTML=head+(rows.length?'<p class="muted">Only available catalog products are shown.</p><div class="engagement-list">'+rows.filter(row=>activeId(row.id)).map(row=>'<article class="engagement-item"><div><strong>'+esc(row.title)+'</strong><p>'+money(row.price)+' · '+(Number(row.stock)>0?'In stock':'Sold out')+'</p><small class="muted">SKU #'+esc(row.id)+(variantLabel(state.data.products?.find(p=>Number(p.id)===Number(row.id)))?' · '+esc(variantLabel(state.data.products?.find(p=>Number(p.id)===Number(row.id)))):'')+'</small></div><div class="engagement-item-actions"><button type="button" class="primary" data-product="'+esc(row.id)+'">View product</button><button type="button" class="secondary" data-wishlist-id="'+esc(row.id)+'" data-wishlist-save="false">Remove</button></div></article>').join('')+'</div>':'<p class="muted">No saved products yet. Open a product and tap Save to wishlist to keep it here.</p>');
  }catch{
    if(connected(node,before)&&state.page==='wishlist')node.innerHTML=head+'<p class="muted">Wishlist temporarily unavailable.</p><button type="button" class="secondary" data-wishlist-retry>Retry</button>';
  }
}
export function handleEngagementClick(e,d){
  if(d.engagementRetry!==undefined){run(()=>mountEngagement(d.engagementRetry));return true;}
  if(d.wishlistRetry!==undefined){run(()=>mountWishlist());return true;}
  if(d.wishlistSave===undefined)return false;
  if(!activeId(d.wishlistId)||!['true','false'].includes(d.wishlistSave)){toast('Invalid wishlist item.');return true;}
  if(!buyer()){toast('Sign in with a buyer account.');return true;}
  const before=snapshot(),id=Number(d.wishlistId),save=d.wishlistSave==='true';
  run(async()=>{
    await rpc('market_wishlist_set',{p_product_id:id,p_saved:save},true);
    if(!current(before)||!buyer())return;
    toast(save?'Product saved to wishlist.':'Product removed from wishlist.');
    await Promise.all([mountWishlist(),mountEngagement(id)]);
  });
  return true;
}
export function handleEngagementSubmit(f,d){
  if(f.dataset.form!=='demo-review')return false;
  if(!buyer()){toast('Sign in with a buyer account.');return true;}
  const id=Number(f.dataset.productId),order=Number(d.get('order_id')),rating=Number(d.get('rating')),feedback=String(d.get('feedback'));
  if(!activeId(id)||!activeId(order)||!Number.isInteger(rating)||rating<1||rating>5||!Object.hasOwn(feedbackLabels,feedback)){
    toast('Choose a delivered sample order, rating and feedback topic.');return true;
  }
  const before=snapshot();
  run(async()=>{
    await rpc('market_demo_review_submit',{p_order_id:order,p_product_id:id,p_rating:rating,p_feedback:feedback},true);
    if(!current(before)||!buyer())return;
    toast('Your verified demo rating was saved.');
    await mountEngagement(id);
  });
  return true;
}
