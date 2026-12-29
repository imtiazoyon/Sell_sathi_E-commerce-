package com.salessathi.market.qa;
import org.json.*;
import java.util.*;
public class ProductPolicyTest {
 static void check(boolean b,String label){if(!b)throw new AssertionError(label);}
 static JSONObject p(int id,String family,String cat,int stock,boolean active,double rating)throws Exception{return new JSONObject().put("id",id).put("variant_family",family).put("category",cat).put("stock",stock).put("active",active).put("rating",rating).put("price",id*100);}
 public static void main(String[] args)throws Exception{
  JSONObject one=p(42,"Bottle","groceries",3,true,4.5),two=p(43,"bottle","groceries",0,true,4),hidden=p(44,"Bottle","groceries",20,false,5),other=p(45,"Other","groceries",200,true,4.8),outside=p(46,"","tools",1,true,4.0);
  JSONArray all=new JSONArray().put(two).put(hidden).put(other).put(one).put(outside);
  check(ProductPolicy.active(one)&&!ProductPolicy.active(hidden)&&!ProductPolicy.active(null),"active only");
  List<JSONObject> variants=ProductPolicy.variants(all,one);
  check(variants.size()==2&&variants.get(0).getInt("id")==42&&variants.get(1).getInt("id")==43,"same family exact active SKUs ascending");
  check(ProductPolicy.variants(all,outside).isEmpty(),"no inferred variants");
  check(variants.get(1).getInt("stock")==0&&variants.get(1).getInt("price")==4300,"sold out remains own price/stock");
  check(ProductPolicy.maxQuantity(other)==99&&ProductPolicy.maxQuantity(two)==0&&ProductPolicy.maxQuantity(hidden)==0,"99 cap and no hidden/out-of-stock");
  check(ProductPolicy.canBuy(one,3,true,false)&&!ProductPolicy.canBuy(one,4,true,false)&&!ProductPolicy.canBuy(one,0,true,false),"quantity boundaries");
  check(!ProductPolicy.canBuy(one,1,false,false)&&!ProductPolicy.canBuy(one,1,true,true),"role maintenance guards");
  check(ProductPolicy.canAdd(one,1,2,true)&&!ProductPolicy.canAdd(one,2,2,true)&&!ProductPolicy.canAdd(two,0,1,true),"cart aggregate stock");
  check(ProductPolicy.related(all,one,8).size()==2&&ProductPolicy.related(all,one,8).get(0).getInt("id")==45,"related by category and rating, no current/hidden");
  check(ProductPolicy.origin("store","chat").equals("store")&&ProductPolicy.origin("product","store").equals("store")&&ProductPolicy.origin("checkout","wishlist").equals("wishlist")&&ProductPolicy.origin("chat","store").equals("chat"),"origin tracking");
  System.out.println("PASS: 10 product policy scenario groups");
 }
}
