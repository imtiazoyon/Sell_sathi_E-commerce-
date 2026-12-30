import {state} from '../core/state.js';
import {esc} from '../core/ui.js';
import {rpc} from '../core/api.js';

// Raw label. Escape at the HTML rendering boundary.
import {variantLabel} from './catalog-model.js';
export {variantLabel};

// Separate save command to avoid silently saving unrelated price or stock edits.
export function variantEditor(p, form='product-variant') {
  if (!p) return '<p class="muted">To add a size/color option, save this SKU first, then edit its variant details. Existing products are not assigned automatically.</p>';
  const families=[...new Map(state.data.products.filter(x=>x.variant_family).map(x=>[x.variant_family.toLowerCase(),x.variant_family])).values()].sort();
  const field=(name,label,max,value,extras='')=>'<label>'+label+'<input name="'+name+'" maxlength="'+max+'" value="'+esc(value||'')+'" '+extras+'></label>';
  return '<section class="variant-editor"><h3>Variant details · SKU #'+esc(p.id)+'</h3><p class="muted">Optional. Give separate SKUs the same family name, with distinct size/color options. Each SKU keeps its own price and stock. Save product edits first: this form saves only variant details. Clear all three fields to unlink this SKU.</p><form class="form" data-form="'+esc(form)+'" data-id="'+esc(p.id)+'" data-revision="'+esc(p.revision)+'">'+
    field('variant_family','Variant family',80,p.variant_family,'list="variant-families"')+
    '<datalist id="variant-families">'+families.map(x=>'<option value="'+esc(x)+'"></option>').join('')+'</datalist>'+
    '<div class="row">'+field('variant_size','Size (optional)',40,p.variant_size)+field('variant_color','Color (optional)',40,p.variant_color)+'</div><button class="primary" type="submit">Save variant details</button></form></section>';
}

export async function saveVariant(p,d) {
  if (state.role!=='admin'||!p||!Number.isInteger(Number(p.revision))) throw new Error('Market admin and product revision required.');
  const args={p_id:Number(p.id),p_revision:Number(p.revision),p_family:String(d.get('variant_family')||'').trim(),p_size:String(d.get('variant_size')||'').trim(),p_color:String(d.get('variant_color')||'').trim()};
  if ((!args.p_family&&(args.p_size||args.p_color))||(args.p_family&&!args.p_size&&!args.p_color)) throw new Error('Enter a family with at least one size/color, or clear all fields.');
  const finger=JSON.stringify(['product_variant',args]);
  if(state.pendingReq?.finger!==finger)state.pendingReq={finger,key:crypto.randomUUID()};
  const result=await rpc('account_product_variant',{...args,p_key:state.pendingReq.key},true);
  state.pendingReq=null;
  return result;
}
