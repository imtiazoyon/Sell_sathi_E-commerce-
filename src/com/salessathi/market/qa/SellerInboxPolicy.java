package com.salessathi.market.qa;
import org.json.*;
import java.util.*;
import java.time.*;
final class SellerInboxPolicy {
 static long unread(JSONObject t){return t==null?0:Math.max(0, t.optLong("unread_count",0));}
 static long latest(JSONObject t){return t==null?0:Math.max(0,t.optLong("last_buyer_message_id",0));}
 static long read(JSONObject t){return t==null?0:Math.max(0,t.optLong("last_read_message_id",0));}
 static boolean row(JSONObject t){return t!=null&&InboxPolicy.uuid(t.optString("id"))&&t.opt("unread_count") instanceof Number&&t.optLong("unread_count",-1)>=0&&t.opt("buyer_name") instanceof String;}
 static JSONObject find(JSONArray a,String id){if(!InboxPolicy.uuid(id))return null;for(JSONObject t:SellerPolicy.rows(a))if(row(t)&&id.equals(t.optString("id")))return t;return null;}
 static JSONArray clean(JSONArray a){JSONArray out=new JSONArray();Set<String> seen=new HashSet<>();for(JSONObject t:SellerPolicy.rows(a))if(row(t)&&seen.add(t.optString("id")))out.put(t);return out;}
 static boolean matches(JSONObject t,String filter,String query){if(!row(t))return false;String last=t.optString("last_role");boolean ok="all".equals(filter)||"unread".equals(filter)&&unread(t)>0||"waiting".equals(filter)&&"buyer".equals(last)||"ai".equals(filter)&&"ai".equals(last)||"human".equals(filter)&&"admin".equals(last);
  String q=query.trim().toLowerCase(Locale.ROOT);return ok&&(t.optString("buyer_name")+" "+t.optString("preview")+" "+t.optString("id")).toLowerCase(Locale.ROOT).contains(q);}
 static int conversations(JSONArray a){int n=0;for(JSONObject t:SellerPolicy.rows(clean(a)))if(unread(t)>0)n++;return n;}
 static long newestDisplayedBuyer(JSONArray messages){long n=0;for(JSONObject m:SellerPolicy.rows(messages))if(InboxPolicy.message(m)&&"buyer".equals(m.optString("sender_role")))n=Math.max(n,m.optLong("id"));return n;}
 static long through(JSONArray displayed,JSONObject summary,long localRead){long seen=newestDisplayedBuyer(displayed);return seen>Math.max(localRead,read(summary))?seen:0;}
 static boolean ack(JSONObject r,long through){return r!=null&&r.optLong("last_read_message_id",0)>=through&&r.optLong("unread_count",-1)>=0;}
 static String priority(JSONObject t,Instant now){if(t==null)return "Updated · foreground refresh";try{Instant wait=OffsetDateTime.parse(t.optString("ai_wait_until")).toInstant();if(wait.isAfter(now))return "Human priority · AI waits "+Math.max(1,Duration.between(now,wait).getSeconds())+"s";}catch(Exception ignored){}
  try{if(OffsetDateTime.parse(t.optString("human_until")).toInstant().isAfter(now))return "Human support active · AI waiting";}catch(Exception ignored){}return "Updated · foreground refresh";}
 static int countNewUnread(JSONArray old,JSONArray fresh){int n=0;for(JSONObject t:SellerPolicy.rows(clean(fresh))){JSONObject before=find(old,t.optString("id"));if(unread(t)>0&&latest(t)>latest(before))n++;}return n;}
}
