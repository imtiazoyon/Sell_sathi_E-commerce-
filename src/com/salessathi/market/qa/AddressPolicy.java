package com.salessathi.market.qa;
import org.json.*;
import java.util.*;
final class AddressPolicy {
 static final String[] DISTRICTS=("Bagerhat,Bandarban,Barguna,Barishal,Bhola,Bogura,Brahmanbaria,Chandpur,Chattogram,Chuadanga,Cox’s Bazar,Cumilla,Dhaka,Dinajpur,Faridpur,Feni,Gaibandha,Gazipur,Gopalganj,Habiganj,Jamalpur,Jashore,Jhalokati,Jhenaidah,Joypurhat,Khagrachhari,Khulna,Kishoreganj,Kurigram,Kushtia,Lakshmipur,Lalmonirhat,Madaripur,Magura,Manikganj,Meherpur,Moulvibazar,Munshiganj,Mymensingh,Naogaon,Narail,Narayanganj,Narsingdi,Natore,Netrokona,Nilphamari,Noakhali,Pabna,Panchagarh,Patuakhali,Pirojpur,Rajbari,Rajshahi,Rangamati,Rangpur,Satkhira,Shariatpur,Sherpur,Sirajganj,Sunamganj,Sylhet,Tangail,Thakurgaon,Chapainawabganj").split(",");
 static { Arrays.sort(DISTRICTS); }
 static final String[] FIELDS={"name","phone","district","area","street","postal","notes"};
 static String str(JSONObject j,String k){return j==null||j.isNull(k)?"":j.optString(k,"").trim();}
 static int length(String s){return s.codePointCount(0,s.length());}
 static boolean between(String s,int min,int max){int n=length(s);return n>=min&&n<=max;}
 static boolean valid(JSONObject a){
  if(a==null||a.length()!=FIELDS.length)return false;
  for(String k:FIELDS)if(!(a.opt(k) instanceof String))return false;
  return between(str(a,"name"),2,100)&&str(a,"phone").matches("01[3-9][0-9]{8}")&&Arrays.asList(DISTRICTS).contains(str(a,"district"))&&between(str(a,"area"),2,100)&&between(str(a,"street"),5,250)&&str(a,"postal").matches("([0-9]{4})?")&&between(str(a,"notes"),0,200);
 }
 static boolean label(String s){return s!=null&&between(s.trim(),1,40)&&!s.matches("(?s).*\\p{Cntrl}.*");}
 static long fee(String district){return Arrays.asList(DISTRICTS).contains(district)?("Dhaka".equals(district)?60:120):-1;}
 static boolean record(JSONObject r){if(r==null||!label(str(r,"label"))||r.optInt("revision")<1||!valid(r.optJSONObject("address")))return false;try{return UUID.fromString(str(r,"id")).toString().equalsIgnoreCase(str(r,"id"));}catch(Exception e){return false;}}
 static List<JSONObject> list(JSONArray a){if(a==null||a.length()>5)throw new IllegalArgumentException("Invalid address response");List<JSONObject> out=new ArrayList<>();Set<String> ids=new HashSet<>();for(int i=0;i<a.length();i++){JSONObject r=a.optJSONObject(i);if(!record(r)||!ids.add(str(r,"id")))throw new IllegalArgumentException("Invalid address response");out.add(r);}return out;}
 static boolean sameAddress(JSONObject a,JSONObject b){if(!valid(a)||!valid(b))return false;for(String k:FIELDS)if(!str(a,k).equals(str(b,k)))return false;return true;}
 static boolean current(JSONObject selected,JSONArray fresh){if(!record(selected))return false;try{for(JSONObject r:list(fresh))if(str(r,"id").equals(str(selected,"id")))return r.optInt("revision")==selected.optInt("revision")&&sameAddress(r.optJSONObject("address"),selected.optJSONObject("address"));}catch(Exception e){}return false;}
}
