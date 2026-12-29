package com.salessathi.market.qa;
import org.json.*;
final class SellerOrderPolicyTest{
 static void check(boolean b,String l){if(!b)throw new AssertionError(l);}
 static JSONObject order(int version,String status,boolean paid,String refund)throws Exception{return new JSONObject().put("id",42).put("fulfillment_version",version).put("fulfillment_status",status).put("status",status).put("paid",paid).put("refund_status",refund);}
 public static void main(String[] args)throws Exception{
  JSONObject pending=order(1,"pending",false,"none"),confirmed=order(1,"confirmed",false,"none"),packed=order(1,"packed",false,"none"),shipped=order(1,"shipped",false,"none"),delivered=order(1,"delivered",false,"none"),returned=order(1,"returned",false,"pending_preview");
  check(SellerOrderPolicy.eligible(pending,"confirm",null)&&!SellerOrderPolicy.eligible(pending,"ship",null)&&!SellerOrderPolicy.eligible(confirmed,"confirm",null),"pending");
  check(SellerOrderPolicy.eligible(confirmed,"pack",null)&&SellerOrderPolicy.eligible(packed,"ship",null)&&SellerOrderPolicy.eligible(shipped,"deliver",null)&&!SellerOrderPolicy.eligible(shipped,"pack",null),"sequence");
  check(SellerOrderPolicy.eligible(delivered,"pay",null)&&!SellerOrderPolicy.eligible(order(1,"delivered",true,"none"),"pay",null)&&!SellerOrderPolicy.eligible(shipped,"pay",null),"demo payment");
  check(SellerOrderPolicy.eligible(pending,"cancel",null)&&SellerOrderPolicy.eligible(confirmed,"cancel",null)&&SellerOrderPolicy.eligible(packed,"cancel",null)&&!SellerOrderPolicy.eligible(delivered,"cancel",null)&&!SellerOrderPolicy.eligible(shipped,"cancel",null),"cancellation");
  check(SellerOrderPolicy.eligible(shipped,"receive_return",true)&&SellerOrderPolicy.eligible(order(1,"return_requested",true,"none"),"receive_return",false)&&!SellerOrderPolicy.eligible(shipped,"receive_return",null)&&!SellerOrderPolicy.eligible(delivered,"receive_return",true),"return decision");
  check(SellerOrderPolicy.eligible(returned,"refund_preview",null)&&!SellerOrderPolicy.eligible(order(1,"returned",false,"refunded_preview"),"refund_preview",null),"refund only once");
  check(SellerOrderPolicy.eligible(order(0,"pending",false,"none"),"confirm",null)&&SellerOrderPolicy.eligible(order(0,"confirmed",false,"none"),"pay",null)&&!SellerOrderPolicy.eligible(order(0,"confirmed",false,"none"),"pack",null)&&!SellerOrderPolicy.eligible(pending,"buyer_cancel",null),"legacy and role boundary");
  check(!SellerOrderPolicy.same(pending,confirmed)&&!SellerOrderPolicy.same(delivered,order(1,"delivered",true,"none"))&&SellerOrderPolicy.same(returned,new JSONObject(returned.toString())),"stale state");
  JSONObject p=SellerOrderPolicy.params(42,"receive_return",false);check(p.length()==2&&Boolean.FALSE.equals(p.opt("restock"))&&SellerOrderPolicy.params(42,"pay",null).length()==1,"payload");
  check(SellerOrderPolicy.ack(pending,"confirm",new JSONObject("{\"order_id\":42,\"action\":\"confirm\",\"fulfillment_status\":\"confirmed\"}"))&&!SellerOrderPolicy.ack(pending,"confirm",new JSONObject("{\"order_id\":42,\"action\":\"confirm\",\"fulfillment_status\":\"packed\"}")),"ack exact transition");
  check(SellerOrderPolicy.attention(pending)&&SellerOrderPolicy.filter(shipped,"progress")&&SellerOrderPolicy.filter(returned,"closed")&&!SellerOrderPolicy.filter(delivered,"pending"),"filter");
  System.out.println("PASS: 11 seller fulfillment eligibility, transition, payment/refund, stale and payload groups");
 }
}
