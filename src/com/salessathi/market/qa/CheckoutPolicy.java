package com.salessathi.market.qa;
import java.util.*;
import java.security.MessageDigest;
import java.nio.charset.StandardCharsets;
import org.json.*;
final class CheckoutPolicy {
 static final String COD="cod_preview",ONLINE="online_preview";
 static String code(String raw){return raw==null?"":raw.trim().toUpperCase(Locale.ROOT);}
 static boolean codeValid(String raw){return code(raw).matches("[A-Z0-9][A-Z0-9_-]{2,19}");}
 static boolean whole(JSONObject q,String key){Object v=q.opt(key);return v instanceof Number&&Double.isFinite(((Number)v).doubleValue())&&((Number)v).doubleValue()==((Number)v).longValue();}
 static boolean quoteValid(JSONObject q,String raw,long subtotal){
  return q!=null&&whole(q,"subtotal")&&whole(q,"coupon_revision")&&whole(q,"discount_amount")&&whole(q,"item_total")&&codeValid(raw)&&code(raw).equals(q.optString("coupon_code"))&&q.optLong("subtotal",-1)==subtotal&&q.optLong("coupon_revision",0)>0&&q.optLong("coupon_revision")<=Integer.MAX_VALUE&&q.optLong("discount_amount",0)>0&&q.optLong("discount_amount")<=subtotal&&q.optLong("item_total",-1)==subtotal-q.optLong("discount_amount");
 }
 static boolean sameQuote(JSONObject q,JSONObject other,String raw,long subtotal){
  return quoteValid(q,raw,subtotal)&&quoteValid(other,raw,subtotal)&&q.optInt("coupon_revision")==other.optInt("coupon_revision")&&q.optLong("discount_amount")==other.optLong("discount_amount");
 }
 static boolean approved(String method,String result){return COD.equals(method)||(ONLINE.equals(method)&&"approved".equals(result));}
 static long fee(String method,String district){return ONLINE.equals(method)?0:AddressPolicy.fee(district);}
 static long discount(String method,JSONObject quote){return COD.equals(method)&&quote!=null?quote.optLong("discount_amount",0):0;}
 static long total(String method,String district,long subtotal,JSONObject quote){long fee=fee(method,district);return fee<0?-1:Math.addExact(subtotal-discount(method,quote),fee);}
 static JSONObject payload(JSONArray lines,JSONObject address,String method,String result,JSONObject quote,boolean ack)throws JSONException{
  if(!ack||!AddressPolicy.valid(address)||!approved(method,result)||lines==null||lines.length()==0)throw new IllegalArgumentException("Invalid preview");
  JSONObject p=new JSONObject().put("items",lines).put("delivery_address",address).put("payment_method",method).put("simulation_result",ONLINE.equals(method)?"approved":JSONObject.NULL).put("preview_ack",true);
  if(COD.equals(method)){
   p.put("fulfillment_version",1).put("delivery_fee_quote",AddressPolicy.fee(AddressPolicy.str(address,"district")));
   if(quote!=null){long subtotal=0;for(int i=0;i<lines.length();i++){JSONObject x=lines.getJSONObject(i);subtotal+=x.getLong("price")*x.getInt("quantity");}String c=quote.optString("coupon_code");if(!quoteValid(quote,c,subtotal))throw new IllegalArgumentException("Invalid coupon");p.put("coupon_code",c).put("coupon_revision",quote.getInt("coupon_revision")).put("discount_quote",quote.getLong("discount_amount"));}
  }else if(quote!=null)throw new IllegalArgumentException("Coupons COD only");
  return p;
 }
 static String hash(String s){
  try{byte[] h=MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8));StringBuilder out=new StringBuilder();for(byte b:h)out.append(String.format(Locale.ROOT,"%02x",b&255));return out.toString();}catch(Exception e){throw new IllegalStateException(e);}
 }
 static boolean matchingPending(JSONObject pending,String fingerprint){return pending!=null&&fingerprint.equals(pending.optString("fingerprint"))&&pending.optString("key").matches("[0-9a-fA-F-]{36}");}
 static boolean deterministicRejection(int status){return status==400||status==401||status==403||status==409||status==422||status==429;}
}
