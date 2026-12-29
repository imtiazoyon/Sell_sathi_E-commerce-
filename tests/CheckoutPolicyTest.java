package com.salessathi.market.qa;
import org.json.*;
public class CheckoutPolicyTest {
 static void check(boolean b,String label){if(!b)throw new AssertionError(label);}
 static JSONObject addr()throws Exception{return new JSONObject().put("name","Test").put("phone","01300000000").put("district","Dhaka").put("area","Test area").put("street","Test street").put("postal","").put("notes","");}
 static JSONObject quote(long subtotal,long discount,int revision)throws Exception{return new JSONObject().put("coupon_code","TEST10").put("coupon_revision",revision).put("subtotal",subtotal).put("discount_amount",discount).put("item_total",subtotal-discount);}
 static void reject(JSONArray lines,String method,String result,JSONObject quote,boolean ack)throws Exception{try{CheckoutPolicy.payload(lines,addr(),method,result,quote,ack);throw new AssertionError("Invalid preview accepted");}catch(IllegalArgumentException expected){}}
 public static void main(String[] args)throws Exception{
   JSONArray lines=new JSONArray().put(new JSONObject().put("id",42).put("quantity",2).put("price",100));
   JSONObject good=quote(200,20,1);
   check(CheckoutPolicy.code(" test10 ").equals("TEST10")&&!CheckoutPolicy.codeValid("x"),"coupon normalization");
   check(CheckoutPolicy.quoteValid(good,"TEST10",200)&&!CheckoutPolicy.quoteValid(good,"OTHER",200)&&!CheckoutPolicy.quoteValid(good,"TEST10",300),"scope");
   check(!CheckoutPolicy.quoteValid(quote(200,201,1),"TEST10",200)&&!CheckoutPolicy.quoteValid(quote(200,0,1),"TEST10",200)&&!CheckoutPolicy.quoteValid(quote(200,20,0),"TEST10",200),"caps");
   check(!CheckoutPolicy.quoteValid(quote(200,20,1).put("discount_amount",20.5),"TEST10",200)&&!CheckoutPolicy.quoteValid(quote(200,20,1).put("item_total",190),"TEST10",200),"malformed quote");
   check(CheckoutPolicy.sameQuote(good,quote(200,20,1),"TEST10",200)&&!CheckoutPolicy.sameQuote(good,quote(200,20,2),"TEST10",200)&&!CheckoutPolicy.sameQuote(good,quote(200,25,1),"TEST10",200),"stale quote");
   JSONObject cod=CheckoutPolicy.payload(lines,addr(),CheckoutPolicy.COD,"declined",good,true);
   check(cod.getInt("fulfillment_version")==1&&cod.getLong("delivery_fee_quote")==60&&cod.getLong("discount_quote")==20&&cod.isNull("simulation_result"),"COD contract");
   JSONObject online=CheckoutPolicy.payload(lines,addr(),CheckoutPolicy.ONLINE,"approved",null,true);
   check(!online.has("coupon_code")&&!online.has("fulfillment_version")&&!online.has("delivery_fee_quote")&&"approved".equals(online.getString("simulation_result")),"online approved contract");
   reject(lines,CheckoutPolicy.ONLINE,"declined",null,true);reject(lines,CheckoutPolicy.ONLINE,"cancelled",null,true);reject(lines,CheckoutPolicy.ONLINE,"approved",good,true);reject(lines,CheckoutPolicy.COD,"approved",good,false);
   check(CheckoutPolicy.total(CheckoutPolicy.COD,"Dhaka",200,good)==240&&CheckoutPolicy.total(CheckoutPolicy.COD,"Cumilla",200,good)==300&&CheckoutPolicy.total(CheckoutPolicy.ONLINE,"Dhaka",200,null)==200,"fee/discount totals");
   String fp=CheckoutPolicy.hash(cod.toString());JSONObject pending=new JSONObject().put("fingerprint",fp).put("key","11111111-1111-4111-8111-111111111111");check(CheckoutPolicy.matchingPending(pending,fp)&&!CheckoutPolicy.matchingPending(pending,CheckoutPolicy.hash(online.toString())),"exact pending fingerprint");
   check(CheckoutPolicy.deterministicRejection(400)&&!CheckoutPolicy.deterministicRejection(503),"ambiguous network results retained");
   System.out.println("PASS: 11 coupon/payment simulation/preview/idempotency scenario groups");
 }
}
