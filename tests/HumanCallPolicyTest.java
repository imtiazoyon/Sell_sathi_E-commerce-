package com.salessathi.market.qa;
import org.json.*;
final class HumanCallPolicyTest{
 static void c(boolean b,String l){if(!b)throw new AssertionError(l);}
 public static void main(String[] args)throws Exception{
  String id="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",thread="bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
  JSONObject r=new JSONObject().put("id",id).put("thread_id",thread).put("direction","buyer").put("phase","ringing").put("mine",JSONObject.NULL).put("incoming",true).put("server_now","2026-01-01T00:00:00Z").put("ring_until","2026-01-01T00:00:10Z");
  c(HumanCallPolicy.incoming(r,"admin")&&!HumanCallPolicy.incoming(r,"buyer"),"incoming only opposite role");
  c(HumanCallPolicy.duration(r,"ring_until")==10000&&!HumanCallPolicy.fallback(r,"buyer"),"10 second server ring");
  r.put("mine",true).put("incoming",false).put("server_now","2026-01-01T00:00:10Z");c(HumanCallPolicy.fallback(r,"buyer")&&!HumanCallPolicy.fallback(r,"admin"),"only buyer owner after wait");
  r.put("phase","human");c(HumanCallPolicy.winner(r,id)&&!HumanCallPolicy.fallback(r,"buyer"),"human winner no fallback");
  r.put("mine",false);c(!HumanCallPolicy.winner(r,id),"other device cannot start");
  c(HumanCallPolicy.exact(r,id,thread)&&!HumanCallPolicy.exact(r,id,"wrong")&&!HumanCallPolicy.exact(r,"wrong",thread),"exact scoped response");
  JSONObject s=new JSONObject().put("type","offer").put("sdp","v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n");c(HumanCallPolicy.description(s,"offer")&&!HumanCallPolicy.description(s,"answer"),"audio SDP type");
  c(!HumanCallPolicy.description(new JSONObject(s.toString()).put("sdp","v=0\r\nm=video 9 UDP\r\n"),"offer")&&!HumanCallPolicy.description(new JSONObject(s.toString()).put("extra","x"),"offer"),"reject video or extra fields");
  c(!HumanCallPolicy.row(null)&&!HumanCallPolicy.description(null,"offer")&&HumanCallPolicy.duration(null,"ring_until")==0,"null input guard");
  c(!HumanCallPolicy.description(new JSONObject(s.toString()).put("sdp","v=0\nm=audio 9 x\nm=application 9 x"),"offer"),"application channel not permitted");
  r.put("server_now","2026-01-01T00:00:20Z");c(HumanCallPolicy.duration(r,"ring_until")==0,"negative duration clipped");
  System.out.println("PASS: 8 native call state, deadline, winner, scope and audio-only SDP groups");
 }
}
