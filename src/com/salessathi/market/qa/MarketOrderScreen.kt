package com.salessathi.market.qa

import android.app.AlertDialog
import android.graphics.Typeface
import android.view.Gravity
import android.widget.*
import org.json.*
import java.util.UUID
import java.io.IOException
import com.salessathi.market.qa.MarketActivityShell.Companion.TEXT
import com.salessathi.market.qa.MarketActivityShell.Companion.MUTED
import com.salessathi.market.qa.MarketActivityShell.Companion.DEEP
import com.salessathi.market.qa.MarketActivityShell.Companion.RED
import com.salessathi.market.qa.MarketActivityShell.Companion.CHAT_GREEN
import com.salessathi.market.qa.MarketActivityShell.Companion.W

/** Buyer and seller sample order screens with role-scoped fresh transition checks. */
class MarketOrderScreen(private val a:MainActivity){
 private fun dp(n:Int)=a.dp(n.toFloat())
 private fun str(p:JSONObject?,k:String)=MainActivity.str(p,k)
 private fun money(n:Long)=MainActivity.money(n)
 private fun obj(vararg p:Any?)=Api.obj(*p)
 private fun content()=requireNotNull(a.content)
 fun show(){
  if(!a.signed()){a.requireLogin("account");return}
  a.base("orders",if(a.admin())"Seller orders"else "আমার অর্ডার");a.button(content(),"Refresh orders",false,::show);val owner=a.email;val scope=a.role
  a.task({if(scope=="admin"&&!SellerPolicy.admin(Api.`object`(a.requireApi().rpc("account_snapshot",obj(),true)),owner))throw Api.HttpError(403,"seller_required");Api.arr(a.requireApi().rpc("account_orders",obj(),true))},{rows->
   if(!owner.equals(a.email,true)||scope!=a.role)return@task;a.orders=rows;if(a.buyer())paintBuyer()else paintSeller()
  },{e->a.status(Api.friendly(e));a.text(content(),"অর্ডার পাওয়া যায়নি। Refresh চাপুন।",14,RED,false)})
 }
 private fun updates(panel:LinearLayout,rows:List<JSONObject>,buyer:Boolean){
  if(rows.isEmpty())return;a.text(panel,"Order updates",if(buyer)19 else 18,TEXT,true)
  a.text(panel,if(buyer)"Updates এখানে দেখাবে; কোনো SMS, email বা push পাঠানো হয় না।"else "Updates here only; no SMS, email or push.",12,MUTED,false)
  for(e in rows)a.text(panel,"#"+e.optLong("order_id")+" · "+OrderPolicy.label(str(e,"event"))+" · "+OrderPolicy.`when`(str(e,"at")),13,TEXT,false)
 }
 private fun links(panel:LinearLayout,id:Long){
  val buttons=a.row();a.weighted(buttons,a.btn("Details / tracking",false){detail(id)});a.weighted(buttons,a.btn("Invoice / receipt",false){a.exportInvoice(id)});a.section(panel,buttons)
 }
 fun paintBuyer(){
  if(!a.buyer()||a.screen!="orders")return;val content=content();val recent=OrderPolicy.updates(a.orders)
  if(recent.isNotEmpty())updates(a.card(content),recent,true)
  if(a.orders.length()==0){val empty=a.card(content);a.text(empty,"No orders yet",18,TEXT,true);a.button(empty,"Continue shopping",false,a::store);return}
  for(o in a.rows(a.orders)){
   val id=o.optLong("id");val c=a.card(content);val head=a.row();val orderTitle=TextView(a).apply{text="Order #$id";textSize=18f;setTextColor(TEXT);setTypeface(null,Typeface.BOLD)};head.addView(orderTitle,LinearLayout.LayoutParams(0,W,1f))
   val stage=OrderPolicy.status(o);val confirmed=stage in listOf("confirmed","delivered")
   val pill=TextView(a).apply{text=OrderPolicy.label(stage);textSize=12f;setTextColor(if(confirmed)CHAT_GREEN else TEXT);setPadding(dp(8),dp(5),dp(8),dp(5));background=a.bg(if(confirmed)0xffe0f6e9.toInt()else 0xffedf2fb.toInt(),20)}
   head.addView(pill,LinearLayout.LayoutParams(W,W));a.section(c,head)
   a.text(c,OrderPolicy.`when`(str(o,"created_at")),12,MUTED,false);if(str(o,"source_channel")=="chat_ai")a.text(c,"AI-assisted preview order",12,DEEP,true)
   for(item in a.rows(o.optJSONArray("items")))a.text(c,OrderPolicy.itemTitle(item)+" × "+item.optInt("quantity"),14,TEXT,false)
   a.text(c,"মোট "+money(OrderPolicy.total(o))+" · "+if(o.optBoolean("paid"))"Payment recorded (preview)"else "Not paid",17,DEEP,true)
   if(str(o,"tracking_number").isNotEmpty())a.text(c,"Demo tracking · "+str(o,"tracking_number")+" · "+str(o,"courier_name"),13,MUTED,false)
   if(str(o,"refund_status")=="pending_preview")a.text(c,"Demo refund pending",13,MUTED,false);if(str(o,"refund_status")=="refunded_preview")a.text(c,"Demo refund recorded",13,MUTED,false);links(c,id)
  }
 }
 fun detail(id:Long){
  if(!a.signed())return;val o=OrderPolicy.find(a.orders,id)?:run{a.toast("অর্ডারটি পাওয়া যায়নি।");return}
  a.base("order_detail","Order #$id");val content=content();a.button(content,if(a.admin())"← Seller orders"else "← My orders",false,::show)
  val overview=a.card(content);a.text(overview,OrderPolicy.label(OrderPolicy.status(o)),22,DEEP,true);a.text(overview,OrderPolicy.`when`(str(o,"created_at")),13,MUTED,false);a.text(overview,"নমুনা অর্ডার · বাস্তব টাকা বা shipment নয়।",14,RED,true)
  if(a.admin()&&str(o,"buyer_name").isNotEmpty())a.text(overview,"Buyer: "+str(o,"buyer_name"),14,MUTED,false)
  for(i in a.rows(o.optJSONArray("items"))){a.text(overview,OrderPolicy.itemTitle(i),15,TEXT,true);a.text(overview,i.optInt("quantity").toString()+" × "+money(i.optLong("price"))+" = "+money(i.optLong("price")*i.optInt("quantity")),14,MUTED,false)}
  a.text(overview,"Subtotal "+money(o.optLong("total")),15,TEXT,false);if(o.optLong("discount_amount")>0)a.text(overview,"Demo coupon "+str(o,"coupon_code")+" −"+money(o.optLong("discount_amount")),14,CHAT_GREEN,false)
  a.text(overview,"Demo delivery "+money(o.optLong("delivery_fee")),14,MUTED,false);a.text(overview,"Demo total "+money(OrderPolicy.total(o)),22,DEEP,true)
  a.text(overview,if(o.optBoolean("paid"))"Payment recorded (preview)"else "Not paid",14,TEXT,true);val refund=str(o,"refund_status");if(refund.isNotEmpty()&&refund!="none")a.text(overview,"Refund: $refund",14,MUTED,false)
  val tracking=a.card(content);a.text(tracking,"Order tracking (demo)",19,TEXT,true);val current=OrderPolicy.step(o)
  if(o.optInt("fulfillment_version")==1&&current>=0)for(i in OrderPolicy.STEPS.indices)a.text(tracking,(if(i<=current)"● "else "○ ")+OrderPolicy.label(OrderPolicy.STEPS[i]),14,if(i<=current)CHAT_GREEN else MUTED,i==current)
  else a.text(tracking,"স্ট্যাটাস: "+OrderPolicy.label(OrderPolicy.status(o)),14,MUTED,false)
  if(str(o,"tracking_number").isNotEmpty())a.text(tracking,str(o,"tracking_number")+" · "+str(o,"courier_name"),14,TEXT,true)
  val events=o.optJSONArray("fulfillment_events");if(events!=null&&events.length()>0){a.text(tracking,"History · "+events.length(),16,TEXT,true);for(event in a.rows(events))a.text(tracking,OrderPolicy.label(str(event,"event"))+" · "+OrderPolicy.`when`(str(event,"at")),13,MUTED,false)}
  o.optJSONObject("delivery_address")?.let{d->val delivery=a.card(content);a.text(delivery,"Delivery details (sample only)",18,TEXT,true);a.text(delivery,if(str(o,"payment_method")=="online_preview")"Online payment simulation"else "Cash on delivery preview",14,MUTED,false);a.text(delivery,str(d,"name")+" · "+str(d,"phone"),14,TEXT,false);a.text(delivery,str(d,"street")+", "+str(d,"area")+", "+str(d,"district")+" "+str(d,"postal"),14,TEXT,false);if(str(d,"notes").isNotEmpty())a.text(delivery,"Notes: "+str(d,"notes"),13,MUTED,false)}
  if(a.buyer()){if(OrderPolicy.buyerAction(o,"buyer_cancel"))buyerAction(id,"buyer_cancel","Cancel preview order");if(OrderPolicy.buyerAction(o,"request_return"))buyerAction(id,"request_return","Request return (demo)")}
  else if(a.admin()){val panel=a.card(content);a.text(panel,"Seller fulfillment actions",18,TEXT,true);sellerActions(panel,o)}
  a.button(content,"Download demo invoice / receipt (PDF)",true){a.exportInvoice(id)}
 }
 fun buyerAction(id:Long,action:String,label:String){
  a.button(content(),label,false){
   AlertDialog.Builder(a).setTitle("$label?").setMessage("Order #$id · কেবল নমুনা order। কোনো বাস্তব refund বা shipment নয়।").setNegativeButton("না",null).setPositiveButton("নিশ্চিত করুন"){_,_->
    if(!a.buyer()||!OrderPolicy.buyerAction(OrderPolicy.find(a.orders,id),action))return@setPositiveButton
    val owner=a.email;val expected=OrderPolicy.status(OrderPolicy.find(a.orders,id));val params=obj("order_id",id);val finger="buyer:$action:"+params.toString();val key=a.requestKey(finger)
    a.task({
     val scope=Api.`object`(a.requireApi().rpc("account_snapshot",obj(),true));if(!CartPolicy.sameOwner("buyer",owner,scope.optString("role"),scope.optString("email")))throw Api.HttpError(403,"buyer_required")
     val current=Api.arr(a.requireApi().rpc("account_orders",obj(),true));val o=OrderPolicy.find(current,id)
     if(o==null||expected!=OrderPolicy.status(o)||!OrderPolicy.buyerAction(o,action))obj("stale",true)else Api.`object`(a.requireApi().rpc("account_action",obj("p_action",action,"p_data",params,"p_key",key),true))
    },{r->if(r.optBoolean("stale")){a.toast("Order status বদলেছে। নতুন আপডেট দেখুন।");show();return@task};if(r.optLong("order_id")==id){a.pendingKeys.remove(finger);a.toast("নমুনা order আপডেট হয়েছে।");show()}else a.toast("পরিবর্তন নিশ্চিত হয়নি। Orders refresh করুন।")},{e->a.toast("পরিবর্তন নিশ্চিত হয়নি। Orders refresh করে যাচাই করুন। একই retry-তে একই request key থাকবে।");a.status(Api.friendly(e))})
   }.show()
  }
 }
 fun paintSeller(){
  if(!a.admin()||a.screen!="orders")return;val content=content();val summary=a.card(content)
  a.text(summary,"Seller orders · preview only",19,TEXT,true);a.text(summary,"No real delivery, courier booking, payment or refund.",13,RED,true);a.text(summary,a.rows(a.orders).count{SellerOrderPolicy.attention(it)}.toString()+" need action",15,DEEP,true);updates(summary,OrderPolicy.updates(a.orders),false)
  val hs=HorizontalScrollView(a);val tabs=a.row();val labels=arrayOf("All","Pending","Confirmed / delivered","Cancelled / returns");val modes=arrayOf("all","pending","progress","closed")
  for(i in labels.indices){val m=modes[i];tabs.addView(a.btn(labels[i],m==a.sellerOrderFilter){a.sellerOrderFilter=m;renderSeller()},LinearLayout.LayoutParams(W,dp(48)))};hs.addView(tabs);a.section(content,hs)
  a.button(content,"Review uncertain order action guard",false){AlertDialog.Builder(a).setTitle("Check latest order history first").setMessage("Only clear after checking whether the previous preview action happened. No automatic retry or stock update.").setNegativeButton("Cancel",null).setPositiveButton("I checked; clear"){_,_->a.task({a.requireApi().clearCheckout("seller-order:"+a.email);true},{a.toast("Pending guard cleared.")})}.show()}
  var count=0
  for(o in a.rows(a.orders)){
   if(!SellerOrderPolicy.filter(o,a.sellerOrderFilter))continue;val id=o.optLong("id");if(id<=0)continue;count++;val stage=OrderPolicy.status(o);val c=a.card(content)
   a.text(c,"Order #$id · "+OrderPolicy.label(stage),19,if(stage in listOf("confirmed","delivered"))CHAT_GREEN else TEXT,true)
   a.text(c,OrderPolicy.`when`(str(o,"created_at")),12,MUTED,false);if(str(o,"buyer_name").isNotEmpty())a.text(c,"Buyer: "+str(o,"buyer_name"),13,MUTED,false);if(str(o,"source_channel")=="chat_ai")a.text(c,"AI-assisted preview order",12,DEEP,true)
   for(i in a.rows(o.optJSONArray("items")))a.text(c,OrderPolicy.itemTitle(i)+" × "+i.optInt("quantity"),14,TEXT,false)
   a.text(c,"Subtotal "+money(o.optLong("total"))+(if(o.optLong("discount_amount")>0)" · Coupon "+str(o,"coupon_code")+" −"+money(o.optLong("discount_amount"))else "")+" · Demo delivery "+money(o.optLong("delivery_fee")),13,MUTED,false)
   a.text(c,"Demo total "+money(OrderPolicy.total(o))+" · "+if(o.optBoolean("paid"))"Payment recorded (preview)"else "Not paid",16,DEEP,true)
   if(str(o,"tracking_number").isNotEmpty())a.text(c,"Demo tracking: "+str(o,"tracking_number")+" · "+str(o,"courier_name"),14,MUTED,false)
   if(str(o,"refund_status")=="pending_preview")a.text(c,"Demo refund pending",14,DEEP,true);if(str(o,"refund_status")=="refunded_preview")a.text(c,"Demo refund recorded",14,CHAT_GREEN,true);links(c,id);sellerActions(c,o)
  };if(count==0)a.text(content,"No orders in this view.",16,MUTED,false)
 }
 fun renderSeller(){if(!a.admin())return;a.base("orders","Seller orders");a.button(content(),"Refresh orders",false,::show);paintSeller()}
 fun sellerActions(c:LinearLayout,o:JSONObject){
  if(!a.admin())return;val actions=arrayOf("confirm","pack","ship","deliver","pay","cancel","refund_preview");val labels=arrayOf("Confirm preview order","Mark packed","Dispatch demo courier","Mark delivered","Record demo payment","Cancel preview order","Record demo refund")
  for(i in actions.indices)if(SellerOrderPolicy.eligible(o,actions[i],null))sellerButton(c,o,actions[i],labels[i],null)
  if(SellerOrderPolicy.eligible(o,"receive_return",true)){sellerButton(c,o,"receive_return","Receive return + restock",true);sellerButton(c,o,"receive_return","Receive damaged return (no restock)",false)}
 }
 fun sellerButton(c:LinearLayout,old:JSONObject,action:String,label:String,restock:Boolean?){
  val id=old.optLong("id");a.button(c,label,false){
   AlertDialog.Builder(a).setTitle("$label?").setMessage("Order #$id · "+OrderPolicy.label(OrderPolicy.status(old))+" → "+OrderPolicy.label(SellerOrderPolicy.target(old,action))+" · Preview only. "+(when{action=="cancel"->"Reserved inventory returns to stock. ";restock==true->"Saleable items return to stock. ";restock==false->"Damaged items will NOT return to stock. ";else->""})+"No real money, refund, courier booking or delivery.").setNegativeButton("না",null).setPositiveButton("নিশ্চিত করুন"){_,_->
    if(!a.admin()||!SellerOrderPolicy.eligible(old,action,restock))return@setPositiveButton;val owner=a.email;val slot="seller-order:$owner";val p=try{SellerOrderPolicy.params(id,action,restock)}catch(_:Exception){return@setPositiveButton};val hash=CheckoutPolicy.hash("$action:"+p.toString())
    a.task({
     val previous=a.requireApi().pendingCheckout(slot);val replay=previous!=null;if(replay&&!CheckoutPolicy.matchingPending(previous,hash))throw MainActivity.PendingCheckoutException();val key=previous?.optString("key")?:UUID.randomUUID().toString()
     val snap=Api.`object`(a.requireApi().rpc("account_snapshot",obj(),true));if(!SellerPolicy.admin(snap,owner))throw Api.HttpError(403,"seller_required")
     val fresh=OrderPolicy.find(Api.arr(a.requireApi().rpc("account_orders",obj(),true)),id)
     if(fresh==null||(!replay&&(!SellerOrderPolicy.same(old,fresh)||!SellerOrderPolicy.eligible(fresh,action,restock))))obj("stale",true)
     else{a.requireApi().reserveCheckout(slot,hash,key);val result=try{Api.`object`(a.requireApi().rpc("account_action",obj("p_action",action,"p_data",p,"p_key",key),true))}catch(e:Api.HttpError){if(!replay&&CheckoutPolicy.deterministicRejection(e.status))a.requireApi().clearCheckout(slot);throw e}
      if(!SellerOrderPolicy.ack(old,action,result))throw IOException("Order update unconfirmed");a.requireApi().clearCheckout(slot);result}
    },{r->a.toast(if(r.optBoolean("stale"))"Order changed. Reload and review."else "নমুনা order আপডেট হয়েছে।");show()},{e->a.status(Api.friendly(e));a.toast(if(e is MainActivity.PendingCheckoutException)"Previous action uncertain. Review order history first."else "Action unconfirmed. Refresh history; identical retry uses same key.")})
   }.show()
  }
 }
}
