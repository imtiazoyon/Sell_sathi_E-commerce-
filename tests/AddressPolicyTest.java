package com.salessathi.market.qa;
import org.json.*;
import java.util.*;
public class AddressPolicyTest {
 static void check(boolean b,String label){if(!b)throw new AssertionError(label);}
 static JSONObject a(String district)throws Exception{return new JSONObject().put("name","Test buyer").put("phone","01300000000").put("district",district).put("area","Test area").put("street","Sample road").put("postal","1206").put("notes","Sample only");}
 static JSONObject record(String id,int rev,JSONObject address)throws Exception{return new JSONObject().put("id",id).put("label","Demo home").put("revision",rev).put("address",address);}
 static void rejectList(JSONArray data){try{AddressPolicy.list(data);throw new AssertionError("Invalid response accepted");}catch(IllegalArgumentException expected){}}
 public static void main(String[] x)throws Exception{
   JSONObject dhaka=a("Dhaka"),outside=a("Cumilla");String id=UUID.randomUUID().toString();JSONObject chosen=record(id,1,dhaka);
   check(AddressPolicy.DISTRICTS.length==64&&AddressPolicy.valid(dhaka)&&AddressPolicy.valid(outside),"district allowlist");
   check(AddressPolicy.fee("Dhaka")==60&&AddressPolicy.fee("Cumilla")==120&&AddressPolicy.fee("Invalid")==-1,"delivery demo fee");
   check(!AddressPolicy.valid(a("unknown"))&&!AddressPolicy.valid(a("Dhaka").put("phone","01100000000"))&&!AddressPolicy.valid(a("Dhaka").put("postal","abc")),"district/phone/postal validation");
   check(!AddressPolicy.valid(a("Dhaka").put("street","X"))&&!AddressPolicy.valid(a("Dhaka").put("name","A"))&&!AddressPolicy.valid(a("Dhaka").put("area","X")),"field lengths");
   check(!AddressPolicy.valid(a("Dhaka").put("unexpected","data"))&&!AddressPolicy.valid(a("Dhaka").put("notes",42)),"allowlisted string fields");
   check(AddressPolicy.label("Demo home")&&!AddressPolicy.label("")&&!AddressPolicy.label("bad\nlabel"),"label validation");
   check(AddressPolicy.record(chosen)&&!AddressPolicy.record(record("invalid",1,dhaka))&&!AddressPolicy.record(record(id,0,dhaka)),"record UUID/revision");
   check(AddressPolicy.list(new JSONArray()).isEmpty()&&AddressPolicy.list(new JSONArray().put(chosen)).size()==1,"empty and valid list");
   rejectList(new JSONArray().put(chosen).put(chosen));JSONArray six=new JSONArray();for(int i=0;i<6;i++)six.put(record(UUID.randomUUID().toString(),1,dhaka));rejectList(six);
   check(AddressPolicy.current(chosen,new JSONArray().put(record(id,1,a("Dhaka"))))&&!AddressPolicy.current(chosen,new JSONArray().put(record(id,2,dhaka)))&&!AddressPolicy.current(chosen,new JSONArray())&&!AddressPolicy.current(chosen,new JSONArray().put(record(id,1,outside))),"stale, deleted, changed selection blocked");
   System.out.println("PASS: 10 private address validation/fee/selection scenario groups");
 }
}
