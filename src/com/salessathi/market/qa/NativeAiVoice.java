package com.salessathi.market.qa;
import android.Manifest;
import android.content.*;
import android.content.pm.PackageManager;
import android.media.*;
import android.os.*;
import android.util.Base64;
import org.json.*;
import org.java_websocket.client.WebSocketClient;
import org.java_websocket.handshake.ServerHandshake;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import javax.net.ssl.SSLSocketFactory;

/** Candidate only until native Worker routes separately approved and tested. */
final class NativeAiVoice {
 static final boolean APPROVED=Boolean.parseBoolean("false");
 final MainActivity a; final NativeHumanCalls h; final String owner,route,device; final boolean shared;
 final Handler main=new Handler(Looper.getMainLooper()); final AiVoicePolicy.Idle idle=new AiVoicePolicy.Idle();
 final ArrayBlockingQueue<byte[]> audio=new ArrayBlockingQueue<>(32);final Set<String> toolsSeen=new HashSet<>();
 volatile boolean active=false,ready=false,muted=false,ending=false,toolBusy=false;
 volatile long playingUntil=0,slowSince=0;long expires=0,connectDeadline=0;volatile long endDeadline=0;
 volatile AudioRecord mic;volatile android.media.AudioTrack speaker;volatile WebSocketClient socket;Thread capture,play;
 String callId;boolean recordStarted=false;
 NativeAiVoice(MainActivity a,NativeHumanCalls h,String route,String device,boolean shared){this.a=a;this.h=h;this.route=route;this.device=device;this.shared=shared;owner=h.owner;}
 boolean valid(){return active&&a.resumed&&!a.isDestroyed()&&a.buyer()&&owner.equals(h.identity())&&route.equals(h.id);}
 void start(boolean adult){
  if(!APPROVED||!adult||!a.buyer()||!a.resumed||a.checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){h.finish("ai_unavailable","Native AI voice is not approved or consent unavailable.",true);return;}
  active=true;connectDeadline=SystemClock.elapsedRealtime()+20000;h.status.setText("Requesting one-use AI voice session…");
  a.net.execute(()->{try{if(!active||!owner.equals(h.identity()))return;JSONObject data=a.api.nativeVoice("voice-demo-native",Api.obj("adult",true,"consent",shared?"public-context-audio-google-v1":"sample-audio-google-v1","routeId",route,"deviceId",device,"idlePolicy","silence-v1","catalogPolicy","catalog-v2"));main.post(()->{if(!valid())return;if(!AiVoicePolicy.token(data,route,System.currentTimeMillis()))fail("AI session invalid.");else connect(data);});}catch(Exception e){main.post(()->fail("AI unavailable. Text Inbox remains available."));}});main.post(tick);
 }
 void connect(JSONObject data){try{callId=data.optString("callId");expires=SystemClock.elapsedRealtime()+Math.min(AiVoicePolicy.CAP,data.optLong("expiresAt")-System.currentTimeMillis());JSONObject setup=data.optJSONObject("setup");String token=data.optString("token");URI uri=URI.create("wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token="+URLEncoder.encode(token,"UTF-8"));
   socket=new WebSocketClient(uri){public void onOpen(ServerHandshake hs){main.post(()->{if(valid())NativeAiVoice.this.send(Api.obj("setup",setup));else close();});}
     public void onMessage(String s){if(s.length()>1600000){main.post(()->fail("Invalid provider frame."));return;}main.post(()->receive(s));}
     public void onMessage(ByteBuffer b){if(b.remaining()>1600000){main.post(()->fail("Invalid provider frame."));return;}byte[] bytes=new byte[b.remaining()];b.get(bytes);onMessage(new String(bytes,StandardCharsets.UTF_8));}
     public void onClose(int code,String why,boolean remote){main.post(()->fail("Voice connection closed."));}public void onError(Exception e){main.post(()->fail("Voice connection unavailable."));}};
   socket.setSocketFactory((SSLSocketFactory)SSLSocketFactory.getDefault());socket.setConnectionLostTimeout(10);socket.connect();
  }catch(Exception e){fail("Could not connect voice session.");}}
 void receive(String raw){if(!valid())return;try{JSONObject m=new JSONObject(raw);if(m.has("error")||m.has("goAway")||m.has("go_away")){fail("Voice provider ended call.");return;}
  if((m.has("setupComplete")||m.has("setup_complete"))&&!ready&&!recordStarted){recordStarted=true;a.net.execute(()->{try{JSONObject record=Api.object(a.api.rpc("market_voice_call_start",Api.obj("p_call",callId),true));main.post(()->{if(!valid())return;if(!callId.equals(record.optString("id"))){fail("Call record unavailable.");return;}ready=true;idle.ready(SystemClock.elapsedRealtime());h.connectedAt=SystemClock.elapsedRealtime();h.status.setText("AI connected · speak Bangla · sample call");h.mute.setVisibility(android.view.View.VISIBLE);h.mute.setOnClickListener(v->toggleMute());startAudio();});}catch(Exception e){main.post(()->fail("Call record unavailable."));}});}
  JSONObject content=m.optJSONObject("serverContent");if(content==null)content=m.optJSONObject("server_content");
  if(content!=null){if(content.optBoolean("interrupted")){interruptPlayback();idle.interrupt(SystemClock.elapsedRealtime());}JSONObject turn=content.optJSONObject("modelTurn");if(turn==null)turn=content.optJSONObject("model_turn");JSONArray parts=turn==null?null:turn.optJSONArray("parts");if(ready&&parts!=null)for(int i=0;i<parts.length();i++){JSONObject part=parts.optJSONObject(i);JSONObject item=part==null?null:part.optJSONObject("inlineData");if(item==null&&part!=null)item=part.optJSONObject("inline_data");if(item!=null){String mime=item.optString("mimeType",item.optString("mime_type"));if(!"audio/pcm;rate=24000".equals(mime)&&!"audio/pcm".equals(mime))continue;String b=item.optString("data");if(b.length()>1400000)throw new IllegalArgumentException();byte[] bytes=Base64.decode(b,Base64.DEFAULT);if(bytes.length==0||bytes.length%2!=0)throw new IllegalArgumentException();idle.provider(SystemClock.elapsedRealtime());enqueue(bytes);}}
   if(content.optBoolean("turnComplete")||content.optBoolean("turn_complete")){idle.complete(SystemClock.elapsedRealtime());if(ending)endDeadline=Math.min(endDeadline,Math.max(SystemClock.elapsedRealtime()+160,playingUntil+160));}}
  JSONObject tools=m.optJSONObject("toolCall");if(tools==null)tools=m.optJSONObject("tool_call");if(tools!=null){JSONArray f=tools.optJSONArray("functionCalls");if(f==null)f=tools.optJSONArray("function_calls");if(f==null||f.length()<1||f.length()>3||!ready||toolBusy||ending){fail("Unsupported voice action.");return;}for(int i=0;i<f.length();i++){JSONObject x=f.optJSONObject(i);if(!AiVoicePolicy.args(x,shared)||!toolsSeen.add(x.optString("id"))||toolsSeen.size()>100||(f.length()>1&&!"find_market_products".equals(x.optString("name")))){fail("Unsupported voice tool.");return;}}
   JSONObject first=f.optJSONObject(0);String name=first.optString("name");if("end_demo_call".equals(name)){ending=true;muted=true;stopMic();h.status.setText("AI is ending the call…");endDeadline=SystemClock.elapsedRealtime()+6500;reply(first,Api.obj("result","Call ending. Say one short goodbye, then stop."));}
   else if("wait_demo_call".equals(name)){boolean grant=idle.hold(SystemClock.elapsedRealtime());reply(first,Api.obj("result",grant?"Brief 30-second hold granted. Wait for caller.":"Hold not available without fresh caller speech."));}
   else contextTools(f);
  }
 }catch(Exception e){fail("Invalid voice provider response.");}}
 void contextTools(JSONArray calls){toolBusy=true;idle.provider(SystemClock.elapsedRealtime());a.net.execute(()->{JSONArray replies=new JSONArray();for(int i=0;i<calls.length();i++){if(!active||!owner.equals(h.identity()))return;JSONObject f=calls.optJSONObject(i),args=f.optJSONObject("args");String name=f.optString("name");JSONObject result;try{JSONObject p=new JSONObject(args.toString()).put("routeId",route).put("deviceId",device).put("action","find_market_products".equals(name)?"catalog":"remember");JSONObject response=a.api.nativeVoice("voice-context-native",p);result="find_market_products".equals(name)?Api.obj("products",response.optJSONArray("products")):Api.obj("saved",response.optBoolean("saved"));}catch(Exception e){result=Api.obj("error","Cannot verify public catalog now. Never invent facts.");}replies.put(Api.obj("id",f.optString("id"),"name",name,"response",Api.obj("result",result)));}main.post(()->{toolBusy=false;if(valid())send(Api.obj("toolResponse",Api.obj("functionResponses",replies)));});});}
 void reply(JSONObject f,JSONObject response){send(Api.obj("toolResponse",Api.obj("functionResponses",new JSONArray().put(Api.obj("id",f.optString("id"),"name",f.optString("name"),"response",response)))));}
 void send(JSONObject m){WebSocketClient w=socket;if(!valid()||w==null||!w.isOpen())return;try{if(w.hasBufferedData()){long n=SystemClock.elapsedRealtime();if(slowSince==0)slowSince=n;if(n-slowSince>1500){main.post(()->fail("Network slow. Call ended safely."));return;}if(m.has("realtimeInput"))return;}else slowSince=0;w.send(m.toString());}catch(Exception e){main.post(()->fail("Voice network unavailable."));}}
 void enqueue(byte[] b){long n=SystemClock.elapsedRealtime();long duration=b.length/48;long next=Math.max(n,playingUntil)+duration;if(next-n>8000||!audio.offer(b)){fail("Audio delay too long.");return;}playingUntil=next;}
 void clearAudio(){byte[] b;while((b=audio.poll())!=null)Arrays.fill(b,(byte)0);}
 void interruptPlayback(){clearAudio();playingUntil=0;android.media.AudioTrack out=speaker;if(out!=null)try{out.pause();out.flush();out.play();}catch(Exception ignored){}}
 void startAudio(){if(!valid()||!ready)return;try{
  h.audioRoute.begin();
  int micBytes=Math.max(3200,AudioRecord.getMinBufferSize(16000,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT));int speakerBytes=Math.max(4800,android.media.AudioTrack.getMinBufferSize(24000,AudioFormat.CHANNEL_OUT_MONO,AudioFormat.ENCODING_PCM_16BIT));
  mic=new AudioRecord(MediaRecorder.AudioSource.VOICE_COMMUNICATION,16000,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT,micBytes);
  speaker=new android.media.AudioTrack.Builder().setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build()).setAudioFormat(new AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).setSampleRate(24000).build()).setTransferMode(android.media.AudioTrack.MODE_STREAM).setBufferSizeInBytes(speakerBytes).build();
  if(mic.getState()!=AudioRecord.STATE_INITIALIZED||speaker.getState()!=android.media.AudioTrack.STATE_INITIALIZED)throw new IllegalStateException();
  mic.startRecording();speaker.play();h.audioRoute.media(true);
  capture=new Thread(()->{short[] s=new short[320];try{while(active&&!ending){AudioRecord r=mic;if(r==null)break;int n=r.read(s,0,s.length);if(n<=0)continue;if(!muted&&!toolBusy&&active&&ready){if(SystemClock.elapsedRealtime()>=playingUntil)idle.frame(s,n,SystemClock.elapsedRealtime());byte[] bytes=AiVoicePolicy.pcm(s,n);send(Api.obj("realtimeInput",Api.obj("audio",Api.obj("mimeType","audio/pcm;rate=16000","data",Base64.encodeToString(bytes,Base64.NO_WRAP)))));Arrays.fill(bytes,(byte)0);}}}catch(Exception e){main.post(()->fail("Microphone unavailable."));}finally{Arrays.fill(s,(short)0);}},"MarketVoiceCapture");
  play=new Thread(()->{try{while(active){byte[] b=audio.poll(200,TimeUnit.MILLISECONDS);if(b==null)continue;android.media.AudioTrack out=speaker;if(out!=null&&active)out.write(b,0,b.length);Arrays.fill(b,(byte)0);}}catch(Exception e){if(active)main.post(()->fail("Voice output unavailable."));}},"MarketVoicePlayback");capture.start();play.start();
 }catch(Exception e){fail("Native audio unavailable.");}}
 void toggleMute(){if(!valid()||!ready||ending)return;muted=!muted;h.mute.setText(muted?"Unmute":"Mute");if(muted)send(Api.obj("realtimeInput",Api.obj("audioStreamEnd",true)));}
 void stopMic(){AudioRecord r=mic;mic=null;if(r!=null){try{r.stop();}catch(Exception ignored){}try{r.release();}catch(Exception ignored){}}}
 final Runnable tick=new Runnable(){public void run(){if(!valid()){if(active)fail("Call ended safely.");return;}long n=SystemClock.elapsedRealtime();if(!ready&&n>=connectDeadline){fail("AI connection timed out.");return;}if(expires>0&&n>=expires){complete("timeout","Five-minute demo limit reached.");return;}if(ending&&n>=endDeadline){complete("ai_ended","AI ended call.");return;}if(ready&&!ending&&idle.expired(n,n<playingUntil,toolBusy)){complete("timeout","৭ সেকেন্ড নীরব থাকায় AI call শেষ হয়েছে।");return;}main.postDelayed(this,250);}};
 void complete(String outcome,String text){if(!active)return;stop(outcome);h.finish(ready?"end":"ai_unavailable",text,true);}
 void fail(String message){if(active)complete("disconnected",message);}
 void stop(String outcome){if(!active)return;active=false;main.removeCallbacksAndMessages(null);stopMic();clearAudio();android.media.AudioTrack out=speaker;speaker=null;if(out!=null){try{out.pause();out.flush();out.release();}catch(Exception ignored){}}h.audioRoute.stop();if(capture!=null)capture.interrupt();if(play!=null)play.interrupt();WebSocketClient w=socket;socket=null;if(w!=null)try{w.close(1000,"Call ended");}catch(Exception ignored){}
  if(ready&&recordStarted&&callId!=null&&owner.equals(h.identity()))try{a.net.execute(()->{try{if(owner.equals(h.identity())&&a.api.hasSession())a.api.rpc("market_voice_call_end",Api.obj("p_call",callId,"p_outcome",outcome),true);}catch(Exception ignored){}});}catch(Exception ignored){}
 }
}
