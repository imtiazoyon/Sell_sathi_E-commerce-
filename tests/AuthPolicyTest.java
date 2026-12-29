package com.salessathi.market.qa;
public class AuthPolicyTest {
 static void check(boolean x,String label){if(!x)throw new AssertionError(label);}
 public static void main(String[] args){
  check(AuthPolicy.verifiedRole("buyer")&&AuthPolicy.verifiedRole("admin"),"verified roles");
  check(!AuthPolicy.verifiedRole("seller")&&!AuthPolicy.verifiedRole(null),"reject unknown role");
  check(!AuthPolicy.refreshNeeded(1061,1000,false)&&AuthPolicy.refreshNeeded(1060,1000,false),"refresh threshold");
  check(AuthPolicy.refreshNeeded(2000,1000,true),"forced refresh");
  check(AuthPolicy.revoked(401,"")&&AuthPolicy.revoked(400,"refresh_token_not_found"),"revoked session");
  check(!AuthPolicy.revoked(429,"too_many_requests")&&!AuthPolicy.revoked(503,"temporary")&&!AuthPolicy.revoked(400,"bad_json"),"temporary errors retain session");
  check(AuthPolicy.denied(403)&&!AuthPolicy.denied(500),"role gate on denied auth only");
  check(AuthPolicy.validPassword("existing",false)&&!AuthPolicy.validPassword("short",true)&&AuthPolicy.validPassword("eight123",true),"password rules");
  check(AuthPolicy.next("cart","buyer").equals("cart")&&AuthPolicy.next("cart","admin").equals("seller")&&AuthPolicy.next("chat","buyer").equals("chat")&&AuthPolicy.next("chat","none").equals("login"),"resume safe route");
  check(AuthPolicy.next("store","admin").equals("seller")&&AuthPolicy.next("account","admin").equals("account"),"seller default vs explicit account route");
  check(AuthPolicy.validSnapshot("buyer","buyer@example.test")&&!AuthPolicy.validSnapshot("admin","")&&!AuthPolicy.validSnapshot("seller","owner@example.test"),"reject incomplete verified snapshot");
  System.out.println("PASS: 11 auth policy scenario groups");
 }
}
