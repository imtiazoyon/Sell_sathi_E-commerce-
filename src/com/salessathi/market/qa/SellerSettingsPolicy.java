package com.salessathi.market.qa;
import org.json.*;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;
final class SellerSettingsPolicy{
 static final String[] COUPON={"code","kind","value","min_subtotal","max_discount","starts_on","ends_on","max_uses","per_buyer_limit","active","revision"};
 static final Set<String> AUDIT=new HashSet<>(Arrays.asList("product_add","product_edit","product_hide","product_delete","product_variant","bulk_catalog","checkout","confirm","cancel","pay","pack","ship","deliver","buyer_cancel","request_return","receive_return","refund_preview","coupon_save","site_update"));
 static long integer(String s,long min,long max){if(s==null||!s.matches("[0-9]{1,15}"))return -1;try{long v=Long.parseLong(s);return v>=min&&v<=max?v:-1;}catch(Exception e){return -1;}}
 static boolean num(JSONObject p,String k,long min,long max){return p.opt(k) instanceof Number&&integer(String.valueOf(p.opt(k)),min,max)>=0;}
 static boolean coupon(JSONObject p){if(p==null||p.length()!=COUPON.length||!p.optString("code").matches("[A-Z0-9][A-Z0-9_-]{2,19}")||!Arrays.asList("fixed","percent").contains(p.optString("kind"))||!(p.opt("active") instanceof Boolean))return false;
  if(!num(p,"value",1,"percent".equals(p.optString("kind"))?100:100000000)||!num(p,"min_subtotal",0,100000000000L)||!(p.has("max_discount")&&(p.isNull("max_discount")||num(p,"max_discount",1,100000000000L)))||!num(p,"max_uses",1,100)||!num(p,"per_buyer_limit",1,p.optLong("max_uses"))||!num(p,"revision",0,999999999999999L))return false;
  try{String s=p.optString("starts_on"),e=p.optString("ends_on");if(!s.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}")||!e.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}"))return false;LocalDate start=LocalDate.parse(s),finish=LocalDate.parse(e);if(start.getYear()<1||finish.getYear()<1)return false;long days=ChronoUnit.DAYS.between(start,finish);return days>=0&&days<=366;}catch(Exception e){return false;}
 }
 static JSONObject find(JSONArray a,String code){for(JSONObject p:SellerPolicy.rows(a))if(code.equals(p.optString("code")))return p;return null;}
 static JSONObject fields(JSONObject old)throws JSONException{JSONObject p=new JSONObject();for(String k:COUPON)p.put(k,old.isNull(k)?JSONObject.NULL:old.get(k));return p;}
 static boolean fresh(JSONObject form,JSONArray all){JSONObject current=find(all,form.optString("code"));long revision=form.optLong("revision");return revision==0?current==null&&all!=null&&all.length()<50:current!=null&&current.optLong("revision")==revision;}
 static boolean ack(JSONObject p,JSONObject result){return result!=null&&p.optString("code").equals(result.optString("code"))&&result.optLong("revision")==p.optLong("revision")+1;}
 static boolean site(String t,String s,String a){return !t.trim().isEmpty()&&t.trim().length()<=80&&!s.trim().isEmpty()&&s.trim().length()<=160&&!a.trim().isEmpty()&&a.trim().length()<=100;}
 static String auditLabel(JSONObject row){String k=row.optString("kind");return AUDIT.contains(k)?k.replace('_',' '):"Other seller action";}
 static String digits(String x){StringBuilder b=new StringBuilder();for(char c:x.toCharArray())b.append(c>='০'&&c<='৯'?(char)('0'+c-'০'):c);return b.toString();}
}
