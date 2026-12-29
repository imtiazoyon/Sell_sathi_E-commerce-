package com.salessathi.market.qa;
import org.json.*;
import java.util.*;
public class CatalogPolicyTest {
 static void check(boolean x,String label){if(!x)throw new AssertionError(label);}
 static JSONObject p(int id,String title,String cat,int price,double rating,double discount,boolean active)throws Exception{
  return new JSONObject().put("id",id).put("title",title).put("category",cat).put("price",price).put("rating",rating).put("discount",discount).put("active",active).put("variant_family","Family"+id);
 }
 public static void main(String[] args)throws Exception{
  JSONArray rows=new JSONArray().put(p(1,"Water","groceries",119,3.5,4,true)).put(p(2,"Phone","smartphones",10000,4.5,10,true)).put(p(3,"পানি","groceries",89,4.7,0,true)).put(p(4,"Phone hidden","smartphones",1,5,99,false)).put(p(5,"Laptop","laptops",30000,4,8,true));
  check(CatalogPolicy.active(rows).size()==4,"active only");
  check(CatalogPolicy.categories(rows).equals(Arrays.asList("groceries","laptops","smartphones")),"distinct sorted categories");
  check(CatalogPolicy.search(rows,"PHONE","","").size()==1,"case insensitive and hidden exclusion");
  check(CatalogPolicy.search(rows,"পানি","","").get(0).getInt("id")==3,"Bengali literal search");
  check(CatalogPolicy.search(rows,"Family5","","").size()==1,"variant family");
  check(CatalogPolicy.search(rows,"","groceries","1").get(0).getInt("id")==3,"category+low price");
  check(CatalogPolicy.search(rows,"","","2").get(0).getInt("id")==5,"highest price");
  check(CatalogPolicy.search(rows,"","","3").get(0).getInt("id")==3,"rating ordering");
  check(CatalogPolicy.deals(rows,4).size()==3&&CatalogPolicy.deals(rows,4).get(0).getInt("id")==2,"actual discounted only");
  check(CatalogPolicy.search(rows,"absent","","").isEmpty(),"empty");
  check(CatalogPolicy.nextLimit(24,50)==48&&CatalogPolicy.nextLimit(48,50)==50,"pagination");
  check(rows.getJSONObject(0).getInt("id")==1,"sort never mutates source");
  System.out.println("PASS: 12 catalog policy scenario groups");
 }
}
