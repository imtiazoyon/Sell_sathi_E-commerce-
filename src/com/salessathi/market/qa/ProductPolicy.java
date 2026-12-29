package com.salessathi.market.qa;
import org.json.*;
import java.util.*;
final class ProductPolicy {
 static boolean active(JSONObject p){return p!=null&&Boolean.TRUE.equals(p.opt("active"))&&EngagementPolicy.positive(p.opt("id"))>0&&p.isNull("deleted_at");}
 static int maxQuantity(JSONObject p){return active(p)?Math.max(0,Math.min(99,p.optInt("stock"))):0;}
 static boolean canBuy(JSONObject p,int count,boolean buyer,boolean maintenance){return buyer&&!maintenance&&count>=1&&count<=maxQuantity(p);}
 static boolean canAdd(JSONObject p,int already,int count,boolean buyer){return buyer&&already>=0&&count>=1&&count<=maxQuantity(p)-already;}
 static List<JSONObject> variants(JSONArray products,JSONObject selected){
  List<JSONObject> out=new ArrayList<>();if(!active(selected))return out;
  String family=CatalogPolicy.value(selected,"variant_family");if(family.isEmpty())return out;
  for(JSONObject p:CatalogPolicy.active(products))if(family.equalsIgnoreCase(CatalogPolicy.value(p,"variant_family")))out.add(p);
  out.sort(Comparator.comparingLong(x->x.optLong("id")));return out;
 }
 static List<JSONObject> related(JSONArray products,JSONObject selected,int limit){
  List<JSONObject> out=new ArrayList<>();if(!active(selected))return out;
  for(JSONObject p:CatalogPolicy.active(products))if(p.optLong("id")!=selected.optLong("id")&&CatalogPolicy.value(p,"category").equals(CatalogPolicy.value(selected,"category")))out.add(p);
  out.sort((a,b)->Double.compare(b.optDouble("rating",0),a.optDouble("rating",0)));
  return new ArrayList<>(out.subList(0,Math.min(Math.max(0,limit),out.size())));
 }
 static String origin(String screen,String previous){return "store".equals(screen)||"wishlist".equals(screen)||"chat".equals(screen)?screen:("product".equals(screen)||"checkout".equals(screen)?previous:"store");}
}
