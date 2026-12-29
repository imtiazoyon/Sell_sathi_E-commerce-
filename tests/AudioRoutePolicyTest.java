package com.salessathi.market.qa;
final class AudioRoutePolicyTest{
 static void c(boolean b,String l){if(!b)throw new AssertionError(l);}
 public static void main(String[] args){
  int e=AudioRoutePolicy.EARPIECE,s=AudioRoutePolicy.SPEAKER,b=AudioRoutePolicy.BLUETOOTH,d=AudioRoutePolicy.UNKNOWN;
  c(AudioRoutePolicy.success(e,e,true)&&!AudioRoutePolicy.success(e,s,true)&&!AudioRoutePolicy.success(e,e,false),"only verified selection");
  c(!AudioRoutePolicy.success(d,d,true),"system default not fake selected");
  c(AudioRoutePolicy.proximity(true,true,true,true,e),"confirmed earpiece");
  c(!AudioRoutePolicy.proximity(true,true,true,true,s)&&!AudioRoutePolicy.proximity(true,true,true,true,b)&&!AudioRoutePolicy.proximity(true,true,true,false,e),"other/unknown routes");
  c(!AudioRoutePolicy.proximity(false,true,true,true,e)&&!AudioRoutePolicy.proximity(true,false,true,true,e)&&!AudioRoutePolicy.proximity(true,true,false,true,e),"hangup/background/unsupported release");
  c(AudioRoutePolicy.selectionAllowed(true,true)&&!AudioRoutePolicy.selectionAllowed(false,true)&&!AudioRoutePolicy.selectionAllowed(true,false),"active supported only");
  c(AudioRoutePolicy.label(e,false).contains("unverified")&&AudioRoutePolicy.label(b,true).contains("Bluetooth"),"truthful legacy and BT");
  c(AudioRoutePolicy.label(AudioRoutePolicy.USB,true).contains("USB")&&AudioRoutePolicy.label(AudioRoutePolicy.WIRED,true).contains("Wired"),"external devices");
  System.out.println("PASS: 8 native route/proximity/foreground lifecycle policy groups");
 }
}
