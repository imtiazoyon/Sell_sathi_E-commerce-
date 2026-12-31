package com.salessathi.market.qa

import android.app.AlertDialog
import android.text.Editable
import android.text.InputType
import android.text.TextWatcher
import android.view.View
import android.widget.*
import org.json.*
import java.io.IOException
import java.time.Instant
import java.util.UUID
import com.salessathi.market.qa.MarketActivityShell.Companion.TEXT
import com.salessathi.market.qa.MarketActivityShell.Companion.MUTED
import com.salessathi.market.qa.MarketActivityShell.Companion.DEEP
import com.salessathi.market.qa.MarketActivityShell.Companion.RED
import com.salessathi.market.qa.MarketActivityShell.Companion.M
import com.salessathi.market.qa.MarketActivityShell.Companion.W

/** Preview checkout and AI draft confirmation; never accepts payment credentials or real fulfillment. */
class MarketCheckoutScreen(private val a:MainActivity){
 private fun obj(vararg p:Any?)=Api.obj(*p)
 private fun str(p:JSONObject?,k:String)=MainActivity.str(p,k)
 private fun money(n:Long)=MainActivity.money(n)
 private fun content()=requireNotNull(a.content)
 fun leave(){if(a.checkoutDraftValue()!=null){a.setCheckoutDraftValue(null);a.inbox();return};if(a.checkoutFromCart)a.cart()else a.activeProduct?.let{a.detail(it.optLong("id"))}?:a.store()}
 fun checkout(selection:LinkedHashMap<Long,Int>,clearCart:Boolean){
  a.setCheckoutDraftValue(null);if(!a.buyer()||a.maintenance){a.toast("Checkout এখন পাওয়া যাচ্ছে না।");return}
  if(!clearCart&&selection.size!=1){a.toast("Buy Now-এ একটিমাত্র পণ্য নির্বাচন করুন।");return}
  val expected=try{a.lines(selection)}catch(_:Exception){a.toast("Cart বা stock বদলেছে। আবার পণ্য দেখুন।");return};val owner=a.email
  a.task(a::freshBuyerCatalog,{data->
   if(!a.applyCartFresh(data,owner))return@task
   try{val updated=a.lines(selection);val accountLines=CartPolicy.lines(data.optJSONObject("account")?.optJSONArray("products"),selection);if(!CartPolicy.sameLines(expected,updated)||!CartPolicy.sameLines(updated,accountLines)||a.maintenance)throw IllegalArgumentException();a.checkoutFromCart=clearCart;render(selection,clearCart)}
   catch(_:Exception){a.toast("দাম, ভ্যারিয়েন্ট বা স্টক বদলেছে। নতুন তথ্য দেখে আবার চেষ্টা করুন।");val active=a.activeProduct;if(clearCart)a.renderCart("")else if(active!=null&&ProductPolicy.active(a.product(active.optLong("id"))))a.detail(active.optLong("id"))else a.store()}
  },{e->a.status(Api.friendly(e));a.toast("দাম ও স্টক যাচাই হয়নি; Checkout করা যাবে না।")})
 }
 fun reviewDraft(draft:JSONObject){
  if(!a.buyer()||!DraftPolicy.valid(draft,Instant.now())){a.toast("Draft expired or unavailable. Ask AI again.");return}
  val owner=a.email;val did=draft.optLong("id");a.saveChatDraft()
  a.task({val profile=a.freshBuyerCatalog();val h=Api.`object`(a.requireApi().rpc("market_chat_history",obj("p_thread",null,"p_before",null),true));obj("profile",profile,"draft",DraftPolicy.find(h.optJSONArray("messages"),did))},{r->
   val profile=r.optJSONObject("profile");val d=r.optJSONObject("draft")
   if(d==null||!DraftPolicy.valid(d,Instant.now())||!DraftPolicy.same(draft,d)){a.toast("Draft বদলেছে বা মেয়াদ শেষ। আবার AI-কে বলুন।");a.refreshChat(false);return@task}
   if(profile==null||!a.applyCartFresh(profile,owner))return@task
   try{val selection=DraftPolicy.selection(d);val current=a.lines(selection);if(!DraftPolicy.sameLines(d.optJSONArray("items"),current)||!CartPolicy.sameLines(current,CartPolicy.lines(profile.optJSONObject("account")?.optJSONArray("products"),selection))||a.maintenance)throw IllegalArgumentException();a.setCheckoutDraftValue(d);a.checkoutFromCart=false;render(selection,false)}
   catch(_:Exception){a.setCheckoutDraftValue(null);a.toast("দাম, stock বা variant বদলেছে। নতুন draft চান।")}
  },{a.toast("Draft যাচাই করা যায়নি। আবার চেষ্টা করুন।")})
 }
 fun render(selection:LinkedHashMap<Long,Int>,clearCart:Boolean){
  if(!a.buyer()||a.maintenance){a.toast("Checkout এখন পাওয়া যাচ্ছে না।");return}
  val items=try{a.lines(selection)}catch(_:Exception){a.toast("Cart বা stock বদলেছে। আবার পণ্য দেখুন।");return}
  val aiDraft=a.checkoutDraftValue()
  a.base("checkout",if(aiDraft!=null)"AI order draft · Sample COD"else if(clearCart)"Checkout · নমুনা"else "Buy Now · নমুনা")
  val content=content();a.button(content,"← ফিরে যান",false,::leave)
  if(!clearCart)a.text(content,if(aiDraft!=null)"AI-এর প্রস্তাব · শুধু নিচের নির্বাচিত পণ্য · আপনার cart অপরিবর্তিত থাকবে।"else "শুধু নির্বাচিত পণ্যটি · আপনার cart অপরিবর্তিত থাকবে।",14,MUTED,false)
  val c=a.card(content);a.text(c,"১. নমুনা ডেলিভারি ঠিকানা",18,TEXT,true);a.text(c,"পরীক্ষার জন্য কেবল নমুনা তথ্য ব্যবহার করুন।",14,RED,false)
  val form=MarketAddressFields(a,c,null);var chosen:JSONObject?=null;var applying=false;var addressNeedsReview=false
  val savedHint=a.text(c,"কোনো saved address নির্বাচিত নয়; নিজে তথ্য লিখতে পারেন।",13,MUTED,false)
  form.watch{if(!applying&&addressNeedsReview){addressNeedsReview=false;savedHint.text="Manual address · পরিবর্তিত তথ্য যাচাই করুন।"};if(!applying&&chosen!=null&&!AddressPolicy.sameAddress(form.values(),chosen?.optJSONObject("address"))){chosen=null;savedHint.text="তথ্য পরিবর্তন করেছেন; এটি এখন manual address।"}}
  a.button(c,"Saved address নির্বাচন (ঐচ্ছিক)",false){a.task(a::readAddresses,{list->
   if(list.length()==0){a.toast("কোনো saved address নেই। নিজে লিখুন।");return@task}
   val records=AddressPolicy.list(list);val labels=records.map{r->val ad=r.optJSONObject("address");str(r,"label")+" · "+str(ad,"district")+" / "+str(ad,"area")}.toTypedArray()
   AlertDialog.Builder(a).setTitle("একটি নমুনা ঠিকানা বাছুন").setItems(labels){_,i->val r=records[i];applying=true;form.fill(r.optJSONObject("address"));chosen=r;addressNeedsReview=false;applying=false;savedHint.text="নির্বাচিত: "+str(r,"label")+" · তথ্য যাচাই করুন।"}.setNegativeButton("Cancel",null).show()
  })}
  a.button(c,"Manual address / Clear selection",false){chosen=null;addressNeedsReview=false;savedHint.text="Manual address · কোনো saved address নির্বাচিত নয়।"}
  val payment=a.card(content);a.text(payment,"২. Payment method · preview only",18,TEXT,true)
  val methods=RadioGroup(a).apply{orientation=RadioGroup.VERTICAL};val cod=RadioButton(a).apply{id=View.generateViewId();text="Cash on Delivery (Sample COD)"};val online=RadioButton(a).apply{id=View.generateViewId();text="Online payment simulation"}
  methods.addView(cod,RadioGroup.LayoutParams(M,W));methods.addView(online,RadioGroup.LayoutParams(M,W));methods.check(cod.id);if(aiDraft!=null){online.visibility=View.GONE;online.isEnabled=false};a.section(payment,methods)
  val simulation=a.col();a.text(simulation,"Simulate result · কোনো payment credentials নয়",14,MUTED,true);val resultChoice=Spinner(a);val outcomes=arrayOf("approved","declined","cancelled")
  resultChoice.adapter=ArrayAdapter(a,android.R.layout.simple_spinner_dropdown_item,arrayOf("Approved (simulation)","Declined (simulation)","Cancelled (simulation)"));a.section(simulation,resultChoice);a.section(payment,simulation);simulation.visibility=View.GONE
  val summary=a.card(content);a.text(summary,"৩. অর্ডার সারাংশ",18,TEXT,true);var sum=0L
  for(item in a.rows(items)){val p=a.product(item.optLong("id"));val subtotal=item.optLong("price")*item.optInt("quantity");sum+=subtotal;val variant=MainActivity.variant(p);a.text(summary,str(p,"title")+" · SKU #"+item.optLong("id")+(if(variant.isEmpty())""else " · $variant")+" × "+item.optInt("quantity")+" · "+money(subtotal),14,TEXT,false)}
  val subtotal=sum;var quote:JSONObject?=null;var method=CheckoutPolicy.COD;a.text(summary,"পণ্যের মোট "+money(subtotal),17,TEXT,true)
  val couponArea=a.col();val coupon=a.input(couponArea,"Sample coupon (optional, demo COD)","CODE",InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS,20);coupon.isSaveEnabled=false;coupon.importantForAutofill=View.IMPORTANT_FOR_AUTOFILL_NO
  val couponMessage=a.text(couponArea,"Seller-issued coupons apply to subtotal, not delivery.",13,MUTED,false);val couponActions=a.row();a.section(couponArea,couponActions);a.section(summary,couponArea)
  val total=a.text(summary,"মোট: জেলা নির্বাচন করুন",20,DEEP,true);val ack=CheckBox(a).apply{text="আমি বুঝেছি, কোনো বাস্তব টাকা/শিপমেন্ট নয়"}
  val update=Runnable{
   val isOnline=method==CheckoutPolicy.ONLINE;simulation.visibility=if(isOnline)View.VISIBLE else View.GONE;couponArea.visibility=if(isOnline)View.GONE else View.VISIBLE
   val fee=CheckoutPolicy.fee(method,form.districtName());val discount=CheckoutPolicy.discount(method,quote);val amount=CheckoutPolicy.total(method,form.districtName(),subtotal,quote)
   total.text=if(amount<0)"মোট: জেলা নির্বাচন করুন"else (if(isOnline)"Online simulation · delivery fee excluded"else "ডেলিভারি "+money(fee)+" · ছাড় "+money(discount))+"\nনমুনা মোট "+money(amount)
   couponMessage.text=if(quote!=null)"Applied "+quote!!.optString("coupon_code")+". Server-quoted sample discount."else if(a.`val`(coupon).isEmpty())"Seller-issued coupons apply to subtotal, not delivery."else "Apply or remove coupon before checkout."
  }
  form.onDistrict=update;update.run()
  methods.setOnCheckedChangeListener{_,id->method=if(id==online.id)CheckoutPolicy.ONLINE else CheckoutPolicy.COD;quote=null;if(method==CheckoutPolicy.ONLINE)coupon.setText("");ack.isChecked=false;update.run()}
  resultChoice.onItemSelectedListener=object:AdapterView.OnItemSelectedListener{override fun onNothingSelected(parent:AdapterView<*>?){};override fun onItemSelected(parent:AdapterView<*>?,view:View?,i:Int,id:Long){ack.isChecked=false}}
  coupon.addTextChangedListener(object:TextWatcher{override fun beforeTextChanged(s:CharSequence?,st:Int,c:Int,after:Int){};override fun afterTextChanged(s:Editable?){};override fun onTextChanged(s:CharSequence?,st:Int,before:Int,count:Int){quote=null;ack.isChecked=false;update.run()}})
  a.weighted(couponActions,a.btn("Apply",true){
   val code=CheckoutPolicy.code(a.`val`(coupon));if(method!=CheckoutPolicy.COD||!CheckoutPolicy.codeValid(code)){a.toast("সঠিক COD coupon code দিন।");return@btn}
   quote=null;update.run();a.task({Api.`object`(a.requireApi().rpc("account_coupon_quote",obj("p_code",code,"p_items",items),true))},{q->
    if(method==CheckoutPolicy.COD&&code==CheckoutPolicy.code(a.`val`(coupon))&&CheckoutPolicy.quoteValid(q,code,subtotal)){quote=q;ack.isChecked=false;update.run();a.toast("নমুনা কুপন প্রয়োগ হয়েছে।")}else{quote=null;update.run();a.toast("কুপন যাচাই হয়নি।")}
   })
  })
  a.weighted(couponActions,a.btn("Remove",false){quote=null;coupon.setText("");ack.isChecked=false;update.run()})
  a.text(summary,"COD: Dhaka ৳60, অন্য জেলা ৳120। Online simulation: delivery fee নেই। কোনো actual payment বা shipment নয়।",13,MUTED,false);a.section(summary,ack)
  a.button(summary,"নমুনা অর্ডার নিশ্চিত করুন",true){
   a.hideKeyboard();val address=form.values()
   if(addressNeedsReview){a.toast("নতুন saved address বাছুন, অথবা Manual address চাপ দিয়ে পুনরায় যাচাই করুন।");return@button}
   if(!AddressPolicy.valid(address)||!ack.isChecked){a.toast("নমুনা ঠিকানা ও সম্মতি যাচাই করুন।");return@button}
   if(chosen!=null&&!AddressPolicy.sameAddress(address,chosen?.optJSONObject("address")))chosen=null
   val selectedAddress=chosen;val pay=method;val sim=outcomes[resultChoice.selectedItemPosition]
   if(pay==CheckoutPolicy.ONLINE&&!CheckoutPolicy.approved(pay,sim)){a.toast("Payment simulation $sim. কোনো order তৈরি হয়নি।");return@button}
   if(pay==CheckoutPolicy.COD&&a.`val`(coupon).isNotEmpty()&&!CheckoutPolicy.quoteValid(quote,a.`val`(coupon),subtotal)){a.toast("কুপন যাচাই করুন অথবা মুছে ফেলুন।");return@button}
   val selectedQuote=if(pay==CheckoutPolicy.COD)quote else null
   val payload=try{CheckoutPolicy.payload(items,address,pay,sim,selectedQuote,true)}catch(_:Exception){a.toast("Checkout যাচাই করুন।");return@button}
   val fingerprint=CheckoutPolicy.hash((if(aiDraft==null)""else "chat-draft:"+aiDraft.optLong("id")+":")+payload.toString());val buyerEmail=a.email
   AlertDialog.Builder(a).setTitle("Preview order তৈরি করবেন?").setMessage((if(pay==CheckoutPolicy.ONLINE)"Online payment simulation (approved)"else "Sample COD")+" · "+money(CheckoutPolicy.total(pay,form.districtName(),subtotal,selectedQuote))+". কোনো বাস্তব টাকা বা delivery নয়।").setNegativeButton("না",null).setPositiveButton("হ্যাঁ"){_,_->
    a.task({submit(buyerEmail,fingerprint,selection,items,aiDraft,pay,selectedAddress,selectedQuote,subtotal,payload)},{r->
     a.setCheckoutDraftValue(null);if(clearCart)for(id in selection.keys)a.cart.remove(id);a.toast("নমুনা অর্ডার #"+r.optLong("order_id")+" তৈরি হয়েছে।");a.orders()
    },{e->
     when(e){
      is MainActivity.PendingCheckoutException->{a.toast("আগের order নিশ্চিত হয়নি। Orders দেখে যাচাই করুন; নতুন order এখন বন্ধ।");showPendingRecovery(buyerEmail)}
      is MainActivity.StaleCouponException->{quote=null;ack.isChecked=false;update.run();a.toast("Coupon বদলেছে। আবার Apply করুন। কোনো order তৈরি হয়নি।")}
      is MainActivity.StaleAddressException->{chosen=null;addressNeedsReview=true;savedHint.text="Saved address বদলেছে বা মুছে গেছে। নতুন ঠিকানা বাছুন অথবা manual details পুনরায় যাচাই করুন।";a.toast("ঠিকানা বদলেছে; কোনো নতুন order তৈরি হয়নি।")}
      else->{ack.isChecked=false;update.run();a.toast("অর্ডার নিশ্চিত হয়নি। আগে Orders চেক করুন; একই preview পুনরায় দিলে একই request key ব্যবহৃত হবে।");a.status(Api.friendly(e))}
     }
    })
   }.show()
  }
  a.button(summary,"Review orders if a previous preview is pending",false){showPendingRecovery(a.email)}
 }
 private fun submit(buyerEmail:String,fingerprint:String,selection:LinkedHashMap<Long,Int>,items:JSONArray,aiDraft:JSONObject?,pay:String,selectedAddress:JSONObject?,selectedQuote:JSONObject?,subtotal:Long,payload:JSONObject):JSONObject{
  val pending=a.requireApi().pendingCheckout(buyerEmail);val replay=pending!=null;if(replay&&!CheckoutPolicy.matchingPending(pending,fingerprint))throw MainActivity.PendingCheckoutException()
  val key=pending?.optString("key")?:UUID.randomUUID().toString()
  val fresh=a.freshBuyerCatalog();val acc=fresh.optJSONObject("account")?:throw Api.HttpError(403,"checkout_unavailable")
  if(!CartPolicy.sameOwner("buyer",buyerEmail,acc.optString("role"),acc.optString("email"))||acc.optJSONObject("settings")?.optBoolean("maintenance")==true)throw Api.HttpError(403,"checkout_unavailable")
  val updated=CartPolicy.lines(fresh.optJSONArray("public_catalog"),selection);val accountLines=CartPolicy.lines(acc.optJSONArray("products"),selection)
  if(!CartPolicy.sameLines(items,updated)||!CartPolicy.sameLines(updated,accountLines))throw IllegalArgumentException("Price or stock changed")
  if(aiDraft!=null){val h=Api.`object`(a.requireApi().rpc("market_chat_history",obj("p_thread",null,"p_before",null),true));val d2=DraftPolicy.find(h.optJSONArray("messages"),aiDraft.optLong("id"));if(!DraftPolicy.valid(d2,Instant.now())||!DraftPolicy.same(aiDraft,d2)||pay!=CheckoutPolicy.COD)throw IllegalArgumentException("Draft expired or changed")}
  if(selectedAddress!=null&&!AddressPolicy.current(selectedAddress,a.readAddresses()))throw MainActivity.StaleAddressException()
  if(selectedQuote!=null&&!replay){val freshQuote=Api.`object`(a.requireApi().rpc("account_coupon_quote",obj("p_code",selectedQuote.optString("coupon_code"),"p_items",items),true));if(!CheckoutPolicy.sameQuote(selectedQuote,freshQuote,selectedQuote.optString("coupon_code"),subtotal))throw MainActivity.StaleCouponException()}
  a.requireApi().reserveCheckout(buyerEmail,fingerprint,key)
  val response=try{if(aiDraft!=null)Api.`object`(a.requireApi().rpc("market_chat_order_confirm",obj("p_draft",aiDraft.optLong("id"),"p_form",DraftPolicy.form(payload),"p_key",key),true))else Api.`object`(a.requireApi().rpc("account_action",obj("p_action","checkout","p_data",payload,"p_key",key),true))}
   catch(err:Api.HttpError){if(CheckoutPolicy.deterministicRejection(err.status)&&!replay)a.requireApi().clearCheckout(buyerEmail);throw err}
  if(response.optLong("order_id",0)<1)throw IOException("Unconfirmed order");try{a.requireApi().clearCheckout(buyerEmail)}catch(_:IOException){};return response
 }
 fun showPendingRecovery(owner:String){
  if(!a.buyer()||!a.email.equals(owner,true))return
  AlertDialog.Builder(a).setTitle("আগের order যাচাই করুন").setMessage("একই preview retry করলে একই request key ব্যবহৃত হবে। আগে অর্ডারের তালিকায় দেখে নিশ্চিত করুন। শুধু order হয়নি জেনে pending guard মুছুন; ভুলে মুছলে duplicate preview order হতে পারে।").setNegativeButton("Cancel",null).setNeutralButton("View orders"){_,_->a.orders()}.setPositiveButton("আমি যাচাই করেছি"){_,_->
   AlertDialog.Builder(a).setTitle("আগের order হয়নি নিশ্চিত?").setMessage("শুধু Orders দেখে নিশ্চিত হওয়ার পর guard মুছুন।").setNegativeButton("না",null).setPositiveButton("Guard মুছুন"){_,_->a.task({a.requireApi().clearCheckout(owner);true},{a.toast("আগের pending guard মুছে গেছে।")})}.show()
  }.show()
 }
 fun requestKey(finger:String):String=a.pendingKeys[finger]?:UUID.randomUUID().toString().also{a.pendingKeys[finger]=it}
}
