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
    ImageView picture(JSONObject p,int height){ImageView v=new ImageView(this);v.setBackground(bg(0xfffafafa,12));v.setScaleType(ImageView.ScaleType.FIT_CENTER);v.setContentDescription("পণ্যের ছবি: "+str(p,"title"));v.setImageResource(R.drawable.ic_market);v.setLayoutParams(new LinearLayout.LayoutParams(M,dp(height)));
        final String url=str(p,"image");if(url.isEmpty())return v;Bitmap cached=photoCache.get(url);if(cached!=null){v.setImageBitmap(cached);return v;}
        final int imageEpoch=epoch;final String imageOwner=email;try{images.execute(()->{try{Bitmap b=loadPhoto(url);if(b!=null){runOnUiThread(()->{if(!isDestroyed()&&imageEpoch==epoch&&imageOwner.equalsIgnoreCase(email)&&v.isAttachedToWindow()&&v.getTag()==null){photoCache.put(url,b);v.setImageBitmap(b);}});}}catch(Exception ignored){}});}catch(RejectedExecutionException ignored){}return v;}
    Bitmap loadPhoto(String u)throws Exception{
        byte[] b;if(u.startsWith("data:image/jpeg;base64,")&&u.length()<=110000){b=android.util.Base64.decode(u.substring(23),android.util.Base64.DEFAULT);}
        else{URL parsed=new URL(u);if(!"https".equals(parsed.getProtocol())||!"cdn.dummyjson.com".equals(parsed.getHost())||parsed.getPort()!=-1||parsed.getUserInfo()!=null||parsed.getQuery()!=null||parsed.getRef()!=null||!parsed.getPath().startsWith("/product-images/")||!parsed.getPath().endsWith(".webp"))return null;
            HttpURLConnection h=(HttpURLConnection)parsed.openConnection();h.setInstanceFollowRedirects(false);h.setConnectTimeout(7000);h.setReadTimeout(9000);
            try{if(h.getResponseCode()!=200)return null;try(InputStream in=h.getInputStream()){ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] tmp=new byte[4096];int n;while((n=in.read(tmp))!=-1){if(out.size()+n>2*1024*1024)return null;out.write(tmp,0,n);}b=out.toByteArray();}}finally{h.disconnect();}}
        BitmapFactory.Options o=new BitmapFactory.Options();o.inJustDecodeBounds=true;BitmapFactory.decodeByteArray(b,0,b.length,o);
        if(o.outWidth<1||o.outHeight<1||o.outWidth>4096||o.outHeight>4096)return null;
        o.inJustDecodeBounds=false;o.inSampleSize=Math.max(1,Math.max(o.outWidth,o.outHeight)/420);return BitmapFactory.decodeByteArray(b,0,b.length,o);
    }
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
    int num(EditText t){try{return Integer.parseInt(val(t));}catch(Exception e){return 0;}}
    boolean add(long id,int count){JSONObject p=product(id);int q=cart.containsKey(id)?cart.get(id):0;if(!ProductPolicy.canAdd(p,q,count,buyer())){toast("পরিমাণ বা স্টক যাচাই করুন।");return false;}cart.put(id,q+count);return true;}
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
    void sellerCatalog(){
        if(!admin()||!SellerPolicy.admin(sellerSnapshot,email))return;LinearLayout c=card(content);text(c,"Products",21,TEXT,true);button(c,"+ Upload product",true,()->sellerEditor(null));EditText search=input(c,"Search products / SKU","Search",1,120);search.setText(sellerQuery);
        button(c,"Search",false,()->{sellerQuery=val(search);sellerLimit=20;hideKeyboard();renderSeller();});List<JSONObject> list=SellerCatalogPolicy.search(sellerSnapshot.optJSONArray("products"),sellerQuery);text(c,list.size()+" records",13,MUTED,false);
        button(c,"Review pending change guard",false,()->{String slot="seller-catalog:"+email;new AlertDialog.Builder(this).setTitle("Check catalog first").setMessage("Clear only after verifying previous change. Resetting an uncertain add can create a duplicate SKU.").setNegativeButton("Cancel",null).setPositiveButton("Verified; clear guard",(d,w)->task(()->{api.clearCheckout(slot);return true;},x->toast("Guard cleared."))).show();});
        for(JSONObject p:list.subList(0,Math.min(sellerLimit,list.size()))){LinearLayout tile=card(c),r=row();r.addView(picture(p,76),new LinearLayout.LayoutParams(dp(76),dp(76)));LinearLayout info=col();info.setPadding(dp(8),0,0,0);text(info,str(p,"title"),17,TEXT,true);text(info,"SKU #"+p.optLong("id")+" · "+str(p,"category"),13,MUTED,false);text(info,money(p.optLong("price"))+" · Stock "+p.optInt("stock")+" · "+(p.optBoolean("active")?"Active":"Hidden"),14,DEEP,true);if(!str(p,"variant_family").isEmpty())text(info,str(p,"variant_family")+" · "+variant(p),13,MUTED,false);r.addView(info,new LinearLayout.LayoutParams(0,W,1));section(tile,r);
         LinearLayout a=row();weighted(a,btn("Edit",true,()->sellerEditor(p)));weighted(a,btn("Variants",false,()->sellerVariant(p)));section(tile,a);LinearLayout b=row();weighted(b,btn(p.optBoolean("active")?"Hide":"Show",false,()->sellerVisibility(p,false)));weighted(b,btn("Delete",false,()->sellerVisibility(p,true)));section(tile,b);}
        if(sellerLimit<list.size())button(c,"Load more",false,()->{sellerLimit+=20;renderSeller();});if(list.isEmpty())text(c,"No matching product.",14,MUTED,false);
    }
    long whole(EditText e){String t=val(e);if(!t.matches("[0-9]{1,9}"))return -1;try{return Long.parseLong(t);}catch(Exception x){return -1;}}
    void sellerEditor(JSONObject old){
        if(!admin()||(old!=null&&!SellerCatalogPolicy.row(old)))return;String owner=email;boolean create=old==null;selectedPhoto=null;base("seller_editor",create?"Add product":"Edit product · SKU #"+old.optLong("id"));button(content,"← Products",false,()->{selectedPhoto=null;sellerTab="products";seller();});
        LinearLayout img=card(content);text(img,"1. Product photo",18,TEXT,true);editorPhoto=picture(old==null?new JSONObject():old,180);section(img,editorPhoto);photoStatus=text(img,"One photo per SKU · JPEG below 80 KB · up to 10 uploaded photos",13,MUTED,false);
        button(img,"Choose image",false,()->{photoOwner=owner;photoEpoch=epoch;Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);i.setType("image/*");try{startActivityForResult(i,709);}catch(ActivityNotFoundException x){toast("Image picker unavailable.");}});
        button(img,"Cancel selected replacement",false,()->{selectedPhoto=null;img.removeView(editorPhoto);editorPhoto=picture(old==null?new JSONObject():old,180);img.addView(editorPhoto,1);photoStatus.setText("No replacement selected; existing photo preserved.");});
        LinearLayout basic=card(content);text(basic,"2. Basic information",18,TEXT,true);EditText title=input(basic,"Product name","Name",1,120),category=input(basic,"Category","Category",1,60);title.setText(str(old,"title"));category.setText(str(old,"category"));
        LinearLayout ps=card(content);text(ps,"3. Price & stock",18,TEXT,true);EditText price=input(ps,"Price (৳)","1–100000000",android.text.InputType.TYPE_CLASS_NUMBER,9),stock=input(ps,"Stock","0–100000",android.text.InputType.TYPE_CLASS_NUMBER,6);price.setText(create?"":String.valueOf(old.optLong("price")));stock.setText(create?"0":String.valueOf(old.optInt("stock")));
        LinearLayout details=card(content);text(details,"4. Product details",18,TEXT,true);EditText desc=input(details,"Description","Accurate details and usage",1,500);desc.setSingleLine(false);desc.setInputType(android.text.InputType.TYPE_CLASS_TEXT|android.text.InputType.TYPE_TEXT_FLAG_MULTI_LINE);desc.setMinLines(4);desc.setText(str(old,"description"));
        LinearLayout v=card(content);text(v,"5. Variants",18,TEXT,true);text(v,create?"Save this SKU first, then set optional family/size/color.":"Save product edits first. Variants are a separate save; each SKU keeps its price and stock.",14,MUTED,false);if(!create)button(v,"Edit variant details (discard unsaved product fields)",false,()->new AlertDialog.Builder(this).setTitle("Discard unsaved edits?").setNegativeButton("Cancel",null).setPositiveButton("Continue",(d,w)->sellerVariant(old)).show());
        button(content,"Save product",true,()->{String t=val(title),cat=val(category),description=desc.getText().toString();long pr=whole(price),qty=whole(stock);String photo=selectedPhoto;if(!SellerCatalogPolicy.valid(t,cat,description,pr,qty)||(photo!=null&&!SellerCatalogPolicy.photo(photo))){toast("Product details, price or stock invalid.");return;}
          if(!create&&photo!=null&&qty!=old.optInt("stock")){toast("Photo replacement ও stock একই সাথে পরিবর্তন নয়। আগে stock save করুন, পরে photo পরিবর্তন করুন।");return;}
          JSONObject fields=Api.obj("title",t,"category",cat,"description",description,"price",pr,"stock",qty);
          String act=create?"product_add":photo==null?"bulk":"product_edit";JSONObject payload=fields;
          try{if(!create&&photo==null)payload=SellerCatalogPolicy.bulk(old,fields);else{if(!create){payload.put("id",old.optLong("id"));payload.put("revision",old.optLong("revision"));}if(photo!=null)payload.put("image",photo);}}catch(Exception e){toast("Invalid product.");return;}
          sellerConfirm(act,old,payload,owner,"Save "+(create?"new SKU":"SKU #"+old.optLong("id"))+"? · "+t+" · "+money(pr)+" · Stock "+qty+(photo!=null?" · Replace/upload photo":""));
        });
    }
    void sellerVisibility(JSONObject old,boolean delete){if(!admin()||!SellerCatalogPolicy.row(old))return;JSONObject p=delete?Api.obj("id",old.optLong("id"),"revision",old.optLong("revision")):Api.obj("id",old.optLong("id"),"revision",old.optLong("revision"),"active",!old.optBoolean("active"));
        sellerConfirm(delete?"product_delete":"product_hide",old,p,email,(delete?"Delete from catalog? Existing order history preserved.":old.optBoolean("active")?"Hide from storefront?":"Show in storefront?")+" · SKU #"+old.optLong("id")+" · "+str(old,"title"));}
    void sellerVariant(JSONObject old){if(!admin()||!SellerCatalogPolicy.row(old))return;String owner=email;selectedPhoto=null;base("seller_variant","Variant details · SKU #"+old.optLong("id"));button(content,"← Products",false,()->{sellerTab="products";seller();});LinearLayout c=card(content);text(c,str(old,"title"),20,TEXT,true);text(c,"Optional family and at least one size/color; clear all fields to unlink. Each SKU has independent price and stock.",14,MUTED,false);EditText family=input(c,"Variant family","Family",1,80),size=input(c,"Size (optional)","Size",1,40),color=input(c,"Color (optional)","Color",1,40);family.setText(str(old,"variant_family"));size.setText(str(old,"variant_size"));color.setText(str(old,"variant_color"));
        TreeSet<String> families=new TreeSet<>(String.CASE_INSENSITIVE_ORDER);for(JSONObject p:SellerPolicy.rows(sellerSnapshot.optJSONArray("products")))if(!str(p,"variant_family").isEmpty())families.add(str(p,"variant_family"));if(!families.isEmpty())button(c,"Choose existing family",false,()->{String[] f=families.toArray(new String[0]);new AlertDialog.Builder(this).setItems(f,(d,i)->family.setText(f[i])).show();});
        button(c,"Save variant details",true,()->{String f=val(family),s=val(size),co=val(color);if(!SellerCatalogPolicy.variants(f,s,co)){toast("Family with size/color, or clear all fields.");return;}JSONObject params=Api.obj("p_id",old.optLong("id"),"p_revision",old.optLong("revision"),"p_family",f,"p_size",s,"p_color",co);sellerConfirm("variant",old,params,owner,"Save variant for SKU #"+old.optLong("id")+"? "+f+" "+s+" "+co);});
    }
    void sellerConfirm(String action,JSONObject old,JSONObject p,String owner,String message){
        if(!admin()||!owner.equalsIgnoreCase(email))return;long id=old==null?0:old.optLong("id");String slot="seller-catalog:"+owner,hash=CheckoutPolicy.hash(action+":"+p.toString());new AlertDialog.Builder(this).setTitle("Confirm catalog change").setMessage(message).setNegativeButton("Cancel",null).setPositiveButton("Confirm",(d,w)->task(()->{
          JSONObject previous=api.pendingCheckout(slot);boolean replay=previous!=null;if(replay&&!CheckoutPolicy.matchingPending(previous,hash))throw new PendingCheckoutException();String key=replay?previous.optString("key"):UUID.randomUUID().toString();
          JSONObject snap=Api.object(api.rpc("account_snapshot",Api.obj(),true));if(!SellerPolicy.admin(snap,owner))throw new Api.HttpError(403,"seller_required");JSONArray all=snap.optJSONArray("products");
          if(!replay){if(old!=null&&!SellerCatalogPolicy.same(old,SellerCatalogPolicy.find(all,id)))return Api.obj("stale",true);if(p.has("image")&&!SellerCatalogPolicy.photoCap(all,id))return Api.obj("photo_limit",true);if("variant".equals(action)&&SellerCatalogPolicy.duplicate(all,id,p.optString("p_family"),p.optString("p_size"),p.optString("p_color")))return Api.obj("duplicate",true);}
          api.reserveCheckout(slot,hash,key);JSONObject response;try{
           if("bulk".equals(action))response=Api.object(api.rpc("account_bulk_catalog",Api.obj("p_rows",new JSONArray().put(p),"p_key",key),true));
           else if("variant".equals(action)){JSONObject args=new JSONObject(p.toString()).put("p_key",key);response=Api.object(api.rpc("account_product_variant",args,true));}
           else response=Api.object(api.rpc("account_action",Api.obj("p_action",action,"p_data",p,"p_key",key),true));
          }catch(Api.HttpError e){if(!replay&&CheckoutPolicy.deterministicRejection(e.status))api.clearCheckout(slot);throw e;}
          if(!SellerCatalogPolicy.ack(response,id,action))throw new IOException("Catalog change unconfirmed");api.clearCheckout(slot);return response;
        },r->{if(r.optBoolean("stale")||r.optBoolean("duplicate")||r.optBoolean("photo_limit")){toast(r.optBoolean("stale")?"SKU revision or stock changed. Reload and review.":r.optBoolean("duplicate")?"Family already has this size/color SKU.":"Demo photo limit reached (10).");return;}selectedPhoto=null;sellerTab="products";toast("Catalog change saved.");sellerRefresh();},e->{status(Api.friendly(e));if(e instanceof PendingCheckoutException)toast("Previous catalog change uncertain. Review and reset guard only if verified.");else toast("Change not confirmed. Retry identical fields or refresh catalog.");})).show();
    }
    String compressProductPhoto(Uri uri)throws Exception{
        if(uri==null||!"content".equals(uri.getScheme()))throw new IOException("Select a photo");byte[] raw;
        try(InputStream in=getContentResolver().openInputStream(uri);ByteArrayOutputStream out=new ByteArrayOutputStream()){if(in==null)throw new IOException();byte[] b=new byte[32768];int n;while((n=in.read(b))!=-1){if(out.size()+n>10*1024*1024)throw new IOException("Image too large");out.write(b,0,n);}raw=out.toByteArray();}
        BitmapFactory.Options opts=new BitmapFactory.Options();opts.inJustDecodeBounds=true;BitmapFactory.decodeByteArray(raw,0,raw.length,opts);if(opts.outWidth<1||opts.outHeight<1||opts.outWidth>25000||opts.outHeight>25000)throw new IOException("Unsupported image");opts.inSampleSize=1;while(Math.max(opts.outWidth,opts.outHeight)/opts.inSampleSize>1280)opts.inSampleSize*=2;opts.inJustDecodeBounds=false;Bitmap bm=BitmapFactory.decodeByteArray(raw,0,raw.length,opts);if(bm==null)throw new IOException("Unsupported image");
        try{android.media.ExifInterface exif=new android.media.ExifInterface(new ByteArrayInputStream(raw));int orientation=exif.getAttributeInt(android.media.ExifInterface.TAG_ORIENTATION,1);Matrix transform=new Matrix();switch(orientation){case 2:transform.setScale(-1,1);break;case 3:transform.setRotate(180);break;case 4:transform.setScale(1,-1);break;case 5:transform.setRotate(90);transform.postScale(-1,1);break;case 6:transform.setRotate(90);break;case 7:transform.setRotate(-90);transform.postScale(-1,1);break;case 8:transform.setRotate(-90);break;}if(!transform.isIdentity()){Bitmap rotated=Bitmap.createBitmap(bm,0,0,bm.getWidth(),bm.getHeight(),transform,true);if(rotated!=bm)bm.recycle();bm=rotated;}}catch(Exception ignored){}
        float ratio=Math.min(1f,640f/Math.max(bm.getWidth(),bm.getHeight()));Bitmap flat=Bitmap.createBitmap(Math.max(1,Math.round(bm.getWidth()*ratio)),Math.max(1,Math.round(bm.getHeight()*ratio)),Bitmap.Config.ARGB_8888);Canvas canvas=new Canvas(flat);canvas.drawColor(Color.WHITE);canvas.drawBitmap(bm,null,new Rect(0,0,flat.getWidth(),flat.getHeight()),new Paint(Paint.FILTER_BITMAP_FLAG));bm.recycle();try{for(int quality:new int[]{75,60,45,30}){ByteArrayOutputStream bytes=new ByteArrayOutputStream();flat.compress(Bitmap.CompressFormat.JPEG,quality,bytes);String encoded="data:image/jpeg;base64,"+android.util.Base64.encodeToString(bytes.toByteArray(),android.util.Base64.NO_WRAP);if(SellerCatalogPolicy.photo(encoded))return encoded;}throw new IOException("Image too large after compression");}finally{flat.recycle();}
    }
    void sellerAnalytics(){sellerDashboard.analytics();}
    // Use the existing verified snapshot for buyer permissions/maintenance and public catalog for live price/stock.
    JSONObject freshBuyerCatalog() throws Exception {
        JSONObject account=Api.object(api.rpc("account_snapshot",Api.obj(),true));
        if(!"buyer".equals(account.optString("role"))||account.optString("email","").isEmpty())throw new Api.HttpError(403,"buyer_required");
        JSONArray pub=Api.arr(api.rpc("lab_public_catalog",Api.obj(),false));
        return Api.obj("account",account,"public_catalog",pub);
    }
    boolean applyCartFresh(JSONObject data,String owner){
        JSONObject account=data.optJSONObject("account");
        if(account==null||!CartPolicy.sameOwner("buyer",owner,account.optString("role"),account.optString("email"))){resetAccount();login("login");toast("অ্যাকাউন্ট বদলেছে। আবার লগইন করুন।");return false;}
        applySnapshot(account);JSONArray pub=data.optJSONArray("public_catalog");if(pub!=null)products=pub;return buyer();
    }
    @Override public void cart(){if(!buyer()){if(!signed())requireLogin("cart");else{base("cart","কার্ট");text(content,"কেনাকাটার জন্য buyer account প্রয়োজন।",16,MUTED,false);}return;}
        base("cart","আমার শপিং কার্ট");text(content,"দাম ও স্টক যাচাই করছি…",14,MUTED,false);
        String owner=email;task(this::freshBuyerCatalog,data->{if(applyCartFresh(data,owner))renderCart("");},e->{status(Api.friendly(e));renderCart("দাম বা স্টক যাচাই সম্ভব হয়নি। Checkout বন্ধ আছে।");});
    }
    void renderCart(String error){
        base("cart","আমার শপিং কার্ট");text(content,CartPolicy.units(cart)+" items · Preview order only",14,MUTED,false);
        if(!error.isEmpty()){text(content,error,14,RED,true);button(content,"Retry refresh",true,this::cart);}
        else button(content,"↻ দাম ও স্টক Refresh",false,this::cart);
        if(cart.isEmpty()){LinearLayout empty=card(content);text(empty,"কার্ট খালি।",18,TEXT,true);button(empty,"Continue shopping",true,this::store);return;}
        long total=0;boolean valid=true;
        for(Map.Entry<Long,Integer> e:new ArrayList<>(cart.entrySet())){long id=e.getKey();JSONObject p=product(id);LinearLayout c=card(content);int q=e.getValue();
            if(!ProductPolicy.active(p)){valid=false;text(c,"SKU #"+id+" আর পাওয়া যাচ্ছে না।",16,RED,true);button(c,"সরান",false,()->{cart.remove(id);renderCart(error);});continue;}
            LinearLayout item=row();ImageView photo=picture(p,72);item.addView(photo,new LinearLayout.LayoutParams(dp(72),dp(72)));LinearLayout info=col();info.setPadding(dp(9),0,0,0);text(info,str(p,"title"),16,TEXT,true);text(info,"SKU #"+id+(variant(p).isEmpty()?"":" · "+variant(p)),12,MUTED,false);text(info,money(p.optLong("price"))+" each · Stock "+p.optInt("stock"),13,MUTED,false);item.addView(info,new LinearLayout.LayoutParams(0,W,1));section(c,item);
            if(CartPolicy.valid(p,q))total+=p.optLong("price")*q;else{valid=false;text(c,"এই পরিমাণ আর স্টকে নেই। কমান বা সরান।",13,RED,true);}
            LinearLayout controls=row();weighted(controls,btn("−",false,()->{if(q>1)cart.put(id,q-1);else cart.remove(id);renderCart(error);}));
            EditText count=new EditText(this);count.setSingleLine(true);count.setInputType(android.text.InputType.TYPE_CLASS_NUMBER);count.setFilters(new InputFilter[]{new InputFilter.LengthFilter(2)});count.setText(""+q);count.setGravity(Gravity.CENTER);count.setTextColor(TEXT);count.setContentDescription("SKU #"+id+" পরিমাণ");count.setBackground(outlined(WHITE,7,LINE));controls.addView(count,new LinearLayout.LayoutParams(dp(56),dp(48)));
            weighted(controls,btn("Update",false,()->{int n=num(count);if(n>=1&&n<=ProductPolicy.maxQuantity(p)){cart.put(id,n);renderCart(error);}else toast("স্টকের মধ্যে পরিমাণ দিন।");}));weighted(controls,btn("+",false,()->{if(q<ProductPolicy.maxQuantity(p))cart.put(id,q+1);else toast("স্টক সীমা।");renderCart(error);}));section(c,controls);
            if(CartPolicy.valid(p,q))text(c,"মোট "+money(p.optLong("price")*q),16,DEEP,true);button(c,"সরান",false,()->{cart.remove(id);renderCart(error);});}
        LinearLayout summary=card(content);text(summary,valid?"পণ্যের মোট "+money(total):"পরিমাণ ঠিক করুন",22,DEEP,true);
        Button next=btn("Proceed to checkout · Preview COD",true,()->checkout(new LinkedHashMap<>(cart),true));next.setEnabled(valid&&error.isEmpty()&&!maintenance);section(summary,next);
        if(maintenance)text(summary,"Maintenance · Checkout বন্ধ",14,RED,true);
        text(summary,"QA নমুনা order; কোনো বাস্তব টাকা বা shipment নয়। Cart এই signed-in app session-এর মধ্যে থাকে।",13,MUTED,false);
    }
    JSONArray lines(Map<Long,Integer> selection){try{return CartPolicy.lines(products,selection);}catch(JSONException e){throw new IllegalArgumentException(e);}}
    void leaveCheckout(){if(checkoutDraft!=null){checkoutDraft=null;inbox();return;}if(checkoutFromCart)cart();else if(activeProduct!=null)detail(activeProduct.optLong("id"));else store();}
    void checkout(LinkedHashMap<Long,Integer> selection,boolean clearCart){checkoutDraft=null;
        if(!buyer()||maintenance){toast("Checkout এখন পাওয়া যাচ্ছে না।");return;}
        if(!clearCart&&selection.size()!=1){toast("Buy Now-এ একটিমাত্র পণ্য নির্বাচন করুন।");return;}
        final JSONArray expected;try{expected=lines(selection);}catch(Exception e){toast("Cart বা stock বদলেছে। আবার পণ্য দেখুন।");return;}
        final String owner=email;
        task(this::freshBuyerCatalog,data->{
          if(!applyCartFresh(data,owner))return;
          try{JSONArray updated=lines(selection);JSONArray accountLines=CartPolicy.lines(data.optJSONObject("account").optJSONArray("products"),selection);
            if(!CartPolicy.sameLines(expected,updated)||!CartPolicy.sameLines(updated,accountLines)||maintenance)throw new IllegalArgumentException();
            checkoutFromCart=clearCart;renderCheckout(selection,clearCart);
          }catch(Exception changed){toast("দাম, ভ্যারিয়েন্ট বা স্টক বদলেছে। নতুন তথ্য দেখে আবার চেষ্টা করুন।");if(clearCart)renderCart("");else if(activeProduct!=null&&ProductPolicy.active(product(activeProduct.optLong("id"))))detail(activeProduct.optLong("id"));else store();}
        },e->{status(Api.friendly(e));toast("দাম ও স্টক যাচাই হয়নি; Checkout করা যাবে না।");});
    }
    void reviewDraft(JSONObject draft){
        if(!buyer()||!DraftPolicy.valid(draft,java.time.Instant.now())){toast("Draft expired or unavailable. Ask AI again.");return;}String owner=email;long did=draft.optLong("id");saveChatDraft();
        task(()->{JSONObject profile=freshBuyerCatalog();JSONObject history=Api.object(api.rpc("market_chat_history",Api.obj("p_thread",null,"p_before",null),true));JSONObject current=DraftPolicy.find(history.optJSONArray("messages"),did);return Api.obj("profile",profile,"draft",current);},r->{
          JSONObject profile=r.optJSONObject("profile"),d=r.optJSONObject("draft");if(!DraftPolicy.valid(d,java.time.Instant.now())||!DraftPolicy.same(draft,d)){toast("Draft বদলেছে বা মেয়াদ শেষ। আবার AI-কে বলুন।");refreshChat(false);return;}if(!applyCartFresh(profile,owner))return;
          try{LinkedHashMap<Long,Integer> selection=DraftPolicy.selection(d);JSONArray current=lines(selection);if(!DraftPolicy.sameLines(d.optJSONArray("items"),current)||!CartPolicy.sameLines(current,CartPolicy.lines(profile.optJSONObject("account").optJSONArray("products"),selection))||maintenance)throw new IllegalArgumentException();checkoutDraft=d;checkoutFromCart=false;renderCheckout(selection,false);}catch(Exception e){checkoutDraft=null;toast("দাম, stock বা variant বদলেছে। নতুন draft চান।");}
        },e->toast("Draft যাচাই করা যায়নি। আবার চেষ্টা করুন।"));
    }
    void renderCheckout(LinkedHashMap<Long,Integer> selection,boolean clearCart){if(!buyer()||maintenance){toast("Checkout এখন পাওয়া যাচ্ছে না।");return;}
        JSONArray items;try{items=lines(selection);}catch(Exception e){toast("Cart বা stock বদলেছে। আবার পণ্য দেখুন।");return;}
        final JSONObject aiDraft=checkoutDraft;base("checkout",aiDraft!=null?"AI order draft · Sample COD":clearCart?"Checkout · নমুনা":"Buy Now · নমুনা");button(content,"← ফিরে যান",false,this::leaveCheckout);if(!clearCart)text(content,aiDraft!=null?"AI-এর প্রস্তাব · শুধু নিচের নির্বাচিত পণ্য · আপনার cart অপরিবর্তিত থাকবে।":"শুধু নির্বাচিত পণ্যটি · আপনার cart অপরিবর্তিত থাকবে।",14,MUTED,false);
        LinearLayout c=card(content);text(c,"১. নমুনা ডেলিভারি ঠিকানা",18,TEXT,true);text(c,"পরীক্ষার জন্য কেবল নমুনা তথ্য ব্যবহার করুন।",14,RED,false);
        AddressFields form=new AddressFields(c,null);final JSONObject[] chosen={null};final boolean[] applying={false},addressNeedsReview={false};
        TextView savedHint=text(c,"কোনো saved address নির্বাচিত নয়; নিজে তথ্য লিখতে পারেন।",13,MUTED,false);
        form.watch(()->{if(!applying[0]&&addressNeedsReview[0]){addressNeedsReview[0]=false;savedHint.setText("Manual address · পরিবর্তিত তথ্য যাচাই করুন।");}if(!applying[0]&&chosen[0]!=null&&!AddressPolicy.sameAddress(form.values(),chosen[0].optJSONObject("address"))){chosen[0]=null;savedHint.setText("তথ্য পরিবর্তন করেছেন; এটি এখন manual address।");}});
        button(c,"Saved address নির্বাচন (ঐচ্ছিক)",false,()->task(this::readAddresses,list->{
          if(list.length()==0){toast("কোনো saved address নেই। নিজে লিখুন।");return;}List<JSONObject> records=AddressPolicy.list(list);String[] labels=new String[records.size()];for(int i=0;i<records.size();i++){JSONObject r=records.get(i);JSONObject ad=r.optJSONObject("address");labels[i]=str(r,"label")+" · "+str(ad,"district")+" / "+str(ad,"area");}
          new AlertDialog.Builder(this).setTitle("একটি নমুনা ঠিকানা বাছুন").setItems(labels,(d,i)->{JSONObject r=records.get(i);applying[0]=true;form.fill(r.optJSONObject("address"));chosen[0]=r;addressNeedsReview[0]=false;applying[0]=false;savedHint.setText("নির্বাচিত: "+str(r,"label")+" · তথ্য যাচাই করুন।");}).setNegativeButton("Cancel",null).show();
        }));
        button(c,"Manual address / Clear selection",false,()->{chosen[0]=null;addressNeedsReview[0]=false;savedHint.setText("Manual address · কোনো saved address নির্বাচিত নয়।");});
        LinearLayout payment=card(content);text(payment,"২. Payment method · preview only",18,TEXT,true);
        RadioGroup methods=new RadioGroup(this);methods.setOrientation(RadioGroup.VERTICAL);RadioButton cod=new RadioButton(this),online=new RadioButton(this);cod.setId(View.generateViewId());online.setId(View.generateViewId());cod.setText("Cash on Delivery (Sample COD)");online.setText("Online payment simulation");methods.addView(cod,new RadioGroup.LayoutParams(M,W));methods.addView(online,new RadioGroup.LayoutParams(M,W));methods.check(cod.getId());if(aiDraft!=null){online.setVisibility(View.GONE);online.setEnabled(false);}section(payment,methods);
        LinearLayout simulation=col();text(simulation,"Simulate result · কোনো payment credentials নয়",14,MUTED,true);Spinner resultChoice=new Spinner(this);String[] outcomes={"approved","declined","cancelled"};resultChoice.setAdapter(new ArrayAdapter<>(this,android.R.layout.simple_spinner_dropdown_item,new String[]{"Approved (simulation)","Declined (simulation)","Cancelled (simulation)"}));section(simulation,resultChoice);section(payment,simulation);simulation.setVisibility(View.GONE);
        LinearLayout summary=card(content);text(summary,"৩. অর্ডার সারাংশ",18,TEXT,true);long sum=0;for(JSONObject item:rows(items)){JSONObject p=product(item.optLong("id"));long subtotal=item.optLong("price")*item.optInt("quantity");sum+=subtotal;text(summary,str(p,"title")+" · SKU #"+item.optLong("id")+(variant(p).isEmpty()?"":" · "+variant(p))+" × "+item.optInt("quantity")+" · "+money(subtotal),14,TEXT,false);}
        final long subtotal=sum;final JSONObject[] quote={null};final String[] method={CheckoutPolicy.COD};text(summary,"পণ্যের মোট "+money(subtotal),17,TEXT,true);
        LinearLayout couponArea=col();EditText coupon=input(couponArea,"Sample coupon (optional, demo COD)","CODE",android.text.InputType.TYPE_CLASS_TEXT|android.text.InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS,20);coupon.setSaveEnabled(false);coupon.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
        TextView couponMessage=text(couponArea,"Seller-issued coupons apply to subtotal, not delivery.",13,MUTED,false);LinearLayout couponActions=row();section(couponArea,couponActions);section(summary,couponArea);
        TextView total=text(summary,"মোট: জেলা নির্বাচন করুন",20,DEEP,true);CheckBox ack=new CheckBox(this);ack.setText("আমি বুঝেছি, কোনো বাস্তব টাকা/শিপমেন্ট নয়");
        Runnable update=()->{boolean isOnline=CheckoutPolicy.ONLINE.equals(method[0]);simulation.setVisibility(isOnline?View.VISIBLE:View.GONE);couponArea.setVisibility(isOnline?View.GONE:View.VISIBLE);
           long fee=CheckoutPolicy.fee(method[0],form.districtName()),discount=CheckoutPolicy.discount(method[0],quote[0]),amount=CheckoutPolicy.total(method[0],form.districtName(),subtotal,quote[0]);
           total.setText(amount<0?"মোট: জেলা নির্বাচন করুন":(isOnline?"Online simulation · delivery fee excluded":"ডেলিভারি "+money(fee)+" · ছাড় "+money(discount))+"\nনমুনা মোট "+money(amount));
           couponMessage.setText(quote[0]!=null?"Applied "+quote[0].optString("coupon_code")+". Server-quoted sample discount.":val(coupon).isEmpty()?"Seller-issued coupons apply to subtotal, not delivery.":"Apply or remove coupon before checkout.");
        };
        form.onDistrict=update;update.run();
        methods.setOnCheckedChangeListener((g,id)->{method[0]=id==online.getId()?CheckoutPolicy.ONLINE:CheckoutPolicy.COD;quote[0]=null;if(CheckoutPolicy.ONLINE.equals(method[0]))coupon.setText("");ack.setChecked(false);update.run();});
        resultChoice.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener(){public void onNothingSelected(AdapterView<?> a){}public void onItemSelected(AdapterView<?> a,View v,int i,long id){ack.setChecked(false);}});
        coupon.addTextChangedListener(new TextWatcher(){public void beforeTextChanged(CharSequence s,int st,int c,int a){}public void onTextChanged(CharSequence s,int st,int b,int c){quote[0]=null;ack.setChecked(false);update.run();}public void afterTextChanged(Editable e){}});
        weighted(couponActions,btn("Apply",true,()->{String code=CheckoutPolicy.code(val(coupon));if(!CheckoutPolicy.COD.equals(method[0])||!CheckoutPolicy.codeValid(code)){toast("সঠিক COD coupon code দিন।");return;}quote[0]=null;update.run();task(()->Api.object(api.rpc("account_coupon_quote",Api.obj("p_code",code,"p_items",items),true)),q->{if(CheckoutPolicy.COD.equals(method[0])&&code.equals(CheckoutPolicy.code(val(coupon)))&&CheckoutPolicy.quoteValid(q,code,subtotal)){quote[0]=q;ack.setChecked(false);update.run();toast("নমুনা কুপন প্রয়োগ হয়েছে।");}else{quote[0]=null;update.run();toast("কুপন যাচাই হয়নি।");}});}));
        weighted(couponActions,btn("Remove",false,()->{quote[0]=null;coupon.setText("");ack.setChecked(false);update.run();}));
        text(summary,"COD: Dhaka ৳60, অন্য জেলা ৳120। Online simulation: delivery fee নেই। কোনো actual payment বা shipment নয়।",13,MUTED,false);section(summary,ack);
        button(summary,"নমুনা অর্ডার নিশ্চিত করুন",true,()->{
            hideKeyboard();JSONObject address=form.values();
            if(addressNeedsReview[0]){toast("নতুন saved address বাছুন, অথবা Manual address চাপ দিয়ে পুনরায় যাচাই করুন।");return;}
            if(!AddressPolicy.valid(address)||!ack.isChecked()){toast("নমুনা ঠিকানা ও সম্মতি যাচাই করুন।");return;}
            if(chosen[0]!=null&&!AddressPolicy.sameAddress(address,chosen[0].optJSONObject("address")))chosen[0]=null;
            final JSONObject selectedAddress=chosen[0];final String pay=method[0],sim=outcomes[resultChoice.getSelectedItemPosition()];
            if(CheckoutPolicy.ONLINE.equals(pay)&&!CheckoutPolicy.approved(pay,sim)){toast("Payment simulation "+sim+". কোনো order তৈরি হয়নি।");return;}
            if(CheckoutPolicy.COD.equals(pay)&&!val(coupon).isEmpty()&&!CheckoutPolicy.quoteValid(quote[0],val(coupon),subtotal)){toast("কুপন যাচাই করুন অথবা মুছে ফেলুন।");return;}
            final JSONObject selectedQuote=CheckoutPolicy.COD.equals(pay)?quote[0]:null;final JSONObject payload;
            try{payload=CheckoutPolicy.payload(items,address,pay,sim,selectedQuote,true);}catch(Exception invalid){toast("Checkout যাচাই করুন।");return;}
            String fingerprint=CheckoutPolicy.hash((aiDraft==null?"":("chat-draft:"+aiDraft.optLong("id")+":"))+payload.toString());final String buyerEmail=email;
            new AlertDialog.Builder(this).setTitle("Preview order তৈরি করবেন?").setMessage((CheckoutPolicy.ONLINE.equals(pay)?"Online payment simulation (approved)":"Sample COD")+" · "+money(CheckoutPolicy.total(pay,form.districtName(),subtotal,selectedQuote))+". কোনো বাস্তব টাকা বা delivery নয়।").setNegativeButton("না",null).setPositiveButton("হ্যাঁ",(d,w)->task(()->{
              JSONObject pending=api.pendingCheckout(buyerEmail);boolean replay=pending!=null;if(replay&&!CheckoutPolicy.matchingPending(pending,fingerprint))throw new PendingCheckoutException();
              String key=replay?pending.optString("key"):UUID.randomUUID().toString();
              JSONObject fresh=freshBuyerCatalog();JSONObject acc=fresh.optJSONObject("account");if(!CartPolicy.sameOwner("buyer",buyerEmail,acc.optString("role"),acc.optString("email"))||(acc.optJSONObject("settings")!=null&&acc.optJSONObject("settings").optBoolean("maintenance")))throw new Api.HttpError(403,"checkout_unavailable");
              JSONArray updated=CartPolicy.lines(fresh.optJSONArray("public_catalog"),selection),accountLines=CartPolicy.lines(acc.optJSONArray("products"),selection);if(!CartPolicy.sameLines(items,updated)||!CartPolicy.sameLines(updated,accountLines))throw new IllegalArgumentException("Price or stock changed");
              if(aiDraft!=null){JSONObject h=Api.object(api.rpc("market_chat_history",Api.obj("p_thread",null,"p_before",null),true));JSONObject d2=DraftPolicy.find(h.optJSONArray("messages"),aiDraft.optLong("id"));if(!DraftPolicy.valid(d2,java.time.Instant.now())||!DraftPolicy.same(aiDraft,d2)||!CheckoutPolicy.COD.equals(pay))throw new IllegalArgumentException("Draft expired or changed");}
              if(selectedAddress!=null&&!AddressPolicy.current(selectedAddress,readAddresses()))throw new StaleAddressException();
              if(selectedQuote!=null&&!replay){JSONObject freshQuote=Api.object(api.rpc("account_coupon_quote",Api.obj("p_code",selectedQuote.optString("coupon_code"),"p_items",items),true));if(!CheckoutPolicy.sameQuote(selectedQuote,freshQuote,selectedQuote.optString("coupon_code"),subtotal))throw new StaleCouponException();}
              api.reserveCheckout(buyerEmail,fingerprint,key);
              JSONObject response;try{response=aiDraft!=null?Api.object(api.rpc("market_chat_order_confirm",Api.obj("p_draft",aiDraft.optLong("id"),"p_form",DraftPolicy.form(payload),"p_key",key),true)):Api.object(api.rpc("account_action",Api.obj("p_action","checkout","p_data",payload,"p_key",key),true));}catch(Api.HttpError err){if(CheckoutPolicy.deterministicRejection(err.status)&&!replay)api.clearCheckout(buyerEmail);throw err;}
              if(response.optLong("order_id",0)<1)throw new IOException("Unconfirmed order");try{api.clearCheckout(buyerEmail);}catch(IOException ignored){}return response;
            },r->{checkoutDraft=null;if(clearCart){for(Long id:selection.keySet())cart.remove(id);}toast("নমুনা অর্ডার #"+r.optLong("order_id")+" তৈরি হয়েছে।");orders();},e->{
              if(e instanceof PendingCheckoutException){toast("আগের order নিশ্চিত হয়নি। Orders দেখে যাচাই করুন; নতুন order এখন বন্ধ।");showPendingRecovery(buyerEmail);return;}
              if(e instanceof StaleCouponException){quote[0]=null;ack.setChecked(false);update.run();toast("Coupon বদলেছে। আবার Apply করুন। কোনো order তৈরি হয়নি।");return;}
              if(e instanceof StaleAddressException){chosen[0]=null;addressNeedsReview[0]=true;savedHint.setText("Saved address বদলেছে বা মুছে গেছে। নতুন ঠিকানা বাছুন অথবা manual details পুনরায় যাচাই করুন।");toast("ঠিকানা বদলেছে; কোনো নতুন order তৈরি হয়নি।");return;}
              ack.setChecked(false);update.run();toast("অর্ডার নিশ্চিত হয়নি। আগে Orders চেক করুন; একই preview পুনরায় দিলে একই request key ব্যবহৃত হবে।");status(Api.friendly(e));
            })).show();
        });
        button(summary,"Review orders if a previous preview is pending",false,()->showPendingRecovery(email));
    }
    static class PendingCheckoutException extends Exception {private static final long serialVersionUID=1L;}
    static class StaleCouponException extends Exception {private static final long serialVersionUID=1L;}
    void showPendingRecovery(String owner){
      if(!buyer()||!email.equalsIgnoreCase(owner))return;new AlertDialog.Builder(this).setTitle("আগের order যাচাই করুন").setMessage("একই preview retry করলে একই request key ব্যবহৃত হবে। আগে অর্ডারের তালিকায় দেখে নিশ্চিত করুন। শুধু order হয়নি জেনে pending guard মুছুন; ভুলে মুছলে duplicate preview order হতে পারে।").setNegativeButton("Cancel",null).setNeutralButton("View orders",(d,w)->orders()).setPositiveButton("আমি যাচাই করেছি",(d,w)->new AlertDialog.Builder(this).setTitle("আগের order হয়নি নিশ্চিত?").setMessage("শুধু Orders দেখে নিশ্চিত হওয়ার পর guard মুছুন।").setNegativeButton("না",null).setPositiveButton("Guard মুছুন",(a,b)->task(()->{api.clearCheckout(owner);return true;},v->toast("আগের pending guard মুছে গেছে।"))).show()).show();
    }
    String requestKey(String finger){String old=pendingKeys.get(finger);if(old!=null)return old;String k=UUID.randomUUID().toString();pendingKeys.put(finger,k);return k;}
    static class StaleAddressException extends Exception { private static final long serialVersionUID=1L; }
    JSONArray readAddresses()throws Exception{JSONArray rows=Api.arr(api.rpc("account_saved_addresses",Api.obj(),true));AddressPolicy.list(rows);return rows;}
    class AddressFields {
        final EditText name,phone,area,street,postal,notes;final Spinner district;Runnable onDistrict=()->{};Runnable onChange=()->{};boolean fillInProgress=false;
        AddressFields(LinearLayout c,JSONObject initial){
            name=input(c,"Recipient name","Test customer",android.text.InputType.TYPE_CLASS_TEXT,100);phone=input(c,"Mobile","01XXXXXXXXX",android.text.InputType.TYPE_CLASS_PHONE,11);
            text(c,"District",14,MUTED,true);district=new Spinner(MainActivity.this);ArrayList<String> options=new ArrayList<>();options.add("জেলা নির্বাচন করুন");options.addAll(Arrays.asList(DISTRICTS));district.setAdapter(new ArrayAdapter<>(MainActivity.this,android.R.layout.simple_spinner_dropdown_item,options));section(c,district);
            area=input(c,"Upazila / Thana / Area","Test area",android.text.InputType.TYPE_CLASS_TEXT,100);street=input(c,"House / Road / Full address","Test address",android.text.InputType.TYPE_CLASS_TEXT,250);street.setSingleLine(false);street.setMinLines(2);postal=input(c,"Postal code (optional)","0000",android.text.InputType.TYPE_CLASS_NUMBER,4);notes=input(c,"Delivery instructions (optional)","Sample only",android.text.InputType.TYPE_CLASS_TEXT,200);
            for(EditText e:new EditText[]{name,phone,area,street,postal,notes}){e.setSaveEnabled(false);e.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);e.addTextChangedListener(new TextWatcher(){public void beforeTextChanged(CharSequence s,int a,int c,int f){}public void afterTextChanged(Editable x){}public void onTextChanged(CharSequence s,int a,int b,int c){if(!fillInProgress)onChange.run();}});}
            district.setSaveEnabled(false);district.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener(){String previous="";public void onNothingSelected(AdapterView<?> a){}public void onItemSelected(AdapterView<?> a,View v,int i,long id){String next=districtName();if(!previous.equals(next)){previous=next;if(!fillInProgress)onChange.run();}onDistrict.run();}});
            if(initial!=null)fill(initial);
        }
        String districtName(){return district.getSelectedItemPosition()<=0?"":String.valueOf(district.getSelectedItem());}
        JSONObject values(){return Api.obj("name",val(name),"phone",val(phone),"district",districtName(),"area",val(area),"street",val(street),"postal",val(postal),"notes",val(notes));}
        void fill(JSONObject a){fillInProgress=true;name.setText(str(a,"name"));phone.setText(str(a,"phone"));area.setText(str(a,"area"));street.setText(str(a,"street"));postal.setText(str(a,"postal"));notes.setText(str(a,"notes"));int index=Arrays.asList(DISTRICTS).indexOf(str(a,"district"));district.setSelection(index+1);fillInProgress=false;onDistrict.run();}
        void watch(Runnable listener){onChange=listener;}
    }
    void addresses(){if(!buyer())return;base("addresses","Saved sample addresses");button(content,"← Account",false,this::account);text(content,"সর্বোচ্চ ৫টি নমুনা ঠিকানা। এগুলো শুধু আপনার buyer account এর জন্য, কোনো সত্যিকারের ডেলিভারি নয়।",14,MUTED,false);
        task(this::readAddresses,a->{List<JSONObject> saved=AddressPolicy.list(a);text(content,saved.size()+" / 5 saved",14,DEEP,true);
            if(saved.isEmpty())text(content,"কোনো নমুনা ঠিকানা নেই।",15,MUTED,false);
            for(JSONObject record:saved){LinearLayout c=card(content);text(c,str(record,"label"),18,TEXT,true);JSONObject d=record.optJSONObject("address");text(c,str(d,"name")+" · "+str(d,"phone"),14,TEXT,false);text(c,str(d,"street")+", "+str(d,"area")+", "+str(d,"district")+" "+str(d,"postal"),14,MUTED,false);if(!str(d,"notes").isEmpty())text(c,str(d,"notes"),13,MUTED,false);
              LinearLayout actions=row();weighted(actions,btn("Edit",false,()->addressEditor(record,false,saved)));weighted(actions,btn("Delete",false,()->new AlertDialog.Builder(this).setTitle("Saved address মুছে ফেলবেন?").setMessage("পুরোনো order বদলাবে না।").setNegativeButton("না",null).setPositiveButton("হ্যাঁ",(x,y)->task(()->api.rpc("account_saved_address_change",Api.obj("p_action","delete","p_id",str(record,"id"),"p_revision",record.optInt("revision"),"p_label",null,"p_address",null),true),z->{toast("ঠিকানা মুছে গেছে।");addresses();},e->{toast("ঠিকানা বদলেছে বা সংযোগে সমস্যা। Refresh করে যাচাই করুন।");addresses();})).show()));section(c,actions);}
            if(saved.size()<5)button(content,"+ Add sample address",true,()->addressEditor(null,true,saved));else text(content,"৫টি ঠিকানা আছে। নতুনটি যোগ করার আগে একটি সরান।",14,MUTED,false);
            button(content,"Refresh",false,this::addresses);
        },e->{text(content,"ঠিকানা লোড করা যায়নি।",14,RED,true);button(content,"Retry",true,this::addresses);});
    }
    void addressEditor(JSONObject record,boolean create,List<JSONObject> existing){
        if(!buyer()||create&&existing.size()>=5||!create&&!AddressPolicy.record(record))return;String id=create?UUID.randomUUID().toString():str(record,"id");int revision=create?0:record.optInt("revision");base("address_editor",create?"Add sample address":"Edit sample address");
        LinearLayout c=card(content);text(c,"শুধু নমুনা তথ্য দিন।",14,MUTED,false);EditText label=input(c,"Address label","Demo home",android.text.InputType.TYPE_CLASS_TEXT,40);label.setSaveEnabled(false);label.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);if(!create)label.setText(str(record,"label"));AddressFields fields=new AddressFields(c,create?null:record.optJSONObject("address"));
        button(c,"Save sample address",true,()->{
          hideKeyboard();String l=val(label);JSONObject a=fields.values();if(!AddressPolicy.label(l)||!AddressPolicy.valid(a)){toast("নাম, 01XXXXXXXXX, জেলা, ঠিকানা ও label যাচাই করুন।");return;}
          for(JSONObject x:existing)if(!id.equals(str(x,"id"))&&l.equalsIgnoreCase(str(x,"label"))){toast("এই label আগে থেকেই আছে।");return;}
          task(()->api.rpc("account_saved_address_change",Api.obj("p_action",create?"create":"update","p_id",id,"p_revision",revision,"p_label",l,"p_address",a),true),z->{toast("নমুনা ঠিকানা সংরক্ষিত হয়েছে।");addresses();},e->{status(Api.friendly(e));toast("ঠিকানা সংরক্ষণ নিশ্চিত হয়নি। একই draft retry করুন, অথবা ফিরে Refresh করে যাচাই করুন।");});
        });button(c,"Cancel",false,this::addresses);
    }
    void orders(){if(!signed()){requireLogin("account");return;}base("orders",admin()?"Seller orders":"আমার অর্ডার");button(content,"Refresh orders",false,this::orders);String owner=email,scope=role;
        task(()->{if("admin".equals(scope)&&!SellerPolicy.admin(Api.object(api.rpc("account_snapshot",Api.obj(),true)),owner))throw new Api.HttpError(403,"seller_required");return Api.arr(api.rpc("account_orders",Api.obj(),true));},a->{if(!owner.equalsIgnoreCase(email)||!scope.equals(role))return;orders=a;if(buyer())paintBuyerOrders();else paintOrders();},e->{status(Api.friendly(e));text(content,"অর্ডার পাওয়া যায়নি। Refresh চাপুন।",14,RED,false);});}
    void paintBuyerOrders(){if(!buyer()||!screen.equals("orders"))return;
        List<JSONObject> updates=OrderPolicy.updates(orders);
        if(!updates.isEmpty()){LinearLayout c=card(content);text(c,"Order updates",19,TEXT,true);text(c,"Updates এখানে দেখাবে; কোনো SMS, email বা push পাঠানো হয় না।",12,MUTED,false);for(JSONObject e:updates)text(c,"#"+e.optLong("order_id")+" · "+OrderPolicy.label(str(e,"event"))+" · "+OrderPolicy.when(str(e,"at")),13,TEXT,false);}
        if(orders.length()==0){LinearLayout empty=card(content);text(empty,"No orders yet",18,TEXT,true);button(empty,"Continue shopping",false,this::store);return;}
        for(JSONObject o:rows(orders)){long id=o.optLong("id");LinearLayout c=card(content);LinearLayout head=row();TextView orderTitle=new TextView(this);orderTitle.setText("Order #"+id);orderTitle.setTextSize(18);orderTitle.setTextColor(TEXT);orderTitle.setTypeface(null,Typeface.BOLD);head.addView(orderTitle,new LinearLayout.LayoutParams(0,W,1));
            TextView pill=new TextView(this);String stage=OrderPolicy.status(o);pill.setText(OrderPolicy.label(stage));pill.setTextSize(12);pill.setTextColor(Arrays.asList("confirmed","delivered").contains(stage)?CHAT_GREEN:TEXT);pill.setPadding(dp(8),dp(5),dp(8),dp(5));pill.setBackground(bg(Arrays.asList("confirmed","delivered").contains(stage)?0xffe0f6e9:0xffedf2fb,20));head.addView(pill,new LinearLayout.LayoutParams(W,W));section(c,head);
            text(c,OrderPolicy.when(str(o,"created_at")),12,MUTED,false);if("chat_ai".equals(str(o,"source_channel")))text(c,"AI-assisted preview order",12,DEEP,true);
            JSONArray items=o.optJSONArray("items");if(items!=null)for(JSONObject item:rows(items))text(c,OrderPolicy.itemTitle(item)+" × "+item.optInt("quantity"),14,TEXT,false);
            text(c,"মোট "+money(OrderPolicy.total(o))+" · "+(o.optBoolean("paid")?"Payment recorded (preview)":"Not paid"),17,DEEP,true);
            if(!str(o,"tracking_number").isEmpty())text(c,"Demo tracking · "+str(o,"tracking_number")+" · "+str(o,"courier_name"),13,MUTED,false);
            if("pending_preview".equals(str(o,"refund_status")))text(c,"Demo refund pending",13,MUTED,false);if("refunded_preview".equals(str(o,"refund_status")))text(c,"Demo refund recorded",13,MUTED,false);
            LinearLayout buttons=row();weighted(buttons,btn("Details / tracking",false,()->buyerOrderDetail(id)));weighted(buttons,btn("Invoice / receipt",false,()->exportInvoice(id)));section(c,buttons);
        }
    }
    void buyerOrderDetail(long id){if(!signed())return;JSONObject o=OrderPolicy.find(orders,id);if(o==null){toast("অর্ডারটি পাওয়া যায়নি।");return;}base("order_detail","Order #"+id);button(content,admin()?"← Seller orders":"← My orders",false,this::orders);
        LinearLayout overview=card(content);text(overview,OrderPolicy.label(OrderPolicy.status(o)),22,DEEP,true);text(overview,OrderPolicy.when(str(o,"created_at")),13,MUTED,false);text(overview,"নমুনা অর্ডার · বাস্তব টাকা বা shipment নয়।",14,RED,true);if(admin()&&!str(o,"buyer_name").isEmpty())text(overview,"Buyer: "+str(o,"buyer_name"),14,MUTED,false);
        JSONArray items=o.optJSONArray("items");if(items!=null)for(JSONObject i:rows(items)){text(overview,OrderPolicy.itemTitle(i),15,TEXT,true);text(overview,i.optInt("quantity")+" × "+money(i.optLong("price"))+" = "+money(i.optLong("price")*i.optInt("quantity")),14,MUTED,false);}
        text(overview,"Subtotal "+money(o.optLong("total")),15,TEXT,false);if(o.optLong("discount_amount")>0)text(overview,"Demo coupon "+str(o,"coupon_code")+" −"+money(o.optLong("discount_amount")),14,CHAT_GREEN,false);
        text(overview,"Demo delivery "+money(o.optLong("delivery_fee")),14,MUTED,false);text(overview,"Demo total "+money(OrderPolicy.total(o)),22,DEEP,true);text(overview,o.optBoolean("paid")?"Payment recorded (preview)":"Not paid",14,TEXT,true);if(!str(o,"refund_status").isEmpty()&&!"none".equals(str(o,"refund_status")))text(overview,"Refund: "+str(o,"refund_status"),14,MUTED,false);
        LinearLayout tracking=card(content);text(tracking,"Order tracking (demo)",19,TEXT,true);int current=OrderPolicy.step(o);if(o.optInt("fulfillment_version")==1&&current>=0){for(int i=0;i<OrderPolicy.STEPS.length;i++)text(tracking,(i<=current?"● ":"○ ")+OrderPolicy.label(OrderPolicy.STEPS[i]),14,i<=current?CHAT_GREEN:MUTED,i==current);}else text(tracking,"স্ট্যাটাস: "+OrderPolicy.label(OrderPolicy.status(o)),14,MUTED,false);
        if(!str(o,"tracking_number").isEmpty())text(tracking,str(o,"tracking_number")+" · "+str(o,"courier_name"),14,TEXT,true);JSONArray events=o.optJSONArray("fulfillment_events");if(events!=null&&events.length()>0){text(tracking,"History · "+events.length(),16,TEXT,true);for(JSONObject event:rows(events))text(tracking,OrderPolicy.label(str(event,"event"))+" · "+OrderPolicy.when(str(event,"at")),13,MUTED,false);}
        JSONObject a=o.optJSONObject("delivery_address");if(a!=null){LinearLayout delivery=card(content);text(delivery,"Delivery details (sample only)",18,TEXT,true);text(delivery,"online_preview".equals(str(o,"payment_method"))?"Online payment simulation":"Cash on delivery preview",14,MUTED,false);text(delivery,str(a,"name")+" · "+str(a,"phone"),14,TEXT,false);text(delivery,str(a,"street")+", "+str(a,"area")+", "+str(a,"district")+" "+str(a,"postal"),14,TEXT,false);if(!str(a,"notes").isEmpty())text(delivery,"Notes: "+str(a,"notes"),13,MUTED,false);}
        if(buyer()){if(OrderPolicy.buyerAction(o,"buyer_cancel"))buyerOrderAction(id,"buyer_cancel","Cancel preview order");if(OrderPolicy.buyerAction(o,"request_return"))buyerOrderAction(id,"request_return","Request return (demo)");}else if(admin()){LinearLayout a2=card(content);text(a2,"Seller fulfillment actions",18,TEXT,true);sellerActions(a2,o);}
        button(content,"Download demo invoice / receipt (PDF)",true,()->exportInvoice(id));
    }
    void buyerOrderAction(long id,String action,String label){button(content,label,false,()->new AlertDialog.Builder(this).setTitle(label+"?").setMessage("Order #"+id+" · কেবল নমুনা order। কোনো বাস্তব refund বা shipment নয়।").setNegativeButton("না",null).setPositiveButton("নিশ্চিত করুন",(d,w)->{
       if(!buyer()||!OrderPolicy.buyerAction(OrderPolicy.find(orders,id),action))return;String owner=email,expected=OrderPolicy.status(OrderPolicy.find(orders,id));JSONObject params=Api.obj("order_id",id);String finger="buyer:"+action+":"+params.toString(),key=requestKey(finger);
       task(()->{JSONObject scope=Api.object(api.rpc("account_snapshot",Api.obj(),true));if(!CartPolicy.sameOwner("buyer",owner,scope.optString("role"),scope.optString("email")))throw new Api.HttpError(403,"buyer_required");JSONArray current=Api.arr(api.rpc("account_orders",Api.obj(),true));JSONObject o=OrderPolicy.find(current,id);if(o==null||!expected.equals(OrderPolicy.status(o))||!OrderPolicy.buyerAction(o,action))return Api.obj("stale",true);return Api.object(api.rpc("account_action",Api.obj("p_action",action,"p_data",params,"p_key",key),true));},r->{if(r.optBoolean("stale")){toast("Order status বদলেছে। নতুন আপডেট দেখুন।");orders();return;}if(r.optLong("order_id")==id){pendingKeys.remove(finger);toast("নমুনা order আপডেট হয়েছে।");orders();}else toast("পরিবর্তন নিশ্চিত হয়নি। Orders refresh করুন।");},e->{toast("পরিবর্তন নিশ্চিত হয়নি। Orders refresh করে যাচাই করুন। একই retry-তে একই request key থাকবে।");status(Api.friendly(e));});
    }).show());}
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
    void paintOrders(){if(!admin()||!screen.equals("orders"))return;
       LinearLayout summary=card(content);text(summary,"Seller orders · preview only",19,TEXT,true);text(summary,"No real delivery, courier booking, payment or refund.",13,RED,true);
       int attention=0;for(JSONObject o:rows(orders))if(SellerOrderPolicy.attention(o))attention++;text(summary,attention+" need action",15,DEEP,true);
       List<JSONObject> updates=OrderPolicy.updates(orders);if(!updates.isEmpty()){text(summary,"Order updates",18,TEXT,true);text(summary,"Updates here only; no SMS, email or push.",12,MUTED,false);for(JSONObject e:updates)text(summary,"#"+e.optLong("order_id")+" · "+OrderPolicy.label(str(e,"event"))+" · "+OrderPolicy.when(str(e,"at")),13,TEXT,false);}
       HorizontalScrollView hs=new HorizontalScrollView(this);LinearLayout tabs=row();String[] labels={"All","Pending","Confirmed / delivered","Cancelled / returns"},modes={"all","pending","progress","closed"};for(int i=0;i<labels.length;i++){final String m=modes[i];tabs.addView(btn(labels[i],m.equals(sellerOrderFilter),()->{sellerOrderFilter=m;renderSellerOrders();}),new LinearLayout.LayoutParams(W,dp(48)));}hs.addView(tabs);section(content,hs);
       button(content,"Review uncertain order action guard",false,()->new AlertDialog.Builder(this).setTitle("Check latest order history first").setMessage("Only clear after checking whether the previous preview action happened. No automatic retry or stock update.").setNegativeButton("Cancel",null).setPositiveButton("I checked; clear",(d,w)->task(()->{api.clearCheckout("seller-order:"+email);return true;},r->toast("Pending guard cleared."))).show());
       int count=0;for(JSONObject o:rows(orders)){if(!SellerOrderPolicy.filter(o,sellerOrderFilter))continue;long id=o.optLong("id");if(id<=0)continue;count++;String stage=OrderPolicy.status(o);LinearLayout c=card(content);text(c,"Order #"+id+" · "+OrderPolicy.label(stage),19,Arrays.asList("confirmed","delivered").contains(stage)?CHAT_GREEN:TEXT,true);
         text(c,OrderPolicy.when(str(o,"created_at")),12,MUTED,false);if(!str(o,"buyer_name").isEmpty())text(c,"Buyer: "+str(o,"buyer_name"),13,MUTED,false);if("chat_ai".equals(str(o,"source_channel")))text(c,"AI-assisted preview order",12,DEEP,true);JSONArray items=o.optJSONArray("items");if(items!=null)for(JSONObject i:rows(items))text(c,OrderPolicy.itemTitle(i)+" × "+i.optInt("quantity"),14,TEXT,false);
         text(c,"Subtotal "+money(o.optLong("total"))+(o.optLong("discount_amount")>0?" · Coupon "+str(o,"coupon_code")+" −"+money(o.optLong("discount_amount")):"")+" · Demo delivery "+money(o.optLong("delivery_fee")),13,MUTED,false);
         text(c,"Demo total "+money(OrderPolicy.total(o))+" · "+(o.optBoolean("paid")?"Payment recorded (preview)":"Not paid"),16,DEEP,true);
         if(!str(o,"tracking_number").isEmpty())text(c,"Demo tracking: "+str(o,"tracking_number")+" · "+str(o,"courier_name"),14,MUTED,false);
         if("pending_preview".equals(str(o,"refund_status")))text(c,"Demo refund pending",14,DEEP,true);if("refunded_preview".equals(str(o,"refund_status")))text(c,"Demo refund recorded",14,CHAT_GREEN,true);
         LinearLayout links=row();weighted(links,btn("Details / tracking",false,()->buyerOrderDetail(id)));weighted(links,btn("Invoice / receipt",false,()->exportInvoice(id)));section(c,links);sellerActions(c,o);
       }if(count==0)text(content,"No orders in this view.",16,MUTED,false);
    }
    void renderSellerOrders(){if(!admin())return;base("orders","Seller orders");button(content,"Refresh orders",false,this::orders);paintOrders();}
    void sellerActions(LinearLayout c,JSONObject o){if(!admin())return;String[] actions={"confirm","pack","ship","deliver","pay","cancel","refund_preview"};String[] labels={"Confirm preview order","Mark packed","Dispatch demo courier","Mark delivered","Record demo payment","Cancel preview order","Record demo refund"};for(int i=0;i<actions.length;i++)if(SellerOrderPolicy.eligible(o,actions[i],null))sellerOrderButton(c,o,actions[i],labels[i],null);
       if(SellerOrderPolicy.eligible(o,"receive_return",Boolean.TRUE)){sellerOrderButton(c,o,"receive_return","Receive return + restock",true);sellerOrderButton(c,o,"receive_return","Receive damaged return (no restock)",false);}
    }
    void sellerOrderButton(LinearLayout c,JSONObject old,String action,String label,Boolean restock){long id=old.optLong("id");button(c,label,false,()->new AlertDialog.Builder(this).setTitle(label+"?").setMessage("Order #"+id+" · "+OrderPolicy.label(OrderPolicy.status(old))+" → "+OrderPolicy.label(SellerOrderPolicy.target(old,action))+" · Preview only. "+("cancel".equals(action)?"Reserved inventory returns to stock. ":Boolean.TRUE.equals(restock)?"Saleable items return to stock. ":Boolean.FALSE.equals(restock)?"Damaged items will NOT return to stock. ":"")+"No real money, refund, courier booking or delivery.").setNegativeButton("না",null).setPositiveButton("নিশ্চিত করুন",(d,w)->{
      if(!admin()||!SellerOrderPolicy.eligible(old,action,restock))return;String owner=email,slot="seller-order:"+owner;JSONObject p;try{p=SellerOrderPolicy.params(id,action,restock);}catch(Exception e){return;}String hash=CheckoutPolicy.hash(action+":"+p.toString());
      task(()->{JSONObject previous=api.pendingCheckout(slot);boolean replay=previous!=null;if(replay&&!CheckoutPolicy.matchingPending(previous,hash))throw new PendingCheckoutException();String key=replay?previous.optString("key"):UUID.randomUUID().toString();
       JSONObject snap=Api.object(api.rpc("account_snapshot",Api.obj(),true));if(!SellerPolicy.admin(snap,owner))throw new Api.HttpError(403,"seller_required");JSONObject fresh=OrderPolicy.find(Api.arr(api.rpc("account_orders",Api.obj(),true)),id);
       if(fresh==null||(!replay&&(!SellerOrderPolicy.same(old,fresh)||!SellerOrderPolicy.eligible(fresh,action,restock))))return Api.obj("stale",true);
       api.reserveCheckout(slot,hash,key);JSONObject result;try{result=Api.object(api.rpc("account_action",Api.obj("p_action",action,"p_data",p,"p_key",key),true));}catch(Api.HttpError e){if(!replay&&CheckoutPolicy.deterministicRejection(e.status))api.clearCheckout(slot);throw e;}
       if(!SellerOrderPolicy.ack(old,action,result))throw new IOException("Order update unconfirmed");api.clearCheckout(slot);return result;
      },r->{if(r.optBoolean("stale"))toast("Order changed. Reload and review.");else toast("নমুনা order আপডেট হয়েছে।");orders();},e->{status(Api.friendly(e));toast(e instanceof PendingCheckoutException?"Previous action uncertain. Review order history first.":"Action unconfirmed. Refresh history; identical retry uses same key.");});
    }).show());}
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
