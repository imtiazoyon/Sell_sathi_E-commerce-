package com.salessathi.market.qa;
import org.json.*;
import java.util.*;
final class AiVoicePolicy{
 static final long CAP=300000,HOLD=30000,IDLE=7000,GRACE=20000;
 static final Set<String> TOPICS=new HashSet<>(Arrays.asList("product","price","stock","variant","comparison","checkout","delivery","returns","support"));
 static boolean token(JSONObject r,String route,long now){if(r==null||!route.equals(r.optString("callId"))||!r.optString("token").matches("auth_tokens/[A-Za-z0-9_-]{12,256}"))return false;JSONObject s=r.optJSONObject("setup");long exp=r.optLong("expiresAt"),start=r.optLong("newSessionExpiresAt");return s!=null&&"models/gemini-live-1".equals(s.optString("model"))&&exp>now&&exp-now<=CAP+1000&&start>now&&start-now<=31000;}
 static boolean args(JSONObject f,boolean shared){if(f==null||!f.optString("id").matches("[A-Za-z0-9_.:-]{1,256}"))return false;JSONObject a=f.optJSONObject("args");String name=f.optString("name");if("end_demo_call".equals(name)||"wait_demo_call".equals(name))return (!f.has("args")||a!=null&&a.length()==0);
  if(a==null)return false;
  if("find_market_products".equals(name)){String q=SellerSettingsPolicy.digits(java.text.Normalizer.normalize(a.optString("query"),java.text.Normalizer.Form.NFKC).trim());String lower=q.toLowerCase(Locale.ROOT);if(lower.matches(".*\\b(otp|password|pin|address|email|phone|order id)\\b.*")||lower.contains("পাসওয়ার্ড")||lower.contains("ঠিকানা")||lower.contains("ওটিপি"))return false;if(q.isEmpty()||q.length()>80||!Arrays.asList("search","suggest").contains(a.optString("mode"))||!q.matches("[\\p{L}\\p{M}\\p{N} _.-]+")||q.matches(".*[0-9]{10,}.*"))return false;for(Iterator<String> it=a.keys();it.hasNext();)if(!Arrays.asList("query","mode","maxPrice").contains(it.next()))return false;return !a.has("maxPrice")||a.opt("maxPrice") instanceof Number&&SellerSettingsPolicy.integer(String.valueOf(a.opt("maxPrice")),1,100000000)>0;}
  if("remember_public_context".equals(name)&&shared&&a.length()==2&&TOPICS.contains(a.optString("topic"))){JSONArray x=a.optJSONArray("productIds");if(x==null||x.length()>3)return false;Set<Long> ids=new HashSet<>();for(int i=0;i<x.length();i++){long v=EngagementPolicy.positive(x.opt(i));if(!(x.opt(i) instanceof Number)||v<1||v>Integer.MAX_VALUE||!ids.add(v))return false;}return true;}return false;
 }
 static byte[] pcm(short[] samples,int n){if(n<1||n>samples.length||n>16000)throw new IllegalArgumentException();byte[] b=new byte[n*2];for(int i=0;i<n;i++){b[2*i]=(byte)samples[i];b[2*i+1]=(byte)(samples[i]>>>8);}return b;}
 static boolean speech(short[] s,int n){if(n<=0||n>s.length)return false;double sum=0;for(int i=0;i<n;i++){double x=s[i]/32768.0;sum+=x*x;}return Math.sqrt(sum/n)>=.012;}
 static final class Idle{
  boolean active=false,protectedBefore=false;long last=0,lastVoice=Long.MIN_VALUE/2,lastHold=Long.MIN_VALUE/2,pending=0,hold=0,responding=0;int streak=0;
  synchronized void ready(long n){active=true;last=n;}
  synchronized void frame(short[] s,int count,long n){if(active){if(speech(s,count)){if(++streak>=2)voice(n);}else streak=0;}}
  void voice(long n){last=lastVoice=n;pending=n+GRACE;hold=0;}
  synchronized void provider(long n){if(active){responding=n+GRACE;last=n;}}
  synchronized void interrupt(long n){if(active){responding=0;voice(n);}}
  synchronized void complete(long n){if(active){responding=pending=0;last=n;streak=0;}}
  synchronized boolean hold(long n){if(!active||lastVoice<=lastHold||n-lastVoice>GRACE)return false;lastHold=lastVoice;hold=n+HOLD;pending=0;last=n;return true;}
  synchronized boolean expired(long n,boolean playing,boolean tool){if(!active)return false;boolean p=playing||tool||n<pending||n<hold||n<responding;if(p){protectedBefore=true;last=n;return false;}if(protectedBefore){protectedBefore=false;last=n;}return n-last>=IDLE;}
 }
}
