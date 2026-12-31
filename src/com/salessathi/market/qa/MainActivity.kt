package com.salessathi.market.qa

import android.app.Activity
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.content.Intent
import android.content.ActivityNotFoundException
import android.graphics.*
import android.graphics.pdf.PdfDocument
import android.net.Uri
import android.text.StaticLayout
import android.text.TextPaint
import android.util.Base64
import android.util.LruCache
import android.widget.*
import org.json.*
import java.io.*
import java.util.*
import java.util.concurrent.*

/** Native Market composition root, lifecycle and user-selected file results. */
class MainActivity:MarketActivityShell(){
 @JvmField val net:ExecutorService=Executors.newSingleThreadExecutor()
 @JvmField val images:ExecutorService=Executors.newFixedThreadPool(3)
 @JvmField val timer=Handler(Looper.getMainLooper())
 @JvmField val photoCache:LruCache<String,Bitmap> = object:LruCache<String,Bitmap>(12*1024*1024){override fun sizeOf(key:String,b:Bitmap)=b.byteCount}
 @JvmField internal var nativeCalls:NativeHumanCalls?=null
 @JvmField var api:Api?=null
 @JvmField var catalogGrid:LinearLayout?=null;@JvmField var homeExtras:LinearLayout?=null;@JvmField var messages:LinearLayout?=null;@JvmField var chatHint:TextView?=null
 @JvmField var authMode="login";@JvmField var loginTarget="store";@JvmField var authEmail=""
 @JvmField var sellerInboxFilter="all";@JvmField var sellerInboxQuery="";@JvmField var sellerInboxOwner=""
 @JvmField var sellerThreads=JSONArray();@JvmField var sellerThreadsLoaded=false
 @JvmField val sellerDrafts:MutableMap<String,String> = HashMap()
 @JvmField val sellerRead:MutableMap<String,Long> = HashMap()
 @JvmField var sellerThreadList:LinearLayout?=null;@JvmField var sellerUnread:TextView?=null;@JvmField var threadDigest=""
 @JvmField var sellerQuery="";@JvmField var sellerLimit=20
 @JvmField var selectedPhoto:String?=null;@JvmField var photoOwner="";@JvmField var photoEpoch=-1;@JvmField var editorPhoto:ImageView?=null;@JvmField var photoStatus:TextView?=null
 @JvmField var sellerTab="products";@JvmField var sellerDays=30;@JvmField var sellerSnapshot:JSONObject?=null
 @JvmField var name="";@JvmField var email="";@JvmField var query="";@JvmField var category="";@JvmField var sort="";@JvmField var thread:String?=null;@JvmField var threadName="";@JvmField var chatDraft=""
 @JvmField var heroTitle="Discover more. Shop smarter.";@JvmField var heroSubtitle="Explore our curated catalog across 24 categories.";@JvmField var announcement="Catalog preview · Payments and delivery are not available";@JvmField var catalogError=""
 @JvmField var catalogLoaded=false;@JvmField var catalogLoading=false;@JvmField var limit=24;@JvmField var maintenance=false;@JvmField var resumed=false
 @JvmField var products=JSONArray();@JvmField var orders=JSONArray();@JvmField val pendingKeys=HashMap<String,String>()
 @JvmField var activeProduct:JSONObject?=null
 private var pendingInvoice:ByteArray?=null;private var checkoutDraft:JSONObject?=null;private var invoiceOwner="";private var invoiceRole=""
 @JvmField var sellerOrderFilter="all";@JvmField var checkoutFromCart=true;@JvmField var detailOrigin="store";@JvmField var catalogScrollY=0;@JvmField var pendingDetail=0L
 @JvmField var composer:EditText?=null;@JvmField var inboxMessages=JSONArray();@JvmField var inboxCalls=JSONArray();@JvmField var inboxMore=false;@JvmField var inboxOlder=false;@JvmField var lastMessages=""
 fun interface Done<T>{fun accept(value:T)}
 companion object {
  @JvmField val DISTRICTS=AddressPolicy.DISTRICTS
  @JvmStatic fun str(j:JSONObject?,k:String)=if(j==null||j.isNull(k))""else j.optString(k,"")
  @JvmStatic fun variant(p:JSONObject?):String{val a=str(p,"variant_size");val b=str(p,"variant_color");return a+(if(a.isEmpty()||b.isEmpty())""else " / ")+b}
  @JvmStatic fun money(n:Long)="৳"+String.format(Locale.US,"%,d",n)
 }
 private val lifecycle=MarketActivityLifecycle(this)
 @JvmField val poll:Runnable=lifecycle.poll
 private val accountRuntime=MarketAccountRuntime(this)
 private val media=MarketMedia(this)
 private val storefront=MarketStorefront(this)
 private val productDetailScreen=MarketProductDetailScreen(this)
 private val engagementScreen=MarketEngagementScreen(this)
 private val authScreens=MarketAuthScreens(this)
 private val sellerDashboard=MarketSellerDashboard(this)
 private val sellerSettings=MarketSellerSettings(this)
 private val sellerCatalogScreen=MarketSellerCatalog(this)
 private val cartScreen=MarketCartScreen(this)
 private val checkoutScreen=MarketCheckoutScreen(this)
 private val addressScreen=MarketAddressScreen(this)
 private val orderScreen=MarketOrderScreen(this)
 private val inboxScreen=MarketInboxScreen(this)
 override fun onCreate(state:Bundle?){super.onCreate(state);lifecycle.create()}
 override fun onResume(){super.onResume();lifecycle.resume()}
 override fun onPause(){lifecycle.pause();super.onPause()}
 override fun onDestroy(){lifecycle.destroy();super.onDestroy()}
 override fun onBackPressed(){lifecycle.back()}
 fun requireApi():Api=requireNotNull(api){"Activity not initialized"}
 fun <T> task(work:Callable<T>,success:Done<T>){lifecycle.task(work,success::accept,null)}
 fun <T> task(work:Callable<T>,success:Done<T>,failure:Done<Exception>?){lifecycle.task(work,success::accept,failure?.let{java.util.function.Consumer{e->it.accept(e)}})}
 fun invalidateRevokedSession()=lifecycle.invalidateRevokedSession()
 fun clearPrivateCommerceState(){checkoutDraft=null;pendingInvoice=null;invoiceOwner="";invoiceRole=""}
 fun resetAccount()=accountRuntime.reset()
 fun applySnapshot(data:JSONObject)=accountRuntime.applySnapshot(data)
 fun loadSnapshot(goStore:Boolean)=accountRuntime.loadSnapshot(goStore)
 fun loadCatalog()=accountRuntime.loadCatalog()
 fun rows(a:JSONArray?):List<JSONObject>{val out=ArrayList<JSONObject>();if(a!=null)for(i in 0 until a.length())a.optJSONObject(i)?.let(out::add);return out}
 fun product(id:Long):JSONObject?=rows(products).firstOrNull{it.optLong("id")==id}
 fun picture(p:JSONObject,height:Int)=media.picture(p,height)
 @Throws(Exception::class) fun loadPhoto(u:String)=media.load(u)
 override fun store()=storefront.show()
 fun scrollProducts()=storefront.scrollProducts()
 fun home()=storefront.home()
 fun productPairs(container:LinearLayout,found:List<JSONObject>,max:Int)=storefront.productPairs(container,found,max)
 fun paintCatalog()=storefront.paintCatalog()
 fun backFromDetail()=productDetailScreen.back()
 fun shareProduct(id:Long)=productDetailScreen.share(id)
 fun productQuestion(id:Long)=productDetailScreen.question(id)
 fun detail(id:Long)=productDetailScreen.show(id)
 fun num(t:EditText)=cartScreen.num(t)
 fun add(id:Long,count:Int)=cartScreen.add(id,count)
 @Throws(Exception::class) fun verifyEngagementBuyer(owner:String)=engagementScreen.verifyBuyer(owner)
 fun loadReviews(id:Long,pane:LinearLayout)=engagementScreen.loadReviews(id,pane)
 fun setWishlist(id:Long,save:Boolean,owner:String,refresh:Runnable)=engagementScreen.setWishlist(id,save,owner,refresh)
 fun reviewDialog(id:Long,state:JSONObject,pane:LinearLayout,owner:String)=engagementScreen.reviewDialog(id,state,pane,owner)
 fun wishlist()=engagementScreen.wishlist()
 fun requireLogin(target:String)=authScreens.requireLogin(target)
 fun routeSignedIn()=authScreens.routeSignedIn()
 fun passwordField(parent:LinearLayout,caption:String,hint:String)=authScreens.passwordField(parent,caption,hint)
 fun login(mode:String)=authScreens.login(mode)
 fun askLogout()=authScreens.askLogout()
 override fun account()=authScreens.account()
 override fun seller()=sellerDashboard.show()
 fun sellerRefresh()=sellerDashboard.refresh()
 fun metricPair(parent:LinearLayout,left:String,lv:String,right:String,rv:String)=sellerDashboard.metricPair(parent,left,lv,right,rv)
 fun renderSeller()=sellerDashboard.render()
 fun big(e:EditText,min:Long,max:Long)=sellerSettings.big(e,min,max)
 fun couponsView()=sellerSettings.couponsView()
 fun couponEditor(old:JSONObject?)=sellerSettings.couponEditor(old)
 fun couponConfirm(f:JSONObject)=sellerSettings.couponConfirm(f)
 fun sitePreview(title:String,sub:String,notice:String,pause:Boolean)=sellerSettings.sitePreview(title,sub,notice,pause)
 fun quickActions()=sellerSettings.quickActions()
 fun quickCommand(raw:String,result:LinearLayout)=sellerSettings.quickCommand(raw,result)
 fun sellerCatalog()=sellerCatalogScreen.catalog()
 fun whole(e:EditText)=sellerCatalogScreen.whole(e)
 fun sellerEditor(old:JSONObject?)=sellerCatalogScreen.editor(old)
 fun sellerVisibility(old:JSONObject,delete:Boolean)=sellerCatalogScreen.visibility(old,delete)
 fun sellerVariant(old:JSONObject)=sellerCatalogScreen.variant(old)
 fun sellerConfirm(action:String,old:JSONObject?,p:JSONObject,owner:String,message:String)=sellerCatalogScreen.confirm(action,old,p,owner,message)
 @Throws(Exception::class) fun compressProductPhoto(uri:Uri?)=sellerCatalogScreen.compress(uri)
 fun sellerAnalytics()=sellerDashboard.analytics()
 @Throws(Exception::class) fun freshBuyerCatalog()=cartScreen.freshBuyerCatalog()
 fun applyCartFresh(data:JSONObject,owner:String)=cartScreen.applyFresh(data,owner)
 override fun cart()=cartScreen.show()
 fun renderCart(error:String)=cartScreen.render(error)
 fun lines(selection:Map<Long,Int>):JSONArray=cartScreen.lines(selection)
 fun checkoutDraftValue()=checkoutDraft
 fun setCheckoutDraftValue(value:JSONObject?){checkoutDraft=value}
 fun leaveCheckout()=checkoutScreen.leave()
 fun checkout(selection:LinkedHashMap<Long,Int>,clearCart:Boolean)=checkoutScreen.checkout(selection,clearCart)
 fun reviewDraft(draft:JSONObject)=checkoutScreen.reviewDraft(draft)
 fun renderCheckout(selection:LinkedHashMap<Long,Int>,clearCart:Boolean)=checkoutScreen.render(selection,clearCart)
 class PendingCheckoutException:Exception()
 class StaleCouponException:Exception()
 class StaleAddressException:Exception()
 fun showPendingRecovery(owner:String)=checkoutScreen.showPendingRecovery(owner)
 fun requestKey(finger:String)=checkoutScreen.requestKey(finger)
 @Throws(Exception::class) fun readAddresses()=addressScreen.read()
 inner class AddressFields(c:LinearLayout,initial:JSONObject?):MarketAddressFields(this@MainActivity,c,initial)
 fun addresses()=addressScreen.show()
 fun addressEditor(record:JSONObject?,create:Boolean,existing:List<JSONObject>)=addressScreen.editor(record,create,existing)
 fun orders()=orderScreen.show()
 fun paintBuyerOrders()=orderScreen.paintBuyer()
 fun buyerOrderDetail(id:Long)=orderScreen.detail(id)
 fun buyerOrderAction(id:Long,action:String,label:String)=orderScreen.buyerAction(id,action,label)
 fun exportInvoice(id:Long){
  if(!signed())return;val selected=OrderPolicy.find(orders,id)?:return
  try{pendingInvoice=invoicePdf(OrderPolicy.invoice(selected));invoiceOwner=email;invoiceRole=role;val create=Intent(Intent.ACTION_CREATE_DOCUMENT).apply{addCategory(Intent.CATEGORY_OPENABLE);type="application/pdf";putExtra(Intent.EXTRA_TITLE,"SalesSathi-demo-invoice-$id.pdf")};startActivityForResult(create,708)}
  catch(_:Exception){pendingInvoice=null;invoiceOwner="";toast("PDF export প্রস্তুত হয়নি। আবার চেষ্টা করুন।")}
 }
 @Throws(IOException::class)
 fun invoicePdf(lines:List<String>):ByteArray{
  val doc=PdfDocument();val paint=TextPaint(Paint.ANTI_ALIAS_FLAG).apply{color=TEXT};var page=1;var y=36
  var current=doc.startPage(PdfDocument.PageInfo.Builder(595,842,page).create())
  try{for((i,value)in lines.withIndex()){
   paint.textSize=if(i==0)20f else 12f;paint.typeface=if(i==0)Typeface.DEFAULT_BOLD else Typeface.DEFAULT
   val layout=StaticLayout.Builder.obtain(value,0,value.length,paint,523).setLineSpacing(3f,1f).build();val h=layout.height+10;if(h>760)throw IOException("PDF line too large")
   if(y+h>806){doc.finishPage(current);if(++page>50)throw IOException("PDF page limit");current=doc.startPage(PdfDocument.PageInfo.Builder(595,842,page).create());y=36}
   val canvas=current.canvas;canvas.save();canvas.translate(36f,y.toFloat());layout.draw(canvas);canvas.restore();y+=h
  };doc.finishPage(current);val bytes=ByteArrayOutputStream();doc.writeTo(bytes);return bytes.toByteArray()}finally{try{doc.close()}catch(_:Exception){}}
 }
 override fun onRequestPermissionsResult(request:Int,permissions:Array<out String>,results:IntArray){super.onRequestPermissionsResult(request,permissions,results);nativeCalls?.permissionResult(request,results)}
 override fun onActivityResult(request:Int,result:Int,data:Intent?){
  super.onActivityResult(request,result,data)
  if(request==709){
   if(result==Activity.RESULT_OK&&data!=null&&admin()&&photoOwner.equals(email,true)&&photoEpoch==epoch&&screen=="seller_editor"){
    val uri=data.data;task({compressProductPhoto(uri)},{value->
     selectedPhoto=value;try{val b=Base64.decode(value.substring(23),Base64.DEFAULT);editorPhoto?.tag="replacement";editorPhoto?.setImageBitmap(BitmapFactory.decodeByteArray(b,0,b.size));photoStatus?.text="JPEG ready · not uploaded until confirmed Save."}catch(_:Exception){selectedPhoto=null;photoStatus?.text="Photo preview unavailable."}
    },{selectedPhoto=null;photoStatus?.text="Unsupported image or too large. Choose a smaller photo."})
   };return
  }
  if(request!=708)return;val bytes=pendingInvoice;val owner=invoiceOwner;val scope=invoiceRole;pendingInvoice=null;invoiceOwner="";invoiceRole=""
  val uri=data?.data;if(result!=Activity.RESULT_OK||bytes==null||uri==null||uri.scheme!="content"||!signed()||role!=scope||!email.equals(owner,true)||api?.hasSession()!=true)return
  try{val out=contentResolver.openOutputStream(uri,"w")?:throw IOException();out.use{it.write(bytes)};toast("নমুনা invoice PDF সংরক্ষিত হয়েছে।")}catch(_:Exception){toast("PDF সংরক্ষণ হয়নি। আবার চেষ্টা করুন।")}
 }
 fun paintOrders()=orderScreen.paintSeller()
 fun renderSellerOrders()=orderScreen.renderSeller()
 fun sellerActions(c:LinearLayout,o:JSONObject)=orderScreen.sellerActions(c,o)
 fun sellerOrderButton(c:LinearLayout,old:JSONObject,action:String,label:String,restock:Boolean?)=orderScreen.sellerButton(c,old,action,label,restock)
 override fun inbox()=inboxScreen.inbox()
 fun threads()=inboxScreen.threads()
 fun paintSellerThreads()=inboxScreen.paintThreads()
 fun refreshSellerOverview()=inboxScreen.refreshOverview()
 fun refreshSellerThreads(quiet:Boolean)=inboxScreen.refreshThreads(quiet)
 fun saveChatDraft()=inboxScreen.saveDraft()
 fun chat()=inboxScreen.chat()
 fun refreshChat(quiet:Boolean)=inboxScreen.refreshChat(quiet)
 fun markSellerRead()=inboxScreen.markRead()
 fun loadOlder()=inboxScreen.loadOlder()
 fun uuidThread()=inboxScreen.uuidThread()
 fun paintTimeline(forceBottom:Boolean,older:Boolean)=inboxScreen.paintTimeline(forceBottom,older)
 fun loadCallHistory()=inboxScreen.loadCallHistory()
 fun sendChat()=inboxScreen.send()
 fun openWeb(suffix:String){try{startActivity(Intent(Intent.ACTION_VIEW,Uri.parse(Api.MARKET+suffix)))}catch(_:ActivityNotFoundException){toast("ব্রাউজার পাওয়া যায়নি।")}}
}
