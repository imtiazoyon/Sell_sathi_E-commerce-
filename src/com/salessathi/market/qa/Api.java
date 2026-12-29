package com.salessathi.market.qa;
import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import org.json.*;
import java.net.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.*;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import javax.net.ssl.HttpsURLConnection;

final class Api {
    static final String BASE = "https://frbikbjrecggtztnohrg.supabase.co";
    // Public client key, identical to deployed Market; this does not confer admin permissions.
    static final String KEY = "sb_publishable_8HcmGwuG3Eflnc5spTRh9Q_9lxGkp-A";
    static final String MARKET = "https://salessathi-commerce-lab.imtiazahmedoyon.workers.dev/";
    static final Set<String> RPC = new HashSet<>(Arrays.asList("lab_public_catalog","account_snapshot","account_bulk_catalog","account_product_variant","account_orders","account_action","account_coupon_quote","account_coupons","account_coupon_save","market_wishlist_list","market_wishlist_set","market_demo_reviews","market_engagement_state","market_demo_review_submit","market_chat_list","market_chat_mark_read","market_chat_history","market_chat_send","market_chat_order_confirm","market_voice_call_records","market_human_call_history","market_human_call_create","market_human_call_poll","market_human_call_action","market_voice_call_start","market_voice_call_end","market_shared_forget","account_saved_addresses","account_saved_address_change"));
    final SharedPreferences prefs;
    volatile JSONObject session;
    private static final String KS_ALIAS = "market.qa.session.v1";
    Api(Context c) { prefs=c.getSharedPreferences("market_qa_session",Context.MODE_PRIVATE); session=restore(); }
    static JSONObject obj(Object... keyValue) {
        JSONObject j=new JSONObject();
        try{for(int i=0;i<keyValue.length;i+=2)j.put((String)keyValue[i],keyValue[i+1]==null?JSONObject.NULL:keyValue[i+1]);}
        catch(JSONException e){throw new IllegalArgumentException(e);}return j;
    }
    static JSONArray arr(Object o) throws IOException { if(!(o instanceof JSONArray))throw new IOException("Invalid list response");return (JSONArray)o;}
    static JSONObject object(Object o) throws IOException { if(!(o instanceof JSONObject))throw new IOException("Invalid server response");return (JSONObject)o;}
    static class HttpError extends IOException { final int status;final String code; HttpError(int s,String c){super("Request rejected ("+s+")");status=s;code=c;} }
    static String friendly(Exception e) {
        if(e instanceof HttpError){HttpError h=(HttpError)e;
            if("email_not_confirmed".equals(h.code))return "আগে ইমেইল Verify করুন।";
            if("invalid_credentials".equals(h.code))return "ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।";
            if(h.status==429)return "অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ অপেক্ষা করুন।";
            if(h.status==401)return "সেশন শেষ অথবা লগইন প্রয়োজন।";
            if(h.status==403)return "এই অ্যাকাউন্টের অনুমতি নেই।";
            return "সার্ভার অনুরোধটি গ্রহণ করেনি ("+h.status+")। তথ্য যাচাই করে আবার চেষ্টা করুন।";
        }
        if(e instanceof IOException)return "সংযোগ পাওয়া যায়নি। আবার চেষ্টা করুন।";
        return "কাজটি সম্পন্ন হয়নি। আবার চেষ্টা করুন।";
    }
    private Object request(String path,JSONObject body,String access) throws Exception {
        if(!path.startsWith("/auth/v1/")&&!path.startsWith("/rest/v1/rpc/"))throw new SecurityException("Endpoint");
        HttpsURLConnection h=(HttpsURLConnection)new URL(BASE+path).openConnection();
        h.setInstanceFollowRedirects(false);h.setConnectTimeout(12000);h.setReadTimeout(30000);h.setRequestMethod("POST");h.setUseCaches(false);
        h.setRequestProperty("apikey",KEY);h.setRequestProperty("Content-Type","application/json");h.setRequestProperty("Accept","application/json");h.setRequestProperty("Cache-Control","no-store");h.setRequestProperty("User-Agent","SalesSathi-Market-Native-QA/0.1");
        if(access!=null)h.setRequestProperty("Authorization","Bearer "+access);
        try{
            h.setDoOutput(true);byte[] b=body==null?"{}".getBytes(StandardCharsets.UTF_8):body.toString().getBytes(StandardCharsets.UTF_8);
            h.setFixedLengthStreamingMode(b.length);
            try(OutputStream out=h.getOutputStream()){out.write(b);}
            int status=h.getResponseCode();InputStream input=status>=200&&status<300?h.getInputStream():h.getErrorStream();
            ByteArrayOutputStream result=new ByteArrayOutputStream();
            if(input!=null)try(InputStream in=input){byte[] buffer=new byte[8192];int n;while((n=in.read(buffer))!=-1){if(result.size()+n>16*1024*1024)throw new IOException("Response limit");result.write(buffer,0,n);}}
            String raw=new String(result.toByteArray(),StandardCharsets.UTF_8);
            Object json;try{json=raw.isEmpty()?JSONObject.NULL:new JSONTokener(raw).nextValue();}catch(JSONException invalid){if(status<200||status>=300)throw new HttpError(status,"");throw invalid;}
            if(status<200||status>=300){String code=json instanceof JSONObject?((JSONObject)json).optString("error_code",((JSONObject)json).optString("code","")):"";throw new HttpError(status,code);}
            return json;
        }finally{h.disconnect();}
    }
    boolean hasSession(){return session!=null;}
    private JSONObject clean(Object value) throws Exception {
        JSONObject j=object(value);
        String a=j.optString("access_token",""),r=j.optString("refresh_token","");
        if(a.isEmpty()||r.isEmpty()||a.length()>10000||r.length()>4096)throw new IOException("Invalid session");
        long exp=j.optLong("expires_at",System.currentTimeMillis()/1000L+j.optLong("expires_in",3600));
        return obj("access_token",a,"refresh_token",r,"expires_at",exp);
    }
    private void save(JSONObject value){session=value;if(value==null){prefs.edit().remove("sealed").commit();return;}
        try {
            Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,key(true));
            byte[] cipher=c.doFinal(value.toString().getBytes(StandardCharsets.UTF_8));
            prefs.edit().putString("sealed",Base64.encodeToString(c.getIV(),Base64.NO_WRAP)+":"+Base64.encodeToString(cipher,Base64.NO_WRAP)).commit();
        }catch(Exception ignored){prefs.edit().remove("sealed").commit();} // never store a plaintext token
    }
    private javax.crypto.SecretKey key(boolean create) throws Exception {
        KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
        if(ks.containsAlias(KS_ALIAS))return (javax.crypto.SecretKey)ks.getKey(KS_ALIAS,null);
        if(!create)throw new IOException("No credential key");
        KeyGenerator g=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder(KS_ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
          .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());
        return g.generateKey();
    }
    private JSONObject restore(){
        try{String raw=prefs.getString("sealed",null);if(raw==null)return null;String[] p=raw.split(":",2);if(p.length!=2)throw new IOException();
            Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.DECRYPT_MODE,key(false),new GCMParameterSpec(128,Base64.decode(p[0],Base64.NO_WRAP)));
            return clean(new JSONObject(new String(c.doFinal(Base64.decode(p[1],Base64.NO_WRAP)),StandardCharsets.UTF_8)));
        }catch(Exception e){prefs.edit().remove("sealed").commit();return null;}
    }
    // Only encrypted hash + request UUID are retained, not the actual order/address/coupon.
    private String checkoutSlot(String email){return "checkout_pending_"+CheckoutPolicy.hash(email.trim().toLowerCase(Locale.ROOT));}
    JSONObject pendingCheckout(String email)throws Exception {
        String raw=prefs.getString(checkoutSlot(email),null);if(raw==null)return null;
        String[] parts=raw.split(":",2);if(parts.length!=2)throw new IOException("Checkout guard unavailable");
        Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.DECRYPT_MODE,key(false),new GCMParameterSpec(128,Base64.decode(parts[0],Base64.NO_WRAP)));
        JSONObject value=new JSONObject(new String(c.doFinal(Base64.decode(parts[1],Base64.NO_WRAP)),StandardCharsets.UTF_8));
        if(!CheckoutPolicy.matchingPending(value,value.optString("fingerprint"))||!value.optString("fingerprint").matches("[0-9a-f]{64}"))throw new IOException("Checkout guard invalid");return value;
    }
    void reserveCheckout(String email,String fingerprint,String request)throws Exception {
        JSONObject old=pendingCheckout(email);if(old!=null){if(!CheckoutPolicy.matchingPending(old,fingerprint)||!request.equals(old.optString("key")))throw new IOException("Another checkout remains pending");return;}
        Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,key(true));
        byte[] encrypted=c.doFinal(obj("fingerprint",fingerprint,"key",request).toString().getBytes(StandardCharsets.UTF_8));
        if(!prefs.edit().putString(checkoutSlot(email),Base64.encodeToString(c.getIV(),Base64.NO_WRAP)+":"+Base64.encodeToString(encrypted,Base64.NO_WRAP)).commit())throw new IOException("Checkout guard unavailable");
    }
    void clearCheckout(String email)throws IOException{if(!prefs.edit().remove(checkoutSlot(email)).commit())throw new IOException("Checkout guard could not clear");}
    void signIn(String email,String password) throws Exception { save(clean(request("/auth/v1/token?grant_type=password",obj("email",email,"password",password),null))); }
    void signUp(String name,String email,String password) throws Exception {
        JSONObject j=object(request("/auth/v1/signup?redirect_to="+URLEncoder.encode(MARKET,"UTF-8"),obj("email",email,"password",password,"data",obj("name",name)),null));
        if(j.has("access_token")&&!j.isNull("access_token"))throw new IOException("Verification is not configured");
    }
    void recover(String email) throws Exception {request("/auth/v1/recover?redirect_to="+URLEncoder.encode(MARKET,"UTF-8"),obj("email",email),null);}
    void resend(String email) throws Exception {request("/auth/v1/resend?redirect_to="+URLEncoder.encode(MARKET,"UTF-8"),obj("email",email,"type","signup"),null);}
    void logout(){String a=session==null?null:session.optString("access_token",null);save(null);if(a!=null)try{request("/auth/v1/logout?scope=local",null,a);}catch(Exception ignored){}}
    private String access(boolean force) throws Exception{
        if(session==null)throw new HttpError(401,"invalid_session");
        if(!AuthPolicy.refreshNeeded(session.optLong("expires_at"),System.currentTimeMillis()/1000L,force))return session.getString("access_token");
        try{save(clean(request("/auth/v1/token?grant_type=refresh_token",obj("refresh_token",session.getString("refresh_token")),null)));return session.getString("access_token");}
        catch(HttpError e){if(AuthPolicy.revoked(e.status,e.code))save(null);throw e;}
    }
    JSONObject nativeVoice(String route,JSONObject body)throws Exception{
        if(!NativeAiVoice.APPROVED||!Arrays.asList("voice-demo-native","voice-context-native").contains(route))throw new SecurityException("Native voice not approved");
        HttpsURLConnection h=(HttpsURLConnection)new URL("https://sell-sathi.imtiazahmedoyon.workers.dev/api/agent/"+route).openConnection();h.setInstanceFollowRedirects(false);h.setConnectTimeout(8000);h.setReadTimeout(12000);h.setRequestMethod("POST");h.setUseCaches(false);h.setRequestProperty("Authorization","Bearer "+access(false));h.setRequestProperty("Content-Type","application/json");h.setRequestProperty("Cache-Control","no-store");h.setDoOutput(true);
        try{try(OutputStream out=h.getOutputStream()){out.write(body.toString().getBytes(StandardCharsets.UTF_8));}if(h.getResponseCode()!=200)throw new IOException("Voice endpoint unavailable");try(InputStream in=h.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){byte[] buf=new byte[4096];int n;while((n=in.read(buf))!=-1){if(out.size()+n>1000000)throw new IOException("Voice response too large");out.write(buf,0,n);}return new JSONObject(new String(out.toByteArray(),StandardCharsets.UTF_8));}}finally{h.disconnect();}
    }
    Object rpc(String name,JSONObject args,boolean authed) throws Exception{
        if(!RPC.contains(name))throw new SecurityException("RPC not permitted");
        try{return request("/rest/v1/rpc/"+name,args,authed?access(false):null);}catch(HttpError e){
            if(authed&&e.status==401)return request("/rest/v1/rpc/"+name,args,access(true));throw e;}
    }
}
