package com.salessathi.market.qa;
import org.json.*;
import java.util.*;
final class CartPolicy {
 static JSONObject product(JSONArray catalog,long id){for(JSONObject p:CatalogPolicy.active(catalog))if(p.optLong("id")==id)return p;return null;}
 static boolean sameOwner(String role,String email,String nextRole,String nextEmail){return "buyer".equals(role)&&"buyer".equals(nextRole)&&email!=null&&!email.isEmpty()&&email.equalsIgnoreCase(nextEmail);}
 static int units(Map<Long,Integer> cart){int sum=0;for(Integer n:cart.values())if(n!=null&&n>0)sum+=n;return sum;}
 static Map<Long,Integer> quick(long id,int quantity){LinkedHashMap<Long,Integer> map=new LinkedHashMap<>();map.put(id,quantity);return map;}
 static boolean valid(JSONObject p,int quantity){return ProductPolicy.active(p)&&quantity>=1&&quantity<=ProductPolicy.maxQuantity(p)&&p.optLong("price",-1)>0;}
 static JSONArray lines(JSONArray catalog,Map<Long,Integer> selection)throws JSONException{
  if(selection.isEmpty())throw new IllegalArgumentException("Empty cart");
  JSONArray out=new JSONArray();
  for(Map.Entry<Long,Integer> e:selection.entrySet()){JSONObject p=product(catalog,e.getKey());Integer q=e.getValue();if(q==null||!valid(p,q))throw new IllegalArgumentException("Product or stock changed");
   JSONObject line=new JSONObject().put("id",e.getKey()).put("quantity",q).put("price",p.optLong("price"));
   for(String k:new String[]{"variant_family","variant_size","variant_color"})line.put(k,p.isNull(k)?JSONObject.NULL:p.get(k));
   out.put(line);
  }
  return out;
 }
 static boolean sameLines(JSONArray a,JSONArray b){
  if(a==null||b==null||a.length()!=b.length())return false;
  for(int i=0;i<a.length();i++){JSONObject x=a.optJSONObject(i),y=b.optJSONObject(i);if(x==null||y==null)return false;
   for(String k:new String[]{"id","quantity","price","variant_family","variant_size","variant_color"})if(!Objects.equals(x.opt(k),y.opt(k)))return false;
  }return true;
 }
}
