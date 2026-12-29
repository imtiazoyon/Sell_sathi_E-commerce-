package com.salessathi.market.qa;
import org.json.*;
final class FinalIntegrationPolicyTest{
 static void c(boolean b,String l){if(!b)throw new AssertionError(l);}
 public static void main(String[] args)throws Exception{
  JSONObject active=new JSONObject("{\"id\":42,\"active\":true,\"stock\":5}"),hidden=new JSONObject("{\"id\":43,\"active\":false,\"stock\":5}"),deleted=new JSONObject("{\"id\":44,\"active\":true,\"deleted_at\":\"2026-01-01\",\"stock\":5}"),malformed=new JSONObject("{\"id\":45,\"active\":\"true\",\"stock\":5}");
  JSONArray products=new JSONArray().put(active).put(hidden).put(deleted).put(malformed);
  c(CatalogPolicy.active(products).size()==1&&ProductPolicy.active(active),"only explicit active nondeleted SKU");
  c(!ProductPolicy.canBuy(deleted,1,true,false)&&!ProductPolicy.canAdd(malformed,0,1,true),"cart and detail refuse stale deleted/malformed listing");
  JSONObject buyer=new JSONObject("{\"id\":123,\"sender_role\":\"buyer\",\"body\":\"test\",\"sent_at\":\"2026-01-01T00:00:00Z\"}");c(SellerInboxPolicy.newestDisplayedBuyer(new JSONArray().put(buyer))==123,"read policy");
  JSONObject x=new JSONObject("{\"id\":42,\"sender_role\":\"ai\",\"body\":\"https://salessathi-commerce-lab.imtiazahmedoyon.workers.dev/?product=44\",\"sent_at\":\"2026-01-01T00:00:00Z\"}");c(InboxPolicy.links(x,products).isEmpty(),"AI links exclude deleted products");
  c(AuthPolicy.next("store","admin").equals("seller")&&AuthPolicy.next("store","buyer").equals("store"),"native route parity");
  System.out.println("PASS: 5 final integration role, catalog/cart and link/isolation fixtures");
 }
}
