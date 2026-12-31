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
    @Override public void inbox(){if(!signed()){requireLogin("chat");return;}if(admin())threads();else {thread=null;threadName="SalesSathi Support";chat();}}
    void threads(){if(!admin()){inbox();return;}saveChatDraft();thread=null;threadName="";chatDraft="";inboxMessages=new JSONArray();inboxCalls=new JSONArray();lastMessages="";
       if(!email.equalsIgnoreCase(sellerInboxOwner)){sellerInboxOwner=email;sellerThreads=new JSONArray();sellerThreadsLoaded=false;sellerDrafts.clear();sellerRead.clear();sellerInboxFilter="all";sellerInboxQuery="";}
       base("threads","Customer Inbox");LinearLayout head=card(content);text(head,"Inbox · Customer conversations",20,TEXT,true);sellerUnread=text(head,"Loading unread conversations…",14,CHAT_GREEN,true);button(head,"Refresh Inbox",false,()->refreshSellerThreads(false));EditText query=input(head,"Search customer / message / conversation","Search",1,120);query.setText(sellerInboxQuery);button(head,"Search",false,()->{sellerInboxQuery=val(query);hideKeyboard();threadDigest="";paintSellerThreads();});
       HorizontalScrollView h=new HorizontalScrollView(this);LinearLayout f=row();String[] keys={"all","unread","waiting","ai","human"},labels={"All","Unread","Waiting reply","AI replied","Human replied"};for(int i=0;i<keys.length;i++){String key=keys[i];Button b=btn(labels[i],sellerInboxFilter.equals(key),()->{sellerInboxFilter=key;for(int j=0;j<f.getChildCount();j++){View x=f.getChildAt(j);String k=x.getTag().toString();x.setBackground(bg(k.equals(key)?ORANGE:SECONDARY,6));((Button)x).setTextColor(k.equals(key)?WHITE:DEEP);}threadDigest="";paintSellerThreads();});b.setTag(key);f.addView(b,new LinearLayout.LayoutParams(W,dp(48)));}h.addView(f);section(head,h);
       sellerThreadList=col();section(content,sellerThreadList);threadDigest="";paintSellerThreads();refreshSellerThreads(false);
    }
    void paintSellerThreads(){if(!admin()||!screen.equals("threads")||sellerThreadList==null||!email.equalsIgnoreCase(sellerInboxOwner))return;
       String digest=sellerThreads.toString()+sellerInboxFilter+sellerInboxQuery+sellerThreadsLoaded;if(digest.equals(threadDigest))return;threadDigest=digest;
       sellerThreadList.removeAllViews();sellerUnread.setText(SellerInboxPolicy.conversations(sellerThreads)+" unread conversation(s) · foreground updates only");
       if(!sellerThreadsLoaded){text(sellerThreadList,"Loading conversations…",14,MUTED,false);return;}int n=0;
       for(JSONObject t:rows(sellerThreads)){if(!SellerInboxPolicy.matches(t,sellerInboxFilter,sellerInboxQuery))continue;n++;String id=t.optString("id");LinearLayout c=card(sellerThreadList);text(c,str(t,"buyer_name"),18,TEXT,true);String last=str(t,"last_role");text(c,("ai".equals(last)?"SalesSathi AI: ":"admin".equals(last)?"Human: ":"buyer".equals(last)?"Customer: ":"")+str(t,"preview"),14,MUTED,false);text(c,"Chat "+id.substring(0,6)+" · "+OrderPolicy.when(str(t,"last_message_at"))+" · "+SellerInboxPolicy.priority(t,java.time.Instant.now()),12,MUTED,false);if(SellerInboxPolicy.unread(t)>0)text(c,SellerInboxPolicy.unread(t)+" unread messages",13,CHAT_GREEN,true);
          button(c,"Open conversation",true,()->{thread=id;threadName=str(t,"buyer_name");chatDraft=sellerDrafts.getOrDefault(id,"");chat();});}
       if(n==0)text(sellerThreadList,"No matching conversations.",15,MUTED,false);
    }
    void refreshSellerOverview(){if(!admin()||busy||!screen.equals("seller")||!resumed)return;String owner=email;task(()->SellerInboxPolicy.clean(Api.arr(api.rpc("market_chat_list",Api.obj(),true))),a->{if(!admin()||!owner.equalsIgnoreCase(email)||!screen.equals("seller"))return;int notices=sellerThreadsLoaded?SellerInboxPolicy.countNewUnread(sellerThreads,a):0;sellerInboxOwner=owner;sellerThreads=a;sellerThreadsLoaded=true;if(sellerUnread!=null)sellerUnread.setText(SellerInboxPolicy.conversations(a)+" unread conversations · foreground only");if(notices>0&&resumed)toast(notices+" conversation(s) have new customer messages.");},e->{if(sellerUnread!=null)sellerUnread.setText("Inbox update unavailable · refresh Inbox");});}
    void refreshSellerThreads(boolean quiet){if(!admin()||busy||!screen.equals("threads"))return;String owner=email;
      task(()->{if(!quiet&&!SellerPolicy.admin(Api.object(api.rpc("account_snapshot",Api.obj(),true)),owner))throw new Api.HttpError(403,"seller_required");return SellerInboxPolicy.clean(Api.arr(api.rpc("market_chat_list",Api.obj(),true)));},a->{if(!admin()||!owner.equalsIgnoreCase(email))return;int notices=sellerThreadsLoaded?SellerInboxPolicy.countNewUnread(sellerThreads,a):0;sellerThreads=a;sellerThreadsLoaded=true;paintSellerThreads();status("");if(notices>0&&resumed)toast(notices+" conversation(s) have new customer messages.");},e->{status("Inbox temporarily unavailable. Retry.");if(!quiet)toast(Api.friendly(e));});
    }
    EditText composer; JSONArray inboxMessages=new JSONArray(),inboxCalls=new JSONArray();boolean inboxMore=false,inboxOlder=false;
    void saveChatDraft(){if(composer!=null&&screen.equals("chat")){chatDraft=composer.getText().toString();if(admin()&&InboxPolicy.uuid(thread))sellerDrafts.put(thread,chatDraft);}}
    void chat(){if(!signed()||admin()&&(!InboxPolicy.uuid(thread)||SellerInboxPolicy.find(sellerThreads,thread)==null)){if(admin())threads();else inbox();return;}base("chat",threadName);inboxMessages=new JSONArray();inboxCalls=new JSONArray();inboxMore=false;inboxOlder=false;lastMessages="";
        LinearLayout controls=row();weighted(controls,btn("← ফিরুন",false,()->{saveChatDraft();if(admin())threads();else store();}));weighted(controls,btn("↻ Refresh",false,()->refreshChat(false)));weighted(controls,btn("☎ Call",true,()->{saveChatDraft();nativeCalls.dial(thread);}));section(content,controls);
        button(content,"Review pending send · Reset only after checking history",false,()->{String slot="message:"+email+":"+role+":"+(buyer()?"own":String.valueOf(thread));new AlertDialog.Builder(this).setTitle("আগের মেসেজ যাচাই করুন").setMessage("Inbox দেখে নিশ্চিত হওয়ার পরে শুধু pending retry guard মুছুন। ভুলে মুছলে duplicate message হতে পারে।").setNegativeButton("Cancel",null).setPositiveButton("আমি যাচাই করেছি",(d,w)->task(()->{api.clearCheckout(slot);return true;},r->toast("Pending retry guard cleared."))).show();});
        if(buyer())button(content,"Forget remembered public AI context",false,()->new AlertDialog.Builder(this).setTitle("Forget shared AI context?").setMessage("Only bounded remembered product/topic context is removed. Existing chat stays.").setNegativeButton("Cancel",null).setPositiveButton("Forget",(d,w)->task(()->api.rpc("market_shared_forget",Api.obj(),true),r->toast("Context reset requested."))).show());
        chatHint=text(content,buyer()?"AI scheduled reply পেতে কিছু সময় লাগতে পারে। ব্যক্তিগত তথ্য, ঠিকানা বা পাসওয়ার্ড লিখবেন না।":"Human reply · একই verified Market conversation",12,MUTED,false);
        messages=col();section(content,messages);text(messages,"Connecting…",14,MUTED,false);LinearLayout compose=row();composer=new EditText(this);composer.setTextSize(16);composer.setTextColor(TEXT);composer.setHint("মেসেজ লিখুন");composer.setInputType(android.text.InputType.TYPE_CLASS_TEXT|android.text.InputType.TYPE_TEXT_FLAG_MULTI_LINE);composer.setMaxLines(3);composer.setSaveEnabled(false);composer.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);composer.setImeOptions(android.view.inputmethod.EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING);composer.setFilters(new InputFilter[]{new InputFilter.LengthFilter(buyer()?1200:2000)});composer.setText(chatDraft);composer.setPadding(dp(10),dp(8),dp(10),dp(8));composer.setBackground(bg(WHITE,12));composer.addTextChangedListener(new TextWatcher(){public void beforeTextChanged(CharSequence t,int a,int c,int f){}public void onTextChanged(CharSequence t,int a,int b,int c){chatDraft=t.toString();if(admin()&&InboxPolicy.uuid(thread))sellerDrafts.put(thread,chatDraft);}public void afterTextChanged(Editable e){}});Button emoji=btn("☺",false,()->new AlertDialog.Builder(this).setItems(new String[]{"😀","😊","👍","❤️","🙏","🎉","✅","👋"},(d,i)->{String[] e={"😀","😊","👍","❤️","🙏","🎉","✅","👋"};composer.append(e[i]);}).show());emoji.setContentDescription("Emoji");compose.addView(emoji,new LinearLayout.LayoutParams(dp(45),W));compose.addView(composer,new LinearLayout.LayoutParams(0,W,1));
        Button send=btn("পাঠান",true,this::sendChat);compose.addView(send,new LinearLayout.LayoutParams(W,W));compose.setPadding(dp(9),dp(6),dp(9),dp(6));root.addView(compose,new LinearLayout.LayoutParams(M,W));
        refreshChat(false);
    }
    void refreshChat(boolean quiet){if(!screen.equals("chat")||busy||!signed())return;final String t=buyer()?null:thread,owner=email,scope=role;
        task(()->Api.object(api.rpc("market_chat_history",Api.obj("p_thread",t,"p_before",null),true)),result->{
          if(!owner.equalsIgnoreCase(email)||!scope.equals(role)||!InboxPolicy.threadMatches(t,result,buyer())){status("Conversation unavailable.");return;}
          String actual=InboxPolicy.thread(result);if(thread!=null&&!thread.equals(actual)){inboxMessages=new JSONArray();inboxCalls=new JSONArray();inboxOlder=false;}thread=actual;
          inboxMessages=InboxPolicy.merge(inboxOlder?inboxMessages:null,result.optJSONArray("messages"));if(!inboxOlder)inboxMore=result.optBoolean("has_more");paintTimeline(!quiet,false);status("");if(admin())markSellerRead();else loadCallHistory();
        },e->{status("Inbox refresh পাওয়া যায়নি। পুনরায় চেষ্টা করুন।");if(!quiet)toast(Api.friendly(e));});
    }
    void markSellerRead(){
        if(!admin()||!resumed||busy||!screen.equals("chat")||!InboxPolicy.uuid(thread))return;String t=thread,owner=email;long through=SellerInboxPolicy.through(inboxMessages,SellerInboxPolicy.find(sellerThreads,t),sellerRead.getOrDefault(t,0L));
        task(()->{JSONObject read=null;if(through>0)read=Api.object(api.rpc("market_chat_mark_read",Api.obj("p_thread",t,"p_through",through),true));JSONArray list=SellerInboxPolicy.clean(Api.arr(api.rpc("market_chat_list",Api.obj(),true)));return Api.obj("read",read,"threads",list);},r->{if(!admin()||!owner.equalsIgnoreCase(email)||!t.equals(thread))return;JSONObject v=r.optJSONObject("read");if(through>0&&SellerInboxPolicy.ack(v,through))sellerRead.put(t,v.optLong("last_read_message_id"));JSONArray fresh=r.optJSONArray("threads");if(fresh!=null){int notifications=SellerInboxPolicy.countNewUnread(sellerThreads,fresh);sellerThreads=fresh;if(notifications>0&&resumed)status(notifications+" conversation(s) have new messages.");}JSONObject summary=SellerInboxPolicy.find(sellerThreads,t);if(summary==null){toast("Conversation no longer available.");threads();return;}chatHint.setText(SellerInboxPolicy.priority(summary,java.time.Instant.now())+" · Replies labelled Human");loadCallHistory();},e->{status("Inbox read/refresh unconfirmed. Retry.");loadCallHistory();});
    }
    void loadOlder(){if(busy||!inboxMore||thread==null||!uuidThread())return;String t=thread,owner=email,scope=role;long before=InboxPolicy.first(inboxMessages);if(before<=0)return;
        task(()->Api.object(api.rpc("market_chat_history",Api.obj("p_thread",t,"p_before",before),true)),r->{if(!owner.equalsIgnoreCase(email)||!scope.equals(role)||!InboxPolicy.threadMatches(t,r,buyer()))return;inboxMessages=InboxPolicy.merge(inboxMessages,r.optJSONArray("messages"));inboxOlder=true;inboxMore=r.optBoolean("has_more");paintTimeline(false,true);},e->status("পুরোনো মেসেজ পাওয়া যায়নি। Retry করুন।"));
    }
    boolean uuidThread(){return InboxPolicy.uuid(thread);}
    String lastMessages="";
    void paintTimeline(boolean forceBottom,boolean older){String digest=inboxMessages.toString()+inboxCalls.toString()+inboxMore;
        if(digest.equals(lastMessages)&&messages.getChildCount()>0)return;lastMessages=digest;int previous=scroll.getScrollY(),height=messages.getHeight();boolean bottom=scroll.getChildAt(0).getHeight()-scroll.getHeight()-previous<dp(100);messages.removeAllViews();
        if(inboxMore)button(messages,"Load older messages",false,this::loadOlder);
        List<JSONObject> all=InboxPolicy.timeline(inboxMessages,inboxCalls);
        if(all.isEmpty()){text(messages,"👋 Need help?",20,TEXT,true);text(messages,"SalesSathi Support-এ মেসেজ পাঠান। AI বা Human reply করতে পারে।",14,MUTED,false);}
        String prevDay="";
        for(JSONObject x:all){boolean call=InboxPolicy.call(x);boolean mine=InboxPolicy.outgoing(x,role,call);String day=InboxPolicy.when(x,"dd MMM yyyy");
            if(!day.equals(prevDay)){TextView date=text(messages,day,12,MUTED,false);date.setGravity(Gravity.CENTER);prevDay=day;}
            LinearLayout bubble=col();bubble.setPadding(dp(13),dp(10),dp(13),dp(10));bubble.setBackground(bg(mine?0xffd4eadb:WHITE,14));LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams((int)(getResources().getDisplayMetrics().widthPixels*.76),W);lp.gravity=mine?Gravity.END:Gravity.START;lp.setMargins(0,dp(3),0,dp(5));messages.addView(bubble,lp);
            if(call){text(bubble,"☎ "+("human".equals(x.optString("kind"))?"Human voice call":"SalesSathi AI Call"),16,TEXT,true);text(bubble,InboxPolicy.duration(x)+" · "+x.optString("outcome").replace('_',' '),13,MUTED,false);text(bubble,InboxPolicy.when(x,"hh:mm a"),12,MUTED,false);continue;}
            String sender=x.optString("sender_role");String label="ai".equals(sender)?"SalesSathi AI":"admin".equals(sender)?"Human support":mine?"আপনি":"Customer";text(bubble,label,12,CHAT_GREEN,true);text(bubble,str(x,"body"),16,TEXT,false);
            text(bubble,InboxPolicy.when(x,"hh:mm a")+(role.equals(sender)?" · ✓":""),12,MUTED,false);
            JSONObject draft=x.optJSONObject("order_draft");if(draft!=null&&"ai".equals(sender)){text(bubble,"AI order draft · Sample COD · "+money(draft.optLong("subtotal")),14,DEEP,true);JSONArray ds=draft.optJSONArray("items");if(ds!=null)for(JSONObject item:rows(ds))text(bubble,str(item,"title")+" · SKU #"+item.optLong("id")+" × "+item.optInt("quantity")+" · "+money(item.optLong("price")),13,TEXT,false);text(bubble,draft.optString("status"),12,MUTED,false);if(buyer()&&DraftPolicy.valid(draft,java.time.Instant.now())&&draft.optLong("id")==x.optLong("id"))button(bubble,"Review sample order",true,()->reviewDraft(draft));}
            for(long id:InboxPolicy.links(x,products))button(bubble,"পণ্য #"+id+" দেখুন",false,()->{saveChatDraft();detail(id);});
        }
        ScrollView v=scroll;v.post(()->{if(v!=scroll||!screen.equals("chat"))return;if(older)v.scrollTo(0,previous+Math.max(0,messages.getHeight()-height));else if(forceBottom||bottom)v.fullScroll(View.FOCUS_DOWN);else v.scrollTo(0,previous);});
    }
    void loadCallHistory(){if(!uuidThread()||!screen.equals("chat")||busy)return;String t=thread,owner=email,scope=role;
        task(()->{JSONArray a=Api.arr(api.rpc("market_voice_call_records",Api.obj("p_thread",t),true));JSONArray h=Api.arr(api.rpc("market_human_call_history",Api.obj("p_thread",t),true));return InboxPolicy.calls(a,h);},v->{if(!owner.equalsIgnoreCase(email)||!scope.equals(role)||!t.equals(thread))return;inboxCalls=v;paintTimeline(false,false);},e->{status("Call history সাময়িকভাবে পাওয়া যায়নি।");});
    }
    void sendChat(){if(composer==null||!screen.equals("chat")||!signed()||busy)return;String words=composer.getText().toString().trim();if(words.isEmpty()||words.length()>(buyer()?1200:2000)){toast("মেসেজ লিখুন।");return;}
        String scope=role,owner=email,t=buyer()?null:thread,slot="message:"+owner+":"+scope+":"+(buyer()?"own":String.valueOf(t)),finger=CheckoutPolicy.hash(words);hideKeyboard();
        task(()->{if("admin".equals(scope)&&(!SellerPolicy.admin(Api.object(api.rpc("account_snapshot",Api.obj(),true)),owner)||SellerInboxPolicy.find(SellerInboxPolicy.clean(Api.arr(api.rpc("market_chat_list",Api.obj(),true))),t)==null))throw new Api.HttpError(403,"seller_required");JSONObject old=api.pendingCheckout(slot);if(old!=null&&!CheckoutPolicy.matchingPending(old,finger))throw new PendingCheckoutException();String key=old==null?UUID.randomUUID().toString():old.optString("key");api.reserveCheckout(slot,finger,key);JSONObject v=Api.object(api.rpc("market_chat_send",Api.obj("p_thread",t,"p_text",words,"p_key",key),true));if(!InboxPolicy.confirmed(v,t,scope,words))throw new IOException("Message uncertain");api.clearCheckout(slot);return v;},v->{if(!owner.equalsIgnoreCase(email)||!scope.equals(role)||!InboxPolicy.confirmed(v,t,scope,words)){status("মেসেজ নিশ্চিত হয়নি। একই লেখা দিয়ে retry করুন।");return;}thread=v.optString("thread_id");if(words.equals(composer.getText().toString().trim()))composer.setText("");inboxMessages=InboxPolicy.merge(inboxMessages,new JSONArray().put(v));paintTimeline(true,false);status(admin()?"Human reply saved.":"মেসেজ সেভ হয়েছে। AI scheduled reply / Human support।");refreshChat(false);},e->{if(e instanceof PendingCheckoutException){status("আগের মেসেজ এখনও নিশ্চিত নয়। একই লেখা দিয়ে retry করুন, অথবা Inbox দেখে guard reset করুন।");return;}toast(Api.friendly(e));status("মেসেজ নিশ্চিত হয়নি। একই লেখা দিয়ে আবার চেষ্টা করলে একই request key থাকবে।");});
    }
    final Runnable poll=lifecycle.getPoll();
    void openWeb(String suffix){try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(Api.MARKET+suffix)));}catch(ActivityNotFoundException e){toast("ব্রাউজার পাওয়া যায়নি।");}}
}
