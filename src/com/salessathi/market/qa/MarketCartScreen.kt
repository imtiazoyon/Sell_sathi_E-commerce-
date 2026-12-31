package com.salessathi.market.qa

import android.text.InputFilter
import android.text.InputType
import android.view.Gravity
import android.widget.*
import org.json.*
import com.salessathi.market.qa.MarketActivityShell.Companion.TEXT
import com.salessathi.market.qa.MarketActivityShell.Companion.MUTED
import com.salessathi.market.qa.MarketActivityShell.Companion.DEEP
import com.salessathi.market.qa.MarketActivityShell.Companion.RED
import com.salessathi.market.qa.MarketActivityShell.Companion.WHITE
import com.salessathi.market.qa.MarketActivityShell.Companion.LINE
import com.salessathi.market.qa.MarketActivityShell.Companion.W

/** Buyer-scoped live catalog revalidation and cart view. */
class MarketCartScreen(private val a:MainActivity){
 private fun dp(n:Int)=a.dp(n.toFloat())
 private fun str(p:JSONObject?,k:String)=MainActivity.str(p,k)
 private fun money(n:Long)=MainActivity.money(n)
 private fun content()=requireNotNull(a.content)
 @Throws(Exception::class)
 fun freshBuyerCatalog():JSONObject{
  val account=Api.`object`(a.requireApi().rpc("account_snapshot",Api.obj(),true))
  if(account.optString("role")!="buyer"||account.optString("email","").isEmpty())throw Api.HttpError(403,"buyer_required")
  val pub=Api.arr(a.requireApi().rpc("lab_public_catalog",Api.obj(),false));return Api.obj("account",account,"public_catalog",pub)
 }
 fun applyFresh(data:JSONObject,owner:String):Boolean{
  val account=data.optJSONObject("account")
  if(account==null||!CartPolicy.sameOwner("buyer",owner,account.optString("role"),account.optString("email"))){a.resetAccount();a.login("login");a.toast("অ্যাকাউন্ট বদলেছে। আবার লগইন করুন।");return false}
  a.applySnapshot(account);data.optJSONArray("public_catalog")?.let{a.products=it};return a.buyer()
 }
 fun show(){
  if(!a.buyer()){if(!a.signed())a.requireLogin("cart")else{a.base("cart","কার্ট");a.text(content(),"কেনাকাটার জন্য buyer account প্রয়োজন।",16,MUTED,false)};return}
  a.base("cart","আমার শপিং কার্ট");a.text(content(),"দাম ও স্টক যাচাই করছি…",14,MUTED,false)
  val owner=a.email;a.task(::freshBuyerCatalog,{data->if(applyFresh(data,owner))render("")},{e->a.status(Api.friendly(e));render("দাম বা স্টক যাচাই সম্ভব হয়নি। Checkout বন্ধ আছে।")})
 }
 fun render(error:String){
  a.base("cart","আমার শপিং কার্ট");val content=content();a.text(content,CartPolicy.units(a.cart).toString()+" items · Preview order only",14,MUTED,false)
  if(error.isNotEmpty()){a.text(content,error,14,RED,true);a.button(content,"Retry refresh",true,::show)}else a.button(content,"↻ দাম ও স্টক Refresh",false,::show)
  if(a.cart.isEmpty()){val empty=a.card(content);a.text(empty,"কার্ট খালি।",18,TEXT,true);a.button(empty,"Continue shopping",true,a::store);return}
  var total=0L;var valid=true
  for((id,q) in a.cart.toMap()){
   val p=a.product(id);val c=a.card(content)
   if(!ProductPolicy.active(p)||p==null){valid=false;a.text(c,"SKU #$id আর পাওয়া যাচ্ছে না।",16,RED,true);a.button(c,"সরান",false){a.cart.remove(id);render(error)};continue}
   val item=a.row();val photo=a.picture(p,72);item.addView(photo,LinearLayout.LayoutParams(dp(72),dp(72)));val info=a.col();info.setPadding(dp(9),0,0,0)
   a.text(info,str(p,"title"),16,TEXT,true);val variant=MainActivity.variant(p);a.text(info,"SKU #$id"+if(variant.isEmpty())""else " · $variant",12,MUTED,false);a.text(info,money(p.optLong("price"))+" each · Stock "+p.optInt("stock"),13,MUTED,false)
   item.addView(info,LinearLayout.LayoutParams(0,W,1f));a.section(c,item)
   if(CartPolicy.valid(p,q))total+=p.optLong("price")*q else{valid=false;a.text(c,"এই পরিমাণ আর স্টকে নেই। কমান বা সরান।",13,RED,true)}
   val controls=a.row();a.weighted(controls,a.btn("−",false){if(q>1)a.cart[id]=q-1 else a.cart.remove(id);render(error)})
   val count=EditText(a).apply{setSingleLine(true);inputType=InputType.TYPE_CLASS_NUMBER;filters=arrayOf(InputFilter.LengthFilter(2));setText(q.toString());gravity=Gravity.CENTER;setTextColor(TEXT);contentDescription="SKU #$id পরিমাণ";background=a.outlined(WHITE,7,LINE)}
   controls.addView(count,LinearLayout.LayoutParams(dp(56),dp(48)))
   a.weighted(controls,a.btn("Update",false){val n=a.num(count);if(n>=1&&n<=ProductPolicy.maxQuantity(p)){a.cart[id]=n;render(error)}else a.toast("স্টকের মধ্যে পরিমাণ দিন।")})
   a.weighted(controls,a.btn("+",false){if(q<ProductPolicy.maxQuantity(p))a.cart[id]=q+1 else a.toast("স্টক সীমা।");render(error)});a.section(c,controls)
   if(CartPolicy.valid(p,q))a.text(c,"মোট "+money(p.optLong("price")*q),16,DEEP,true);a.button(c,"সরান",false){a.cart.remove(id);render(error)}
  }
  val summary=a.card(content);a.text(summary,if(valid)"পণ্যের মোট "+money(total)else "পরিমাণ ঠিক করুন",22,DEEP,true)
  val next=a.btn("Proceed to checkout · Preview COD",true){a.checkout(LinkedHashMap(a.cart),true)};next.isEnabled=valid&&error.isEmpty()&&!a.maintenance;a.section(summary,next)
  if(a.maintenance)a.text(summary,"Maintenance · Checkout বন্ধ",14,RED,true);a.text(summary,"QA নমুনা order; কোনো বাস্তব টাকা বা shipment নয়। Cart এই signed-in app session-এর মধ্যে থাকে।",13,MUTED,false)
 }
 fun lines(selection:Map<Long,Int>):JSONArray=try{CartPolicy.lines(a.products,selection)}catch(e:JSONException){throw IllegalArgumentException(e)}
 fun num(t:EditText)=a.`val`(t).toIntOrNull()?:0
 fun add(id:Long,count:Int):Boolean{
  val p=a.product(id);val q=a.cart[id]?:0;if(!ProductPolicy.canAdd(p,q,count,a.buyer())){a.toast("পরিমাণ বা স্টক যাচাই করুন।");return false};a.cart[id]=q+count;return true
 }
}
