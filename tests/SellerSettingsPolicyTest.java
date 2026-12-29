package com.salessathi.market.qa;
import org.json.*;
final class SellerSettingsPolicyTest{
 static void c(boolean b,String l){if(!b)throw new AssertionError(l);}
 public static void main(String[] args)throws Exception{
  JSONObject p=new JSONObject("{\"code\":\"SAVE10\",\"kind\":\"percent\",\"value\":10,\"min_subtotal\":0,\"max_discount\":null,\"starts_on\":\"2026-01-01\",\"ends_on\":\"2026-01-31\",\"max_uses\":20,\"per_buyer_limit\":1,\"active\":true,\"revision\":0}");
  c(SellerSettingsPolicy.coupon(p),"valid");
  c(!SellerSettingsPolicy.coupon(new JSONObject(p.toString()).put("value",101))&&!SellerSettingsPolicy.coupon(new JSONObject(p.toString()).put("kind","bad")),"percent/type");
  c(!SellerSettingsPolicy.coupon(new JSONObject(p.toString()).put("value",1.5))&&!SellerSettingsPolicy.coupon(new JSONObject(p.toString()).put("max_discount",0))&&!SellerSettingsPolicy.coupon(new JSONObject(p.toString()).put("min_subtotal",-1)),"integer limits");
  c(!SellerSettingsPolicy.coupon(new JSONObject(p.toString()).put("ends_on","2027-02-01"))&&!SellerSettingsPolicy.coupon(new JSONObject(p.toString()).put("starts_on","2026-02-30"))&&!SellerSettingsPolicy.coupon(new JSONObject(p.toString()).put("ends_on","2025-12-31")),"date range");
  c(!SellerSettingsPolicy.coupon(new JSONObject(p.toString()).put("per_buyer_limit",21))&&!SellerSettingsPolicy.coupon(new JSONObject(p.toString()).put("max_uses",101)),"uses");
  c(SellerSettingsPolicy.fresh(p,new JSONArray())&&!SellerSettingsPolicy.fresh(p,new JSONArray().put(p)),"create collision");
  JSONObject edit=new JSONObject(p.toString()).put("revision",1);c(SellerSettingsPolicy.fresh(edit,new JSONArray().put(edit))&&!SellerSettingsPolicy.fresh(edit,new JSONArray().put(new JSONObject(edit.toString()).put("revision",2))),"stale revision");
  c(SellerSettingsPolicy.ack(edit,new JSONObject("{\"code\":\"SAVE10\",\"revision\":2}"))&&!SellerSettingsPolicy.ack(edit,new JSONObject("{\"code\":\"OTHER\",\"revision\":2}")),"ack");
  c(SellerSettingsPolicy.site("A","B","C")&&!SellerSettingsPolicy.site(" ","B","C"),"site validation");
  c(SellerSettingsPolicy.auditLabel(new JSONObject("{\"kind\":\"private raw detail\"}")).equals("Other seller action")&&SellerSettingsPolicy.auditLabel(new JSONObject("{\"kind\":\"coupon_save\"}")).equals("coupon save"),"sanitize audit");
  c(SellerSettingsPolicy.digits("দাম #১২ ৫০০").equals("দাম #12 500"),"Bengali commands");
  System.out.println("PASS: 11 seller coupon/settings/quick action policy groups");
 }
}
