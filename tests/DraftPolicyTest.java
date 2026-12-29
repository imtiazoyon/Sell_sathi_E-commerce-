package com.salessathi.market.qa;
import org.json.*;
import java.time.*;
final class DraftPolicyTest {
 static void check(boolean b,String l){if(!b)throw new AssertionError(l);}
 public static void main(String[] args)throws Exception{
  Instant now=Instant.parse("2026-01-01T00:00:00Z");
  JSONObject d=new JSONObject("{\"id\":8,\"status\":\"pending\",\"expires_at\":\"2026-01-01T00:30:00Z\",\"subtotal\":200,\"items\":[{\"id\":42,\"quantity\":2,\"price\":100,\"variant_size\":\"M\"}]}");
  check(DraftPolicy.valid(d,now)&&!DraftPolicy.valid(d,now.plusSeconds(1800)),"expiry");
  JSONObject wrong=new JSONObject(d.toString()).put("subtotal",201);check(!DraftPolicy.valid(wrong,now),"subtotal exact");
  wrong=new JSONObject(d.toString()).put("status","ordered");check(!DraftPolicy.valid(wrong,now),"already confirmed");
  JSONArray a=d.optJSONArray("items"),b=new JSONArray().put(new JSONObject().put("id",42L).put("quantity",2).put("price",100L).put("variant_size","M"));check(DraftPolicy.sameLines(a,b),"numeric Java types");
  b.getJSONObject(0).put("variant_size","L");check(!DraftPolicy.sameLines(a,b),"variant mismatch");
  check(DraftPolicy.selection(d).get(42L)==2,"exact draft items");
  JSONArray msgs=new JSONArray().put(new JSONObject().put("id",8).put("sender_role","buyer").put("order_draft",d));check(DraftPolicy.find(msgs,8)==null,"not customer proposal");msgs.getJSONObject(0).put("sender_role","ai");check(DraftPolicy.find(msgs,8)!=null,"actual AI association");
  JSONObject form=DraftPolicy.form(new JSONObject().put("items",a).put("preview_ack",true).put("payment_method","online_preview").put("delivery_fee_quote",60));check(form.length()==2&&form.optBoolean("preview_ack")&&!form.has("items")&&!form.has("payment_method"),"only server-allowed confirmation fields");
  System.out.println("PASS: 8 draft eligibility, expiry, exact quote, provenance and confirmation scope groups");
 }
}
