package com.salessathi.market.qa;
import org.json.*;
import java.util.*;
public class CartPolicyTest {
 static void check(boolean b,String label){if(!b)throw new AssertionError(label);}
 static JSONObject p(long id,long price,int stock,boolean active,String family)throws Exception{return new JSONObject().put("id",id).put("price",price).put("stock",stock).put("active",active).put("variant_family",family).put("variant_size","M").put("variant_color","blue");}
 static void invalid(JSONArray p,Map<Long,Integer> m)throws Exception{try{CartPolicy.lines(p,m);throw new AssertionError("Accepted invalid cart");}catch(IllegalArgumentException expected){}}
 public static void main(String[] a)throws Exception{
  JSONObject one=p(42,119,3,true,"Water"),two=p(43,200,100,true,"Water"),hidden=p(44,100,99,false,"Water");
  JSONArray all=new JSONArray().put(one).put(two).put(hidden);LinkedHashMap<Long,Integer> cart=new LinkedHashMap<>();cart.put(42L,2);cart.put(43L,3);
  check(CartPolicy.units(cart)==5,"badge units, not distinct");
  JSONArray lines=CartPolicy.lines(all,cart);check(lines.length()==2&&lines.getJSONObject(0).getLong("price")==119&&lines.getJSONObject(0).getString("variant_family").equals("Water"),"exact SKU price/variant");
  check(CartPolicy.sameLines(lines,CartPolicy.lines(all,cart)),"identical quote");
  JSONArray newer=new JSONArray().put(p(42,120,3,true,"Water")).put(two);
  check(!CartPolicy.sameLines(lines,CartPolicy.lines(newer,cart)),"price change rejects");
  JSONArray variantChanged=new JSONArray().put(p(42,119,3,true,"Water").put("variant_color","red")).put(two);
  check(!CartPolicy.sameLines(lines,CartPolicy.lines(variantChanged,cart)),"variant mismatch rejects");
  invalid(new JSONArray().put(p(42,119,1,true,"Water")).put(two),cart);
  invalid(all,CartPolicy.quick(44,1));invalid(all,CartPolicy.quick(99,1));invalid(all,CartPolicy.quick(43,100));invalid(all,CartPolicy.quick(42,0));invalid(all,new HashMap<>());
  Map<Long,Integer> quick=CartPolicy.quick(42,1);check(CartPolicy.lines(all,quick).length()==1&&cart.get(42L)==2&&cart.size()==2,"Buy Now separate from cart");
  check(CartPolicy.sameOwner("buyer","A@example.com","buyer","a@example.com")&&!CartPolicy.sameOwner("buyer","a@example.com","admin","a@example.com")&&!CartPolicy.sameOwner("buyer","a@example.com","buyer","b@example.com")&&!CartPolicy.sameOwner("","", "buyer","a@example.com"),"session ownership");
  System.out.println("PASS: cart price, variants, quantities, hidden/missing items, single quick buy, ownership");
 }
}
