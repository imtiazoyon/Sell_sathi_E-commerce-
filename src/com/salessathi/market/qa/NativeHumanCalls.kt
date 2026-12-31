package com.salessathi.market.qa

import android.Manifest
import android.app.Dialog
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioManager
import android.media.MediaRecorder
import android.media.ToneGenerator
import android.net.ConnectivityManager
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.*
import org.json.JSONObject
import org.webrtc.*
import org.webrtc.audio.JavaAudioDeviceModule
import java.util.Locale
import java.util.UUID
import java.util.concurrent.Callable

/** Foreground-only human internet calling. No recording, background push or AI activation. */
internal class NativeHumanCalls(@JvmField val a:MainActivity) {
    companion object {
        const val MIC=710
        @JvmField var rtcInitialized=false
    }
    @JvmField val main=Handler(Looper.getMainLooper())
    @JvmField var device=UUID.randomUUID().toString()
    @JvmField var owner=""
    @JvmField var role=""
    @JvmField var id:String?=null
    @JvmField var thread:String?=null
    @JvmField var state="idle"
    @JvmField val ignored:MutableSet<String?> = HashSet()
    @JvmField var generation=0L
    @JvmField var deadline=0L
    @JvmField var connectedAt=0L
    @JvmField var connectDeadline=0L
    @JvmField var disconnectedAt=0L
    @JvmField var localReadyAt=0L
    @JvmField var caller=false
    @JvmField var waitingPermission=false
    @JvmField var permissionAccepted=false
    @JvmField var inFlight=false
    @JvmField var localSent=false
    @JvmField var remoteSet=false
    @JvmField var connectedSent=false
    @JvmField var muted=false
    @JvmField var closing=false
    @JvmField var statsPending=false
    @JvmField var failures=0
    @JvmField var row:JSONObject?=null
    @JvmField var dialog:Dialog?=null
    @JvmField var pane:LinearLayout?=null
    @JvmField var status:TextView?=null
    @JvmField var clock:TextView?=null
    @JvmField var routeStatus:TextView?=null
    @JvmField var positive:Button?=null
    @JvmField var end:Button?=null
    @JvmField var mute:Button?=null
    @JvmField var speakerButton:Button?=null
    @JvmField var earpieceButton:Button?=null
    @JvmField var systemButton:Button?=null
    @JvmField var routeControls:LinearLayout?=null
    @JvmField val audioRoute=NativeAudioRoute(a,this::showRoute)
    @JvmField val diagnostics=NativeCallDiagnostics(a)
    @JvmField var diagnosticView:TextView?=null
    @JvmField var diagnosticCode="READY"
    @JvmField var recStarted=false
    @JvmField var playStarted=false
    @JvmField var inPackets=false
    @JvmField var outPackets=false
    @JvmField var lastDiagnostic=""
    @JvmField var frozenLocal:JSONObject?=null
    @JvmField var tone:ToneGenerator?=null
    @JvmField var outgoingTone=false
    @JvmField var factory:PeerConnectionFactory?=null
    @JvmField var adm:JavaAudioDeviceModule?=null
    @JvmField var pc:PeerConnection?=null
    @JvmField var source:AudioSource?=null
    @JvmField var track:AudioTrack?=null
    @JvmField var local:SessionDescription?=null
    @JvmField var ai:NativeAiVoice?=null
    @JvmField var adultConsent=false
    @JvmField var sharedConsent=false
    @JvmField var adultBox:CheckBox?=null
    @JvmField var sharedBox:CheckBox?=null
    fun available()=a.signed()&&a.requireApi().hasSession()&&a.resumed
    fun identity()=a.role+":"+a.email.lowercase(Locale.ROOT)
    fun same(g:Long)=g==generation&&identity()==owner&&a.signed()&&!a.isDestroyed
    fun active()=dialog!=null||id!=null||waitingPermission
    fun resume(){if(waitingPermission&&permissionAccepted){waitingPermission=false;permissionAccepted=false;startAfterPermission()};main.removeCallbacks(tick);main.post(tick)}
    fun pause(){main.removeCallbacks(tick);audioRoute.stop();if(!waitingPermission&&active())finish("disconnect","Call closed because app left foreground.",false)}
    fun destroy(){main.removeCallbacksAndMessages(null);finish("disconnect","Call closed.",false);disposeFactory()}
    fun resetIdentity(){if(identity()!=owner){localFinish(false);owner=identity();role=a.role;device=UUID.randomUUID().toString();ignored.clear()}}
    fun dial(requested:String?){
        if(!available()||active()||a.busy)return
        if(inFlight){a.toast("Call status refreshing. Try again in a moment.");return}
        resetIdentity();if(a.admin()&&!InboxPolicy.uuid(requested)){a.toast("Select a customer conversation first.");return}
        owner=identity();role=a.role;adultConsent=false;sharedConsent=false;thread=if(a.buyer())null else requested;caller=true;state="ready"
        show(if(a.buyer())"SalesSathi Support" else a.threadName,"Human internet call · no recording. 10-second human wait for buyers; AI voice unavailable in this build.")
        if(a.buyer()&&NativeAiVoice.APPROVED){
            val adult=CheckBox(a);adult.text="আমি ১৮+ পরীক্ষক। ১০ সেকেন্ডে Human না ধরলে Google Gemini free voice demo। Audio Google-এর উন্নয়ন/মানব পর্যালোচনায় ব্যবহৃত হতে পারে। ব্যক্তিগত/OTP/অর্ডার/পেমেন্ট তথ্য বলব না।";adult.setTextColor(MarketActivityShell.WHITE)
            val shared=CheckBox(a);shared.text="Optional: ৩০ দিন পর্যন্ত সর্বোচ্চ ৩টি পাবলিক SKU ও সাধারণ বিষয় মনে রাখবে; পূর্ণ চ্যাট নয়।";shared.setTextColor(MarketActivityShell.WHITE);shared.isEnabled=false
            adultBox=adult;sharedBox=shared;adult.setOnCheckedChangeListener{_,b->shared.isEnabled=b;if(!b)shared.isChecked=false};pane?.addView(adult,4);pane?.addView(shared,5)
        }
        positive?.apply{text="Call";visibility=View.VISIBLE;setOnClickListener{permission()}}
        end?.text="Cancel"
    }
    fun stage(code:String){diagnosticCode=CallDiagnosticPolicy.code(code);if(diagnosticCode!=lastDiagnostic){lastDiagnostic=diagnosticCode;diagnostics.stage(diagnosticCode)};diagnosticView?.text="QA audio stage: "+diagnosticCode}
    fun failAudio(code:String,text:String){stage(code);finish("disconnect",text+" · QA "+diagnosticCode,true)}
    fun guarded(g:Long,code:String,r:Runnable){if(!same(g)||pc==null||closing)return;try{r.run()}catch(_:Throwable){failAudio(code,"Audio setup failed safely. Use text Inbox or retry.")}}
    fun audioEvent(g:Long,code:String,start:Boolean,record:Boolean){main.post{guarded(g,"CALLBACK_ERROR"){if(record)recStarted=start else playStarted=start;if(start)stage(code);updateAudioStatus()}}}
    fun audioError(g:Long,code:String){main.post{guarded(g,"CALLBACK_ERROR"){failAudio(code,"Android audio device failed. End other microphone apps and retry.")}}}
    fun updateAudioStatus(){if(connectedAt>0)status?.text=CallDiagnosticPolicy.status(inPackets,outPackets,recStarted,playStarted)}
    fun disposeFactory(){try{factory?.dispose()}catch(_:Throwable){};factory=null;try{adm?.release()}catch(_:Throwable){};adm=null}
    fun showRoute(){
        val controls=routeControls?:return;val route=routeStatus?:return;if(dialog==null)return
        val active=audioRoute.running;controls.visibility=if(active)View.VISIBLE else View.GONE;route.visibility=if(active)View.VISIBLE else View.GONE;if(!active)return
        route.text=audioRoute.status();route.contentDescription=audioRoute.status()
        speakerButton?.apply{isEnabled=audioRoute.hasSpeaker;contentDescription="Loudspeaker"+if(audioRoute.hasSpeaker)"" else " unavailable";isSelected=AudioRoutePolicy.success(AudioRoutePolicy.SPEAKER,audioRoute.actual,audioRoute.confirmed);background=a.bg(if(isSelected)MarketActivityShell.CHAT_GREEN else 0xff475569.toInt(),12)}
        earpieceButton?.apply{isEnabled=audioRoute.hasEarpiece;contentDescription="Handset earpiece"+if(audioRoute.hasEarpiece)"" else " unavailable";isSelected=AudioRoutePolicy.success(AudioRoutePolicy.EARPIECE,audioRoute.actual,audioRoute.confirmed);background=a.bg(if(isSelected)MarketActivityShell.CHAT_GREEN else 0xff475569.toInt(),12)}
        systemButton?.background=a.bg(0xff475569.toInt(),12)
    }
    fun permission(){
        if(waitingPermission||!available())return
        if(inFlight){positive?.isEnabled=false;val g=generation;main.postDelayed({if(same(g)&&active()&&state!="closed")permission()},200);return}
        positive?.isEnabled=false;silence();stage("PERMISSION");status?.text="Microphone permission required…"
        if(a.checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){waitingPermission=true;a.requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO),MIC)}else startAfterPermission()
    }
    fun permissionResult(request:Int,grants:IntArray){
        if(request!=MIC||!waitingPermission)return
        if(grants.isEmpty()||grants[0]!=PackageManager.PERMISSION_GRANTED){waitingPermission=false;finish(null,"Microphone permission denied. No audio captured.",true);return}
        permissionAccepted=true;if(a.resumed){waitingPermission=false;permissionAccepted=false;startAfterPermission()}
    }
    fun startAfterPermission(){
        if(!available()||!active()){localFinish(false);return}
        stage("ROUTED")
        if(caller&&a.buyer()&&NativeAiVoice.APPROVED){adultConsent=adultBox?.isChecked==true;sharedConsent=adultConsent&&sharedBox?.isChecked==true}
        positive?.visibility=View.GONE;status?.text=if(caller)"Starting call…" else "Answering…"
        if(caller){
            val ci=UUID.randomUUID().toString();id=ci;state="starting";val ct=thread;val d=device
            rpc({a.requireApi().rpc("market_human_call_create",Api.obj("p_id",ci,"p_thread",ct,"p_device",d),true)},Done{v->
                val r=`object`(v)
                if(r==null||!HumanCallPolicy.exact(r,ci,ct)||!r.optBoolean("mine")||role!=r.optString("direction")){finish("disconnect","Call unavailable.",true);return@Done}
                thread=r.optString("thread_id");sync(r)
            },Fail{finish("disconnect","Call could not start.",true)})
        }else{
            state="starting";val ci=id
            action("accept",null,Done{v->val r=`object`(v);if(r==null||ci==null||!HumanCallPolicy.winner(r,ci)){finish(null,"Call already taken or expired.",true);return@Done};sync(r)},Fail{finish(null,"Call no longer ringing.",true)})
        }
    }
    fun `object`(o:Any?):JSONObject?=o as? JSONObject
    fun show(title:String?,subtitle:String){
        dialog?.dismiss();val d=Dialog(a);dialog=d;val box=a.col();pane=box;box.setPadding(a.dp(22f),a.dp(22f),a.dp(22f),a.dp(18f));box.background=a.bg(MarketActivityShell.DARK,20)
        a.text(box,"SALESSATHI CALL",13,0xffffdcba.toInt(),true).gravity=Gravity.CENTER
        a.text(box,"☎",48,MarketActivityShell.WHITE,true).gravity=Gravity.CENTER
        a.text(box,title,22,MarketActivityShell.WHITE,true).gravity=Gravity.CENTER
        a.text(box,subtitle,13,0xffe2e8f0.toInt(),false).gravity=Gravity.CENTER
        clock=a.text(box,"00:00",34,MarketActivityShell.WHITE,true).apply{gravity=Gravity.CENTER}
        status=a.text(box,"Ready",14,0xffe2e8f0.toInt(),true).apply{gravity=Gravity.CENTER}
        diagnosticView=a.text(box,"QA audio stage: READY",11,0xffe2e8f0.toInt(),false).apply{gravity=Gravity.CENTER}
        lastDiagnostic="";stage("READY")
        val accept=plain("Accept",MarketActivityShell.CHAT_GREEN);positive=accept;a.section(box,accept);accept.visibility=View.GONE
        val muteControl=plain("Mute",0xff475569.toInt());mute=muteControl;a.section(box,muteControl);muteControl.visibility=View.GONE
        muteControl.setOnClickListener{val t=track;if(t!=null){muted=!muted;try{t.setEnabled(!muted);muteControl.text=if(muted)"Unmute" else "Mute"}catch(_:Throwable){failAudio("CALLBACK_ERROR","Mute change failed")}}}
        val controls=a.row();routeControls=controls
        val speaker=plain("Speaker",0xff475569.toInt());speakerButton=speaker
        val ear=plain("Earpiece",0xff475569.toInt());earpieceButton=ear
        val sys=plain("System",0xff475569.toInt());systemButton=sys
        a.weighted(controls,speaker);a.weighted(controls,ear);a.weighted(controls,sys);a.section(box,controls)
        routeStatus=a.text(box,"Audio route · device default",12,0xffe2e8f0.toInt(),false).apply{gravity=Gravity.CENTER;visibility=View.GONE}
        controls.visibility=View.GONE
        speaker.setOnClickListener{audioRoute.select(AudioRoutePolicy.SPEAKER)};ear.setOnClickListener{audioRoute.select(AudioRoutePolicy.EARPIECE)};sys.setOnClickListener{audioRoute.select(AudioRoutePolicy.UNKNOWN)}
        val endControl=plain("End call",MarketActivityShell.RED);end=endControl;a.section(box,endControl)
        endControl.setOnClickListener{if(state=="incoming"){ignored.add(id);finish("decline","Declined.",false)}else finish(if(id==null)null else "end","Call ended.",false)}
        d.setContentView(box);d.setCancelable(false);d.show();d.window?.apply{setBackgroundDrawableResource(android.R.color.transparent);setLayout(minOf(a.resources.displayMetrics.widthPixels-a.dp(24f),a.dp(440f)),ViewGroup.LayoutParams.WRAP_CONTENT)}
    }
    fun plain(label:String,color:Int):Button=Button(a).apply{text=label;setAllCaps(false);setTextColor(MarketActivityShell.WHITE);minHeight=a.dp(48f);background=a.bg(color,12)}
    fun incoming(r:JSONObject){
        id=r.optString("id");thread=r.optString("thread_id");caller=false;row=r;state="incoming";deadline=SystemClock.elapsedRealtime()+HumanCallPolicy.duration(r,"ring_until")
        val known=if(a.admin())SellerInboxPolicy.find(a.sellerThreads,thread) else null
        show(if(a.admin())if(known==null)"Incoming customer call" else known.optString("buyer_name")+" is calling" else "SalesSathi is calling","Internet voice call · no recording")
        status?.text="Incoming call… · sound follows device settings";positive?.apply{visibility=View.VISIBLE;setOnClickListener{permission()}};end?.text="Decline";ring(false)
    }
    fun ring(outgoing:Boolean){if(tone!=null&&outgoingTone==outgoing)return;silence();outgoingTone=outgoing;try{tone=ToneGenerator(AudioManager.STREAM_RING,65);main.post(ringCycle)}catch(_:Exception){tone=null}}
    @JvmField val ringCycle:Runnable=object:Runnable{
        override fun run(){val t=tone?:return;try{t.startTone(if(outgoingTone)ToneGenerator.TONE_SUP_RINGTONE else ToneGenerator.TONE_CDMA_ALERT_CALL_GUARD,900)}catch(_:Exception){};main.postDelayed(this,2400)}
    }
    fun silence(){main.removeCallbacks(ringCycle);val t=tone;if(t!=null)try{t.stopTone();t.release()}catch(_:Exception){};tone=null}
    fun interface Done{fun accept(v:Any?)}
    fun interface Fail{fun accept(e:Exception)}
    fun rpc(work:Callable<Any?>,ok:Done,err:Fail){
        if(inFlight)return;inFlight=true;val g=generation;val expected=owner
        try{a.net.execute{
            try{val value=work.call();main.post{if(!same(g)||expected!=owner)return@post;inFlight=false;try{ok.accept(value)}catch(_:Throwable){if(active())failAudio("CALLBACK_ERROR","Call callback could not complete.")}}}
            catch(e:Exception){main.post{if(!same(g)||expected!=owner)return@post;inFlight=false;if(!a.requireApi().hasSession()){a.invalidateRevokedSession();return@post};err.accept(e)}}
        }}catch(e:Exception){inFlight=false;err.accept(e)}
    }
    fun action(kind:String,desc:JSONObject?,done:Done,fail:Fail){val call=id;val d=device;rpc({a.requireApi().rpc("market_human_call_action",Api.obj("p_id",call,"p_device",d,"p_action",kind,"p_description",desc),true)},done,fail)}
    fun poll(){
        val call=id;val d=device
        rpc({a.requireApi().rpc("market_human_call_poll",Api.obj("p_id",call,"p_device",d),true)},Done{value->
            failures=0;val r=`object`(value);val ci=id
            if(ci==null){if(a.resumed&&r!=null&&HumanCallPolicy.incoming(r,role)&&!ignored.contains(r.optString("id")))incoming(r);return@Done}
            if(r==null||!HumanCallPolicy.exact(r,ci,thread)){finish(null,"Call no longer available.",true);return@Done};sync(r)
        },Fail{if(id!=null){failures++;if(failures>=3)finish("disconnect","Connection lost.",true)}})
    }
    fun sync(r:JSONObject){
        row=r;val phase=r.optString("phase");deadline=SystemClock.elapsedRealtime()+HumanCallPolicy.duration(r,"ring_until")
        if(phase=="ended"){finish(null,"Call "+r.optString("outcome","ended").replace('_',' ')+".",true);return}
        if(phase=="ringing"){
            if(caller){state="ringing";ring(true);status?.text="Ringing…"
                if(HumanCallPolicy.fallback(r,role)){silence();state="fallback";status?.text="No human answered. Native AI voice not enabled."
                    action("fallback",null,Done{v->
                        val x=`object`(v)
                        if(x!=null&&x.optString("phase")=="ai"){
                            val ci=id
                            if(NativeAiVoice.APPROVED&&adultConsent&&x.optBoolean("mine")&&ci!=null){state="ai-live";val next=NativeAiVoice(a,this,ci,device,sharedConsent);ai=next;next.start(true)}
                            else finish("ai_unavailable","No human answered. Native AI endpoint not enabled; use text Inbox.",true)
                        }else if(x!=null)sync(x)else finish("disconnect","No answer.",true)
                    },Fail{state="ringing"})
                }
            }else if(!HumanCallPolicy.incoming(r,role))finish(null,"Call no longer ringing.",true)
            return
        }
        if(phase=="ai"){finish(if(r.optBoolean("mine"))"ai_unavailable" else null,"No human answered. Native AI voice is not yet enabled.",true);return}
        val ci=id
        if(ci==null||!HumanCallPolicy.winner(r,ci)){finish(null,"Another device answered.",true);return}
        silence();state="human";if(connectedAt>0)updateAudioStatus()else status?.text="Connecting human call…"
        if(pc==null)startPeer()
        if(pc!=null&&!remoteSet){val kind=if(caller)"answer" else "offer";val d=r.optJSONObject(kind);if(d!=null&&HumanCallPolicy.description(d,kind)){remoteSet=true;setRemote(d)}}
    }
    fun startPeer(){
        try{
            if(a.checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED)throw SecurityException("Mic denied")
            val g=generation;connectDeadline=SystemClock.elapsedRealtime()+45000;stage("NETWORK")
            if(a.checkSelfPermission(Manifest.permission.ACCESS_NETWORK_STATE)!=PackageManager.PERMISSION_GRANTED){failAudio("NETWORK_PERMISSION","Network-state permission missing");return}
            val cm=a.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
            if(cm==null||cm.activeNetwork==null){failAudio("NETWORK_UNAVAILABLE","No active internet connection");return}
            cm.getNetworkCapabilities(cm.activeNetwork);cm.allNetworks;stage("RTC_INIT")
            if(!rtcInitialized){PeerConnectionFactory.initialize(PeerConnectionFactory.InitializationOptions.builder(a.applicationContext).createInitializationOptions());rtcInitialized=true}
            stage("ADM")
            val module=JavaAudioDeviceModule.builder(a.applicationContext).setAudioSource(MediaRecorder.AudioSource.VOICE_COMMUNICATION)
                .setAudioRecordErrorCallback(object:JavaAudioDeviceModule.AudioRecordErrorCallback{
                    override fun onWebRtcAudioRecordInitError(e:String){audioError(g,"MIC_INIT")}
                    override fun onWebRtcAudioRecordStartError(c:JavaAudioDeviceModule.AudioRecordStartErrorCode,e:String){audioError(g,"MIC_START")}
                    override fun onWebRtcAudioRecordError(e:String){audioError(g,"MIC_ERROR")}
                })
                .setAudioTrackErrorCallback(object:JavaAudioDeviceModule.AudioTrackErrorCallback{
                    override fun onWebRtcAudioTrackInitError(e:String){audioError(g,"PLAY_INIT")}
                    override fun onWebRtcAudioTrackStartError(c:JavaAudioDeviceModule.AudioTrackStartErrorCode,e:String){audioError(g,"PLAY_START")}
                    override fun onWebRtcAudioTrackError(e:String){audioError(g,"PLAY_ERROR")}
                })
                .setAudioRecordStateCallback(object:JavaAudioDeviceModule.AudioRecordStateCallback{
                    override fun onWebRtcAudioRecordStart(){audioEvent(g,"RECORD",true,true)}
                    override fun onWebRtcAudioRecordStop(){audioEvent(g,"RECORD",false,true)}
                })
                .setAudioTrackStateCallback(object:JavaAudioDeviceModule.AudioTrackStateCallback{
                    override fun onWebRtcAudioTrackStart(){audioEvent(g,"PLAYOUT",true,false)}
                    override fun onWebRtcAudioTrackStop(){audioEvent(g,"PLAYOUT",false,false)}
                }).createAudioDeviceModule()
            adm=module;stage("FACTORY")
            val f=PeerConnectionFactory.builder().setAudioDeviceModule(module).createPeerConnectionFactory()?:throw IllegalStateException("Peer factory unavailable")
            factory=f;audioRoute.begin();stage("PEER")
            val cfg=PeerConnection.RTCConfiguration(listOf(PeerConnection.IceServer.builder("stun:stun.cloudflare.com:3478").createIceServer()));cfg.sdpSemantics=PeerConnection.SdpSemantics.UNIFIED_PLAN
            val peer=f.createPeerConnection(cfg,object:PeerConnection.Observer{
                override fun onSignalingChange(s:PeerConnection.SignalingState){}
                override fun onIceConnectionChange(s:PeerConnection.IceConnectionState){main.post{guarded(g,"CALLBACK_ERROR"){
                    when(s){
                        PeerConnection.IceConnectionState.CONNECTED,PeerConnection.IceConnectionState.COMPLETED->{disconnectedAt=0;stage("ICE");audioRoute.media(true);if(connectedAt==0L){connectedAt=SystemClock.elapsedRealtime();status?.text="Peer connected · checking incoming audio";mute?.visibility=View.VISIBLE}}
                        PeerConnection.IceConnectionState.DISCONNECTED->{disconnectedAt=SystemClock.elapsedRealtime();audioRoute.media(false);status?.text="Network disconnected…"}
                        PeerConnection.IceConnectionState.FAILED->failAudio("ICE_TIMEOUT","Could not connect across networks.")
                        else->{}
                    }
                }}}
                override fun onIceConnectionReceivingChange(x:Boolean){}
                override fun onIceGatheringChange(s:PeerConnection.IceGatheringState){if(s==PeerConnection.IceGatheringState.COMPLETE)main.post{guarded(g,"SDP_ERROR"){sendLocal()}}}
                override fun onIceCandidate(c:IceCandidate){}
                override fun onIceCandidatesRemoved(c:Array<IceCandidate>){}
                override fun onAddStream(s:MediaStream){}
                override fun onRemoveStream(s:MediaStream){}
                override fun onDataChannel(d:DataChannel){main.post{guarded(g,"CALLBACK_ERROR"){d.close()}}}
                override fun onRenegotiationNeeded(){}
                override fun onAddTrack(r:RtpReceiver,streams:Array<MediaStream>){}
            })?:throw IllegalStateException("Peer unavailable")
            pc=peer;stage("TRACK")
            val src=f.createAudioSource(MediaConstraints());source=src;val audio=f.createAudioTrack("salessathi-audio",src);track=audio;audio.setEnabled(true)
            if(peer.addTrack(audio,listOf("salessathi-audio"))==null)throw IllegalStateException("Audio sender unavailable")
            peer.setAudioRecording(true);peer.setAudioPlayout(true)
            if(caller){stage("OFFER");peer.createOffer(Sdp(g,true),MediaConstraints())}
        }catch(_:SecurityException){failAudio("NETWORK_PERMISSION","Android denied an audio or network permission.")}
        catch(_:Throwable){val failed=diagnosticCode;finish("disconnect","Native audio could not initialize at QA "+failed+". Use text Inbox.",true)}
    }
    fun setRemote(d:JSONObject){
        val g=generation;try{stage("REMOTE_SDP");pc?.setRemoteDescription(Sdp(g,false),SessionDescription(SessionDescription.Type.fromCanonicalForm(d.optString("type")),d.optString("sdp")))}catch(_:Throwable){failAudio("SDP_ERROR","Session description rejected.")}
    }
    inner class Sdp(@JvmField val g:Long,@JvmField val making:Boolean):SdpObserver{
        override fun onCreateSuccess(s:SessionDescription){main.post{guarded(g,"SDP_ERROR"){stage("LOCAL_SDP");local=s;pc?.setLocalDescription(Sdp(g,true),s)}}}
        override fun onSetSuccess(){main.post{guarded(g,"SDP_ERROR"){
            if(making){stage("GATHER");localReadyAt=SystemClock.elapsedRealtime()+10000;if(pc?.iceGatheringState()==PeerConnection.IceGatheringState.COMPLETE)sendLocal();main.postDelayed({guarded(g,"SDP_ERROR"){sendLocal()}},10000)}
            else if(!caller){stage("ANSWER");pc?.createAnswer(Sdp(g,true),MediaConstraints())}
        }}}
        override fun onCreateFailure(e:String){main.post{if(same(g)&&pc!=null)failAudio("SDP_ERROR","Unable to negotiate audio.")}}
        override fun onSetFailure(e:String){onCreateFailure(e)}
    }
    fun sendLocal(){
        val peer=pc?:return;if(localSent||inFlight||local==null||localReadyAt==0L)return
        try{
            if(frozenLocal==null){
                val ready=peer.iceGatheringState()==PeerConnection.IceGatheringState.COMPLETE
                if(!ready&&SystemClock.elapsedRealtime()<localReadyAt)return
                val d=peer.localDescription?:return;val type=if(caller)"offer" else "answer";val sig=Api.obj("type",type,"sdp",d.description)
                if(!HumanCallPolicy.description(sig,type)){failAudio("SDP_ERROR","Invalid audio-only session.");return}
                if(!CallDiagnosticPolicy.candidate(d.description)){failAudio("ICE_TIMEOUT","No network candidate collected. Retry on another network.");return}
                frozenLocal=sig
            }
            stage("SIGNAL");localSent=true;val type=if(caller)"offer" else "answer";action(type,frozenLocal,Done{v->`object`(v)?.let{sync(it)}},Fail{localSent=false})
        }catch(_:Throwable){failAudio("SDP_ERROR","Could not publish audio session.")}
    }
    fun audioStats(){
        val peer=pc?:return;if(statsPending)return;val g=generation;statsPending=true
        try{peer.getStats{r->main.post{guarded(g,"CALLBACK_ERROR"){
            statsPending=false
            for(st in r.statsMap.values)if(CallDiagnosticPolicy.packets(st.members,st.type)){if(st.type=="inbound-rtp")inPackets=true else if(st.type=="outbound-rtp")outPackets=true}
            if(inPackets&&outPackets)stage("PACKETS");updateAudioStatus()
        }}}}catch(_:Throwable){statsPending=false}
    }
    @JvmField val tick:Runnable=object:Runnable{
        override fun run(){
            if(a.isDestroyed||!a.resumed)return
            if(!a.signed()||!a.requireApi().hasSession()){if(active())localFinish(false);a.invalidateRevokedSession();main.postDelayed(this,1000);return}
            resetIdentity()
            if(active()&&dialog!=null){val n=SystemClock.elapsedRealtime();val secs=if(connectedAt>0)maxOf(0L,(n-connectedAt)/1000) else maxOf(0L,(deadline-n+999)/1000);clock?.text=String.format(Locale.US,"%02d:%02d",secs/60,secs%60)}
            if(audioRoute.running)try{audioRoute.refresh()}catch(_:Throwable){failAudio("ROUTE_ERROR","Android audio route unavailable.")}
            if(pc!=null&&connectedAt==0L&&SystemClock.elapsedRealtime()>connectDeadline)failAudio("ICE_TIMEOUT","Could not connect across these networks.")
            if(disconnectedAt>0&&SystemClock.elapsedRealtime()-disconnectedAt>5000)finish("disconnect","Connection lost.",true)
            if(available()&&!a.busy&&!inFlight&&!waitingPermission&&state !in setOf("ready","starting","closed","ai-live")){
                if(pc!=null&&local!=null&&!localSent&&localReadyAt>0)guarded(generation,"SDP_ERROR"){sendLocal()}
                if(connectedAt>0&&inPackets&&outPackets&&recStarted&&playStarted&&!connectedSent&&!inFlight){connectedSent=true;action("connected",null,Done{},Fail{connectedSent=false})}
                if(connectedAt>0)audioStats();if(!inFlight)poll()
            }
            main.postDelayed(this,if(active())1000 else 2000)
        }
    }
    fun finish(action:String?,message:String,showEnd:Boolean){
        val ci=id;val d=device;val account=owner;val allowed=ci!=null&&a.signed()&&identity()==account
        ai?.stop(if(action=="disconnect")"disconnected" else "user_ended");ai=null;localFinish(showEnd)
        if(showEnd&&dialog!=null){status?.text=message;end?.apply{text="Close";setOnClickListener{localFinish(false)}}}
        if(allowed&&action!=null)try{a.net.execute{try{if(a.requireApi().hasSession()&&account==identity())a.requireApi().rpc("market_human_call_action",Api.obj("p_id",ci,"p_device",d,"p_action",action,"p_description",null),true)}catch(_:Exception){}}}catch(_:Exception){}
    }
    fun localFinish(retainDialog:Boolean){
        closing=true;ai?.stop("user_ended");ai=null;adultBox=null;sharedBox=null;adultConsent=false;sharedConsent=false
        generation++;inFlight=false;waitingPermission=false;permissionAccepted=false;silence()
        try{track?.setEnabled(false)}catch(_:Throwable){};try{pc?.let{it.close();it.dispose()}}catch(_:Throwable){};pc=null
        try{track?.dispose()}catch(_:Throwable){};track=null;try{source?.dispose()}catch(_:Throwable){};source=null;disposeFactory();try{audioRoute.stop()}catch(_:Throwable){}
        id=null;thread=null;row=null;local=null;frozenLocal=null;recStarted=false;playStarted=false;inPackets=false;outPackets=false;localSent=false;remoteSet=false;connectedSent=false;muted=false;statsPending=false
        connectedAt=0;disconnectedAt=0;connectDeadline=0;deadline=0;localReadyAt=0;failures=0;state=if(retainDialog)"closed" else "idle"
        if(retainDialog&&dialog!=null){positive?.visibility=View.GONE;mute?.visibility=View.GONE;routeControls?.visibility=View.GONE;routeStatus?.visibility=View.GONE}
        else if(dialog!=null){dialog?.dismiss();dialog=null}
        diagnostics.end();lastDiagnostic="";closing=false
    }
}
