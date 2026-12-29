package com.salessathi.market.qa;
import org.json.*;
import java.time.*;
final class SellerPolicyTest{
 static void check(boolean b,String l){if(!b)throw new AssertionError(l);}
 static JSONObject order(int id,String status,String fs,boolean paid,String created,int total,int discount,int fee,String events,String refund)throws Exception{
 return new JSONObject().put("id",id).put("status",status).put("fulfillment_version",1).put("fulfillment_status",fs).put("paid",paid).put("created_at",created).put("total",total).put("discount_amount",discount).put("delivery_fee",fee).put("fulfillment_events",new JSONArray(events)).put("refund_status",refund).put("items",new JSONArray("[{\"product_id\":42,\"title\":\"Water\",\"quantity\":2,\"price\":100}]"));}
 public static void main(String[] args)throws Exception{
  Instant now=Instant.parse("2026-01-10T18:30:00Z");String prior="2026-01-03T18:00:00Z",last="2026-01-10T18:00:00Z";
  JSONArray orders=new JSONArray().put(order(1,"confirmed","delivered",true,prior,200,20,60,"[{\"event\":\"cod_recorded_preview\",\"at\":\""+last+"\"}]","none"))
   .put(order(2,"confirmed","confirmed",true,last,100,0,60,"[]","none"))
   .put(order(3,"confirmed","returned",true,last,200,0,60,"[{\"event\":\"refund_recorded_preview\",\"at\":\""+last+"\"}]","refunded_preview"))
   .put(order(4,"pending","pending",false,last,300,0,60,"[]","pending_preview"))
   .put(order(5,"confirmed","confirmed",true,last,100,0,60,"[]","none"));
  JSONArray products=new JSONArray("[{\"id\":42,\"title\":\"Water\",\"active\":true,\"stock\":3},{\"id\":43,\"active\":false,\"stock\":2},{\"id\":44,\"active\":true,\"stock\":9}]");
  JSONObject snap=new JSONObject().put("role","admin").put("email","seller@example.test").put("products",products).put("orders",orders).put("audit",new JSONArray("[{\"kind\":\"pay\",\"created_at\":\""+last+"\",\"result\":{\"order_id\":5}}]"));
  check(SellerPolicy.admin(snap,"SELLER@example.test")&&!SellerPolicy.admin(snap,"other@example.test")&&!SellerPolicy.admin(new JSONObject().put("role","buyer").put("email","seller@example.test"),"seller@example.test"),"role");
  long[] m=SellerPolicy.metrics(snap);check(m[0]==2&&m[1]==12&&m[2]==1&&m[3]==380,"summary");
  SellerPolicy.Analytics a=SellerPolicy.analytics(snap,7,now);
  check(a.days.get(0).date.equals(LocalDate.parse("2026-01-05"))&&a.days.get(6).date.equals(LocalDate.parse("2026-01-11")),"Dhaka date boundary");
  check(a.orders==4&&a.returned==1&&a.pending==1&&a.delivered==0,"created separate from paid");
  check(a.datedPaid==2&&a.undatedPaid==1&&a.undatedNet==100,"audit date and unknown separated");
  check(a.gross==300&&a.discount==20&&a.net==280&&a.delivery==120&&a.collected==400&&a.avg()==140,"recorded totals");
  check(a.refunds==260&&a.refundPending==360,"refund separate");
  check(a.top.size()==1&&a.top.get(0).units==4&&a.low.size()==1&&a.low.get(0).stock==3,"top and low active SKU");
  check(SellerPolicy.analytics(new JSONObject(),90,now).days.size()==90,"empty no invented sales");
  System.out.println("PASS: 9 seller role, snapshot, date, payment, money, refund and stock groups");
 }
}
