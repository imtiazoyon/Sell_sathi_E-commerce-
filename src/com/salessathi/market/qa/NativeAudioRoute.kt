package com.salessathi.market.qa

import android.annotation.TargetApi
import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorManager
import android.media.*
import android.os.*

/** One communication-route owner shared by human and candidate AI calls. */
class NativeAudioRoute(@JvmField val a:MainActivity,@JvmField val changed:Runnable) {
    @JvmField val main=Handler(Looper.getMainLooper())
    @JvmField var manager:AudioManager?=null
    @JvmField var power:PowerManager?=null
    @JvmField var proximity:PowerManager.WakeLock?=null
    @JvmField var callback:AudioDeviceCallback?=null
    @JvmField var modern:Modern?=null
    @JvmField var running=false
    @JvmField var mediaActive=false
    @JvmField var priorSpeaker=false
    @JvmField var confirmed=false
    @JvmField var hasEarpiece=false
    @JvmField var hasSpeaker=false
    @JvmField var proxAvailable=false
    @JvmField var priorMode=AudioManager.MODE_NORMAL
    @JvmField var actual=AudioRoutePolicy.UNKNOWN
    @JvmField var requested=AudioRoutePolicy.UNKNOWN
    @JvmField var requestStatus=""
    private fun foreground()=a.resumed
    @Suppress("DEPRECATION")
    fun begin(){
        if(running)return
        val m=a.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        manager=m;power=a.getSystemService(Context.POWER_SERVICE) as? PowerManager
        if(m==null)return
        try{
            priorMode=m.mode;priorSpeaker=m.isSpeakerphoneOn;m.mode=AudioManager.MODE_IN_COMMUNICATION;running=true
            val sensors=a.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
            proxAvailable=power!=null&&sensors?.getDefaultSensor(Sensor.TYPE_PROXIMITY)!=null&&power?.isWakeLockLevelSupported(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK)==true
            if(Build.VERSION.SDK_INT>=31){val current=Modern(m,Runnable{refresh()},a);modern=current;current.listen()}
            val listener=object:AudioDeviceCallback(){
                override fun onAudioDevicesAdded(d:Array<AudioDeviceInfo>){refresh()}
                override fun onAudioDevicesRemoved(d:Array<AudioDeviceInfo>){refresh()}
            }
            callback=listener;m.registerAudioDeviceCallback(listener,main);refresh()
        }catch(_:Exception){requestStatus="Audio route setup unavailable";refresh()}
    }
    fun media(active:Boolean){mediaActive=active;refresh()}
    @Suppress("DEPRECATION")
    fun refresh(){
        val m=manager
        if(!running||m==null){releaseProximity();return}
        val old=actual
        var verified=false;hasEarpiece=false;hasSpeaker=false
        try{
            val route=modern
            if(route!=null){
                for(d in route.available()){val k=kind(d.type);hasSpeaker=hasSpeaker||k==AudioRoutePolicy.SPEAKER;hasEarpiece=hasEarpiece||k==AudioRoutePolicy.EARPIECE}
                val selected=route.current();actual=if(selected==null)AudioRoutePolicy.UNKNOWN else kind(selected.type);verified=selected!=null
            }else{
                for(d in m.getDevices(AudioManager.GET_DEVICES_OUTPUTS)){val k=kind(d.type);hasSpeaker=hasSpeaker||k==AudioRoutePolicy.SPEAKER;hasEarpiece=hasEarpiece||k==AudioRoutePolicy.EARPIECE}
                // Legacy speakerphone flag never proves a physical earpiece or speaker route.
                actual=if(m.isSpeakerphoneOn)AudioRoutePolicy.SPEAKER else AudioRoutePolicy.UNKNOWN
            }
        }catch(_:Exception){actual=AudioRoutePolicy.UNKNOWN;verified=false}
        confirmed=verified
        if(requested!=AudioRoutePolicy.UNKNOWN&&AudioRoutePolicy.success(requested,actual,confirmed))requestStatus=""
        if(old!=actual&&requested!=AudioRoutePolicy.UNKNOWN&&!AudioRoutePolicy.success(requested,actual,confirmed)&&modern!=null)requestStatus="Route changed by Android · verify current output"
        updateProximity();changed.run()
    }
    @Suppress("DEPRECATION")
    fun select(route:Int){
        val m=manager
        if(!running||m==null||!foreground())return
        releaseProximity();requested=route
        if(route!=AudioRoutePolicy.UNKNOWN&&((route==AudioRoutePolicy.SPEAKER&&!hasSpeaker)||(route==AudioRoutePolicy.EARPIECE&&!hasEarpiece))){requestStatus="Requested handset output unsupported";refresh();return}
        try{
            val current=modern
            if(current!=null){
                if(route==AudioRoutePolicy.UNKNOWN){current.clear();requestStatus="System route selected"}
                else{
                    val match=current.available().firstOrNull{kind(it.type)==route}
                    val accepted=match!=null&&current.select(match)
                    requestStatus=if(accepted)"Waiting for Android route confirmation" else "Android refused this output; using current device route"
                }
            }else when(route){
                AudioRoutePolicy.SPEAKER->{m.isSpeakerphoneOn=true;requestStatus="Speaker requested · legacy route unverified"}
                AudioRoutePolicy.EARPIECE->{m.isSpeakerphoneOn=false;requestStatus="Earpiece requested · legacy route unverified"}
                else->{m.isSpeakerphoneOn=priorSpeaker;requestStatus="System default · legacy route unverified"}
            }
        }catch(_:SecurityException){requestStatus="Route permission unavailable"}catch(_:Exception){requestStatus="Output change unavailable"}
        refresh();main.postDelayed({if(running)refresh()},250)
    }
    fun updateProximity(){
        val allow=AudioRoutePolicy.proximity(mediaActive,foreground(),proxAvailable,confirmed,actual)&&requested!=AudioRoutePolicy.SPEAKER
        if(!allow){releaseProximity();return}
        try{
            var lock=proximity
            if(lock==null){lock=power?.newWakeLock(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK,"SalesSathiMarket:call-proximity")?:throw IllegalStateException("Proximity unavailable");lock.setReferenceCounted(false);proximity=lock}
            if(!lock.isHeld)lock.acquire(310000L)
        }catch(_:Exception){proxAvailable=false;releaseProximity()}
    }
    fun releaseProximity(){
        val lock=proximity
        if(lock!=null){try{if(lock.isHeld)lock.release()}catch(_:Exception){};proximity=null}
    }
    fun status():String {
        val route=if(!confirmed&&actual==AudioRoutePolicy.SPEAKER)"Speakerphone setting enabled · physical route unverified" else AudioRoutePolicy.label(actual,confirmed)
        return route+(if(requestStatus.isEmpty())"" else " · "+requestStatus)+(if(confirmed&&actual==AudioRoutePolicy.EARPIECE&&mediaActive&&proxAvailable)" · Proximity enabled" else "")
    }
    @Suppress("DEPRECATION")
    fun stop(){
        mediaActive=false;releaseProximity();val wasRunning=running;running=false;main.removeCallbacksAndMessages(null)
        val m=manager
        if(m!=null){
            callback?.let{try{m.unregisterAudioDeviceCallback(it)}catch(_:Exception){}};callback=null
            val current=modern
            if(current!=null){try{current.stop()}catch(_:Exception){};try{current.clear()}catch(_:Exception){};modern=null}
            else if(wasRunning)try{m.isSpeakerphoneOn=priorSpeaker}catch(_:Exception){}
            if(wasRunning)try{m.mode=priorMode}catch(_:Exception){}
        }
        manager=null;power=null;confirmed=false;actual=AudioRoutePolicy.UNKNOWN;requested=AudioRoutePolicy.UNKNOWN;hasEarpiece=false;hasSpeaker=false;proxAvailable=false;requestStatus="";changed.run()
    }
    companion object{
        @JvmStatic fun kind(t:Int):Int=when(t){
            AudioDeviceInfo.TYPE_BUILTIN_EARPIECE->AudioRoutePolicy.EARPIECE
            AudioDeviceInfo.TYPE_BUILTIN_SPEAKER->AudioRoutePolicy.SPEAKER
            AudioDeviceInfo.TYPE_WIRED_HEADPHONES,AudioDeviceInfo.TYPE_WIRED_HEADSET->AudioRoutePolicy.WIRED
            AudioDeviceInfo.TYPE_BLUETOOTH_SCO,AudioDeviceInfo.TYPE_BLUETOOTH_A2DP,AudioDeviceInfo.TYPE_BLE_HEADSET,AudioDeviceInfo.TYPE_BLE_SPEAKER,AudioDeviceInfo.TYPE_HEARING_AID->AudioRoutePolicy.BLUETOOTH
            AudioDeviceInfo.TYPE_USB_HEADSET,AudioDeviceInfo.TYPE_USB_DEVICE,AudioDeviceInfo.TYPE_USB_ACCESSORY->AudioRoutePolicy.USB
            else->AudioRoutePolicy.OTHER
        }
    }
    @TargetApi(31)
    class Modern(@JvmField val manager:AudioManager,action:Runnable,@JvmField val app:Context){
        @JvmField val listener=AudioManager.OnCommunicationDeviceChangedListener{action.run()}
        fun listen(){manager.addOnCommunicationDeviceChangedListener(app.mainExecutor,listener)}
        fun stop(){manager.removeOnCommunicationDeviceChangedListener(listener)}
        fun available():List<AudioDeviceInfo> = manager.availableCommunicationDevices
        fun current():AudioDeviceInfo?=manager.communicationDevice
        fun select(d:AudioDeviceInfo):Boolean=manager.setCommunicationDevice(d)
        fun clear(){manager.clearCommunicationDevice()}
    }
}
