package com.salessathi.market.qa;
import org.json.*;
import java.time.*;
final class SellerInboxPolicyTest {
 static void c(boolean b,String l){if(!b)throw new AssertionError(l);}
 static JSONObject row(String id,String role,long unread,long latest,long read)throws Exception{return new JSONObject().put("id",id).put("buyer_name","Fixture Customer").put("last_role",role).put("preview","Water").put("unread_count",unread).put("last_buyer_message_id",latest).put("last_read_message_id",read);}
 static JSONObject msg(long id,String role)throws Exception{return new JSONObject().put("id",id).put("sender_role",role).put("body","test").put("sent_at","2026-01-01T00:00:00Z");}
 public static void main(String[] args)throws Exception{
  String a="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",b="bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
  JSONObject t=row(a,"buyer",100,105,5),u=row(b,"ai",0,2,2);JSONArray list=new JSONArray().put(t).put(u).put(t);
  c(SellerInboxPolicy.clean(list).length()==2&&SellerInboxPolicy.conversations(list)==1,"de-dup per thread not messages");
  c(SellerInboxPolicy.matches(t,"unread","fixture")&&SellerInboxPolicy.matches(t,"waiting","water")&&!SellerInboxPolicy.matches(t,"ai","")&&SellerInboxPolicy.matches(u,"ai",""),"filters and search");
  JSONObject invalid=new JSONObject(t.toString());invalid.remove("unread_count");c(!SellerInboxPolicy.row(invalid)&&SellerInboxPolicy.find(list,"wrong")==null,"buyer payload missing admin watermark and UUID");
  JSONArray displayed=new JSONArray().put(msg(9,"buyer")).put(msg(11,"ai")).put(msg(12,"admin"));c(SellerInboxPolicy.newestDisplayedBuyer(displayed)==9&&SellerInboxPolicy.through(displayed,t,0)==9,"read only rendered inbound");
  c(SellerInboxPolicy.through(displayed,t,9)==0,"no duplicate mark");
  c(SellerInboxPolicy.ack(new JSONObject("{\"last_read_message_id\":9,\"unread_count\":96}"),9)&&!SellerInboxPolicy.ack(new JSONObject("{\"last_read_message_id\":8,\"unread_count\":0}"),9),"receipt");
  Instant now=Instant.parse("2026-01-01T00:00:00Z");t.put("ai_wait_until","2026-01-01T00:01:00Z");c(SellerInboxPolicy.priority(t,now).contains("60s"),"server human countdown");
  c(SellerInboxPolicy.countNewUnread(list,new JSONArray().put(row(a,"buyer",101,106,5)).put(u))==1&&SellerInboxPolicy.countNewUnread(list,list)==0,"one alert per changed unread thread");
  c(SellerInboxPolicy.find(list,a)==t&&SellerInboxPolicy.find(list,b)==u,"exact selection");
  c(SellerInboxPolicy.through(displayed,row(a,"buyer",0,9,9),0)==0,"server watermark suppresses already read");
  System.out.println("PASS: 10 seller Inbox filter, role payload, watermark, priority and conversation alert groups");
 }
}
