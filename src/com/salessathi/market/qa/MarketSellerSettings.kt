package com.salessathi.market.qa

import android.app.AlertDialog
import android.text.InputType
import android.widget.*
import org.json.*
import java.io.IOException
import java.time.LocalDate
import java.time.ZoneId
import java.util.*
import com.salessathi.market.qa.MarketActivityShell.Companion.TEXT
import com.salessathi.market.qa.MarketActivityShell.Companion.MUTED
import com.salessathi.market.qa.MarketActivityShell.Companion.RED

/** Seller settings and explicit revision-bound sample coupon/quick actions. */
class MarketSellerSettings(private val a:MainActivity){
 private fun str(p:JSONObject?,k:String)=MainActivity.str(p,k)
 private fun money(n:Long)=MainActivity.money(n)
 private fun obj(vararg p:Any?)=Api.obj(*p)
 private fun content()=requireNotNull(a.content)
 fun big(e:EditText,min:Long,max:Long)=SellerSettingsPolicy.integer(a.`val`(e),min,max)
 fun couponsView(){
  if(!a.admin())return;val owner=a.email;val c=a.card(content())
  a.text(c,"Sample COD coupons",21,TEXT,true);a.text(c,"Item discounts only, not delivery; uses are retained after cancellation/return. No actual money.",13,MUTED,false)
  a.button(c,"Refresh coupons",false,a::renderSeller);val list=a.col();a.section(c,list);a.text(list,"Loading coupons…",14,MUTED,false)
  a.task({if(!SellerPolicy.admin(Api.`object`(a.requireApi().rpc("account_snapshot",obj(),true)),owner))throw Api.HttpError(403,"seller_required");Api.arr(a.requireApi().rpc("account_coupons",obj(),true))},{all->
   if(!a.admin()||!a.email.equals(owner,true))return@task
   list.removeAllViews();a.button(list,"Create coupon",true){couponEditor(null)}
   a.button(list,"Review uncertain coupon save guard",false){
    AlertDialog.Builder(a).setTitle("Check coupon list first").setMessage("Clear only after verifying the previous change.").setNegativeButton("Cancel",null).setPositiveButton("I checked; clear"){_,_->a.task({a.requireApi().clearCheckout("seller-coupon:$owner");true},{a.toast("Guard cleared.")})}.show()
   }
   if(all.length()==0)a.text(list,"No coupons yet.",14,MUTED,false)
   for(p in a.rows(all)){
    val tile=a.card(list);a.text(tile,str(p,"code")+" · "+if(str(p,"kind")=="percent")p.optLong("value").toString()+"%"else money(p.optLong("value")),18,TEXT,true)
    a.text(tile,(if(p.optBoolean("active"))"Enabled"else "Disabled")+" · "+str(p,"starts_on")+" through "+str(p,"ends_on")+" (BD time)",13,MUTED,false)
    a.text(tile,"Minimum "+money(p.optLong("min_subtotal"))+" · Cap "+if(p.isNull("max_discount"))"item subtotal"else money(p.optLong("max_discount")),13,TEXT,false)
    a.text(tile,"Uses "+p.optInt("uses")+"/"+p.optInt("max_uses")+" · Per buyer "+p.optInt("per_buyer_limit"),14,TEXT,false)
    val r=a.row();a.weighted(r,a.btn("Edit",false){couponEditor(p)});a.weighted(r,a.btn(if(p.optBoolean("active"))"Disable"else "Enable",false){try{couponConfirm(SellerSettingsPolicy.fields(p).put("active",!p.optBoolean("active")))}catch(_:Exception){a.toast("Invalid coupon record.")}});a.section(tile,r)
   }
  },{list.removeAllViews();a.text(list,"Coupon list temporarily unavailable.",14,RED,false);a.button(list,"Retry",true,a::renderSeller)})
 }
 fun couponEditor(old:JSONObject?){
  if(!a.admin())return;val create=old==null;a.base("seller_coupon",if(create)"Create sample coupon"else "Edit "+str(old,"code"))
  val content=content();a.button(content,"← Coupons",false){a.sellerTab="coupons";a.seller()};val c=a.card(content)
  val today=LocalDate.now(ZoneId.of("Asia/Dhaka"));val code=a.input(c,"Coupon code","CODE",1,20);code.setText(str(old,"code"));code.isEnabled=create
  a.text(c,"Discount type",13,MUTED,true);val kind=Spinner(a);kind.adapter=ArrayAdapter(a,android.R.layout.simple_spinner_dropdown_item,arrayOf("Percentage","Fixed BDT"));kind.setSelection(if(str(old,"kind")=="fixed")1 else 0);a.section(c,kind)
  val value=a.input(c,"Discount value (% or ৳)","Value",InputType.TYPE_CLASS_NUMBER,9);val minimum=a.input(c,"Minimum item subtotal","0",InputType.TYPE_CLASS_NUMBER,12);val cap=a.input(c,"Maximum discount (optional)","No cap",InputType.TYPE_CLASS_NUMBER,12)
  value.setText(if(create)"10"else str(old,"value"));minimum.setText(if(create)"0"else str(old,"min_subtotal"));cap.setText(str(old,"max_discount"))
  val start=a.input(c,"Starts on (Bangladesh date)","YYYY-MM-DD",1,10);val finish=a.input(c,"Ends on inclusive (Bangladesh date)","YYYY-MM-DD",1,10)
  start.setText(if(create)today.toString()else str(old,"starts_on"));finish.setText(if(create)today.plusDays(30).toString()else str(old,"ends_on"))
  val uses=a.input(c,"Total order use limit","1–100",InputType.TYPE_CLASS_NUMBER,3);val per=a.input(c,"Per-customer use limit","1–100",InputType.TYPE_CLASS_NUMBER,3)
  uses.setText(if(create)"20"else str(old,"max_uses"));per.setText(if(create)"1"else str(old,"per_buyer_limit"))
  val enabled=CheckBox(a).apply{text="Coupon enabled";isChecked=create||old?.optBoolean("active")==true};a.section(c,enabled)
  a.button(c,if(create)"Create sample coupon"else "Save changes",true){
   val f=obj("code",a.`val`(code).uppercase(Locale.ROOT),"kind",if(kind.selectedItemPosition==0)"percent"else "fixed","value",big(value,1,100000000),"min_subtotal",big(minimum,0,100000000000L),"max_discount",if(a.`val`(cap).isEmpty())null else big(cap,1,100000000000L),"starts_on",a.`val`(start),"ends_on",a.`val`(finish),"max_uses",big(uses,1,100),"per_buyer_limit",big(per,1,100),"active",enabled.isChecked,"revision",old?.optLong("revision")?:0L)
   if(!SellerSettingsPolicy.coupon(f)){a.toast("Invalid coupon code, discount, date or usage limit.");return@button};couponConfirm(f)
  }
 }
 fun couponConfirm(f:JSONObject){
  if(!a.admin()||!SellerSettingsPolicy.coupon(f))return;val owner=a.email;val slot="seller-coupon:$owner";val hash=CheckoutPolicy.hash(f.toString())
  AlertDialog.Builder(a).setTitle("Confirm coupon change").setMessage(f.optString("code")+" · "+f.optLong("value")+" "+f.optString("kind")+" · "+f.optString("starts_on")+" to "+f.optString("ends_on")+" · "+(if(f.optBoolean("active"))"Enabled"else "Disabled")+" · sample COD only").setNegativeButton("Cancel",null).setPositiveButton("Confirm"){_,_->
   a.task({
    val old=a.requireApi().pendingCheckout(slot);val replay=old!=null;if(replay&&!CheckoutPolicy.matchingPending(old,hash))throw MainActivity.PendingCheckoutException()
    val key=old?.optString("key")?:UUID.randomUUID().toString()
    if(!SellerPolicy.admin(Api.`object`(a.requireApi().rpc("account_snapshot",obj(),true)),owner))throw Api.HttpError(403,"seller_required")
    if(!replay&&!SellerSettingsPolicy.fresh(f,Api.arr(a.requireApi().rpc("account_coupons",obj(),true))))obj("stale",true)
    else{
     a.requireApi().reserveCheckout(slot,hash,key)
     val r=try{Api.`object`(a.requireApi().rpc("account_coupon_save",obj("p_data",f,"p_key",key),true))}catch(e:Api.HttpError){if(!replay&&CheckoutPolicy.deterministicRejection(e.status))a.requireApi().clearCheckout(slot);throw e}
     if(!SellerSettingsPolicy.ack(f,r))throw IOException("Coupon save unconfirmed");a.requireApi().clearCheckout(slot);r
    }
   },{r->a.toast(if(r.optBoolean("stale"))"Coupon changed or capacity reached. Refresh and review."else "Sample coupon saved.");a.sellerTab="coupons";a.seller()},{e->a.status(Api.friendly(e));a.toast(if(e is MainActivity.PendingCheckoutException)"Previous coupon save uncertain; review list first."else "Coupon save unconfirmed. Retry identical data or refresh.")})
  }.show()
 }
 fun sitePreview(title:String,sub:String,notice:String,pause:Boolean){
  if(!a.admin())return;val c=a.card(content());a.text(c,"Website maintenance",20,TEXT,true);a.text(c,"Local draft only · guarded settings API not deployed; use verified web Seller Center to save.",14,RED,true)
  val t=a.input(c,"Banner title","Title",1,80);val s=a.input(c,"Banner subtitle","Subtitle",1,160);val n=a.input(c,"Store announcement","Announcement",1,100)
  t.setText(title);s.setText(sub);n.setText(notice);val box=CheckBox(a).apply{text="Pause checkout (maintenance mode)";isChecked=pause};a.section(c,box)
  a.button(c,"Review settings draft",false){
   if(!SellerSettingsPolicy.site(a.`val`(t),a.`val`(s),a.`val`(n))){a.toast("Banner and announcement required within limits.");return@button}
   AlertDialog.Builder(a).setTitle("Local preview only").setMessage(a.`val`(t)+" · "+a.`val`(s)+" · "+a.`val`(n)+" · "+(if(box.isChecked)"Checkout paused"else "Checkout available")+". No changes saved. Guarded settings API needs approval.").setNegativeButton("Cancel",null).setPositiveButton("Open website"){_,_->a.openWeb("#page=admin")}.show()
  };a.button(c,"Refresh storefront data",false,a::sellerRefresh)
  a.text(c,"Recent audit",18,TEXT,true);val audit=a.sellerSnapshot?.optJSONArray("audit")
  if(audit==null||audit.length()==0)a.text(c,"No actions recorded.",14,MUTED,false)else for(r in a.rows(audit)){val date=OrderPolicy.`when`(str(r,"created_at"));if(date.isNotEmpty())a.text(c,SellerSettingsPolicy.auditLabel(r)+" · "+date,14,TEXT,false)}
 }
 fun quickActions(){
  if(!a.admin())return;val c=a.card(content());a.text(c,"Quick actions · Rules only, not AI",20,TEXT,true);a.text(c,"Read fixed reports or review proposed changes. No automatic action.",13,MUTED,false)
  val result=a.col();for(q in arrayOf("Sales","Low stock","Pending orders","Restock"))a.button(c,q,false){quickCommand(q,result)}
  val cmd=a.input(c,"Enter command","price #1 1500",1,500);a.button(c,"Review command",true){quickCommand(a.`val`(cmd),result)};a.section(c,result)
  a.text(c,"Commands: price/stock #SKU value · hide/show #SKU · confirm/cancel/pay #order · add: Name | category | price | stock · banner: Title | Subtitle · maintenance on/off",13,MUTED,false)
 }
 fun quickCommand(raw:String,result:LinearLayout){
  val snap=a.sellerSnapshot?:return;if(!a.admin()||!SellerPolicy.admin(snap,a.email))return;result.removeAllViews()
  val q=SellerSettingsPolicy.digits(raw.trim().lowercase(Locale.ROOT));val owner=a.email;val all=snap.optJSONArray("products")
  var m=Regex("^(price|দাম|stock|স্টক)\\s*#?([0-9]+)\\s+([0-9]+)$").matchEntire(q)
  if(m!=null){
   val id=SellerSettingsPolicy.integer(m.groupValues[2],1,Int.MAX_VALUE.toLong());val n=SellerSettingsPolicy.integer(m.groupValues[3],0,100000000)
   val p=SellerCatalogPolicy.find(all,id);val price=m.groupValues[1] in listOf("price","দাম")
   if(p==null||n<0||(price&&n<1)||(!price&&n>100000)){a.text(result,"Invalid SKU/value.",14,RED,false);return}
   try{val fields=obj("title",str(p,"title"),"category",str(p,"category"),"description",str(p,"description"),"price",if(price)n else p.optLong("price"),"stock",if(price)p.optLong("stock")else n)
    val data=SellerCatalogPolicy.bulk(p,fields);val message="SKU #$id · "+if(price)"Price "+money(p.optLong("price"))+" → "+money(n)else "Stock "+p.optInt("stock")+" → "+n
    a.text(result,message,15,TEXT,true);a.button(result,"Approve proposed change",true){a.sellerConfirm("bulk",p,data,owner,message)}
   }catch(_:Exception){a.text(result,"Invalid change.",14,RED,false)};return
  }
  m=Regex("^(hide|show)\\s*#?([0-9]+)$").matchEntire(q)
  if(m!=null){val action=m.groupValues[1];val p=SellerCatalogPolicy.find(all,SellerSettingsPolicy.integer(m.groupValues[2],1,Int.MAX_VALUE.toLong()));if(p==null||p.optBoolean("active")== (action=="show")){a.text(result,"SKU unavailable or already in requested state.",14,MUTED,false);return};a.button(result,"Review $action SKU #"+p.optLong("id"),true){a.sellerVisibility(p,false)};return}
  m=Regex("^(confirm|cancel|pay|কনফার্ম|বাতিল)\\s*#?([0-9]+)$").matchEntire(q)
  if(m!=null){val action=when(m.groupValues[1]){"কনফার্ম"->"confirm";"বাতিল"->"cancel";else->m.groupValues[1]};val o=OrderPolicy.find(snap.optJSONArray("orders"),SellerSettingsPolicy.integer(m.groupValues[2],1,Long.MAX_VALUE));if(o==null||!SellerOrderPolicy.eligible(o,action,null)){a.text(result,"Order no longer eligible.",14,RED,false);return};a.sellerOrderButton(result,o,action,"Review $action preview order",null);return}
  if(q.startsWith("add:")||q.startsWith("পণ্য যোগ:")){
   val parts=raw.substringAfter(':').split('|');if(parts.size==4){val title=parts[0].trim();val cat=parts[1].trim();val price=SellerSettingsPolicy.integer(SellerSettingsPolicy.digits(parts[2].trim()),1,100000000);val stock=SellerSettingsPolicy.integer(SellerSettingsPolicy.digits(parts[3].trim()),0,100000)
    if(SellerCatalogPolicy.valid(title,cat,"Created through rules",price,stock)){val p=obj("title",title,"category",cat,"description","Created through rules","price",price,"stock",stock);a.button(result,"Review add $title",true){a.sellerConfirm("product_add",null,p,owner,"Add $title · "+money(price)+" · stock $stock")};return}}
   a.text(result,"Use add: Name | category | price | stock",14,RED,false);return
  }
  if(q.matches(Regex("^maintenance\\s+(on|off)$"))||q.startsWith("banner:")){
   if(q.startsWith("banner:")){val parts=raw.substringAfter(':').split('|');if(parts.size==2&&SellerSettingsPolicy.site(parts[0],parts[1],a.announcement)){sitePreview(parts[0].trim(),parts[1].trim(),a.announcement,a.maintenance);return}}
   else{sitePreview(a.heroTitle,a.heroSubtitle,a.announcement,q.endsWith("on"));return};a.text(result,"Use banner: Title | Subtitle",14,RED,false);return
  }
  val metrics=SellerPolicy.metrics(snap)
  when{
   listOf("today","last month","আজ","গত মাস").any{q.contains(it)}->a.text(result,"That reporting period is not available.",14,MUTED,false)
   listOf("sales","বিক্রি","revenue","সেল").any{q.contains(it)}->a.text(result,"Recorded preview merchandise value "+money(metrics[3])+" · no actual revenue.",16,TEXT,true)
   listOf("pending","পেন্ডিং","অর্ডার").any{q.contains(it)}->a.text(result,"${metrics[2]} pending orders.",16,TEXT,true)
   listOf("restock","রিস্টক","কিনতে").any{q.contains(it)}->a.text(result,"Low-stock alerts available; not enough real history for reliable forecasting. No automatic purchase.",14,MUTED,false)
   listOf("stock","স্টক","inventory").any{q.contains(it)}->{var n=0;for(p in a.rows(all))if(p.optBoolean("active")&&p.optInt("stock")<=5){if(++n<=8)a.text(result,"#"+p.optLong("id")+" · "+str(p,"title")+" · "+p.optInt("stock"),14,TEXT,false)};a.text(result,"$n low-stock products.",15,TEXT,true)}
   else->a.text(result,"Unknown command. No action taken.",14,MUTED,false)
  }
 }
}
