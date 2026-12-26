// A card is rendered only for a structured server record attached to an AI reply.
// Raw buyer messages and model-supplied markup cannot create an action button.
import {esc} from '../core/ui.js';
export function orderDraftCard(message,role){
 if(message?.sender_role!=='ai')return '';
 const d=message.order_draft;
 if(!d||Number(d.id)!==Number(message.id)||!Number.isSafeInteger(Number(d.id))||Number(d.id)<1||!Array.isArray(d.items)||!d.items.length)return '';
 const expired=d.status==='expired'||(d.status==='pending'&&Date.parse(d.expires_at)<=Date.now());
 if(d.status==='ordered')return '<div class="chat-order-card"><b>✓ Sample order #'+esc(d.order_id)+' created</b>'+(role==='buyer'?'<button type="button" data-nav="account">My orders</button>':'')+'</div>';
 if(d.status==='superseded'||expired)return '<div class="chat-order-card"><small>Order draft '+(expired?'expired':'replaced')+' · Ask AI for a new quote.</small></div>';
 if(d.status!=='pending')return '';
 return '<div class="chat-order-card"><small>Pending sample COD draft · expires after 30 min.</small>'+(role==='buyer'?'<button type="button" class="primary" data-review-chat-draft="'+esc(d.id)+'">Review order</button>':'<small>Buyer must review and confirm.</small>')+'</div>';
}
