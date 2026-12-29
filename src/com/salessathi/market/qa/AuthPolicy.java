package com.salessathi.market.qa;
import java.util.Arrays;
/** Pure policy shared by UI and the wire client; no database or token exposure. */
final class AuthPolicy {
 static boolean verifiedRole(String r){return "buyer".equals(r)||"admin".equals(r);}
 static boolean validSnapshot(String role,String email){return verifiedRole(role)&&email!=null&&email.contains("@")&&!email.trim().isEmpty();}
 static boolean refreshNeeded(long expires,long now,boolean force){return force||expires<=now+60;}
 static boolean revoked(int status,String code){
  return status==401||Arrays.asList("refresh_token_not_found","refresh_token_already_used","session_not_found","invalid_grant").contains(code);
 }
 static boolean denied(int status){return status==401||status==403;}
 static boolean validPassword(String password, boolean registration){return password!=null&&!password.isEmpty()&&password.length()<=128&&(!registration||password.length()>=8);}
 static String next(String requested,String role){
  if(!verifiedRole(role))return "login";
  if("chat".equals(requested)||"account".equals(requested))return requested;
  if("buyer".equals(role)&&"cart".equals(requested))return "cart";
  return "admin".equals(role)?"seller":"store";
 }
}
