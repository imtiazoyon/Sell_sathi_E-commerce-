package com.salessathi.market.qa;
import org.json.*;
import java.util.*;
import java.time.*;
import java.time.format.DateTimeFormatter;
final class OrderPolicy {
 static final String[] STEPS={"pending","confirmed","packed","shipped","delivered"};
 static String str(JSONObject j,String k){return j==null||j.isNull(k)?"":j.optString(k,"");}
 static String status(JSONObject o){return o==null?"":o.optInt("fulfillment_version")==1?str(o,"fulfillment_status"):str(o,"status");}
 static String label(String status){switch(status){case "pending":return "Pending";case "confirmed":return "Confirmed";case "packed":return "Packed";case "shipped":return "Shipped";case "delivered":return "Delivered";case "cancelled":return "Cancelled";case "return_requested":return "Return requested";case "returned":return "Returned";case "cod_recorded_preview":return "COD collection recorded (demo)";case "refund_recorded_preview":return "Refund recorded (demo)";default:return status.isEmpty()?"Unknown":status;}}
 static boolean buyerAction(JSONObject o,String action){if(o==null||o.optInt("fulfillment_version")!=1||o.optLong("id")<1)return false;String s=status(o);return "buyer_cancel".equals(action)&&Arrays.asList("pending","confirmed").contains(s)||"request_return".equals(action)&&"delivered".equals(s);}
 static int step(JSONObject o){return Arrays.asList(STEPS).indexOf(status(o));}
 static long total(JSONObject o){return Math.subtractExact(Math.addExact(o.optLong("total"),o.optLong("delivery_fee")),o.optLong("discount_amount"));}
 static JSONObject find(JSONArray orders,long id){if(orders!=null)for(int i=0;i<orders.length();i++){JSONObject o=orders.optJSONObject(i);if(o!=null&&o.optLong("id")==id)return o;}return null;}
 static String when(String s){try{return Instant.parse(s).atZone(ZoneId.of("Asia/Dhaka")).format(DateTimeFormatter.ofPattern("dd MMM yyyy · h:mm a",Locale.ENGLISH));}catch(Exception e){try{return OffsetDateTime.parse(s).atZoneSameInstant(ZoneId.of("Asia/Dhaka")).format(DateTimeFormatter.ofPattern("dd MMM yyyy · h:mm a",Locale.ENGLISH));}catch(Exception ignored){return "";}}}
 static String itemTitle(JSONObject i){String variant="";if(!str(i,"variant_family").isEmpty())variant=" · "+str(i,"variant_family")+(str(i,"variant_size").isEmpty()?"":" · Size: "+str(i,"variant_size"))+(str(i,"variant_color").isEmpty()?"":" · Color: "+str(i,"variant_color"));return str(i,"title")+variant+" · SKU #"+i.optLong("product_id");}
 static List<JSONObject> updates(JSONArray orders){
  List<JSONObject> entries=new ArrayList<>();if(orders==null)return entries;
  for(int i=0;i<orders.length();i++){JSONObject o=orders.optJSONObject(i);if(o==null)continue;JSONArray ev=o.optJSONArray("fulfillment_events");if(ev==null)continue;for(int j=0;j<ev.length();j++){JSONObject e=ev.optJSONObject(j);if(e==null||str(e,"at").isEmpty())continue;try{entries.add(new JSONObject().put("order_id",o.optLong("id")).put("event",str(e,"event")).put("at",str(e,"at")));}catch(JSONException ignored){}}}
  entries.sort((a,b)->{try{int c=OffsetDateTime.parse(str(b,"at")).toInstant().compareTo(OffsetDateTime.parse(str(a,"at")).toInstant());if(c!=0)return c;}catch(Exception e){int c=str(b,"at").compareTo(str(a,"at"));if(c!=0)return c;}return Long.compare(b.optLong("order_id"),a.optLong("order_id"));});
  return new ArrayList<>(entries.subList(0,Math.min(8,entries.size())));
 }
 static String money(long n){return "BDT "+String.format(Locale.US,"%,d",n);}
 static List<String> invoice(JSONObject o){if(o==null||o.optLong("id")<1)throw new IllegalArgumentException("Invalid historical order");List<String> lines=new ArrayList<>();lines.add("SalesSathi Market · Demo invoice"+(o.optBoolean("paid")?" / receipt":""));lines.add("SS-DEMO-"+o.optLong("id")+" · Order #"+o.optLong("id")+" · "+when(str(o,"created_at")));lines.add("PREVIEW DOCUMENT ONLY. Not a tax invoice. No real payment or shipment.");lines.add("Order: "+label(status(o)));lines.add("Payment: "+(o.optBoolean("paid")?"Recorded (demo)":"Not paid"));lines.add("Refund: "+(str(o,"refund_status").isEmpty()?"none":str(o,"refund_status")));
  JSONArray items=o.optJSONArray("items");if(items!=null)for(int i=0;i<items.length();i++){JSONObject x=items.optJSONObject(i);if(x==null)continue;lines.add(itemTitle(x));lines.add("Qty "+x.optInt("quantity")+" × "+money(x.optLong("price"))+" = "+money(x.optLong("price")*x.optInt("quantity")));}
  lines.add("Item subtotal: "+money(o.optLong("total")));if(o.optLong("discount_amount")>0)lines.add("Demo coupon "+str(o,"coupon_code")+" : -"+money(o.optLong("discount_amount")));lines.add("Demo delivery fee: "+money(o.optLong("delivery_fee")));lines.add("Demo total: "+money(total(o)));
  if(o.optBoolean("paid"))lines.add("Demo collection recorded: "+money(total(o)));if("refunded_preview".equals(str(o,"refund_status")))lines.add("Demo refund recorded: "+money(total(o)));if(!str(o,"tracking_number").isEmpty())lines.add("Demo tracking: "+str(o,"tracking_number"));return lines;
 }
}
