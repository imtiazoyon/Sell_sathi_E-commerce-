package com.salessathi.market.qa

import android.Manifest
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.AudioTrack
import android.media.MediaRecorder
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Base64
import android.view.View
import org.json.JSONArray
import org.json.JSONObject
import org.java_websocket.client.WebSocketClient
import org.java_websocket.handshake.ServerHandshake
import java.net.URI
import java.net.URLEncoder
import java.nio.ByteBuffer
import java.nio.charset.StandardCharsets
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.TimeUnit
import javax.net.ssl.SSLSocketFactory

/** Candidate only. Native provider permission and activation remain explicitly disabled. */
internal class NativeAiVoice(
    @JvmField val a:MainActivity,
    @JvmField val h:NativeHumanCalls,
    @JvmField val route:String,
    @JvmField val device:String,
    @JvmField val shared:Boolean
) {
    companion object { @JvmField val APPROVED:Boolean = java.lang.Boolean.parseBoolean("false") }
    @JvmField val owner:String=h.owner
    @JvmField val main=Handler(Looper.getMainLooper())
    @JvmField val idle=AiVoicePolicy.Idle()
    @JvmField val audio=ArrayBlockingQueue<ByteArray>(32)
    @JvmField val toolsSeen:MutableSet<String> = HashSet()
    @JvmField @Volatile var active=false
    @JvmField @Volatile var ready=false
    @JvmField @Volatile var muted=false
    @JvmField @Volatile var ending=false
    @JvmField @Volatile var toolBusy=false
    @JvmField @Volatile var playingUntil=0L
    @JvmField @Volatile var slowSince=0L
    @JvmField var expires=0L
    @JvmField var connectDeadline=0L
    @JvmField @Volatile var endDeadline=0L
    @JvmField @Volatile var mic:AudioRecord?=null
    @JvmField @Volatile var speaker:AudioTrack?=null
    @JvmField @Volatile var socket:WebSocketClient?=null
    @JvmField var capture:Thread?=null
    @JvmField var play:Thread?=null
    @JvmField var callId:String?=null
    @JvmField var recordStarted=false

    fun valid()=active&&a.resumed&&!a.isDestroyed&&a.buyer()&&owner==h.identity()&&route==h.id
    fun start(adult:Boolean){
        if(!APPROVED||!adult||!a.buyer()||!a.resumed||a.checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){
            h.finish("ai_unavailable","Native AI voice is not approved or consent unavailable.",true);return
        }
        active=true;connectDeadline=SystemClock.elapsedRealtime()+20000
        h.status?.text="Requesting one-use AI voice session…"
        a.net.execute{
            try{
                if(!active||owner!=h.identity())return@execute
                val data=a.requireApi().nativeVoice("voice-demo-native",Api.obj("adult",true,"consent",if(shared)"public-context-audio-google-v1" else "sample-audio-google-v1","routeId",route,"deviceId",device,"idlePolicy","silence-v1","catalogPolicy","catalog-v2"))
                main.post{if(valid()){if(!AiVoicePolicy.token(data,route,System.currentTimeMillis()))fail("AI session invalid.") else connect(data)}}
            }catch(_:Exception){main.post{fail("AI unavailable. Text Inbox remains available.")}}
        }
        main.post(tick)
    }
    fun connect(data:JSONObject){
        try{
            callId=data.optString("callId");expires=SystemClock.elapsedRealtime()+minOf(AiVoicePolicy.CAP,data.optLong("expiresAt")-System.currentTimeMillis())
            val setup=data.optJSONObject("setup");val token=data.optString("token")
            val uri=URI.create("wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token="+URLEncoder.encode(token,"UTF-8"))
            val ws=object:WebSocketClient(uri){
                override fun onOpen(hs:ServerHandshake){main.post{if(valid())this@NativeAiVoice.send(Api.obj("setup",setup)) else close()}}
                override fun onMessage(s:String){if(s.length>1600000){main.post{fail("Invalid provider frame.")};return};main.post{receive(s)}}
                override fun onMessage(b:ByteBuffer){if(b.remaining()>1600000){main.post{fail("Invalid provider frame.")};return};val bytes=ByteArray(b.remaining());b.get(bytes);onMessage(String(bytes,StandardCharsets.UTF_8))}
                override fun onClose(code:Int,why:String?,remote:Boolean){main.post{fail("Voice connection closed.")}}
                override fun onError(e:Exception?){main.post{fail("Voice connection unavailable.")}}
            }
            socket=ws;ws.setSocketFactory(SSLSocketFactory.getDefault() as SSLSocketFactory);ws.connectionLostTimeout=10;ws.connect()
        }catch(_:Exception){fail("Could not connect voice session.")}
    }
    fun receive(raw:String){
        if(!valid())return
        try{
            val message=JSONObject(raw)
            if(message.has("error")||message.has("goAway")||message.has("go_away")){fail("Voice provider ended call.");return}
            if((message.has("setupComplete")||message.has("setup_complete"))&&!ready&&!recordStarted){
                recordStarted=true
                a.net.execute{
                    try{
                        val record=Api.`object`(a.requireApi().rpc("market_voice_call_start",Api.obj("p_call",callId),true))
                        main.post{
                            if(!valid())return@post
                            if(callId!=record.optString("id")){fail("Call record unavailable.");return@post}
                            ready=true;idle.ready(SystemClock.elapsedRealtime());h.connectedAt=SystemClock.elapsedRealtime()
                            h.status?.text="AI connected · speak Bangla · sample call";h.mute?.visibility=View.VISIBLE;h.mute?.setOnClickListener{toggleMute()};startAudio()
                        }
                    }catch(_:Exception){main.post{fail("Call record unavailable.")}}
                }
            }
            val content=message.optJSONObject("serverContent")?:message.optJSONObject("server_content")
            if(content!=null){
                if(content.optBoolean("interrupted")){interruptPlayback();idle.interrupt(SystemClock.elapsedRealtime())}
                val turn=content.optJSONObject("modelTurn")?:content.optJSONObject("model_turn")
                val parts=turn?.optJSONArray("parts")
                if(ready&&parts!=null)for(i in 0 until parts.length()){
                    val part=parts.optJSONObject(i)?:continue
                    val item=part.optJSONObject("inlineData")?:part.optJSONObject("inline_data")?:continue
                    val mime=item.optString("mimeType",item.optString("mime_type"))
                    if(mime!="audio/pcm;rate=24000"&&mime!="audio/pcm")continue
                    val b=item.optString("data");if(b.length>1400000)throw IllegalArgumentException()
                    val bytes=Base64.decode(b,Base64.DEFAULT);if(bytes.isEmpty()||bytes.size%2!=0)throw IllegalArgumentException()
                    idle.provider(SystemClock.elapsedRealtime());enqueue(bytes)
                }
                if(content.optBoolean("turnComplete")||content.optBoolean("turn_complete")){
                    idle.complete(SystemClock.elapsedRealtime())
                    if(ending)endDeadline=minOf(endDeadline,maxOf(SystemClock.elapsedRealtime()+160,playingUntil+160))
                }
            }
            val tools=message.optJSONObject("toolCall")?:message.optJSONObject("tool_call")
            if(tools!=null){
                val f=tools.optJSONArray("functionCalls")?:tools.optJSONArray("function_calls")
                if(f==null||f.length() !in 1..3||!ready||toolBusy||ending){fail("Unsupported voice action.");return}
                for(i in 0 until f.length()){
                    val x=f.optJSONObject(i)
                    if(!AiVoicePolicy.args(x,shared)||x==null||!toolsSeen.add(x.optString("id"))||toolsSeen.size>100||(f.length()>1&&x.optString("name")!="find_market_products")){fail("Unsupported voice tool.");return}
                }
                val first=f.optJSONObject(0)
                when(first.optString("name")){
                    "end_demo_call"->{ending=true;muted=true;stopMic();h.status?.text="AI is ending the call…";endDeadline=SystemClock.elapsedRealtime()+6500;reply(first,Api.obj("result","Call ending. Say one short goodbye, then stop."))}
                    "wait_demo_call"->{val grant=idle.hold(SystemClock.elapsedRealtime());reply(first,Api.obj("result",if(grant)"Brief 30-second hold granted. Wait for caller." else "Hold not available without fresh caller speech."))}
                    else->contextTools(f)
                }
            }
        }catch(_:Exception){fail("Invalid voice provider response.")}
    }
    fun contextTools(calls:JSONArray){
        toolBusy=true;idle.provider(SystemClock.elapsedRealtime())
        a.net.execute{
            val replies=JSONArray()
            for(i in 0 until calls.length()){
                if(!active||owner!=h.identity())return@execute
                val f=calls.optJSONObject(i);val args=f.optJSONObject("args");val name=f.optString("name")
                val result=try{
                    val p=JSONObject(args.toString()).put("routeId",route).put("deviceId",device).put("action",if(name=="find_market_products")"catalog" else "remember")
                    val response=a.requireApi().nativeVoice("voice-context-native",p)
                    if(name=="find_market_products")Api.obj("products",response.optJSONArray("products")) else Api.obj("saved",response.optBoolean("saved"))
                }catch(_:Exception){Api.obj("error","Cannot verify public catalog now. Never invent facts.")}
                replies.put(Api.obj("id",f.optString("id"),"name",name,"response",Api.obj("result",result)))
            }
            main.post{toolBusy=false;if(valid())send(Api.obj("toolResponse",Api.obj("functionResponses",replies)))}
        }
    }
    fun reply(f:JSONObject,response:JSONObject){send(Api.obj("toolResponse",Api.obj("functionResponses",JSONArray().put(Api.obj("id",f.optString("id"),"name",f.optString("name"),"response",response)))))}
    fun send(m:JSONObject){
        val w=socket
        if(!valid()||w==null||!w.isOpen)return
        try{
            if(w.hasBufferedData()){
                val n=SystemClock.elapsedRealtime();if(slowSince==0L)slowSince=n
                if(n-slowSince>1500){main.post{fail("Network slow. Call ended safely.")};return}
                if(m.has("realtimeInput"))return
            }else slowSince=0
            w.send(m.toString())
        }catch(_:Exception){main.post{fail("Voice network unavailable.")}}
    }
    fun enqueue(b:ByteArray){
        val n=SystemClock.elapsedRealtime();val duration=b.size/48;val next=maxOf(n,playingUntil)+duration
        if(next-n>8000||!audio.offer(b)){b.fill(0);fail("Audio delay too long.");return}
        playingUntil=next
    }
    fun clearAudio(){while(true){val b=audio.poll()?:break;b.fill(0)}}
    fun interruptPlayback(){clearAudio();playingUntil=0;val out=speaker;if(out!=null)try{out.pause();out.flush();out.play()}catch(_:Exception){}}
    fun startAudio(){
        if(!valid()||!ready)return
        try{
            h.audioRoute.begin()
            val micBytes=maxOf(3200,AudioRecord.getMinBufferSize(16000,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT))
            val speakerBytes=maxOf(4800,AudioTrack.getMinBufferSize(24000,AudioFormat.CHANNEL_OUT_MONO,AudioFormat.ENCODING_PCM_16BIT))
            val input=AudioRecord(MediaRecorder.AudioSource.VOICE_COMMUNICATION,16000,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT,micBytes)
            mic=input
            val output=AudioTrack.Builder().setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build()).setAudioFormat(AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).setSampleRate(24000).build()).setTransferMode(AudioTrack.MODE_STREAM).setBufferSizeInBytes(speakerBytes).build()
            speaker=output
            if(input.state!=AudioRecord.STATE_INITIALIZED||output.state!=AudioTrack.STATE_INITIALIZED)throw IllegalStateException()
            input.startRecording();output.play();h.audioRoute.media(true)
            val captureThread=Thread({
                val samples=ShortArray(320)
                try{
                    while(active&&!ending){
                        val r=mic?:break;val n=r.read(samples,0,samples.size)
                        if(n<=0)continue
                        if(!muted&&!toolBusy&&active&&ready){
                            if(SystemClock.elapsedRealtime()>=playingUntil)idle.frame(samples,n,SystemClock.elapsedRealtime())
                            val bytes=AiVoicePolicy.pcm(samples,n)
                            try{send(Api.obj("realtimeInput",Api.obj("audio",Api.obj("mimeType","audio/pcm;rate=16000","data",Base64.encodeToString(bytes,Base64.NO_WRAP)))))}finally{bytes.fill(0)}
                        }
                    }
                }catch(_:Exception){main.post{fail("Microphone unavailable.")}}finally{samples.fill(0)}
            },"MarketVoiceCapture")
            val playThread=Thread({
                try{
                    while(active){
                        val b=audio.poll(200,TimeUnit.MILLISECONDS)?:continue
                        try{val out=speaker;if(out!=null&&active)out.write(b,0,b.size)}finally{b.fill(0)}
                    }
                }catch(_:Exception){if(active)main.post{fail("Voice output unavailable.")}}
            },"MarketVoicePlayback")
            capture=captureThread;play=playThread;captureThread.start();playThread.start()
        }catch(_:Exception){fail("Native audio unavailable.")}
    }
    fun toggleMute(){if(!valid()||!ready||ending)return;muted=!muted;h.mute?.text=if(muted)"Unmute" else "Mute";if(muted)send(Api.obj("realtimeInput",Api.obj("audioStreamEnd",true)))}
    fun stopMic(){val r=mic;mic=null;if(r!=null){try{r.stop()}catch(_:Exception){};try{r.release()}catch(_:Exception){}}}
    @JvmField val tick:Runnable=object:Runnable{
        override fun run(){
            if(!valid()){if(active)fail("Call ended safely.");return}
            val n=SystemClock.elapsedRealtime()
            if(!ready&&n>=connectDeadline){fail("AI connection timed out.");return}
            if(expires>0&&n>=expires){complete("timeout","Five-minute demo limit reached.");return}
            if(ending&&n>=endDeadline){complete("ai_ended","AI ended call.");return}
            if(ready&&!ending&&idle.expired(n,n<playingUntil,toolBusy)){complete("timeout","৭ সেকেন্ড নীরব থাকায় AI call শেষ হয়েছে।");return}
            main.postDelayed(this,250)
        }
    }
    fun complete(outcome:String,text:String){if(!active)return;stop(outcome);h.finish(if(ready)"end" else "ai_unavailable",text,true)}
    fun fail(message:String){if(active)complete("disconnected",message)}
    fun stop(outcome:String){
        if(!active)return
        active=false;main.removeCallbacksAndMessages(null);stopMic();clearAudio()
        val out=speaker;speaker=null;if(out!=null)try{out.pause();out.flush();out.release()}catch(_:Exception){}
        h.audioRoute.stop();capture?.interrupt();play?.interrupt();val w=socket;socket=null;if(w!=null)try{w.close(1000,"Call ended")}catch(_:Exception){}
        if(ready&&recordStarted&&callId!=null&&owner==h.identity())try{
            a.net.execute{try{if(owner==h.identity()&&a.requireApi().hasSession())a.requireApi().rpc("market_voice_call_end",Api.obj("p_call",callId,"p_outcome",outcome),true)}catch(_:Exception){}}
        }catch(_:Exception){}
    }
}
