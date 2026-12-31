package com.salessathi.market.qa

import android.graphics.drawable.GradientDrawable
import android.text.InputFilter
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.inputmethod.EditorInfo
import android.widget.*
import org.json.JSONObject
import java.util.Locale
import com.salessathi.market.qa.MarketActivityShell.Companion.WHITE
import com.salessathi.market.qa.MarketActivityShell.Companion.TEXT
import com.salessathi.market.qa.MarketActivityShell.Companion.MUTED
import com.salessathi.market.qa.MarketActivityShell.Companion.DEEP
import com.salessathi.market.qa.MarketActivityShell.Companion.RED
import com.salessathi.market.qa.MarketActivityShell.Companion.LINE
import com.salessathi.market.qa.MarketActivityShell.Companion.M
import com.salessathi.market.qa.MarketActivityShell.Companion.W

/** Actual native storefront, catalog filtering, category tiles and product rows. */
class MarketStorefront(private val a:MainActivity){
 private fun dp(n:Int)=a.dp(n.toFloat())
 private fun str(p:JSONObject?,k:String)=MainActivity.str(p,k)
 private fun money(n:Long)=MainActivity.money(n)
 private fun clear(){a.query="";a.category="";a.sort="";a.limit=24;show()}
 fun show(){
  a.base("store","আপনার পছন্দের বাজার");val content=requireNotNull(a.content);val banner=a.card(content)
  a.text(banner,"Marketplace Preview",17,DEEP,true);a.text(banner,a.announcement+" · বাস্তব ডেলিভারি বা পেমেন্ট নয়।",13,MUTED,false)
  if(!a.signed())a.button(banner,if(a.requireApi().hasSession())"সেশন পুনরায় সংযোগ করুন"else "লগইন / নতুন অ্যাকাউন্ট",true){if(a.requireApi().hasSession())a.loadSnapshot(true)else a.requireLogin("store")}
  else a.text(banner,(if(a.admin())"Seller • "else "স্বাগতম, ")+a.name,14,TEXT,true)
  if(a.maintenance)a.text(banner,"Maintenance · চেকআউট আপাতত বন্ধ।",14,RED,true)
  val filterPanel=a.card(content);val searchRow=a.row()
  val q=EditText(a).apply{textSize=15f;setTextColor(TEXT);setHintTextColor(MUTED);hint="Search in SalesSathi Market";setSingleLine(true);inputType=InputType.TYPE_CLASS_TEXT;imeOptions=EditorInfo.IME_ACTION_SEARCH;filters=arrayOf(InputFilter.LengthFilter(100));background=a.outlined(WHITE,7,LINE);setPadding(dp(12),dp(7),dp(8),dp(7));setText(a.query);contentDescription="পণ্য খুঁজুন"}
  searchRow.addView(q,LinearLayout.LayoutParams(0,dp(46),1f))
  val search=Runnable{a.hideKeyboard();a.query=a.`val`(q);a.category="";a.limit=24;show();scrollProducts()}
  searchRow.addView(a.btn("খুঁজুন",true,search),LinearLayout.LayoutParams(W,W));a.section(filterPanel,searchRow)
  q.setOnEditorActionListener{_,id,_->if(id==EditorInfo.IME_ACTION_SEARCH){search.run();true}else false}
  val filterRow=a.row();val all=mutableListOf("সব ক্যাটাগরি");all.addAll(CatalogPolicy.categories(a.products))
  if(a.category.isNotEmpty()&&a.category !in all)a.category=""
  val c=Spinner(a);c.contentDescription="ক্যাটাগরি নির্বাচন";c.adapter=ArrayAdapter(a,android.R.layout.simple_spinner_dropdown_item,all);c.setSelection(if(a.category.isEmpty())0 else all.indexOf(a.category))
  c.onItemSelectedListener=object:AdapterView.OnItemSelectedListener{
   override fun onNothingSelected(parent:AdapterView<*>?){}
   override fun onItemSelected(parent:AdapterView<*>?,view:View?,i:Int,id:Long){val next=if(i==0)""else all[i];if(next!=a.category){a.category=next;a.limit=24;paintCatalog()}}
  }
  a.weighted(filterRow,c);val sorts=arrayOf("প্রস্তাবিত","দাম কম → বেশি","দাম বেশি → কম","ক্যাটালগ রেটিং")
  val s=Spinner(a);s.contentDescription="পণ্য সাজান";s.adapter=ArrayAdapter(a,android.R.layout.simple_spinner_dropdown_item,sorts);s.setSelection(if(a.sort.isEmpty())0 else a.sort.toInt())
  s.onItemSelectedListener=object:AdapterView.OnItemSelectedListener{
   override fun onNothingSelected(parent:AdapterView<*>?){}
   override fun onItemSelected(parent:AdapterView<*>?,view:View?,i:Int,id:Long){val next=if(i==0)""else i.toString();if(next!=a.sort){a.sort=next;a.limit=24;paintCatalog()}}
  };a.weighted(filterRow,s);a.section(filterPanel,filterRow)
  val actions=a.row();a.weighted(actions,a.btn("Clear filters",false,::clear));a.weighted(actions,a.btn("Refresh",false,a::loadCatalog));a.section(filterPanel,actions)
  a.homeExtras=a.col();a.section(content,requireNotNull(a.homeExtras));a.catalogGrid=a.col();a.section(content,requireNotNull(a.catalogGrid));home();paintCatalog()
 }
 fun scrollProducts(){val scroll=a.scroll?:return;scroll.post{if(a.scroll===scroll&&a.catalogGrid!=null)scroll.smoothScrollTo(0,a.catalogGrid?.top?:0)}}
 fun home(){
  val home=a.homeExtras?:return;home.removeAllViews()
  val hero=a.row();hero.gravity=Gravity.CENTER_VERTICAL;hero.setPadding(dp(15),dp(18),dp(12),dp(18))
  hero.background=GradientDrawable(GradientDrawable.Orientation.TL_BR,intArrayOf(0xffffbd69.toInt(),0xffff822e.toInt(),0xfff16319.toInt())).apply{cornerRadius=dp(13).toFloat()}
  val copy=a.col();val kicker=a.text(copy,"DISCOVER THE MARKET",10,0xff9c3705.toInt(),true);kicker.background=a.bg(0xfffff6d8.toInt(),12);kicker.setPadding(dp(7),dp(6),dp(7),dp(6))
  a.text(copy,a.heroTitle,24,0xff3d1f07.toInt(),true);a.text(copy,a.heroSubtitle,13,0xff4d321e.toInt(),false)
  val explore=a.btn("Shop collection →",true,::scrollProducts);explore.setTextColor(WHITE);explore.background=a.bg(0xff392015.toInt(),7);a.section(copy,explore);hero.addView(copy,LinearLayout.LayoutParams(0,W,1.7f))
  val artwork=a.col();val laptop=ImageView(a).apply{setImageResource(R.drawable.hero_laptop);scaleType=ImageView.ScaleType.FIT_CENTER;contentDescription="Laptop artwork"};artwork.addView(laptop,LinearLayout.LayoutParams(M,dp(95)))
  val small=a.row();val phone=ImageView(a).apply{setImageResource(R.drawable.hero_phone);contentDescription="Smartphone artwork"};val watch=ImageView(a).apply{setImageResource(R.drawable.hero_watch);contentDescription="Watch artwork"}
  small.addView(phone,LinearLayout.LayoutParams(0,dp(70),1f));small.addView(watch,LinearLayout.LayoutParams(0,dp(70),1f));artwork.addView(small);hero.addView(artwork,LinearLayout.LayoutParams(0,W,1f));a.section(home,hero)
  val features=arrayOf("✓ Product catalog","🚚 Order preview","🛡 Secure accounts","⚡ Customer support")
  for(i in features.indices step 2){val row=a.row();for(j in i until i+2){val item=TextView(a).apply{text=features[j];setTextColor(TEXT);textSize=12f;gravity=Gravity.CENTER;setPadding(dp(4),dp(12),dp(4),dp(12));background=a.bg(WHITE,9)};a.weighted(row,item)};a.section(home,row)}
  val deals=CatalogPolicy.deals(a.products,4);if(deals.isNotEmpty()){a.text(home,"⚡ Flash deals",20,TEXT,true);a.text(home,"Illustrative catalog offers · বর্তমান নমুনা discount",12,MUTED,false);productPairs(home,deals,deals.size)}
  val cats=CatalogPolicy.categories(a.products)
  if(cats.isNotEmpty()){
   a.text(home,"Categories · "+cats.size,20,TEXT,true)
   for(i in cats.indices step 4){val group=a.row();for(j in i until minOf(i+4,cats.size)){
    val cat=cats[j];val tile=a.col();tile.setPadding(dp(4),dp(6),dp(4),dp(6));tile.background=a.outlined(WHITE,7,LINE)
    CatalogPolicy.active(a.products).firstOrNull{cat==str(it,"category")}?.let{tile.addView(a.picture(it,48))}
    val label=a.text(tile,cat.replace('-',' '),11,TEXT,false);label.gravity=Gravity.CENTER;label.maxLines=2;label.minHeight=dp(34)
    tile.contentDescription="Category $cat";tile.isFocusable=true;tile.setOnClickListener{if(!a.busy){a.category=cat;a.query="";a.limit=24;show();scrollProducts()}};a.weighted(group,tile)
   };for(j in cats.size-i until 4)a.weighted(group,View(a));a.section(home,group)}
  }
 }
 fun productPairs(container:LinearLayout,found:List<JSONObject>,max:Int){
  for(i in 0 until max step 2){
   val pair=a.row();pair.gravity=Gravity.TOP
   for(j in i until minOf(i+2,max)){
    val p=found[j];val id=p.optLong("id");val tile=a.col();tile.setPadding(dp(8),dp(8),dp(8),dp(10));tile.background=a.outlined(WHITE,9,LINE);a.weighted(pair,tile)
    val image=a.picture(p,132);image.isFocusable=true;image.setOnClickListener{if(!a.busy)a.detail(id)};tile.addView(image)
    if(p.optDouble("discount",0.0)>0){val tag=a.text(tile,"−"+String.format(Locale.US,"%.1f",p.optDouble("discount"))+"% · নমুনা",10,0xffb9450a.toInt(),true);tag.background=a.bg(0xffffe6ce.toInt(),4)}
    val title=a.text(tile,str(p,"title"),13,TEXT,true);title.maxLines=2;title.minHeight=dp(40);title.setOnClickListener{if(!a.busy)a.detail(id)}
    val variant=MainActivity.variant(p);if(variant.isNotEmpty())a.text(tile,variant,11,MUTED,false)
    a.text(tile,money(p.optLong("price")),17,DEEP,true);a.text(tile,"★ "+String.format(Locale.US,"%.1f",p.optDouble("rating",0.0))+" · Illustrative",11,0xff946300.toInt(),false)
    a.text(tile,if(p.optInt("stock")>0)"স্টক "+p.optInt("stock")else "স্টক শেষ",12,MUTED,false)
    a.button(tile,"বিস্তারিত",false){a.detail(id)};if(a.buyer()&&p.optInt("stock")>0)a.button(tile,"+ Cart",true){if(a.add(id,1)){a.toast("কার্টে যোগ হয়েছে");show()}}
   }
   if(i+1>=max)a.weighted(pair,View(a));a.section(container,pair)
  }
 }
 fun paintCatalog(){
  val grid=a.catalogGrid?:return;if(a.screen!="store")return;grid.removeAllViews()
  a.homeExtras?.visibility=if(a.query.isEmpty()&&a.category.isEmpty()&&a.catalogLoaded)View.VISIBLE else View.GONE
  if(a.catalogLoading&&!a.catalogLoaded){a.text(grid,"পণ্য লোড হচ্ছে…",16,MUTED,false);return}
  if(a.catalogError.isNotEmpty()){a.text(grid,a.catalogError,14,RED,true);a.button(grid,"Retry",true,a::loadCatalog);if(!a.catalogLoaded)return}
  val found=CatalogPolicy.search(a.products,a.query,a.category,a.sort);val title=when{a.query.isNotEmpty()->"Search results: "+a.query;a.category.isNotEmpty()->a.category.replace('-',' ');else->"Just for you"}
  a.text(grid,title,20,TEXT,true);a.text(grid,"${found.size} টি পণ্য",13,MUTED,false)
  val max=minOf(a.limit,found.size);productPairs(grid,found,max)
  if(max<found.size)a.button(grid,"আরও দেখুন · "+minOf(found.size-max,24)+" পণ্য",true){a.limit=CatalogPolicy.nextLimit(a.limit,found.size);val scroll=a.scroll?:return@button;val y=scroll.scrollY;paintCatalog();scroll.post{if(a.scroll===scroll)scroll.scrollTo(0,y)}}
  if(found.isEmpty()&&a.catalogLoaded){a.text(grid,"কোনো মিল পাওয়া যায়নি। অন্য নাম বা ক্যাটাগরি দিয়ে চেষ্টা করুন।",15,MUTED,false);a.button(grid,"Clear filters",false,::clear)}
  else if(!a.catalogLoaded)a.text(grid,"পণ্য এখনও লোড হয়নি। Refresh চাপুন।",15,MUTED,false)
 }
}
