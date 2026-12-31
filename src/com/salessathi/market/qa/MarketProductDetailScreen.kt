package com.salessathi.market.qa

import android.content.Intent
import android.graphics.Typeface
import android.text.Editable
import android.text.InputFilter
import android.text.InputType
import android.text.TextWatcher
import android.view.Gravity
import android.view.View
import android.view.inputmethod.EditorInfo
import android.widget.*
import org.json.JSONObject
import java.util.Locale
import com.salessathi.market.qa.MarketActivityShell.Companion.WHITE
import com.salessathi.market.qa.MarketActivityShell.Companion.ORANGE
import com.salessathi.market.qa.MarketActivityShell.Companion.TEXT
import com.salessathi.market.qa.MarketActivityShell.Companion.MUTED
import com.salessathi.market.qa.MarketActivityShell.Companion.DEEP
import com.salessathi.market.qa.MarketActivityShell.Companion.CHAT_GREEN
import com.salessathi.market.qa.MarketActivityShell.Companion.RED
import com.salessathi.market.qa.MarketActivityShell.Companion.SECONDARY
import com.salessathi.market.qa.MarketActivityShell.Companion.LINE
import com.salessathi.market.qa.MarketActivityShell.Companion.M
import com.salessathi.market.qa.MarketActivityShell.Companion.W

/** Native details: independently scrolling sections, SKU selection and guarded cart/checkout. */
class MarketProductDetailScreen(private val a:MainActivity){
 private fun dp(n:Int)=a.dp(n.toFloat())
 private fun str(p:JSONObject?,k:String)=MainActivity.str(p,k)
 private fun variant(p:JSONObject)=MainActivity.variant(p)
 private fun money(n:Long)=MainActivity.money(n)
 fun back(){
  when{
   a.detailOrigin=="wishlist"&&a.buyer()->a.wishlist()
   a.detailOrigin=="chat"&&a.signed()->a.chat()
   else->{a.store();val y=a.catalogScrollY;val view=a.scroll?:return;view.post{if(a.screen=="store"&&view===a.scroll)view.scrollTo(0,y)}}
  }
 }
 fun share(id:Long){
  if(!ProductPolicy.active(a.product(id)))return
  val share=Intent(Intent.ACTION_SEND).apply{type="text/plain";putExtra(Intent.EXTRA_TEXT,Api.MARKET+"?product="+id)}
  a.startActivity(Intent.createChooser(share,"পণ্যের লিংক"))
 }
 fun question(id:Long){
  val p=a.product(id);if(!ProductPolicy.active(p))return
  if(!a.signed()){a.pendingDetail=id;a.requireLogin("chat");return}
  if(a.buyer())a.chatDraft="SKU #$id ("+str(p,"title")+") সম্পর্কে জানতে চাই"
  a.inbox()
 }
 fun show(id:Long){
  val p=a.product(id);if(!ProductPolicy.active(p)||p==null){a.toast("পণ্য পাওয়া যায়নি।");return}
  if(a.screen=="store")a.scroll?.let{a.catalogScrollY=it.scrollY}
  a.detailOrigin=ProductPolicy.origin(a.screen,a.detailOrigin)?:"store";a.activeProduct=p;a.base("product","পণ্যের বিস্তারিত")
  val content=requireNotNull(a.content);val scroll=requireNotNull(a.scroll);val root=requireNotNull(a.root)
  val header=a.findViewById<LinearLayout>(R.id.top_header);header.removeAllViews();header.setPadding(dp(8),dp(6),dp(8),dp(6));header.setBackgroundColor(WHITE)
  val toolbar=a.row();toolbar.addView(a.btn("‹",false,::back),LinearLayout.LayoutParams(dp(44),dp(48)))
  val queryBox=EditText(a).apply{setSingleLine(true);textSize=13f;setTextColor(TEXT);setHintTextColor(MUTED);hint="Search in SalesSathi";background=a.outlined(WHITE,8,ORANGE);setPadding(dp(8),dp(6),dp(8),dp(6));imeOptions=EditorInfo.IME_ACTION_SEARCH;contentDescription="পণ্য অনুসন্ধান"}
  toolbar.addView(queryBox,LinearLayout.LayoutParams(0,dp(43),1f))
  queryBox.setOnEditorActionListener{_,event,_->if(event==EditorInfo.IME_ACTION_SEARCH){a.hideKeyboard();a.query=a.`val`(queryBox);a.category="";a.limit=24;a.store();a.scrollProducts();true}else false}
  val share=a.btn("↗",false){share(id)};share.contentDescription="পণ্যের লিংক শেয়ার";toolbar.addView(share,LinearLayout.LayoutParams(dp(44),dp(48)))
  if(!a.admin()){val cartButton=a.btn("🛒 "+CartPolicy.units(a.cart),false,a::cart);cartButton.contentDescription="কার্ট · "+CartPolicy.units(a.cart);toolbar.addView(cartButton,LinearLayout.LayoutParams(dp(53),dp(48)))}
  a.section(header,toolbar);val tabsScroll=HorizontalScrollView(a).apply{isHorizontalScrollBarEnabled=false};val tabs=a.row();tabsScroll.addView(tabs,FrameLayout.LayoutParams(W,W));header.addView(tabsScroll,LinearLayout.LayoutParams(M,W))
  val overview=a.card(content);val metrics=a.resources.displayMetrics;val photoHeight=minOf(380,maxOf(230,(metrics.widthPixels/metrics.density-48).toInt()))
  overview.addView(a.picture(p,photoHeight));if(str(p,"image").isNotEmpty())a.text(overview,"Photo · 1/1",12,MUTED,false)
  a.text(overview,money(p.optLong("price")),28,DEEP,true);a.text(overview,str(p,"title"),23,TEXT,true)
  a.text(overview,str(p,"category").replace('-',' ')+" · SKU #$id",13,MUTED,false);val max=ProductPolicy.maxQuantity(p)
  a.text(overview,if(max>0)"স্টক "+p.optInt("stock")else "স্টক শেষ",15,if(max>0)CHAT_GREEN else RED,true)
  a.text(overview,"★ "+String.format(Locale.US,"%.1f",p.optDouble("rating",0.0))+" · Illustrative catalog rating",13,0xff946300.toInt(),false)
  val options=ProductPolicy.variants(a.products,p)
  if(options.isNotEmpty()){
   a.text(overview,"Choose size / color",18,TEXT,true);a.text(overview,str(p,"variant_family")+" · প্রতিটি SKU-এর নিজস্ব দাম ও স্টক।",13,MUTED,false)
   for(v in options){val sku=v.optLong("id");val label=(variant(v).ifEmpty{str(v,"title")})+" · "+money(v.optLong("price"))+" · "+if(v.optInt("stock")>0)"Stock "+v.optInt("stock")else "Sold out"
    val choice=a.btn((if(sku==id)"✓ "else "")+label,sku==id){show(sku)};choice.isSelected=sku==id;choice.contentDescription=label+if(sku==id)" নির্বাচিত"else "";choice.isEnabled=sku!=id
    if(sku==id){choice.background=a.outlined(SECONDARY,8,ORANGE);choice.setTextColor(DEEP)};a.section(overview,choice)
   };a.text(overview,"Selected SKU #$id",13,MUTED,true)
  }
  val quantity=a.row();val qtyLabel=TextView(a).apply{text="পরিমাণ";setTextColor(TEXT);textSize=15f;setTypeface(null,Typeface.BOLD)};quantity.addView(qtyLabel,LinearLayout.LayoutParams(0,W,1f))
  val qty=EditText(a).apply{textSize=16f;setTextColor(TEXT);gravity=Gravity.CENTER;setSingleLine(true);inputType=InputType.TYPE_CLASS_NUMBER;filters=arrayOf(InputFilter.LengthFilter(2));setText("1");contentDescription="পণ্যের পরিমাণ";isEnabled=max>0&&a.buyer();background=a.outlined(WHITE,8,LINE)}
  val less=a.btn("−",false){qty.setText(maxOf(1,a.num(qty)-1).toString())};less.isEnabled=max>0&&a.buyer();quantity.addView(less,LinearLayout.LayoutParams(dp(44),dp(48)));quantity.addView(qty,LinearLayout.LayoutParams(dp(65),dp(48)))
  val more=a.btn("+",false){qty.setText(minOf(max,maxOf(1,a.num(qty))+1).toString())};more.isEnabled=max>0&&a.buyer();quantity.addView(more,LinearLayout.LayoutParams(dp(44),dp(48)));a.section(overview,quantity)
  if(!a.signed())a.button(overview,"কেনাকাটার জন্য লগইন",true){a.pendingDetail=id;a.requireLogin("product")}
  val notice=a.card(overview);notice.background=a.outlined(0xfff5f8fa.toInt(),8,0xffedf0f2.toInt());a.text(notice,"Preview store",15,TEXT,true);a.text(notice,"No real payment or delivery is available.",13,MUTED,false)
  val ratings=a.card(content);a.text(ratings,"Ratings & Reviews",19,TEXT,true);val reviews=a.col();a.section(ratings,reviews);a.text(reviews,"যাচাইকৃত নমুনা রিভিউ",17,TEXT,true);a.text(reviews,"রিভিউ ও Wishlist লোড করতে চাপুন।",13,MUTED,false)
  a.button(reviews,"রিভিউ দেখুন",false){a.loadReviews(id,reviews)};a.button(ratings,"💬 এই পণ্য সম্পর্কে প্রশ্ন",false){question(id)}
  val spec=a.card(content);a.text(spec,"Product Details",19,TEXT,true);a.text(spec,"Category · "+str(p,"category").replace('-',' '),15,TEXT,false);a.text(spec,"SKU · #$id",15,TEXT,false)
  if(str(p,"variant_family").isNotEmpty())a.text(spec,"Variant · "+str(p,"variant_family")+" "+variant(p),15,TEXT,false)
  a.text(spec,"Description",17,TEXT,true);a.text(spec,str(p,"description").ifEmpty{"No description supplied."},15,TEXT,false)
  val related=a.card(content);a.text(related,"Recommendations",19,TEXT,true);a.text(related,"More from this category",13,MUTED,false)
  val recommendations=ProductPolicy.related(a.products,p,8);if(recommendations.isEmpty())a.text(related,"No related items.",14,MUTED,false)else a.productPairs(related,recommendations,recommendations.size)
  val sections=arrayOf(overview,ratings,spec,related);val names=arrayOf("Overview","Ratings","Product Details","Recommendations")
  val tabButtons=sections.indices.map{i->a.btn(names[i],false){scroll.smoothScrollTo(0,sections[i].top)}.apply{textSize=12f;background=a.bg(WHITE,0);tabs.addView(this,LinearLayout.LayoutParams(W,dp(43)))}}
  val selectTab=Runnable{var pick=0;val y=scroll.scrollY+dp(12);for(i in sections.indices)if(sections[i].top<=y)pick=i
   val child=scroll.getChildAt(0);if(child.height-scroll.height-scroll.scrollY<dp(4)&&child.height>scroll.height)pick=3
   for(i in tabButtons.indices){val tab=tabButtons[i];tab.isSelected=i==pick;tab.setTextColor(if(i==pick)DEEP else MUTED);tab.background=a.bg(if(i==pick)SECONDARY else WHITE,0)}
  };scroll.setOnScrollChangeListener{_,_,_,_,_->selectTab.run()};selectTab.run()
  val fixed=a.col();fixed.setPadding(dp(8),dp(5),dp(8),dp(7));fixed.setBackgroundColor(WHITE);val feedback=a.text(fixed,"",12,RED,false);feedback.visibility=View.GONE;val actions=a.row()
  a.weighted(actions,a.btn("⌂ Store",false,::back));a.weighted(actions,a.btn("💬 Chat",false){question(id)})
  val buy=a.btn("Buy Now",true){val current=a.product(id);val n=a.num(qty)
   if(!ProductPolicy.canBuy(current,n,a.buyer(),a.maintenance)||current==null||current.optLong("price")!=p.optLong("price")){feedback.text="পণ্যের দাম/স্টক বা পরিমাণ যাচাই করুন।";feedback.visibility=View.VISIBLE;return@btn}
   a.checkout(linkedMapOf(id to n),false)
  };buy.background=a.bg(0xffffb122.toInt(),6);buy.setTextColor(0xff382600.toInt());a.weighted(actions,buy)
  val add=a.btn("Add to Cart",true){val current=a.product(id);val n=a.num(qty)
   if(!ProductPolicy.canAdd(current,a.cart[id]?:0,n,a.buyer())){feedback.text="কার্টে থাকা পরিমাণসহ স্টক যাচাই করুন।";feedback.visibility=View.VISIBLE;return@btn}
   if(a.add(id,n)){qty.setText(n.toString());feedback.text="কার্টে যোগ হয়েছে।";feedback.setTextColor(CHAT_GREEN);feedback.visibility=View.VISIBLE}
  };a.weighted(actions,add);a.section(fixed,actions)
  val price=Runnable{val n=a.num(qty);val valid=ProductPolicy.canBuy(a.product(id),n,a.buyer(),a.maintenance);buy.isEnabled=valid;buy.text="Buy Now"+if(valid)"\n"+money(n*p.optLong("price"))else "";add.isEnabled=ProductPolicy.canAdd(a.product(id),a.cart[id]?:0,n,a.buyer())}
  qty.addTextChangedListener(object:TextWatcher{override fun beforeTextChanged(s:CharSequence?,start:Int,count:Int,after:Int){};override fun onTextChanged(s:CharSequence?,start:Int,before:Int,count:Int){feedback.visibility=View.GONE;feedback.setTextColor(RED);price.run()};override fun afterTextChanged(s:Editable?) {}})
  price.run();root.addView(fixed,LinearLayout.LayoutParams(M,W));a.loadReviews(id,reviews)
 }
}
