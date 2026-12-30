package com.salessathi.market.qa

import android.content.Context
import android.content.SharedPreferences
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.*
import java.net.URL
import java.net.URLEncoder
import java.io.*
import java.nio.charset.StandardCharsets
import java.security.KeyStore
import java.util.Locale
import javax.crypto.*
import javax.crypto.spec.GCMParameterSpec
import javax.net.ssl.HttpsURLConnection

/** Fixed Market HTTPS transport and encrypted device-local session. No native AI activation. */
class Api(c: Context) {
    companion object {
        const val BASE = "https://frbikbjrecggtztnohrg.supabase.co"
        const val KEY = "sb_publishable_8HcmGwuG3Eflnc5spTRh9Q_9lxGkp-A"
        const val MARKET = "https://salessathi-commerce-lab.imtiazahmedoyon.workers.dev/"
        @JvmField val RPC: Set<String> = setOf("lab_public_catalog","account_snapshot","account_bulk_catalog","account_product_variant","account_orders","account_action","account_coupon_quote","account_coupons","account_coupon_save","market_wishlist_list","market_wishlist_set","market_demo_reviews","market_engagement_state","market_demo_review_submit","market_chat_list","market_chat_mark_read","market_chat_history","market_chat_send","market_chat_order_confirm","market_voice_call_records","market_human_call_history","market_human_call_create","market_human_call_poll","market_human_call_action","market_voice_call_start","market_voice_call_end","market_shared_forget","account_saved_addresses","account_saved_address_change")
        private const val KS_ALIAS = "market.qa.session.v1"
        @JvmStatic fun obj(vararg keyValue:Any?):JSONObject {
            val j=JSONObject()
            try { for(i in keyValue.indices step 2)j.put(keyValue[i] as String,keyValue[i+1]?:JSONObject.NULL) }
            catch(e:JSONException){throw IllegalArgumentException(e)}
            return j
        }
        @JvmStatic @Throws(IOException::class)
        fun arr(o:Any?):JSONArray=o as? JSONArray?:throw IOException("Invalid list response")
        @JvmStatic @Throws(IOException::class)
        fun `object`(o:Any?):JSONObject=o as? JSONObject?:throw IOException("Invalid server response")
        @JvmStatic fun friendly(e:Exception):String = when(e) {
            is HttpError -> when {
                e.code=="email_not_confirmed" -> "আগে ইমেইল Verify করুন।"
                e.code=="invalid_credentials" -> "ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।"
                e.status==429 -> "অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ অপেক্ষা করুন।"
                e.status==401 -> "সেশন শেষ অথবা লগইন প্রয়োজন।"
                e.status==403 -> "এই অ্যাকাউন্টের অনুমতি নেই।"
                else -> "সার্ভার অনুরোধটি গ্রহণ করেনি (${e.status})। তথ্য যাচাই করে আবার চেষ্টা করুন।"
            }
            is IOException -> "সংযোগ পাওয়া যায়নি। আবার চেষ্টা করুন।"
            else -> "কাজটি সম্পন্ন হয়নি। আবার চেষ্টা করুন।"
        }
    }
    class HttpError(@JvmField val status:Int,@JvmField val code:String):IOException("Request rejected ($status)")
    @JvmField val prefs:SharedPreferences=c.getSharedPreferences("market_qa_session",Context.MODE_PRIVATE)
    @JvmField @Volatile var session:JSONObject?=restore()
    private fun request(path:String,body:JSONObject?,access:String?):Any {
        if(!path.startsWith("/auth/v1/")&&!path.startsWith("/rest/v1/rpc/"))throw SecurityException("Endpoint")
        val h=URL(BASE+path).openConnection() as HttpsURLConnection
        h.instanceFollowRedirects=false;h.connectTimeout=12000;h.readTimeout=30000;h.requestMethod="POST";h.useCaches=false
        h.setRequestProperty("apikey",KEY);h.setRequestProperty("Content-Type","application/json");h.setRequestProperty("Accept","application/json");h.setRequestProperty("Cache-Control","no-store");h.setRequestProperty("User-Agent","SalesSathi-Market-Native-QA/0.1")
        if(access!=null)h.setRequestProperty("Authorization","Bearer $access")
        try {
            h.doOutput=true;val b=(body?.toString()?:"{}").toByteArray(StandardCharsets.UTF_8);h.setFixedLengthStreamingMode(b.size)
            h.outputStream.use{it.write(b)}
            val status=h.responseCode;val result=ByteArrayOutputStream()
            (if(status in 200..299)h.inputStream else h.errorStream)?.use{input->
                val buffer=ByteArray(8192)
                while(true){val n=input.read(buffer);if(n==-1)break;if(result.size()+n>16*1024*1024)throw IOException("Response limit");result.write(buffer,0,n)}
            }
            val raw=String(result.toByteArray(),StandardCharsets.UTF_8)
            val json=try{if(raw.isEmpty())JSONObject.NULL else JSONTokener(raw).nextValue()}catch(e:JSONException){if(status !in 200..299)throw HttpError(status,"");throw e}
            if(status !in 200..299){val code=(json as? JSONObject)?.let{it.optString("error_code",it.optString("code",""))}?:"";throw HttpError(status,code)}
            return json
        }finally{h.disconnect()}
    }
    fun hasSession():Boolean=session!=null
    private fun clean(value:Any?):JSONObject {
        val j=`object`(value);val a=j.optString("access_token","");val r=j.optString("refresh_token","")
        if(a.isEmpty()||r.isEmpty()||a.length>10000||r.length>4096)throw IOException("Invalid session")
        val exp=j.optLong("expires_at",System.currentTimeMillis()/1000L+j.optLong("expires_in",3600))
        return obj("access_token",a,"refresh_token",r,"expires_at",exp)
    }
    private fun save(value:JSONObject?){
        session=value
        if(value==null){prefs.edit().remove("sealed").commit();return}
        try {
            val cipher=Cipher.getInstance("AES/GCM/NoPadding").apply{init(Cipher.ENCRYPT_MODE,key(true))}
            val encrypted=cipher.doFinal(value.toString().toByteArray(StandardCharsets.UTF_8))
            prefs.edit().putString("sealed",encoded(cipher.iv,encrypted)).commit()
        }catch(_:Exception){prefs.edit().remove("sealed").commit()} // never store a plaintext token
    }
    private fun key(create:Boolean):SecretKey{
        val ks=KeyStore.getInstance("AndroidKeyStore").apply{load(null)}
        if(ks.containsAlias(KS_ALIAS))return ks.getKey(KS_ALIAS,null) as SecretKey
        if(!create)throw IOException("No credential key")
        val g=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore")
        g.init(KeyGenParameterSpec.Builder(KS_ALIAS,KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build())
        return g.generateKey()
    }
    private fun encoded(iv:ByteArray,data:ByteArray)=Base64.encodeToString(iv,Base64.NO_WRAP)+":"+Base64.encodeToString(data,Base64.NO_WRAP)
    private fun decode(raw:String,message:String):JSONObject {
        val parts=raw.split(":",limit=2);if(parts.size!=2)throw IOException(message)
        val cipher=Cipher.getInstance("AES/GCM/NoPadding").apply{init(Cipher.DECRYPT_MODE,key(false),GCMParameterSpec(128,Base64.decode(parts[0],Base64.NO_WRAP)))}
        return JSONObject(String(cipher.doFinal(Base64.decode(parts[1],Base64.NO_WRAP)),StandardCharsets.UTF_8))
    }
    private fun restore():JSONObject?=try{prefs.getString("sealed",null)?.let{clean(decode(it,"Invalid session"))}}catch(_:Exception){prefs.edit().remove("sealed").commit();null}
    // Only encrypted hash + request UUID are retained, not actual order/address/coupon.
    private fun checkoutSlot(email:String)="checkout_pending_"+CheckoutPolicy.hash(email.trim().lowercase(Locale.ROOT))
    @Throws(Exception::class)
    fun pendingCheckout(email:String):JSONObject?{
        val raw=prefs.getString(checkoutSlot(email),null)?:return null
        val value=decode(raw,"Checkout guard unavailable")
        if(!CheckoutPolicy.matchingPending(value,value.optString("fingerprint"))||!value.optString("fingerprint").matches(Regex("[0-9a-f]{64}")))throw IOException("Checkout guard invalid")
        return value
    }
    @Throws(Exception::class)
    fun reserveCheckout(email:String,fingerprint:String,request:String){
        val old=pendingCheckout(email)
        if(old!=null){if(!CheckoutPolicy.matchingPending(old,fingerprint)||request!=old.optString("key"))throw IOException("Another checkout remains pending");return}
        val cipher=Cipher.getInstance("AES/GCM/NoPadding").apply{init(Cipher.ENCRYPT_MODE,key(true))}
        val encrypted=cipher.doFinal(obj("fingerprint",fingerprint,"key",request).toString().toByteArray(StandardCharsets.UTF_8))
        if(!prefs.edit().putString(checkoutSlot(email),encoded(cipher.iv,encrypted)).commit())throw IOException("Checkout guard unavailable")
    }
    @Throws(IOException::class)
    fun clearCheckout(email:String){if(!prefs.edit().remove(checkoutSlot(email)).commit())throw IOException("Checkout guard could not clear")}
    @Throws(Exception::class)
    @Synchronized fun signIn(email:String,password:String){save(clean(request("/auth/v1/token?grant_type=password",obj("email",email,"password",password),null)))}
    @Throws(Exception::class)
    fun signUp(name:String,email:String,password:String){
        val j=`object`(request("/auth/v1/signup?redirect_to="+URLEncoder.encode(MARKET,"UTF-8"),obj("email",email,"password",password,"data",obj("name",name)),null))
        if(j.has("access_token")&&!j.isNull("access_token"))throw IOException("Verification is not configured")
    }
    @Throws(Exception::class)
    fun recover(email:String){request("/auth/v1/recover?redirect_to="+URLEncoder.encode(MARKET,"UTF-8"),obj("email",email),null)}
    @Throws(Exception::class)
    fun resend(email:String){request("/auth/v1/resend?redirect_to="+URLEncoder.encode(MARKET,"UTF-8"),obj("email",email,"type","signup"),null)}
    @Synchronized fun logout(){val a=session?.optString("access_token",null);save(null);if(a!=null)try{request("/auth/v1/logout?scope=local",null,a)}catch(_:Exception){}}
    @Synchronized private fun access(force:Boolean):String{
        val previous=session?:throw HttpError(401,"invalid_session")
        if(!AuthPolicy.refreshNeeded(previous.optLong("expires_at"),System.currentTimeMillis()/1000L,force))return previous.getString("access_token")
        try {val fresh=clean(request("/auth/v1/token?grant_type=refresh_token",obj("refresh_token",previous.getString("refresh_token")),null));save(fresh);return fresh.getString("access_token")}
        catch(e:HttpError){if(AuthPolicy.revoked(e.status,e.code))save(null);throw e}
    }
    @Throws(Exception::class)
    fun nativeVoice(route:String,body:JSONObject):JSONObject{
        if(!NativeAiVoice.APPROVED||route !in listOf("voice-demo-native","voice-context-native"))throw SecurityException("Native voice not approved")
        val h=URL("https://sell-sathi.imtiazahmedoyon.workers.dev/api/agent/"+route).openConnection() as HttpsURLConnection
        h.instanceFollowRedirects=false;h.connectTimeout=8000;h.readTimeout=12000;h.requestMethod="POST";h.useCaches=false;h.setRequestProperty("Authorization","Bearer "+access(false));h.setRequestProperty("Content-Type","application/json");h.setRequestProperty("Cache-Control","no-store");h.doOutput=true
        try{
            h.outputStream.use{it.write(body.toString().toByteArray(StandardCharsets.UTF_8))}
            if(h.responseCode!=200)throw IOException("Voice endpoint unavailable")
            return h.inputStream.use{input->val out=ByteArrayOutputStream();val buf=ByteArray(4096);while(true){val n=input.read(buf);if(n==-1)break;if(out.size()+n>1000000)throw IOException("Voice response too large");out.write(buf,0,n)};JSONObject(String(out.toByteArray(),StandardCharsets.UTF_8))}
        } finally {h.disconnect()}
    }
    @Throws(Exception::class)
    fun rpc(name:String,args:JSONObject?,authed:Boolean):Any {
        if(!RPC.contains(name))throw SecurityException("RPC not permitted")
        try{return request("/rest/v1/rpc/"+name,args,if(authed)access(false)else null)}
        catch(e:HttpError){if(authed&&e.status==401)return request("/rest/v1/rpc/"+name,args,access(true));throw e}
    }
}
