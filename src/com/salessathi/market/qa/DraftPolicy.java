package com.salessathi.market.qa;
import org.json.*;
import java.util.*;
import java.time.*;
final class DraftPolicy {
 static boolean valid(JSONObject d,Instant now){
  if(d==null||!"pending".equals(d.optString("status"))||EngagementPolicy.positive(d.opt("id"))<=0)return false;
  try{if(!OffsetDateTime.parse(d.optString("expires_at")).toInstant().isAfter(now))return false;}catch(Exception e){return false;}
  JSONArray a=d.optJSONArray("items");if(a==null||a.length()<1||a.length()>3)return false;
  Set<Long> ids=new HashSet<>();long total=0;
  try{for(int i=0;i<a.length();i++){JSONObject x=a.optJSONObject(i);if(x==null)return false;long id=EngagementPolicy.positive(x.opt("id")),q=EngagementPolicy.positive(x.opt("quantity")),p=EngagementPolicy.positive(x.opt("price"));if(id<1||id>Integer.MAX_VALUE||q<1||q>99||p<1||!ids.add(id))return false;total=Math.addExact(total,Math.multiplyExact(p,q));}
   return total==EngagementPolicy.positive(d.opt("subtotal"));}catch(Exception e){return false;}
 }
 static LinkedHashMap<Long,Integer> selection(JSONObject d){LinkedHashMap<Long,Integer> result=new LinkedHashMap<>();JSONArray a=d.optJSONArray("items");for(int i=0;i<a.length();i++){JSONObject x=a.optJSONObject(i);result.put(x.optLong("id"),x.optInt("quantity"));}return result;}
 static boolean same(JSONObject a,JSONObject b){return a!=null&&b!=null&&a.optLong("id")==b.optLong("id")&&a.optLong("subtotal")==b.optLong("subtotal")&&sameLines(a.optJSONArray("items"),b.optJSONArray("items"));}
 static boolean sameLines(JSONArray a,JSONArray b){if(a==null||b==null||a.length()!=b.length())return false;for(int i=0;i<a.length();i++){JSONObject x=a.optJSONObject(i),y=b.optJSONObject(i);if(x==null||y==null)return false;for(String k:new String[]{"id","quantity","price"})if(EngagementPolicy.positive(x.opt(k))<=0||EngagementPolicy.positive(x.opt(k))!=EngagementPolicy.positive(y.opt(k)))return false;for(String k:new String[]{"variant_family","variant_size","variant_color"})if(!Objects.equals(x.isNull(k)?null:x.optString(k),y.isNull(k)?null:y.optString(k)))return false;}return true;}
 static JSONObject find(JSONArray m,long id){if(m!=null)for(int i=0;i<m.length();i++){JSONObject x=m.optJSONObject(i);if(x!=null&&"ai".equals(x.optString("sender_role"))&&x.optLong("id")==id){JSONObject d=x.optJSONObject("order_draft");if(d!=null&&d.optLong("id")==id)return d;}}return null;}
 static JSONObject form(JSONObject payload)throws JSONException{JSONObject result=new JSONObject();for(String k:new String[]{"delivery_address","delivery_fee_quote","preview_ack","coupon_code","coupon_revision","discount_quote"})if(payload.has(k))result.put(k,payload.get(k));return result;}
}
