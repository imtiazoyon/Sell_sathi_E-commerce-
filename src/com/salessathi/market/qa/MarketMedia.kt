package com.salessathi.market.qa

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Base64
import android.widget.ImageView
import android.widget.LinearLayout
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.net.URL
import java.net.HttpURLConnection
import java.util.concurrent.RejectedExecutionException
import com.salessathi.market.qa.MarketActivityShell.Companion.M

/** Bounded image loader; only embedded JPEG or known demo CDN paths, no redirects. */
class MarketMedia(private val a:MainActivity){
 fun picture(p:JSONObject,height:Int):ImageView{
  val v=ImageView(a).apply{background=a.bg(0xfffafafa.toInt(),12);scaleType=ImageView.ScaleType.FIT_CENTER;contentDescription="পণ্যের ছবি: "+MainActivity.str(p,"title");setImageResource(R.drawable.ic_market);layoutParams=LinearLayout.LayoutParams(M,a.dp(height.toFloat()))}
  val url=MainActivity.str(p,"image");if(url.isEmpty())return v
  a.photoCache.get(url)?.let{v.setImageBitmap(it);return v}
  val imageEpoch=a.epoch;val imageOwner=a.email
  try{a.images.execute{try{load(url)?.let{b->a.runOnUiThread{if(!a.isDestroyed&&imageEpoch==a.epoch&&imageOwner.equals(a.email,true)&&v.isAttachedToWindow&&v.tag==null){a.photoCache.put(url,b);v.setImageBitmap(b)}}}}catch(_:Exception){}}}catch(_:RejectedExecutionException){}
  return v
 }
 @Throws(Exception::class)
 fun load(u:String):Bitmap?{
  val b:ByteArray=if(u.startsWith("data:image/jpeg;base64,")&&u.length<=110000)Base64.decode(u.substring(23),Base64.DEFAULT)
  else{
   val parsed=URL(u);if(parsed.protocol!="https"||parsed.host!="cdn.dummyjson.com"||parsed.port!=-1||parsed.userInfo!=null||parsed.query!=null||parsed.ref!=null||!parsed.path.startsWith("/product-images/")||!parsed.path.endsWith(".webp"))return null
   val h=parsed.openConnection() as HttpURLConnection;h.instanceFollowRedirects=false;h.connectTimeout=7000;h.readTimeout=9000
   try{if(h.responseCode!=200)return null;h.inputStream.use{input->ByteArrayOutputStream().use{out->val tmp=ByteArray(4096);while(true){val n=input.read(tmp);if(n==-1)break;if(out.size()+n>2*1024*1024)return null;out.write(tmp,0,n)};out.toByteArray()}}}finally{h.disconnect()}
  }
  val o=BitmapFactory.Options().apply{inJustDecodeBounds=true};BitmapFactory.decodeByteArray(b,0,b.size,o)
  if(o.outWidth !in 1..4096||o.outHeight !in 1..4096)return null
  o.inJustDecodeBounds=false;o.inSampleSize=maxOf(1,maxOf(o.outWidth,o.outHeight)/420);return BitmapFactory.decodeByteArray(b,0,b.size,o)
 }
}
