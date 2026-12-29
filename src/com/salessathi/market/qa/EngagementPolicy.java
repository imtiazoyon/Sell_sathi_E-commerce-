package com.salessathi.market.qa;
import org.json.*;
import java.util.*;
final class EngagementPolicy {
 static final String[] CODES={"overall","as_expected","quality","value","packaging","needs_improvement"};
 static final String[] LABELS={"Overall experience","As expected","Product quality","Value for money","Packaging","Needs improvement"};
 static long positive(Object o){try{String s=String.valueOf(o);if(!s.matches("[1-9][0-9]*"))return 0;return Long.parseLong(s);}catch(Exception e){return 0;}}
 static int count(Object o){long n=positive(o);return n<=Integer.MAX_VALUE?(int)n:0;}
 static boolean validRating(JSONObject r){return r!=null&&count(r.opt("count"))>0&&Double.isFinite(r.optDouble("average"))&&r.optDouble("average")>=1&&r.optDouble("average")<=5;}
 static List<Long> eligible(JSONObject state){Set<Long> ids=new LinkedHashSet<>();JSONArray a=state==null?null:state.optJSONArray("eligible_orders");if(a!=null)for(int i=0;i<a.length();i++){long v=positive(a.opt(i));if(v>0)ids.add(v);}return new ArrayList<>(ids);}
 static boolean reviewValid(long sku,long order,int rating,String feedback,JSONObject state){return sku>0&&sku<=Integer.MAX_VALUE&&order>0&&rating>=1&&rating<=5&&Arrays.asList(CODES).contains(feedback)&&eligible(state).contains(order);}
 static boolean acknowledged(JSONObject result,long sku,boolean saved){return result!=null&&positive(result.opt("product_id"))==sku&&result.opt("saved") instanceof Boolean&&result.optBoolean("saved")==saved;}
 static boolean sameBuyer(String owner,JSONObject snapshot){return snapshot!=null&&owner!=null&&!owner.isEmpty()&&"buyer".equals(snapshot.optString("role"))&&owner.equalsIgnoreCase(snapshot.optString("email"));}
 static JSONObject findActive(JSONArray products,long sku){for(JSONObject p:CatalogPolicy.active(products))if(p.optLong("id")==sku)return p;return null;}
 static List<JSONObject> shownWishlist(JSONArray saved,JSONArray catalog){List<JSONObject> out=new ArrayList<>();Set<Long> seen=new HashSet<>();if(saved!=null)for(int i=0;i<saved.length();i++){JSONObject row=saved.optJSONObject(i);long id=row==null?0:positive(row.opt("id"));JSONObject current=findActive(catalog,id);if(current!=null&&seen.add(id))out.add(current);}return out;}
}
