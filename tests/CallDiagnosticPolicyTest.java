package com.salessathi.market.qa;
import java.util.*;
final class CallDiagnosticPolicyTest {
 static void yes(boolean b,String why){if(!b)throw new AssertionError(why);}
 public static void main(String[] args){
  Map<String,Object> m=new HashMap<>();m.put("kind","audio");m.put("bytesReceived",120);
  yes(CallDiagnosticPolicy.packets(m,"inbound-rtp"),"incoming packet counter");
  yes(!CallDiagnosticPolicy.packets(m,"outbound-rtp"),"do not confuse outgoing");
  m.remove("kind");m.put("mediaType","audio");m.put("bytesSent",200);
  yes(CallDiagnosticPolicy.packets(m,"outbound-rtp"),"legacy mediaType support");
  m.put("mediaType","video");yes(!CallDiagnosticPolicy.packets(m,"outbound-rtp"),"do not attribute video");
  m.put("mediaType","audio");m.put("bytesSent",0);yes(!CallDiagnosticPolicy.packets(m,"outbound-rtp"),"zero does not connect");
  m.put("bytesSent","invalid");yes(!CallDiagnosticPolicy.packets(m,"outbound-rtp"),"malformed stats fail closed");
  yes(CallDiagnosticPolicy.candidate("v=0\r\na=candidate:1 1 udp 1 127.0.0.1 10000 typ host\r\n"),"candidate detected");
  yes(!CallDiagnosticPolicy.candidate("v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n"),"empty network candidate rejected");
  yes(CallDiagnosticPolicy.code("MIC_INIT").equals("MIC_INIT")&&CallDiagnosticPolicy.code("secret@example.invalid").equals("CALLBACK_ERROR"),"fixed diagnostic codes, no arbitrary logs");
  yes(CallDiagnosticPolicy.status(true,true,true,true).contains("audibility not verified"),"no fake audibility");
  yes(CallDiagnosticPolicy.code(null).equals("CALLBACK_ERROR")&&!CallDiagnosticPolicy.packets(null,"inbound-rtp"),"null guard");
  yes(!CallDiagnosticPolicy.packets(m,"local-candidate")&&!CallDiagnosticPolicy.candidate(null),"unsupported stats not used");
  System.out.println("PASS call diagnostics: inbound/outbound audio only, zero/malformed counters, candidate presence, stage whitelist, honest audibility");
 }
}
