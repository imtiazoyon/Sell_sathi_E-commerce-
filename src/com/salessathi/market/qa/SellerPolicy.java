package com.salessathi.market.qa;
import org.json.*;
import java.util.*;
import java.time.*;
final class SellerPolicy {
 static boolean admin(JSONObject snapshot,String owner){return snapshot!=null&&"admin".equals(snapshot.optString("role"))&&owner!=null&&!owner.isEmpty()&&owner.equalsIgnoreCase(snapshot.optString("email"));}
 static long amount(JSONObject o,String k){if(o==null)return 0;Object raw=o.opt(k);if(!(raw instanceof Number))return 0;double n=((Number)raw).doubleValue();return Double.isFinite(n)&&n>=0&&n==Math.floor(n)&&n<=9007199254740991L?(long)n:0;}
 static String status(JSONObject o){return o.optInt("fulfillment_version")==1?o.optString("fulfillment_status"):o.optString("status");}
 static long itemNet(JSONObject o){return Math.max(0,amount(o,"total")-Math.min(amount(o,"total"),amount(o,"discount_amount")));}
 static long due(JSONObject o){return itemNet(o)+amount(o,"delivery_fee");}
 static boolean paid(JSONObject o){return Boolean.TRUE.equals(o.opt("paid"))&&"confirmed".equals(o.optString("status"))&&!Arrays.asList("cancelled","returned").contains(status(o));}
 static LocalDate date(String input){try{return OffsetDateTime.parse(input).atZoneSameInstant(ZoneId.of("Asia/Dhaka")).toLocalDate();}catch(Exception e){return null;}}
 static String event(JSONObject o,String name){for(JSONObject e:rows(o.optJSONArray("fulfillment_events")))if(name.equals(e.optString("event")))return e.optString("at");return "";}
 static List<JSONObject> rows(JSONArray a){List<JSONObject> out=new ArrayList<>();if(a!=null)for(int i=0;i<a.length();i++){JSONObject x=a.optJSONObject(i);if(x!=null)out.add(x);}return out;}
 static String payment(JSONObject o,JSONArray audit){String time=event(o,"cod_recorded_preview");if(date(time)!=null)return time;for(JSONObject a:rows(audit)){JSONObject r=a.optJSONObject("result");if("pay".equals(a.optString("kind"))&&r!=null&&r.optLong("order_id")==o.optLong("id")&&date(a.optString("created_at"))!=null)return a.optString("created_at");}return "";}
 static final class Day{final LocalDate date;long orders,net,collected,refunds;Day(LocalDate d){date=d;}}
 static final class Sku{final long id;final String title;long units,gross,stock;Sku(long id,String title){this.id=id;this.title=title;}}
 static final class Analytics{final List<Day> days=new ArrayList<>();final List<Sku> top=new ArrayList<>(),low=new ArrayList<>();long orders,delivered,cancelled,returned,pending,datedPaid,undatedPaid,undatedNet,gross,discount,net,delivery,collected,refunds,refundPending;long avg(){return datedPaid==0?0:Math.round((double)net/datedPaid);}}
 static long[] metrics(JSONObject snapshot){long[] n=new long[4];for(JSONObject p:rows(snapshot.optJSONArray("products")))if(Boolean.TRUE.equals(p.opt("active"))){n[0]++;n[1]+=amount(p,"stock");}for(JSONObject o:rows(snapshot.optJSONArray("orders"))){if("pending".equals(o.optString("status")))n[2]++;if(paid(o))n[3]+=itemNet(o);}return n;}
 static Analytics analytics(JSONObject snapshot,int period,Instant now){
  if(period!=7&&period!=30&&period!=90)period=30;Analytics a=new Analytics();LocalDate last=now.atZone(ZoneId.of("Asia/Dhaka")).toLocalDate();Map<LocalDate,Day> lookup=new LinkedHashMap<>();for(int i=period-1;i>=0;i--){Day d=new Day(last.minusDays(i));a.days.add(d);lookup.put(d.date,d);}
  JSONArray audit=snapshot.optJSONArray("audit");Map<Long,Sku> sku=new HashMap<>();
  for(JSONObject o:rows(snapshot.optJSONArray("orders"))){String state=status(o);Day created=lookup.get(date(o.optString("created_at")));if(created!=null){created.orders++;a.orders++;switch(state){case "delivered":a.delivered++;break;case "cancelled":a.cancelled++;break;case "returned":a.returned++;break;case "pending":a.pending++;break;}}
   if("pending_preview".equals(o.optString("refund_status")))a.refundPending+=due(o);Day refund=lookup.get(date(event(o,"refund_recorded_preview")));if(refund!=null&&"refunded_preview".equals(o.optString("refund_status"))){refund.refunds+=due(o);a.refunds+=due(o);}
   if(!paid(o))continue;LocalDate pd=date(payment(o,audit));if(pd==null){a.undatedPaid++;a.undatedNet+=itemNet(o);continue;}Day day=lookup.get(pd);if(day==null)continue;
   long merch=itemNet(o),fee=amount(o,"delivery_fee"),subtotal=amount(o,"total");a.datedPaid++;a.gross+=subtotal;a.discount+=subtotal-merch;a.net+=merch;a.delivery+=fee;a.collected+=merch+fee;day.net+=merch;day.collected+=merch+fee;
   for(JSONObject i:rows(o.optJSONArray("items"))){long id=EngagementPolicy.positive(i.opt("product_id"));if(id<=0)continue;Sku p=sku.get(id);if(p==null){p=new Sku(id,i.optString("title","Product"));sku.put(id,p);}p.units+=amount(i,"quantity");p.gross+=amount(i,"price")*amount(i,"quantity");}
  }
  a.top.addAll(sku.values());a.top.sort(Comparator.comparingLong((Sku r)->r.units).reversed().thenComparing(Comparator.comparingLong((Sku r)->r.gross).reversed()).thenComparingLong(r->r.id));if(a.top.size()>8)a.top.subList(8,a.top.size()).clear();
  for(JSONObject p:rows(snapshot.optJSONArray("products")))if(Boolean.TRUE.equals(p.opt("active"))&&p.opt("stock") instanceof Number&&amount(p,"stock")<=5){long id=EngagementPolicy.positive(p.opt("id"));if(id<=0)continue;Sku r=new Sku(id,p.optString("title","Product"));r.stock=amount(p,"stock");r.units=sku.containsKey(id)?sku.get(id).units:0;a.low.add(r);}
  a.low.sort(Comparator.comparingLong((Sku r)->r.stock).thenComparing(Comparator.comparingLong((Sku r)->r.units).reversed()).thenComparingLong(r->r.id));if(a.low.size()>12)a.low.subList(12,a.low.size()).clear();return a;
 }
}
