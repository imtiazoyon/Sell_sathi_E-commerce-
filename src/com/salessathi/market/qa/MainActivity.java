package com.salessathi.market.qa;

import android.app.*;
import android.os.*;
import android.content.*;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.content.res.ColorStateList;
import android.net.Uri;
import android.text.*;
import android.text.method.PasswordTransformationMethod;
import android.view.*;
import android.widget.*;
import android.util.*;
import android.view.inputmethod.InputMethodManager;
import org.json.*;
import java.io.*;
import java.net.*;
import java.util.*;
import java.util.concurrent.*;

public class MainActivity extends MarketActivityShell {
    final ExecutorService net=Executors.newSingleThreadExecutor(), images=Executors.newFixedThreadPool(3);
    final Handler timer=new Handler(Looper.getMainLooper());
    final LruCache<String,Bitmap> photoCache=new LruCache<String,Bitmap>(12*1024*1024){@Override protected int sizeOf(String k,Bitmap b){return b.getByteCount();}};
    NativeHumanCalls nativeCalls; Api api; LinearLayout catalogGrid, homeExtras, messages; TextView chatHint;
    String authMode="login",loginTarget="store",authEmail="";
    String sellerInboxFilter="all",sellerInboxQuery="",sellerInboxOwner="";JSONArray sellerThreads=new JSONArray();boolean sellerThreadsLoaded=false;final Map<String,String> sellerDrafts=new HashMap<>();final Map<String,Long> sellerRead=new HashMap<>();LinearLayout sellerThreadList;TextView sellerUnread;String threadDigest="";String sellerQuery="";int sellerLimit=20;String selectedPhoto=null,photoOwner="";int photoEpoch=-1;ImageView editorPhoto;TextView photoStatus;String sellerTab="products";int sellerDays=30;JSONObject sellerSnapshot=null;
    String name="",email="",query="",category="",sort="",thread=null,threadName="",chatDraft="";
    String heroTitle="Discover more. Shop smarter.",heroSubtitle="Explore our curated catalog across 24 categories.",announcement="Catalog preview · Payments and delivery are not available",catalogError="";boolean catalogLoaded=false,catalogLoading=false;
    int limit=24; boolean maintenance=false,resumed=false;
    JSONArray products=new JSONArray(), orders=new JSONArray();
    final HashMap<String,String> pendingKeys=new HashMap<>();
    JSONObject activeProduct; private byte[] pendingInvoice; private JSONObject checkoutDraft=null; private String invoiceOwner="",invoiceRole="";String sellerOrderFilter="all"; boolean checkoutFromCart=true; String detailOrigin="store"; int catalogScrollY=0; long pendingDetail=0;
    interface Done<T>{void accept(T value);}
    static final String[] DISTRICTS=AddressPolicy.DISTRICTS;
    private final MarketActivityLifecycle lifecycle=new MarketActivityLifecycle(this);
    @Override public void onCreate(Bundle state){super.onCreate(state);lifecycle.create();}
    @Override protected void onResume(){super.onResume();lifecycle.resume();}
    @Override protected void onPause(){lifecycle.pause();super.onPause();}
    @Override protected void onDestroy(){lifecycle.destroy();super.onDestroy();}
    @Override public void onBackPressed(){lifecycle.back();}
    <T> void task(Callable<T> work,Done<T> success){lifecycle.task(work,success::accept,null);}
    <T> void task(Callable<T> work,Done<T> success,Done<Exception> failure){lifecycle.task(work,success::accept,failure==null?null:failure::accept);}
    void invalidateRevokedSession(){lifecycle.invalidateRevokedSession();}
    private final MarketAccountRuntime accountRuntime=new MarketAccountRuntime(this);
    void clearPrivateCommerceState(){checkoutDraft=null;pendingInvoice=null;invoiceOwner="";invoiceRole="";}
    void resetAccount(){accountRuntime.reset();}
    void applySnapshot(JSONObject data){accountRuntime.applySnapshot(data);}
    void loadSnapshot(boolean goStore){accountRuntime.loadSnapshot(goStore);}
    void loadCatalog(){accountRuntime.loadCatalog();}
    static String str(JSONObject j,String k){return j==null||j.isNull(k)?"":j.optString(k,"");}
    static String variant(JSONObject p){String a=str(p,"variant_size"),b=str(p,"variant_color");return a+(a.isEmpty()||b.isEmpty()?"":" / ")+b;}
    static String money(long n){return "৳"+String.format(Locale.US,"%,d",n);}
    List<JSONObject> rows(JSONArray a){List<JSONObject> out=new ArrayList<>();if(a==null)return out;for(int i=0;i<a.length();i++){JSONObject o=a.optJSONObject(i);if(o!=null)out.add(o);}return out;}
    JSONObject product(long id){for(JSONObject p:rows(products))if(p.optLong("id")==id)return p;return null;}
    private final MarketMedia media=new MarketMedia(this);
    ImageView picture(JSONObject p,int height){return media.picture(p,height);}
    Bitmap loadPhoto(String u)throws Exception{return media.load(u);}
    private final MarketStorefront storefront=new MarketStorefront(this);
    @Override public void store(){storefront.show();}
    void scrollProducts(){storefront.scrollProducts();}
    void home(){storefront.home();}
    void productPairs(LinearLayout container,List<JSONObject> found,int max){storefront.productPairs(container,found,max);}
    void paintCatalog(){storefront.paintCatalog();}
    private final MarketProductDetailScreen productDetailScreen=new MarketProductDetailScreen(this);
    void backFromDetail(){productDetailScreen.back();}
    void shareProduct(long id){productDetailScreen.share(id);}
    void productQuestion(long id){productDetailScreen.question(id);}
    void detail(long id){productDetailScreen.show(id);}
    int num(EditText t){return cartScreen.num(t);}
    boolean add(long id,int count){return cartScreen.add(id,count);}
    private final MarketEngagementScreen engagementScreen=new MarketEngagementScreen(this);
    void verifyEngagementBuyer(String owner)throws Exception{engagementScreen.verifyBuyer(owner);}
    void loadReviews(long id,LinearLayout pane){engagementScreen.loadReviews(id,pane);}
    void setWishlist(long id,boolean save,String owner,Runnable refresh){engagementScreen.setWishlist(id,save,owner,refresh);}
    void reviewDialog(long id,JSONObject state,LinearLayout pane,String owner){engagementScreen.reviewDialog(id,state,pane,owner);}
    void wishlist(){engagementScreen.wishlist();}
    private final MarketAuthScreens authScreens=new MarketAuthScreens(this);
    void requireLogin(String target){authScreens.requireLogin(target);}
    void routeSignedIn(){authScreens.routeSignedIn();}
    EditText passwordField(LinearLayout parent,String caption,String hint){return authScreens.passwordField(parent,caption,hint);}
    void login(String mode){authScreens.login(mode);}
    void askLogout(){authScreens.askLogout();}
    @Override public void account(){authScreens.account();}
    private final MarketSellerDashboard sellerDashboard=new MarketSellerDashboard(this);
    @Override public void seller(){sellerDashboard.show();}
    void sellerRefresh(){sellerDashboard.refresh();}
    void metricPair(LinearLayout parent,String left,String lv,String right,String rv){sellerDashboard.metricPair(parent,left,lv,right,rv);}
    void renderSeller(){sellerDashboard.render();}
    private final MarketSellerSettings sellerSettings=new MarketSellerSettings(this);
    long big(EditText e,long min,long max){return sellerSettings.big(e,min,max);}
    void couponsView(){sellerSettings.couponsView();}
    void couponEditor(JSONObject old){sellerSettings.couponEditor(old);}
    void couponConfirm(JSONObject f){sellerSettings.couponConfirm(f);}
    void sitePreview(String title,String sub,String notice,boolean pause){sellerSettings.sitePreview(title,sub,notice,pause);}
    void quickActions(){sellerSettings.quickActions();}
    void quickCommand(String raw,LinearLayout result){sellerSettings.quickCommand(raw,result);}
    private final MarketSellerCatalog sellerCatalogScreen=new MarketSellerCatalog(this);
    void sellerCatalog(){sellerCatalogScreen.catalog();}
    long whole(EditText e){return sellerCatalogScreen.whole(e);}
    void sellerEditor(JSONObject old){sellerCatalogScreen.editor(old);}
    void sellerVisibility(JSONObject old,boolean delete){sellerCatalogScreen.visibility(old,delete);}
    void sellerVariant(JSONObject old){sellerCatalogScreen.variant(old);}
    void sellerConfirm(String action,JSONObject old,JSONObject p,String owner,String message){sellerCatalogScreen.confirm(action,old,p,owner,message);}
    String compressProductPhoto(Uri uri)throws Exception{return sellerCatalogScreen.compress(uri);}
    void sellerAnalytics(){sellerDashboard.analytics();}
    // Use the existing verified snapshot for buyer permissions/maintenance and public catalog for live price/stock.
    private final MarketCartScreen cartScreen=new MarketCartScreen(this);
    JSONObject freshBuyerCatalog()throws Exception{return cartScreen.freshBuyerCatalog();}
    boolean applyCartFresh(JSONObject data,String owner){return cartScreen.applyFresh(data,owner);}
    @Override public void cart(){cartScreen.show();}
    void renderCart(String error){cartScreen.render(error);}
    JSONArray lines(Map<Long,Integer> selection){return cartScreen.lines(selection);}
    private final MarketCheckoutScreen checkoutScreen=new MarketCheckoutScreen(this);
    JSONObject checkoutDraftValue(){return checkoutDraft;}
    void setCheckoutDraftValue(JSONObject value){checkoutDraft=value;}
    void leaveCheckout(){checkoutScreen.leave();}
    void checkout(LinkedHashMap<Long,Integer> selection,boolean clearCart){checkoutScreen.checkout(selection,clearCart);}
    void reviewDraft(JSONObject draft){checkoutScreen.reviewDraft(draft);}
    void renderCheckout(LinkedHashMap<Long,Integer> selection,boolean clearCart){checkoutScreen.render(selection,clearCart);}
    static class PendingCheckoutException extends Exception {private static final long serialVersionUID=1L;}
    static class StaleCouponException extends Exception {private static final long serialVersionUID=1L;}
    void showPendingRecovery(String owner){checkoutScreen.showPendingRecovery(owner);}
    String requestKey(String finger){return checkoutScreen.requestKey(finger);}
    static class StaleAddressException extends Exception { private static final long serialVersionUID=1L; }
    private final MarketAddressScreen addressScreen=new MarketAddressScreen(this);
    JSONArray readAddresses()throws Exception{return addressScreen.read();}
    class AddressFields extends MarketAddressFields {
       AddressFields(LinearLayout c,JSONObject initial){super(MainActivity.this,c,initial);}
    }
    void addresses(){addressScreen.show();}
    void addressEditor(JSONObject record,boolean create,List<JSONObject> existing){addressScreen.editor(record,create,existing);}
    private final MarketOrderScreen orderScreen=new MarketOrderScreen(this);
    void orders(){orderScreen.show();}
    void paintBuyerOrders(){orderScreen.paintBuyer();}
    void buyerOrderDetail(long id){orderScreen.detail(id);}
    void buyerOrderAction(long id,String action,String label){orderScreen.buyerAction(id,action,label);}
    void exportInvoice(long id){if(!signed())return;JSONObject selected=OrderPolicy.find(orders,id);if(selected==null)return;
        try{pendingInvoice=invoicePdf(OrderPolicy.invoice(selected));invoiceOwner=email;invoiceRole=role;Intent create=new Intent(Intent.ACTION_CREATE_DOCUMENT);create.addCategory(Intent.CATEGORY_OPENABLE);create.setType("application/pdf");create.putExtra(Intent.EXTRA_TITLE,"SalesSathi-demo-invoice-"+id+".pdf");startActivityForResult(create,708);}
        catch(Exception e){pendingInvoice=null;invoiceOwner="";toast("PDF export প্রস্তুত হয়নি। আবার চেষ্টা করুন।");}
    }
    byte[] invoicePdf(List<String> lines)throws IOException{
        android.graphics.pdf.PdfDocument doc=new android.graphics.pdf.PdfDocument();android.text.TextPaint paint=new android.text.TextPaint(android.graphics.Paint.ANTI_ALIAS_FLAG);paint.setColor(TEXT);int page=1,y=36;
        android.graphics.pdf.PdfDocument.Page current=doc.startPage(new android.graphics.pdf.PdfDocument.PageInfo.Builder(595,842,page).create());
        try{for(int i=0;i<lines.size();i++){String value=lines.get(i);paint.setTextSize(i==0?20:12);paint.setTypeface(i==0?Typeface.DEFAULT_BOLD:Typeface.DEFAULT);android.text.StaticLayout layout=android.text.StaticLayout.Builder.obtain(value,0,value.length(),paint,523).setLineSpacing(3,1f).build();int h=layout.getHeight()+10;if(h>760)throw new IOException("PDF line too large");
            if(y+h>806){doc.finishPage(current);if(++page>50)throw new IOException("PDF page limit");current=doc.startPage(new android.graphics.pdf.PdfDocument.PageInfo.Builder(595,842,page).create());y=36;}
            Canvas canvas=current.getCanvas();canvas.save();canvas.translate(36,y);layout.draw(canvas);canvas.restore();y+=h;}
          doc.finishPage(current);ByteArrayOutputStream bytes=new ByteArrayOutputStream();doc.writeTo(bytes);return bytes.toByteArray();
        }finally{try{doc.close();}catch(Exception ignored){}}
    }
    @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] results){super.onRequestPermissionsResult(request,permissions,results);if(nativeCalls!=null)nativeCalls.permissionResult(request,results);}
    @Override protected void onActivityResult(int request,int result,Intent data){super.onActivityResult(request,result,data);if(request==709){if(result==RESULT_OK&&data!=null&&admin()&&photoOwner.equalsIgnoreCase(email)&&photoEpoch==epoch&&screen.equals("seller_editor")){Uri uri=data.getData();task(()->compressProductPhoto(uri),value->{selectedPhoto=value;try{byte[] b=android.util.Base64.decode(value.substring(23),android.util.Base64.DEFAULT);editorPhoto.setTag("replacement");editorPhoto.setImageBitmap(BitmapFactory.decodeByteArray(b,0,b.length));photoStatus.setText("JPEG ready · not uploaded until confirmed Save.");}catch(Exception e){selectedPhoto=null;photoStatus.setText("Photo preview unavailable.");}},e->{selectedPhoto=null;photoStatus.setText("Unsupported image or too large. Choose a smaller photo.");});}return;}if(request!=708)return;byte[] bytes=pendingInvoice;String owner=invoiceOwner,scope=invoiceRole;pendingInvoice=null;invoiceOwner="";invoiceRole="";
      if(result!=RESULT_OK||bytes==null||data==null||data.getData()==null||!"content".equals(data.getData().getScheme())||!signed()||!role.equals(scope)||!email.equalsIgnoreCase(owner)||!api.hasSession()){return;}
      // User explicitly chose the destination with Android's document picker. Never share/attach automatically.
      try(OutputStream out=getContentResolver().openOutputStream(data.getData(),"w")){if(out==null)throw new IOException();out.write(bytes);toast("নমুনা invoice PDF সংরক্ষিত হয়েছে।");}catch(Exception e){toast("PDF সংরক্ষণ হয়নি। আবার চেষ্টা করুন।");}
    }
    void paintOrders(){orderScreen.paintSeller();}
    void renderSellerOrders(){orderScreen.renderSeller();}
    void sellerActions(LinearLayout c,JSONObject o){orderScreen.sellerActions(c,o);}
    void sellerOrderButton(LinearLayout c,JSONObject old,String action,String label,Boolean restock){orderScreen.sellerButton(c,old,action,label,restock);}
    private final MarketInboxScreen inboxScreen=new MarketInboxScreen(this);
    @Override public void inbox(){inboxScreen.inbox();}
    void threads(){inboxScreen.threads();}
    void paintSellerThreads(){inboxScreen.paintThreads();}
    void refreshSellerOverview(){inboxScreen.refreshOverview();}
    void refreshSellerThreads(boolean quiet){inboxScreen.refreshThreads(quiet);}
    EditText composer; JSONArray inboxMessages=new JSONArray(),inboxCalls=new JSONArray();boolean inboxMore=false,inboxOlder=false;
    void saveChatDraft(){inboxScreen.saveDraft();}
    void chat(){inboxScreen.chat();}
    void refreshChat(boolean quiet){inboxScreen.refreshChat(quiet);}
    void markSellerRead(){inboxScreen.markRead();}
    void loadOlder(){inboxScreen.loadOlder();}
    boolean uuidThread(){return inboxScreen.uuidThread();}
    String lastMessages="";
    void paintTimeline(boolean forceBottom,boolean older){inboxScreen.paintTimeline(forceBottom,older);}
    void loadCallHistory(){inboxScreen.loadCallHistory();}
    void sendChat(){inboxScreen.send();}
    final Runnable poll=lifecycle.getPoll();
    void openWeb(String suffix){try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(Api.MARKET+suffix)));}catch(ActivityNotFoundException e){toast("ব্রাউজার পাওয়া যায়নি।");}}
}
