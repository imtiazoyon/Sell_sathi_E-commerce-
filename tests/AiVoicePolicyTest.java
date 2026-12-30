package com.salessathi.market.qa;
import org.json.*;
final class AiVoicePolicyTest{
 static void c(boolean b,String l){if(!b)throw new AssertionError(l);}
 public static void main(String[] args)throws Exception{
  String route="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";JSONObject token=new JSONObject().put("token","auth_tokens/synthetic-demo-12345").put("callId",route).put("expiresAt",300100).put("newSessionExpiresAt",30100).put("setup",new JSONObject().put("model","models/gemini-live-1"));
  c(AiVoicePolicy.token(token,route,100)&&!AiVoicePolicy.token(token,"wrong",100)&&!AiVoicePolicy.token(token,route,30200),"token bound and setup expiry");
  JSONObject search=new JSONObject("{\"id\":\"tool1\",\"name\":\"find_market_products\",\"args\":{\"query\":\"পানি\",\"mode\":\"suggest\",\"maxPrice\":200}}");c(AiVoicePolicy.args(search,false),"Bengali product/budget allowed");
  c(!AiVoicePolicy.args(new JSONObject(search.toString().replace("পানি","abc@example.com")),false)&&!AiVoicePolicy.args(new JSONObject(search.toString().replace("200","-1")),false),"reject private-style query and bad budget");
  JSONObject memory=new JSONObject("{\"id\":\"tool2\",\"name\":\"remember_public_context\",\"args\":{\"productIds\":[42],\"topic\":\"price\"}}");c(AiVoicePolicy.args(memory,true)&&!AiVoicePolicy.args(memory,false),"opt in");
  JSONObject end=new JSONObject("{\"id\":\"tool3\",\"name\":\"end_demo_call\",\"args\":{}}");c(AiVoicePolicy.args(end,false)&&!AiVoicePolicy.args(new JSONObject(end.toString()).put("name","place_order"),false),"end only whitelist");
  byte[] b=AiVoicePolicy.pcm(new short[]{(short)0x1234,(short)-1},2);c(b[0]==0x34&&b[1]==0x12&&b[2]==-1&&b[3]==-1,"PCM little endian");
  AiVoicePolicy.Idle i=new AiVoicePolicy.Idle();i.ready(0);c(!i.expired(6999,false,false)&&i.expired(7000,false,false),"seven second idle");
  i=new AiVoicePolicy.Idle();i.ready(0);i.provider(1000);c(!i.expired(18000,true,false)&&!i.expired(22000,false,false)&&i.expired(29000,false,false),"AI audio protected");
  i=new AiVoicePolicy.Idle();i.ready(0);c(!i.hold(1000),"cannot hold without user");short[] voice={1000,1000};i.frame(voice,2,100);i.frame(voice,2,120);c(i.hold(200)&&!i.hold(300)&&!i.expired(30000,false,false)&&!i.expired(30200,false,false)&&i.expired(37200,false,false),"bounded hold once");
  i=new AiVoicePolicy.Idle();i.ready(0);i.frame(voice,2,100);i.frame(voice,2,120);c(!i.expired(18000,false,false),"await AI turn");i.complete(18000);i.expired(18000,false,false);c(i.expired(25000,false,false),"after turn");
  c(!AiVoicePolicy.token(null,route,100)&&!AiVoicePolicy.args(null,true),"nullable JSON guards");
  c(!AiVoicePolicy.args(new JSONObject(search.toString().replace("পানি","phone number")),false),"blocked personal-data query");
  c(!AiVoicePolicy.args(new JSONObject(memory.toString().replace("[42]","[42,42]")),true),"duplicate product id rejected");
  c(!AiVoicePolicy.args(new JSONObject(end.toString()).put("args",new JSONObject().put("unexpected",true)),false),"no extra end parameters");
  c(!AiVoicePolicy.speech(new short[]{0,0},2)&&AiVoicePolicy.speech(voice,2),"speech threshold");
  try { AiVoicePolicy.pcm(voice,3); throw new AssertionError("oversize PCM"); } catch(IllegalArgumentException expected) {}
  System.out.println("PASS: 10 voice token, consent/tool whitelist, PCM and idle/hold groups");
 }
}
