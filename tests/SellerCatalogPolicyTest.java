package com.salessathi.market.qa;
import org.json.*;
final class SellerCatalogPolicyTest{
 static void c(boolean b,String l){if(!b)throw new AssertionError(l);}
 public static void main(String[] args)throws Exception{
  JSONObject p=new JSONObject("{\"id\":42,\"revision\":2,\"stock\":5,\"title\":\"Shirt\",\"active\":true,\"variant_family\":\"Shirt\",\"variant_size\":\"M\",\"variant_color\":\"Red\"}");
  c(SellerCatalogPolicy.row(p)&&!SellerCatalogPolicy.row(new JSONObject(p.toString()).put("deleted_at","2026-01-01")),"active row including hidden");
  c(SellerCatalogPolicy.same(p,new JSONObject(p.toString()))&&!SellerCatalogPolicy.same(p,new JSONObject(p.toString()).put("stock",4))&&!SellerCatalogPolicy.same(p,new JSONObject(p.toString()).put("revision",3)),"stock and revision");
  c(SellerCatalogPolicy.valid("Shirt","Clothes","",1,0)&&!SellerCatalogPolicy.valid("","Clothes","",1,0)&&!SellerCatalogPolicy.valid("Shirt","Clothes","",0,0)&&!SellerCatalogPolicy.valid("Shirt","Clothes","",1,100001),"bounds");
  c(SellerCatalogPolicy.variants("Shirt","M","")&&SellerCatalogPolicy.variants("","","")&&!SellerCatalogPolicy.variants("","M","")&&!SellerCatalogPolicy.variants("Shirt","",""),"unlink or explicit family");
  JSONArray arr=new JSONArray().put(p);
  c(SellerCatalogPolicy.duplicate(arr,43,"shirt","m","RED")&&!SellerCatalogPolicy.duplicate(arr,42,"shirt","M","RED")&&!SellerCatalogPolicy.duplicate(arr,43,"shirt","L","RED"),"exact uniqueness");
  JSONObject bulk=SellerCatalogPolicy.bulk(p,new JSONObject("{\"title\":\"Shirt\",\"category\":\"Clothes\",\"description\":\"\",\"stock\":2,\"price\":100}"));
  c(bulk.optInt("expected_stock")==5&&bulk.optInt("stock")==2&&bulk.optInt("revision")==2&&bulk.optBoolean("active"),"atomic stock precondition");
  c(SellerCatalogPolicy.photo("data:image/jpeg;base64,abc=")&&!SellerCatalogPolicy.photo("data:image/png;base64,abc=")&&!SellerCatalogPolicy.photo("https://host.example/image.jpg")&&!SellerCatalogPolicy.photo("data:image/jpeg;base64,"+new String(new char[108001]).replace((char)0,(char)97)),"photo contract");
  JSONArray cap=new JSONArray();for(int i=1;i<=10;i++)cap.put(new JSONObject().put("id",i).put("revision",1).put("stock",0).put("image","data:image/jpeg;base64,abc="));c(!SellerCatalogPolicy.photoCap(cap,0)&&SellerCatalogPolicy.photoCap(cap,1),"ten photo cap replacement");
  c(SellerCatalogPolicy.ack(new JSONObject("{\"product_id\":42,\"deleted\":true}"),42,"product_delete")&&!SellerCatalogPolicy.ack(new JSONObject("{\"product_id\":43}"),42,"product_edit")&&SellerCatalogPolicy.ack(new JSONObject("{\"created\":0,\"updated\":0,\"skipped\":1}"),42,"bulk"),"exact acknowledgements");
  c(SellerCatalogPolicy.search(arr,"red").size()==1&&SellerCatalogPolicy.search(arr,"42").size()==1&&SellerCatalogPolicy.search(arr,"none").isEmpty(),"search");
  System.out.println("PASS: 10 seller catalog revision, stock, validation, variant, photo and acknowledgement groups");
 }
}
