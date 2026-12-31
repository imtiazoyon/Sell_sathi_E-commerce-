package com.salessathi.market.qa

import android.app.AlertDialog
import android.widget.*
import org.json.*
import java.util.Locale
import com.salessathi.market.qa.MarketActivityShell.Companion.TEXT
import com.salessathi.market.qa.MarketActivityShell.Companion.MUTED
import com.salessathi.market.qa.MarketActivityShell.Companion.DEEP
import com.salessathi.market.qa.MarketActivityShell.Companion.RED
import com.salessathi.market.qa.MarketActivityShell.Companion.SECONDARY
import com.salessathi.market.qa.MarketActivityShell.Companion.W

/** Buyer-matched wishlist and delivered sample review UI, with fresh server eligibility. */
class MarketEngagementScreen(private val a:MainActivity){
 private fun obj(vararg items:Any?)=Api.obj(*items)
 private fun dp(n:Int)=a.dp(n.toFloat())
 private fun str(p:JSONObject?,k:String)=MainActivity.str(p,k)
 private fun money(n:Long)=MainActivity.money(n)
 private fun same(owner:String)=a.buyer()&&a.email.equals(owner,ignoreCase=true)
 @Throws(Exception::class)
 fun verifyBuyer(owner:String){if(!EngagementPolicy.sameBuyer(owner,Api.`object`(a.requireApi().rpc("account_snapshot",obj(),true))))throw Api.HttpError(403,"buyer_required")}
 fun loadReviews(id:Long,pane:LinearLayout){
  if(a.busy)return;val b=a.buyer();val owner=a.email;pane.removeAllViews();a.text(pane,"যাচাইকৃত নমুনা রিভিউ",17,TEXT,true);a.text(pane,"রেটিং ও Wishlist লোড হচ্ছে…",13,MUTED,false)
  a.task({
   val rating=Api.`object`(a.requireApi().rpc("market_demo_reviews",obj("p_product_id",id),false))
   val own=if(b)Api.`object`(a.requireApi().rpc("market_engagement_state",obj("p_product_id",id),true))else JSONObject()
   obj("rating",rating,"own",own)
  },{all->
   if(!pane.isAttachedToWindow||a.screen!="product"||a.activeProduct?.optLong("id")!=id||!a.email.equals(owner,true))return@task
   pane.removeAllViews();val r=all.optJSONObject("rating");val own=all.optJSONObject("own");a.text(pane,"Verified demo order reviews",17,TEXT,true)
   if(EngagementPolicy.validRating(r)&&r!=null){
    a.text(pane,"★ "+String.format(Locale.US,"%.1f",r.optDouble("average"))+" / 5",24,DEEP,true);a.text(pane,EngagementPolicy.count(r.opt("count")).toString()+" টি যাচাইকৃত নমুনা রেটিং",14,MUTED,false)
    val tags=r.optJSONObject("feedback");if(tags!=null)for(k in EngagementPolicy.CODES.indices){val n=EngagementPolicy.count(tags.opt(EngagementPolicy.CODES[k]));if(n>0){val tag=a.text(pane,EngagementPolicy.LABELS[k]+" · "+n,14,TEXT,false);tag.setPadding(dp(8),dp(5),dp(8),dp(5));tag.background=a.bg(SECONDARY,8)}}
   }else a.text(pane,"এখনও যাচাইকৃত নমুনা রেটিং নেই।",14,MUTED,false)
   a.text(pane,"Catalog-এর illustrative stars থেকে আলাদা। কোনো বাস্তব ডেলিভারি বা পেমেন্ট বোঝায় না।",13,MUTED,false)
   if(b&&a.buyer()&&own!=null){
    val saved=own.optBoolean("saved");a.button(pane,if(saved)"♥ Wishlist-এ আছে · Remove"else "♡ Save to wishlist",false){setWishlist(id,!saved,owner){loadReviews(id,pane)}}
    if(EngagementPolicy.eligible(own).isNotEmpty())a.button(pane,"নিজের delivered sample order রেট করুন",true){reviewDialog(id,own,pane,owner)}
    else a.text(pane,if(EngagementPolicy.count(own.opt("reviewed_count"))>0)"আপনার রেটিং সংরক্ষিত আছে। অন্য delivered sample order হলে রেট করতে পারবেন।"else "নিজের delivered sample order হলে রেটিং দিতে পারবেন।",13,MUTED,false)
   }else if(!a.signed())a.button(pane,"Wishlist ও রিভিউ-এর জন্য লগইন",false){a.pendingDetail=id;a.requireLogin("product")}
   a.button(pane,"↻ Refresh ratings",false){loadReviews(id,pane)}
  },{if(pane.isAttachedToWindow){pane.removeAllViews();a.text(pane,"Ratings and wishlist temporarily unavailable.",14,RED,false);a.button(pane,"Retry",false){loadReviews(id,pane)}}})
 }
 fun setWishlist(id:Long,save:Boolean,owner:String,refresh:Runnable){
  if(!same(owner)||id<=0)return
  a.task({
   verifyBuyer(owner);if(save&&EngagementPolicy.findActive(Api.arr(a.requireApi().rpc("lab_public_catalog",obj(),false)),id)==null)obj("stale",true)
   else Api.`object`(a.requireApi().rpc("market_wishlist_set",obj("p_product_id",id,"p_saved",save),true))
  },{r->a.toast(when{r.optBoolean("stale")->"পণ্য আর পাওয়া যাচ্ছে না।";EngagementPolicy.acknowledged(r,id,save)->if(save)"Wishlist-এ রাখা হয়েছে"else "Wishlist থেকে সরানো হয়েছে";else->"পরিবর্তন নিশ্চিত হয়নি।"});refresh.run()},{a.toast("Wishlist পরিবর্তন নিশ্চিত হয়নি। আবার যাচাই করুন।");refresh.run()})
 }
 fun reviewDialog(id:Long,state:JSONObject,pane:LinearLayout,owner:String){
  if(!same(owner))return;val eligible=EngagementPolicy.eligible(state);if(eligible.isEmpty())return
  val fields=a.col();fields.setPadding(dp(15),dp(8),dp(15),dp(8))
  val opts=mutableListOf("Choose delivered sample order");for(n in eligible)opts.add("Order #$n")
  a.text(fields,"Delivered sample order",13,MUTED,true);val order=Spinner(a);order.adapter=ArrayAdapter(a,android.R.layout.simple_spinner_dropdown_item,opts);a.section(fields,order)
  a.text(fields,"Rating",13,MUTED,true);val stars=Spinner(a);stars.adapter=ArrayAdapter(a,android.R.layout.simple_spinner_dropdown_item,arrayOf("Choose 1–5","5 / 5","4 / 5","3 / 5","2 / 5","1 / 5"));a.section(fields,stars)
  a.text(fields,"Feedback topic",13,MUTED,true);val topic=Spinner(a);topic.adapter=ArrayAdapter(a,android.R.layout.simple_spinner_dropdown_item,EngagementPolicy.LABELS);a.section(fields,topic)
  val dialog=AlertDialog.Builder(a).setTitle("নমুনা রিভিউ দিন").setMessage("রেটিং ও নির্বাচিত topic প্রকাশিত হবে, নাম বা অর্ডার নম্বর নয়। কোনো বাস্তব ডেলিভারি বা পেমেন্ট নয়।").setView(fields).setNegativeButton("Cancel",null).setPositiveButton("Submit",null).create()
  dialog.setOnShowListener{dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener{
   val pos=order.selectedItemPosition;val star=stars.selectedItemPosition;val t=topic.selectedItemPosition;val oid=if(pos>0&&pos<=eligible.size)eligible[pos-1]else 0L;val rating=if(star>0)6-star else 0;val feedback=EngagementPolicy.CODES.getOrNull(t)?:""
   if(!EngagementPolicy.reviewValid(id,oid,rating,feedback,state)){a.toast("Delivered order, 1–5 rating ও feedback বেছে নিন।");return@setOnClickListener}
   dialog.dismiss()
   AlertDialog.Builder(a).setTitle("রিভিউ প্রকাশ করবেন?").setMessage("Order #$oid · SKU #$id · ★ $rating / 5").setNegativeButton("না",null).setPositiveButton("হ্যাঁ"){_,_->
    a.task({
     verifyBuyer(owner)
     if(EngagementPolicy.findActive(Api.arr(a.requireApi().rpc("lab_public_catalog",obj(),false)),id)==null)obj("stale",true)
     else{
      val fresh=Api.`object`(a.requireApi().rpc("market_engagement_state",obj("p_product_id",id),true))
      if(!EngagementPolicy.reviewValid(id,oid,rating,feedback,fresh))obj("stale",true)
      else try{Api.`object`(a.requireApi().rpc("market_demo_review_submit",obj("p_order_id",oid,"p_product_id",id,"p_rating",rating,"p_feedback",feedback),true))}
      catch(e:Api.HttpError){if(e.status==403&&e.code=="42501"){verifyBuyer(owner);obj("stale",true)}else throw e}
     }
    },{r->a.toast(when{r.optBoolean("stale")->"Order আর eligible নয় অথবা রিভিউ আগেই জমা হয়েছে।";EngagementPolicy.acknowledged(r,id,true)->"যাচাইকৃত রিভিউ সংরক্ষিত হয়েছে।";else->"রিভিউ নিশ্চিত হয়নি।"});loadReviews(id,pane)},{a.toast("রিভিউ নিশ্চিত হয়নি। নতুন অবস্থা যাচাই করুন।");loadReviews(id,pane)})
   }.show()
  }};dialog.show()
 }
 fun wishlist(){
  if(!a.buyer()){if(!a.signed())a.requireLogin("account")else a.toast("Buyer account প্রয়োজন।");return}
  a.base("wishlist","Wishlist");val owner=a.email;val content=requireNotNull(a.content);val head=a.card(content);a.text(head,"Wishlist",21,TEXT,true);a.button(head,"Continue shopping",false,a::store)
  val list=a.col();a.section(content,list);a.text(list,"আপনার saved product লোড হচ্ছে…",14,MUTED,false)
  a.task({verifyBuyer(owner);val saved=Api.arr(a.requireApi().rpc("market_wishlist_list",obj(),true));val catalog=Api.arr(a.requireApi().rpc("lab_public_catalog",obj(),false));obj("saved",saved,"catalog",catalog)},{all->
   if(!same(owner))return@task;a.products=all.optJSONArray("catalog")?:JSONArray();list.removeAllViews()
   val items=EngagementPolicy.shownWishlist(all.optJSONArray("saved"),a.products);a.text(list,"শুধু উপলভ্য catalog পণ্য দেখানো হচ্ছে।",13,MUTED,false)
   if(items.isEmpty())a.text(list,"Wishlist খালি। Product Details থেকে Save to wishlist চাপুন।",16,MUTED,false)
   for(p in items){
    val id=p.optLong("id");val c=a.card(list);val item=a.row();val photo=a.picture(p,76);item.addView(photo,LinearLayout.LayoutParams(dp(76),dp(76)))
    val info=a.col();info.setPadding(dp(9),0,0,0);a.text(info,str(p,"title"),17,TEXT,true);a.text(info,money(p.optLong("price"))+" · "+if(p.optInt("stock")>0)"In stock"else "Sold out",14,DEEP,true)
    val variant=MainActivity.variant(p);a.text(info,"SKU #$id"+if(variant.isEmpty())""else " · $variant",13,MUTED,false);item.addView(info,LinearLayout.LayoutParams(0,W,1f));a.section(c,item)
    val actions=a.row();a.weighted(actions,a.btn("View product",true){a.detail(id)});a.weighted(actions,a.btn("Remove",false){setWishlist(id,false,owner,::wishlist)});a.section(c,actions)
   };a.button(list,"↻ Refresh wishlist",false,::wishlist)
  },{list.removeAllViews();a.text(list,"Wishlist temporarily unavailable.",14,RED,false);a.button(list,"Retry",true,::wishlist)})
 }
}
