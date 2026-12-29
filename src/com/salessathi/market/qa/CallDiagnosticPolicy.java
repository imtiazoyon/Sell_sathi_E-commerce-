package com.salessathi.market.qa;
import java.util.*;
final class CallDiagnosticPolicy {
 static final String[] STAGES={"READY","PERMISSION","ROUTED","NETWORK","RTC_INIT","ADM","FACTORY","PEER","TRACK","OFFER","ANSWER","LOCAL_SDP","REMOTE_SDP","GATHER","SIGNAL","ICE","RECORD","PLAYOUT","PACKETS","MIC_INIT","MIC_START","MIC_ERROR","PLAY_INIT","PLAY_START","PLAY_ERROR","ICE_TIMEOUT","SDP_ERROR","NETWORK_PERMISSION","NETWORK_UNAVAILABLE","JNI_ERROR","ROUTE_ERROR","CALLBACK_ERROR","CALL_END"};
 static String code(String v){return Arrays.asList(STAGES).contains(v)?v:"CALLBACK_ERROR";}
 static boolean packets(Map<String,Object> m,String type){
  if(m==null||!("audio".equals(m.get("kind"))||"audio".equals(m.get("mediaType"))))return false;
  String count="inbound-rtp".equals(type)?"bytesReceived":"outbound-rtp".equals(type)?"bytesSent":"";
  if(count.isEmpty())return false;try{return Double.parseDouble(String.valueOf(m.get(count)))>0;}catch(Exception e){return false;}
 }
 static boolean candidate(String s){return s!=null&&(s.startsWith("a=candidate:")||s.contains("\na=candidate:"));}
 static String status(boolean in,boolean out,boolean rec,boolean play){return "Audio check · mic "+(rec?"started":"waiting")+" · output "+(play?"started":"waiting")+" · outgoing "+(out?"packets":"waiting")+" · incoming "+(in?"packets":"waiting")+" (audibility not verified)";}
}
