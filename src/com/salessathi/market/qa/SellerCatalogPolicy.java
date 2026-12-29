package com.salessathi.market.qa;
import org.json.*;
import java.util.*;
final class SellerCatalogPolicy{
 static boolean row(JSONObject p){return p!=null&&EngagementPolicy.positive(p.opt("id"))>0&&EngagementPolicy.positive(p.opt("revision"))>0&&p.opt("stock") instanceof Number&&range(p.opt("stock"),0,100000)&&!p.optBoolean("deleted")&&p.isNull("deleted_at");}
 static boolean range(Object o,long min,long max){if(!(o instanceof Number))return false;double n=((Number)o).doubleValue();return Double.isFinite(n)&&n==Math.floor(n)&&n>=min&&n<=max;}
 static JSONObject find(JSONArray a,long id){for(JSONObject p:SellerPolicy.rows(a))if(row(p)&&p.optLong("id")==id)return p;return null;}
 static boolean same(JSONObject old,JSONObject fresh){return row(old)&&row(fresh)&&old.optLong("id")==fresh.optLong("id")&&old.optLong("revision")==fresh.optLong("revision")&&old.optLong("stock")==fresh.optLong("stock");}
 static boolean valid(String title,String cat,String desc,long price,long stock){return !title.trim().isEmpty()&&title.trim().length()<=120&&!cat.trim().isEmpty()&&cat.trim().length()<=60&&desc.length()<=500&&price>=1&&price<=100000000&&stock>=0&&stock<=100000;}
 static boolean variants(String f,String s,String c){return f.length()<=80&&s.length()<=40&&c.length()<=40&&!((f+s+c).matches("(?s).*\\p{Cntrl}.*"))&&(f.isEmpty()?(s.isEmpty()&&c.isEmpty()):(!s.isEmpty()||!c.isEmpty()));}
 static boolean duplicate(JSONArray all,long id,String f,String s,String c){if(f.isEmpty())return false;for(JSONObject p:SellerPolicy.rows(all))if(row(p)&&id!=p.optLong("id")&&f.equalsIgnoreCase(CatalogPolicy.value(p,"variant_family"))&&s.equalsIgnoreCase(CatalogPolicy.value(p,"variant_size"))&&c.equalsIgnoreCase(CatalogPolicy.value(p,"variant_color")))return true;return false;}
 static boolean photo(String x){return x!=null&&x.length()<=108000&&x.matches("data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}");}
 static boolean photoCap(JSONArray all,long id){int n=0;for(JSONObject p:SellerPolicy.rows(all))if(row(p)&&p.optLong("id")!=id&&p.optString("image").startsWith("data:image/jpeg;base64,"))n++;return n<10;}
 static JSONObject bulk(JSONObject old,JSONObject fields)throws JSONException{
   if(!row(old))throw new IllegalArgumentException();return new JSONObject(fields.toString()).put("id",old.optLong("id")).put("revision",old.optLong("revision")).put("expected_stock",old.optInt("stock")).put("active",old.optBoolean("active"));
 }
 static boolean ack(JSONObject r,long id,String action){if(r==null)return false;if("bulk".equals(action))return r.optInt("created",-1)==0&&r.optInt("updated",-1)+r.optInt("skipped",-1)==1&&r.optInt("updated",-1)>=0&&r.optInt("skipped",-1)>=0;long got=EngagementPolicy.positive(r.opt("product_id"));return got>0&&(id==0||id==got)&&(!"product_delete".equals(action)||Boolean.TRUE.equals(r.opt("deleted")));}
 static List<JSONObject> search(JSONArray a,String q){List<JSONObject> out=new ArrayList<>();String needle=q.trim().toLowerCase(Locale.ROOT);for(JSONObject p:SellerPolicy.rows(a))if(row(p)&& (p.optString("title")+" "+p.optString("category")+" "+p.optLong("id")+" "+CatalogPolicy.value(p,"variant_family")+" "+CatalogPolicy.value(p,"variant_size")+" "+CatalogPolicy.value(p,"variant_color")).toLowerCase(Locale.ROOT).contains(needle))out.add(p);return out;}
}
