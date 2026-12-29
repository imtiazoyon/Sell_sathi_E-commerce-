package com.salessathi.market.qa;
import java.util.*;
import java.text.Normalizer;
import org.json.*;
final class CatalogPolicy {
 static String norm(String s){return Normalizer.normalize(s==null?"":s.trim(),Normalizer.Form.NFC).toLowerCase(Locale.ROOT);}
 static String value(JSONObject p,String k){return p.isNull(k)?"":p.optString(k,"");}
 static List<JSONObject> active(JSONArray data){List<JSONObject> out=new ArrayList<>();if(data!=null)for(int i=0;i<data.length();i++){JSONObject p=data.optJSONObject(i);if(ProductPolicy.active(p))out.add(p);}return out;}
 static List<String> categories(JSONArray data){Set<String> categories=new TreeSet<>();for(JSONObject p:active(data)){String c=value(p,"category");if(!c.isEmpty())categories.add(c);}return new ArrayList<>(categories);}
 static List<JSONObject> search(JSONArray data,String query,String category,String sort){
  List<JSONObject> out=new ArrayList<>();String q=norm(query);
  for(JSONObject p:active(data)){
   if(category!=null&&!category.isEmpty()&&!category.equals(value(p,"category")))continue;
   boolean matched=q.isEmpty();for(String k:new String[]{"title","category","description","variant_family","variant_size","variant_color","id"})if(norm(value(p,k)).contains(q)){matched=true;break;}
   if(matched)out.add(p);
  }
  if("1".equals(sort))out.sort(Comparator.comparingLong(p->p.optLong("price")));
  else if("2".equals(sort))out.sort((a,b)->Long.compare(b.optLong("price"),a.optLong("price")));
  else if("3".equals(sort))out.sort((a,b)->Double.compare(b.optDouble("rating",0),a.optDouble("rating",0)));
  return out;
 }
 static List<JSONObject> deals(JSONArray data,int max){List<JSONObject> out=new ArrayList<>();for(JSONObject p:active(data))if(p.optDouble("discount",0)>0)out.add(p);out.sort((a,b)->Double.compare(b.optDouble("discount"),a.optDouble("discount")));return new ArrayList<>(out.subList(0,Math.min(Math.max(0,max),out.size())));}
 static int nextLimit(int current,int total){return Math.min(Math.max(0,total),Math.max(0,current)+24);}
}
