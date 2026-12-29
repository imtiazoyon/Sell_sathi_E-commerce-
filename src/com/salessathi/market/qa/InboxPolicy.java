package com.salessathi.market.qa;
import org.json.*;
import java.util.*;
import java.time.*;
import java.time.format.*;
import java.util.regex.*;
final class InboxPolicy {
 static final Set<String> ROLES=new HashSet<>(Arrays.asList("buyer","admin","ai"));
 static final Set<String> OUTCOMES=new HashSet<>(Arrays.asList("declined","missed","cancelled","ended","ai_unavailable","ai_ended","user_ended","timeout","disconnected","connection_lost"));
 static boolean uuid(String s){return s!=null&&s.matches("(?i)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}");}
 static String thread(JSONObject r){return r==null||r.isNull("thread_id")?null:r.optString("thread_id");}
 static boolean threadMatches(String request,JSONObject r,boolean buyer){String actual=thread(r);return (actual==null||uuid(actual))&&(request==null?buyer:request.equals(actual));}
 static Instant instant(JSONObject o){try{return OffsetDateTime.parse(o.optString("sent_at")).toInstant();}catch(Exception e){return null;}}
 static String when(JSONObject o,String format){Instant i=instant(o);return i==null?"":DateTimeFormatter.ofPattern(format,Locale.US).withZone(ZoneId.of("Asia/Dhaka")).format(i);}
 static boolean message(JSONObject x){return x!=null&&EngagementPolicy.positive(x.opt("id"))>0&&ROLES.contains(x.optString("sender_role"))&&x.opt("body") instanceof String&&instant(x)!=null;}
 static boolean call(JSONObject x){return x!=null&&uuid(x.optString("id"))&&instant(x)!=null&&OUTCOMES.contains(x.optString("outcome"));}
 static boolean outgoing(JSONObject x,String role,boolean call){return call?role.equals("admin".equals(x.optString("direction"))?"admin":"buyer"):role.equals(x.optString("sender_role"))||("admin".equals(role)&&"ai".equals(x.optString("sender_role")));}
 static JSONArray merge(JSONArray old,JSONArray next){TreeMap<Long,JSONObject> rows=new TreeMap<>();for(JSONArray a:new JSONArray[]{old,next})if(a!=null)for(int i=0;i<a.length();i++){JSONObject x=a.optJSONObject(i);if(message(x))rows.put(x.optLong("id"),x);}JSONArray result=new JSONArray();for(JSONObject x:rows.values())result.put(x);return result;}
 static long first(JSONArray a){return a!=null&&a.length()>0?a.optJSONObject(0).optLong("id"):0;}
 static JSONArray calls(JSONArray ai,JSONArray human){Map<String,JSONObject> unique=new LinkedHashMap<>();for(JSONArray a:new JSONArray[]{human,ai})if(a!=null)for(int i=0;i<a.length();i++){JSONObject x=a.optJSONObject(i);if(call(x)){JSONObject safe=new JSONObject();try{safe.put("id",x.optString("id"));safe.put("sent_at",x.optString("sent_at"));safe.put("outcome",x.optString("outcome"));safe.put("duration_seconds",x.isNull("duration_seconds")?JSONObject.NULL:x.opt("duration_seconds"));safe.put("direction","admin".equals(x.optString("direction"))?"admin":"buyer");safe.put("kind",a==ai||!"human".equals(x.optString("kind"))?"ai":"human");}catch(JSONException e){continue;}unique.put(safe.optString("id"),safe);}}JSONArray out=new JSONArray();for(JSONObject x:unique.values())out.put(x);return out;}
 static List<JSONObject> timeline(JSONArray messages,JSONArray calls){List<JSONObject> out=new ArrayList<>();for(JSONArray a:new JSONArray[]{messages,calls})if(a!=null)for(int i=0;i<a.length();i++){JSONObject x=a.optJSONObject(i);if(a==messages?message(x):call(x))out.add(x);}out.sort((a,b)->{int n=instant(a).compareTo(instant(b));if(n!=0)return n;boolean ac=call(a),bc=call(b);if(ac!=bc)return ac?1:-1;return ac?a.optString("id").compareTo(b.optString("id")):Long.compare(a.optLong("id"),b.optLong("id"));});return out;}
 static String duration(JSONObject x){Object raw=x.opt("duration_seconds");if(raw==null||raw==JSONObject.NULL||!String.valueOf(raw).matches("0|[1-9][0-9]{0,2}"))return "সময় অজানা";int sec=x.optInt("duration_seconds",-1);return sec<0||sec>300?"সময় অজানা":String.format(Locale.US,"%d:%02d",sec/60,sec%60);}
 static List<Long> links(JSONObject x,JSONArray catalog){List<Long> out=new ArrayList<>();if(!"ai".equals(x.optString("sender_role")))return out;Matcher m=Pattern.compile("(?<![\\w/.:@-])https://salessathi-commerce-lab\\.imtiazahmedoyon\\.workers\\.dev/\\?product=([1-9]\\d{0,9})(?![\\w&=/?#%.:-])").matcher(x.optString("body"));while(m.find()){long id=Long.parseLong(m.group(1));if(id<=Integer.MAX_VALUE&&EngagementPolicy.findActive(catalog,id)!=null&&!out.contains(id))out.add(id);}return out;}
 static boolean confirmed(JSONObject result,String thread,String role,String body){return message(result)&&role.equals(result.optString("sender_role"))&&body.equals(result.optString("body"))&&uuid(thread(result))&&(thread==null||thread.equals(thread(result)));}
}
