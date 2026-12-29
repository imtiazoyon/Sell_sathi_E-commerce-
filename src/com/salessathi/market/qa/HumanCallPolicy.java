package com.salessathi.market.qa;
import org.json.*;
import java.time.*;
import java.util.*;
final class HumanCallPolicy{
 static boolean row(JSONObject r){return r!=null&&InboxPolicy.uuid(r.optString("id"))&&InboxPolicy.uuid(r.optString("thread_id"))&&Arrays.asList("buyer","admin").contains(r.optString("direction"))&&Arrays.asList("ringing","human","ai","ended").contains(r.optString("phase"))&&(r.opt("mine") instanceof Boolean||("ringing".equals(r.optString("phase"))&&r.isNull("mine")));}
 static long duration(JSONObject r,String key){try{return Math.max(0,Duration.between(OffsetDateTime.parse(r.optString("server_now")).toInstant(),OffsetDateTime.parse(r.optString(key)).toInstant()).toMillis());}catch(Exception e){return 0;}}
 static boolean caller(JSONObject r,String role){return row(r)&&role.equals(r.optString("direction"));}
 static boolean incoming(JSONObject r,String role){return row(r)&&"ringing".equals(r.optString("phase"))&&!caller(r,role)&&r.optBoolean("incoming")&&duration(r,"ring_until")>0;}
 static boolean winner(JSONObject r,String id){return row(r)&&id.equals(r.optString("id"))&&"human".equals(r.optString("phase"))&&r.optBoolean("mine");}
 static boolean fallback(JSONObject r,String role){return row(r)&&"buyer".equals(role)&&caller(r,role)&&r.optBoolean("mine")&&"ringing".equals(r.optString("phase"))&&duration(r,"ring_until")==0;}
 static boolean description(JSONObject s,String type){if(s==null||s.length()!=2||!type.equals(s.optString("type"))||!(s.opt("sdp") instanceof String))return false;String v=s.optString("sdp");return v.length()>0&&v.length()<=32000&&v.startsWith("v=0")&&v.contains("m=audio ")&&!v.contains("m=video ")&&!v.contains("m=application ");}
 static boolean exact(JSONObject r,String id,String thread){return row(r)&&id.equals(r.optString("id"))&&(thread==null||thread.equals(r.optString("thread_id")));}
}
