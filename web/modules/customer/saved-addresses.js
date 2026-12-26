import {state} from '../core/state.js';
import {session} from '../core/account-session.js';
import {rpc} from '../core/api.js';
import {esc,run,toast} from '../core/ui.js';

// Account-only data is transient and never written to browser storage, catalog or agent context.
const districts='Bagerhat,Bandarban,Barguna,Barishal,Bhola,Bogura,Brahmanbaria,Chandpur,Chattogram,Chuadanga,Cox’s Bazar,Cumilla,Dhaka,Dinajpur,Faridpur,Feni,Gaibandha,Gazipur,Gopalganj,Habiganj,Jamalpur,Jashore,Jhalokati,Jhenaidah,Joypurhat,Khagrachhari,Khulna,Kishoreganj,Kurigram,Kushtia,Lakshmipur,Lalmonirhat,Madaripur,Magura,Manikganj,Meherpur,Moulvibazar,Munshiganj,Mymensingh,Naogaon,Narail,Narayanganj,Narsingdi,Natore,Netrokona,Nilphamari,Noakhali,Pabna,Panchagarh,Patuakhali,Pirojpur,Rajbari,Rajshahi,Rangamati,Rangpur,Satkhira,Shariatpur,Sherpur,Sirajganj,Sunamganj,Sylhet,Tangail,Thakurgaon,Chapainawabganj'.split(',').sort();
const fields=['name','phone','district','area','street','postal','notes'];
const buyer=()=>!!session&&!session.recovery&&state.role==='buyer';
let owner=null,records=[],editor=null,loaded=false,loading=false,failed=false,epoch=0;
export function resetSavedAddresses(){
 owner=null;records=[];editor=null;loaded=false;loading=false;failed=false;epoch++;
}
function syncOwner(){
 // Any session replacement invalidates transient address data (including token refresh).
 if(!buyer()){if(owner!==null)resetSavedAddresses();return false;}
 if(owner!==session){resetSavedAddresses();owner=session;}
 return true;
}
const current=(token,identity)=>buyer()&&epoch===token&&owner===identity&&session===identity;
export function savedAddressPanel(){
 if(!buyer())return '';
 return '<section class="panel" data-saved-address-panel><h2>Saved sample addresses</h2><p class="muted">Keep up to five fictional delivery addresses. They are private to your buyer account. Use only sample details.</p><div data-saved-address-content aria-live="polite">Loading sample addresses…</div></section>';
}
export function savedAddressPicker(){
 if(!buyer())return '';
 return '<section class="saved-address-picker" data-saved-address-picker><p><b>Choose a saved sample address</b></p><div data-saved-address-options aria-live="polite">Loading sample addresses…</div><p class="muted"><small>Optional. Nothing is selected automatically. Manage saved addresses in My account.</small></p></section>';
}
const retry='<button type="button" class="secondary" data-address-retry>Retry</button>';
const value=(k)=>editor?.values?.[k]||'';
const field=(k,label,opts='')=>'<label>'+label+'<input name="'+k+'" '+opts+' value="'+esc(value(k))+'"></label>';
function editorMarkup(){
 if(!editor)return '';
 return '<form class="form saved-address-editor" data-form="saved-address-change"><h3>'+(editor.revision?'Edit sample address':'Add sample address')+'</h3><p class="muted"><small>This stores fictional details for reuse. No payment or actual delivery.</small></p><div class="checkout-grid">'+
 field('label','Address label','required maxlength="40" autocomplete="off" placeholder="Demo home"')+
 field('name','Recipient name','required minlength="2" maxlength="100" autocomplete="off"')+
 field('phone','Mobile number','type="tel" inputmode="numeric" required pattern="01[3-9][0-9]{8}" maxlength="11" autocomplete="off" placeholder="01XXXXXXXXX"')+
 '<label>District<select name="district" required><option value="">Select district</option>'+districts.map(d=>'<option '+(value('district')===d?'selected':'')+'>'+esc(d)+'</option>').join('')+'</select></label>'+
 field('area','Upazila / Thana / Area','required minlength="2" maxlength="100" autocomplete="off"')+
 '<label class="checkout-wide">House, road, village or full address<textarea name="street" required minlength="5" maxlength="250" rows="3">'+esc(value('street'))+'</textarea></label>'+
 field('postal','Postal code (optional)','inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="off"')+
 field('notes','Delivery instructions (optional)','maxlength="200" autocomplete="off"')+
 '</div><div class="row"><button type="submit" class="primary">Save sample address</button><button type="button" data-address-cancel>Cancel</button></div></form>';
}
function capture(form){
 if(!editor)return;
 const d=new FormData(form);
 editor.values=Object.fromEntries(['label',...fields].map(k=>[k,String(d.get(k)||'')]));
}
function paint(){
 if(!buyer()||owner!==session)return;
 const panel=document.querySelector('[data-saved-address-content]');
 if(panel){
  if(!loaded)panel.innerHTML=failed?'Could not load addresses. '+retry:'Loading sample addresses…';
  else{
   const list=records.map(a=>'<div class="saved-address-card"><div><b>'+esc(a.label)+'</b><p>'+esc(a.address.name)+' · '+esc(a.address.phone)+'</p><p>'+esc(a.address.street)+', '+esc(a.address.area)+', '+esc(a.address.district)+(a.address.postal?' '+esc(a.address.postal):'')+'</p>'+(a.address.notes?'<p class="muted"><small>'+esc(a.address.notes)+'</small></p>':'')+'</div><div class="row"><button type="button" data-address-edit="'+esc(a.id)+'">Edit</button><button type="button" class="danger" data-address-delete="'+esc(a.id)+'">Delete</button></div></div>').join('');
   panel.innerHTML=(records.length?'<div class="saved-address-list">'+list+'</div>':'<p class="muted">No addresses saved yet.</p>')+
    (editor?editorMarkup():records.length<5?'<button type="button" class="primary" data-address-new>Add sample address</button>':'<p class="muted">Five sample addresses saved. Delete one before adding another.</p>');
   const form=panel.querySelector('[data-form="saved-address-change"]');
   // Account order polling may re-render the surrounding view; retain an explicit in-memory draft.
   if(form){form.addEventListener('input',()=>capture(form));form.addEventListener('change',()=>capture(form));}
  }
 }
 const options=document.querySelector('[data-saved-address-options]');
 if(options){
  if(!loaded)options.innerHTML=failed?'Could not load saved addresses; enter details manually. '+retry:'Loading sample addresses…';
  else options.innerHTML=records.length?'<div class="saved-address-list">'+records.map(a=>'<button type="button" class="secondary saved-address-option" data-address-use="'+esc(a.id)+'">Use '+esc(a.label)+' · '+esc(a.address.district)+' / '+esc(a.address.area)+'</button>').join('')+'</div>':'<small class="muted">No saved sample addresses. You can enter details manually.</small>';
 }
}
async function load(){
 if(!syncOwner()||loading)return;
 loading=true;failed=false;const token=epoch,identity=owner;
 try{
  const result=await rpc('account_saved_addresses',{},true);
  if(current(token,identity)){
   if(!Array.isArray(result)||result.length>5)throw Error('Invalid address response');
   records=result.filter(a=>typeof a?.id==='string'&&typeof a?.label==='string'&&a.address&&Number.isInteger(a.revision));
   loaded=true;
   // Do not silently overwrite the user's draft after an intervening server change.
  }
 }catch{if(current(token,identity)){records=[];loaded=false;failed=true;}}
 finally{
  if(current(token,identity)){loading=false;paint();}
  else if(epoch===token){resetSavedAddresses();mountSavedAddresses();}
 }
}
export function mountSavedAddresses(){
 if(!syncOwner())return;
 if(!document.querySelector('[data-saved-address-content],[data-saved-address-options]'))return;
 paint();
 if(!loaded&&!loading&&!failed)void load();
}
const find=id=>records.find(a=>a.id===id);
const message='Could not change the sample address. Check your details or refresh the page.';
async function write(action,id,revision,label,address){
 const token=epoch,identity=owner;
 try{
  await rpc('account_saved_address_change',{p_action:action,p_id:id,p_revision:revision,p_label:label,p_address:address},true);
  if(current(token,identity)){
   editor=null;loaded=false;await load();
   if(current(token,identity))toast(action==='delete'?'Sample address deleted. Existing orders are unchanged.':'Sample address saved.');
  }else if(epoch===token){resetSavedAddresses();mountSavedAddresses();}
 }catch{
  if(current(token,identity))toast(message);
  else if(epoch===token){resetSavedAddresses();mountSavedAddresses();}
 }
}
export function handleSavedAddressClick(_event,d){
 if(!['addressNew','addressEdit','addressDelete','addressCancel','addressUse','addressRetry'].some(k=>d[k]!==undefined))return false;
 if(!syncOwner())return true;
 if(d.addressRetry!==undefined){loaded=false;failed=false;void load();return true;}
 if(d.addressNew!==undefined&&loaded&&records.length<5){
  editor={id:crypto.randomUUID(),revision:0,values:{}};paint();return true;
 }
 if(d.addressCancel!==undefined){editor=null;paint();return true;}
 if(d.addressEdit!==undefined){
  const a=find(d.addressEdit);if(a){editor={id:a.id,revision:a.revision,values:{...a.address,label:a.label}};paint();}
  return true;
 }
 if(d.addressDelete!==undefined){
  const a=find(d.addressDelete);
  if(a&&window.confirm('Delete this saved sample address? Existing demo orders will not change.'))run(()=>write('delete',a.id,a.revision,null,null));
  return true;
 }
 if(d.addressUse!==undefined){
  const a=find(d.addressUse),form=document.querySelector('[data-form="delivery-checkout"]');
  if(a&&form&&state.page==='checkout'){
   const chosen=Object.fromEntries(fields.map(k=>[k,String(a.address[k]||'')]));
   // Preserve existing payment/coupon inputs, and persist nothing to browser storage.
   for(const k of fields){if(form.elements[k])form.elements[k].value=chosen[k];}
   const method=form.elements.payment_method?.value;
   state.checkoutDraft={...(state.checkoutDraft||{}),...chosen,...(method?{payment_method:method}:{})};
   form.elements.district?.dispatchEvent(new Event('change',{bubbles:true}));
   toast('Sample address selected. Review the delivery details before placing an order.');
  }
  return true;
 }
 return true;
}
export function handleSavedAddressSubmit(form,data){
 if(form.dataset.form!=='saved-address-change')return false;
 if(!syncOwner()||!editor||!form.reportValidity())return true;
 capture(form);
 const draft=editor;
 const address=Object.fromEntries(fields.map(k=>[k,String(data.get(k)||'').trim()]));
 const label=String(data.get('label')||'').trim();
 run(()=>write(draft.revision?'update':'create',draft.id,draft.revision,label,address));
 return true;
}
