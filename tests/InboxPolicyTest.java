package com.salessathi.market.qa;
import org.json.*;
final class InboxPolicyTest {
 static void check(boolean b,String l){if(!b)throw new AssertionError(l);}
 static JSONObject msg(long id,String role,String body)throws Exception{return new JSONObject().put("id",id).put("sender_role",role).put("body",body).put("sent_at","2026-01-01T12:00:00+00:00");}
 public static void main(String[] args)throws Exception{
  String t="12345678-1234-1234-1234-123456789abc";
  JSONObject a=msg(1,"buyer","a"),b=msg(2,"ai","b"),c=msg(3,"admin","c");
  JSONArray m=InboxPolicy.merge(new JSONArray().put(b).put(c),new JSONArray().put(a).put(b));check(m.length()==3&&m.getJSONObject(0).getInt("id")==1,"order and dedup");
  check(InboxPolicy.threadMatches(null,new JSONObject().put("thread_id",t),true)&&!InboxPolicy.threadMatches(null,new JSONObject().put("thread_id",t),false)&&!InboxPolicy.threadMatches(t,new JSONObject().put("thread_id","wrong"),true),"scope");
  JSONObject call=new JSONObject().put("id",t).put("direction","admin").put("kind","human").put("outcome","ended").put("duration_seconds",54).put("sent_at","2026-01-01T12:00:01Z").put("transcript","private");
  JSONArray h=InboxPolicy.calls(new JSONArray(),new JSONArray().put(call).put(call));
  check(h.length()==1&&!h.getJSONObject(0).has("transcript")&&InboxPolicy.duration(h.getJSONObject(0)).equals("0:54"),"call metadata");
  check(InboxPolicy.outgoing(a,"buyer",false)&&!InboxPolicy.outgoing(b,"buyer",false)&&!InboxPolicy.outgoing(call,"buyer",true)&&InboxPolicy.outgoing(call,"admin",true),"alignment");
  check(InboxPolicy.timeline(m,h).get(3).optString("id").equals(t)&&InboxPolicy.when(a,"HH:mm").equals("18:00"),"chronological and Dhaka");
  JSONArray catalog=new JSONArray("[{\"id\":42,\"active\":true},{\"id\":43,\"active\":false}]");String base="https://salessathi-commerce-lab.imtiazahmedoyon.workers.dev/?product=";
  check(InboxPolicy.links(msg(4,"ai",base+"42 "+base+"43 "+base+"42&x=1 https://bad.test/"+base+"42"),catalog).size()==1&&InboxPolicy.links(msg(4,"buyer",base+"42"),catalog).isEmpty(),"safe active product links");
  a.put("thread_id",t);check(InboxPolicy.confirmed(a,null,"buyer","a")&&!InboxPolicy.confirmed(a,null,"buyer","changed")&&!InboxPolicy.confirmed(a,null,"admin","a"),"ack matching");
  check(InboxPolicy.duration(call.put("duration_seconds",999)).equals("সময় অজানা"),"invalid duration");
  System.out.println("PASS: 8 native Inbox policy groups");
 }
}
