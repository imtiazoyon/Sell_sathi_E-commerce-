package com.salessathi.market.qa

import android.app.AlertDialog
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.graphics.*
import android.media.ExifInterface
import android.text.InputType
import android.util.Base64
import android.widget.*
import org.json.*
import java.io.*
import java.util.*
import com.salessathi.market.qa.MarketActivityShell.Companion.TEXT
import com.salessathi.market.qa.MarketActivityShell.Companion.MUTED
import com.salessathi.market.qa.MarketActivityShell.Companion.DEEP
import com.salessathi.market.qa.MarketActivityShell.Companion.W

/** Native owner product screens, bounded images, and revision-checked writes. */
class MarketSellerCatalog(private val a:MainActivity){
 private fun dp(n:Int)=a.dp(n.toFloat())
 private fun str(p:JSONObject?,k:String)=MainActivity.str(p,k)
 private fun money(n:Long)=MainActivity.money(n)
 private fun obj(vararg p:Any?)=Api.obj(*p)
 private fun content()=requireNotNull(a.content)
 fun catalog(){
  if(!a.admin()||!SellerPolicy.admin(a.sellerSnapshot,a.email))return
  val snap=a.sellerSnapshot?:return;val c=a.card(content());a.text(c,"Products",21,TEXT,true);a.button(c,"+ Upload product",true){editor(null)}
  val search=a.input(c,"Search products / SKU","Search",1,120);search.setText(a.sellerQuery)
  a.button(c,"Search",false){a.sellerQuery=a.`val`(search);a.sellerLimit=20;a.hideKeyboard();a.renderSeller()}
  val list=SellerCatalogPolicy.search(snap.optJSONArray("products"),a.sellerQuery);a.text(c,"${list.size} records",13,MUTED,false)
  a.button(c,"Review pending change guard",false){val slot="seller-catalog:"+a.email;AlertDialog.Builder(a).setTitle("Check catalog first").setMessage("Clear only after verifying previous change. Resetting an uncertain add can create a duplicate SKU.").setNegativeButton("Cancel",null).setPositiveButton("Verified; clear guard"){_,_->a.task({a.requireApi().clearCheckout(slot);true},{a.toast("Guard cleared.")})}.show()}
  for(p in list.take(a.sellerLimit)){
   val tile=a.card(c);val r=a.row();r.addView(a.picture(p,76),LinearLayout.LayoutParams(dp(76),dp(76)))
   val info=a.col();info.setPadding(dp(8),0,0,0);a.text(info,str(p,"title"),17,TEXT,true);a.text(info,"SKU #"+p.optLong("id")+" · "+str(p,"category"),13,MUTED,false)
   a.text(info,money(p.optLong("price"))+" · Stock "+p.optInt("stock")+" · "+if(p.optBoolean("active"))"Active"else "Hidden",14,DEEP,true)
   if(str(p,"variant_family").isNotEmpty())a.text(info,str(p,"variant_family")+" · "+MainActivity.variant(p),13,MUTED,false)
   r.addView(info,LinearLayout.LayoutParams(0,W,1f));a.section(tile,r)
   val actions=a.row();a.weighted(actions,a.btn("Edit",true){editor(p)});a.weighted(actions,a.btn("Variants",false){variant(p)});a.section(tile,actions)
   val b=a.row();a.weighted(b,a.btn(if(p.optBoolean("active"))"Hide"else "Show",false){visibility(p,false)});a.weighted(b,a.btn("Delete",false){visibility(p,true)});a.section(tile,b)
  }
  if(a.sellerLimit<list.size)a.button(c,"Load more",false){a.sellerLimit+=20;a.renderSeller()};if(list.isEmpty())a.text(c,"No matching product.",14,MUTED,false)
 }
 fun whole(e:EditText):Long{val t=a.`val`(e);return if(t.matches(Regex("[0-9]{1,9}")))t.toLongOrNull()?:-1L else -1L}
 fun editor(old:JSONObject?){
  if(!a.admin()||(old!=null&&!SellerCatalogPolicy.row(old)))return;val owner=a.email;val create=old==null;a.selectedPhoto=null
  a.base("seller_editor",if(create)"Add product"else "Edit product · SKU #"+old?.optLong("id"));val content=content()
  a.button(content,"← Products",false){a.selectedPhoto=null;a.sellerTab="products";a.seller()}
  val img=a.card(content);a.text(img,"1. Product photo",18,TEXT,true);a.editorPhoto=a.picture(old?:JSONObject(),180);a.section(img,requireNotNull(a.editorPhoto));a.photoStatus=a.text(img,"One photo per SKU · JPEG below 80 KB · up to 10 uploaded photos",13,MUTED,false)
  a.button(img,"Choose image",false){a.photoOwner=owner;a.photoEpoch=a.epoch;val i=Intent(Intent.ACTION_OPEN_DOCUMENT).apply{addCategory(Intent.CATEGORY_OPENABLE);type="image/*"};try{a.startActivityForResult(i,709)}catch(_:ActivityNotFoundException){a.toast("Image picker unavailable.")}}
  a.button(img,"Cancel selected replacement",false){a.selectedPhoto=null;img.removeView(a.editorPhoto);a.editorPhoto=a.picture(old?:JSONObject(),180);img.addView(a.editorPhoto,1);a.photoStatus?.text="No replacement selected; existing photo preserved."}
  val basic=a.card(content);a.text(basic,"2. Basic information",18,TEXT,true);val title=a.input(basic,"Product name","Name",1,120);val category=a.input(basic,"Category","Category",1,60);title.setText(str(old,"title"));category.setText(str(old,"category"))
  val ps=a.card(content);a.text(ps,"3. Price & stock",18,TEXT,true);val price=a.input(ps,"Price (৳)","1–100000000",InputType.TYPE_CLASS_NUMBER,9);val stock=a.input(ps,"Stock","0–100000",InputType.TYPE_CLASS_NUMBER,6);price.setText(if(create)""else old!!.optLong("price").toString());stock.setText(if(create)"0"else old!!.optInt("stock").toString())
  val details=a.card(content);a.text(details,"4. Product details",18,TEXT,true);val desc=a.input(details,"Description","Accurate details and usage",1,500);desc.setSingleLine(false);desc.inputType=InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE;desc.minLines=4;desc.setText(str(old,"description"))
  val v=a.card(content);a.text(v,"5. Variants",18,TEXT,true);a.text(v,if(create)"Save this SKU first, then set optional family/size/color."else "Save product edits first. Variants are a separate save; each SKU keeps its price and stock.",14,MUTED,false)
  if(old!=null)a.button(v,"Edit variant details (discard unsaved product fields)",false){AlertDialog.Builder(a).setTitle("Discard unsaved edits?").setNegativeButton("Cancel",null).setPositiveButton("Continue"){_,_->variant(old)}.show()}
  a.button(content,"Save product",true){
   val t=a.`val`(title);val cat=a.`val`(category);val description=desc.text.toString();val pr=whole(price);val qty=whole(stock);val photo=a.selectedPhoto
   if(!SellerCatalogPolicy.valid(t,cat,description,pr,qty)||(photo!=null&&!SellerCatalogPolicy.photo(photo))){a.toast("Product details, price or stock invalid.");return@button}
   if(old!=null&&photo!=null&&qty!=old.optInt("stock").toLong()){a.toast("Photo replacement ও stock একই সাথে পরিবর্তন নয়। আগে stock save করুন, পরে photo পরিবর্তন করুন।");return@button}
   val fields=obj("title",t,"category",cat,"description",description,"price",pr,"stock",qty)
   val act=if(create)"product_add"else if(photo==null)"bulk"else "product_edit"
   val payload=try{if(old!=null&&photo==null)SellerCatalogPolicy.bulk(old,fields)else fields.apply{if(old!=null){put("id",old.optLong("id"));put("revision",old.optLong("revision"))};if(photo!=null)put("image",photo)}}catch(_:Exception){a.toast("Invalid product.");return@button}
   confirm(act,old,payload,owner,"Save "+(if(create)"new SKU"else "SKU #"+old?.optLong("id"))+"? · $t · "+money(pr)+" · Stock "+qty+if(photo!=null)" · Replace/upload photo"else "")
  }
 }
 fun visibility(old:JSONObject,delete:Boolean){
  if(!a.admin()||!SellerCatalogPolicy.row(old))return
  val p=if(delete)obj("id",old.optLong("id"),"revision",old.optLong("revision"))else obj("id",old.optLong("id"),"revision",old.optLong("revision"),"active",!old.optBoolean("active"))
  confirm(if(delete)"product_delete"else "product_hide",old,p,a.email,(if(delete)"Delete from catalog? Existing order history preserved."else if(old.optBoolean("active"))"Hide from storefront?"else "Show in storefront?")+" · SKU #"+old.optLong("id")+" · "+str(old,"title"))
 }
 fun variant(old:JSONObject){
  if(!a.admin()||!SellerCatalogPolicy.row(old))return;val owner=a.email;a.selectedPhoto=null;a.base("seller_variant","Variant details · SKU #"+old.optLong("id"));val content=content()
  a.button(content,"← Products",false){a.sellerTab="products";a.seller()};val c=a.card(content);a.text(c,str(old,"title"),20,TEXT,true);a.text(c,"Optional family and at least one size/color; clear all fields to unlink. Each SKU has independent price and stock.",14,MUTED,false)
  val family=a.input(c,"Variant family","Family",1,80);val size=a.input(c,"Size (optional)","Size",1,40);val color=a.input(c,"Color (optional)","Color",1,40)
  family.setText(str(old,"variant_family"));size.setText(str(old,"variant_size"));color.setText(str(old,"variant_color"))
  val families=TreeSet<String>(String.CASE_INSENSITIVE_ORDER);for(p in SellerPolicy.rows(a.sellerSnapshot?.optJSONArray("products")))if(str(p,"variant_family").isNotEmpty())families.add(str(p,"variant_family"))
  if(families.isNotEmpty())a.button(c,"Choose existing family",false){val f=families.toTypedArray();AlertDialog.Builder(a).setItems(f){_,i->family.setText(f[i])}.show()}
  a.button(c,"Save variant details",true){val f=a.`val`(family);val s=a.`val`(size);val co=a.`val`(color);if(!SellerCatalogPolicy.variants(f,s,co)){a.toast("Family with size/color, or clear all fields.");return@button}
   val params=obj("p_id",old.optLong("id"),"p_revision",old.optLong("revision"),"p_family",f,"p_size",s,"p_color",co);confirm("variant",old,params,owner,"Save variant for SKU #"+old.optLong("id")+"? $f $s $co")
  }
 }
 fun confirm(action:String,old:JSONObject?,p:JSONObject,owner:String,message:String){
  if(!a.admin()||!owner.equals(a.email,true))return;val id=old?.optLong("id")?:0L;val slot="seller-catalog:$owner";val hash=CheckoutPolicy.hash("$action:"+p.toString())
  AlertDialog.Builder(a).setTitle("Confirm catalog change").setMessage(message).setNegativeButton("Cancel",null).setPositiveButton("Confirm"){_,_->
   a.task({
    val previous=a.requireApi().pendingCheckout(slot);val replay=previous!=null;if(replay&&!CheckoutPolicy.matchingPending(previous,hash))throw MainActivity.PendingCheckoutException()
    val key=previous?.optString("key")?:UUID.randomUUID().toString();val snap=Api.`object`(a.requireApi().rpc("account_snapshot",obj(),true));if(!SellerPolicy.admin(snap,owner))throw Api.HttpError(403,"seller_required");val all=snap.optJSONArray("products")
    when{
     !replay&&old!=null&&!SellerCatalogPolicy.same(old,SellerCatalogPolicy.find(all,id))->obj("stale",true)
     !replay&&p.has("image")&&!SellerCatalogPolicy.photoCap(all,id)->obj("photo_limit",true)
     !replay&&action=="variant"&&SellerCatalogPolicy.duplicate(all,id,p.optString("p_family"),p.optString("p_size"),p.optString("p_color"))->obj("duplicate",true)
     else->{
      a.requireApi().reserveCheckout(slot,hash,key)
      val response=try{when(action){"bulk"->Api.`object`(a.requireApi().rpc("account_bulk_catalog",obj("p_rows",JSONArray().put(p),"p_key",key),true));"variant"->Api.`object`(a.requireApi().rpc("account_product_variant",JSONObject(p.toString()).put("p_key",key),true));else->Api.`object`(a.requireApi().rpc("account_action",obj("p_action",action,"p_data",p,"p_key",key),true))}}
      catch(e:Api.HttpError){if(!replay&&CheckoutPolicy.deterministicRejection(e.status))a.requireApi().clearCheckout(slot);throw e}
      if(!SellerCatalogPolicy.ack(response,id,action))throw IOException("Catalog change unconfirmed");a.requireApi().clearCheckout(slot);response
     }
    }
   },{r->
    if(r.optBoolean("stale")||r.optBoolean("duplicate")||r.optBoolean("photo_limit")){a.toast(when{r.optBoolean("stale")->"SKU revision or stock changed. Reload and review.";r.optBoolean("duplicate")->"Family already has this size/color SKU.";else->"Demo photo limit reached (10)."});return@task}
    a.selectedPhoto=null;a.sellerTab="products";a.toast("Catalog change saved.");a.sellerRefresh()
   },{e->a.status(Api.friendly(e));a.toast(if(e is MainActivity.PendingCheckoutException)"Previous catalog change uncertain. Review and reset guard only if verified."else "Change not confirmed. Retry identical fields or refresh catalog.")})
  }.show()
 }
 @Throws(Exception::class)
 fun compress(uri:Uri?):String{
  if(uri==null||uri.scheme!="content")throw IOException("Select a photo")
  val raw=a.contentResolver.openInputStream(uri)?.use{input->ByteArrayOutputStream().use{out->val b=ByteArray(32768);while(true){val n=input.read(b);if(n==-1)break;if(out.size()+n>10*1024*1024)throw IOException("Image too large");out.write(b,0,n)};out.toByteArray()}}?:throw IOException()
  val opts=BitmapFactory.Options().apply{inJustDecodeBounds=true};BitmapFactory.decodeByteArray(raw,0,raw.size,opts)
  if(opts.outWidth !in 1..25000||opts.outHeight !in 1..25000)throw IOException("Unsupported image")
  opts.inSampleSize=1;while(maxOf(opts.outWidth,opts.outHeight)/opts.inSampleSize>1280)opts.inSampleSize*=2;opts.inJustDecodeBounds=false
  var bm=BitmapFactory.decodeByteArray(raw,0,raw.size,opts)?:throw IOException("Unsupported image")
  try{
   val orientation=ExifInterface(ByteArrayInputStream(raw)).getAttributeInt(ExifInterface.TAG_ORIENTATION,1);val transform=Matrix()
   when(orientation){2->transform.setScale(-1f,1f);3->transform.setRotate(180f);4->transform.setScale(1f,-1f);5->{transform.setRotate(90f);transform.postScale(-1f,1f)};6->transform.setRotate(90f);7->{transform.setRotate(-90f);transform.postScale(-1f,1f)};8->transform.setRotate(-90f)}
   if(!transform.isIdentity){val rotated=Bitmap.createBitmap(bm,0,0,bm.width,bm.height,transform,true);if(rotated!==bm)bm.recycle();bm=rotated}
  }catch(_:Exception){}
  val ratio=minOf(1f,640f/maxOf(bm.width,bm.height));val flat=Bitmap.createBitmap(maxOf(1,Math.round(bm.width*ratio)),maxOf(1,Math.round(bm.height*ratio)),Bitmap.Config.ARGB_8888)
  val canvas=Canvas(flat);canvas.drawColor(Color.WHITE);canvas.drawBitmap(bm,null,Rect(0,0,flat.width,flat.height),Paint(Paint.FILTER_BITMAP_FLAG));bm.recycle()
  try{for(quality in intArrayOf(75,60,45,30)){val bytes=ByteArrayOutputStream();flat.compress(Bitmap.CompressFormat.JPEG,quality,bytes);val encoded="data:image/jpeg;base64,"+Base64.encodeToString(bytes.toByteArray(),Base64.NO_WRAP);if(SellerCatalogPolicy.photo(encoded))return encoded};throw IOException("Image too large after compression")}finally{flat.recycle()}
 }
}
