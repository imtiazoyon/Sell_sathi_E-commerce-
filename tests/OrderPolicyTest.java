package com.salessathi.market.qa;
import org.json.*;
import java.util.*;
public class OrderPolicyTest {
 static void check(boolean b,String label){if(!b)throw new AssertionError(label);}
 static JSONObject order(long id,String status,int phase)throws Exception{return new JSONObject().put("id",id).put("status",status).put("fulfillment_status",status).put("fulfillment_version",phase).put("created_at","2026-12-28T14:00:00Z").put("total",1000).put("delivery_fee",60).put("discount_amount",100).put("coupon_code","DEMO").put("paid",false).put("refund_status","none").put("items",new JSONArray().put(new JSONObject().put("product_id",42).put("title","Historical title").put("quantity",2).put("price",500).put("variant_family","Demo").put("variant_size","M").put("variant_color","Blue"))).put("delivery_address",new JSONObject().put("name","PRIVATE ADDRESS OMIT").put("phone","01300000000"));}
 public static void main(String[] args)throws Exception{
  JSONObject pending=order(1,"pending",1),confirmed=order(2,"confirmed",1),shipped=order(3,"shipped",1),delivered=order(4,"delivered",1),legacy=order(5,"pending",0),cancelled=order(6,"cancelled",1),returned=order(7,"returned",1).put("refund_status","refunded_preview");
  check(OrderPolicy.buyerAction(pending,"buyer_cancel")&&OrderPolicy.buyerAction(confirmed,"buyer_cancel")&&!OrderPolicy.buyerAction(shipped,"buyer_cancel")&&!OrderPolicy.buyerAction(cancelled,"buyer_cancel"),"cancel eligibility");
  check(OrderPolicy.buyerAction(delivered,"request_return")&&!OrderPolicy.buyerAction(returned,"request_return")&&!OrderPolicy.buyerAction(legacy,"buyer_cancel")&&!OrderPolicy.buyerAction(delivered,"refund_preview"),"return/legacy/admin-only refund eligibility");
  check(OrderPolicy.step(pending)==0&&OrderPolicy.step(shipped)==3&&OrderPolicy.step(cancelled)==-1,"tracking stages");
  check(OrderPolicy.total(pending)==960,"historical total");
  check(OrderPolicy.when("2026-12-28T14:00:00Z").contains("8:00 PM"),"Dhaka time");
  JSONArray all=new JSONArray().put(pending).put(delivered);check(OrderPolicy.find(all,4)==delivered&&OrderPolicy.find(all,9)==null,"selected authorized order lookup");
  pending.put("fulfillment_events",new JSONArray().put(new JSONObject().put("event","pending").put("at","2026-12-28T14:00:00Z")));delivered.put("fulfillment_events",new JSONArray().put(new JSONObject().put("event","delivered").put("at","2026-12-28T15:00:00Z")));
  check(OrderPolicy.updates(all).get(0).getLong("order_id")==4,"recent updates descending");
  String receipt=String.join("\n",OrderPolicy.invoice(returned));check(receipt.contains("Historical title")&&receipt.contains("SKU #42")&&receipt.contains("BDT 960")&&receipt.contains("Demo refund recorded")&&receipt.contains("Not a tax invoice")&&!receipt.contains("PRIVATE ADDRESS OMIT")&&!receipt.contains("01300000000"),"historical private invoice, no delivery PII");
  System.out.println("PASS: 8 customer order/tracking/history/invoice scenario groups");
 }
}
