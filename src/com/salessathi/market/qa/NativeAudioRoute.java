package com.salessathi.market.qa;
import android.annotation.TargetApi;
import android.content.Context;
import android.media.*;
import android.os.*;
import java.util.List;

/** One communication-route owner shared by human and candidate AI calls. */
final class NativeAudioRoute{
 final MainActivity a;final Handler main=new Handler(Looper.getMainLooper());final Runnable changed;
 AudioManager manager;PowerManager power;PowerManager.WakeLock proximity;AudioDeviceCallback callback;Modern modern;
 boolean running=false,mediaActive=false,priorSpeaker=false,confirmed=false,hasEarpiece=false,hasSpeaker=false,proxAvailable=false;
 int priorMode=AudioManager.MODE_NORMAL,actual=AudioRoutePolicy.UNKNOWN,requested=AudioRoutePolicy.UNKNOWN;
 String requestStatus="";
 NativeAudioRoute(MainActivity a,Runnable changed){this.a=a;this.changed=changed;}
 void begin(){if(running)return;manager=(AudioManager)a.getSystemService(Context.AUDIO_SERVICE);power=(PowerManager)a.getSystemService(Context.POWER_SERVICE);if(manager==null)return;
  try{priorMode=manager.getMode();priorSpeaker=manager.isSpeakerphoneOn();manager.setMode(AudioManager.MODE_IN_COMMUNICATION);running=true;
   android.hardware.SensorManager sensors=(android.hardware.SensorManager)a.getSystemService(Context.SENSOR_SERVICE);proxAvailable=power!=null&&sensors!=null&&sensors.getDefaultSensor(android.hardware.Sensor.TYPE_PROXIMITY)!=null&&power.isWakeLockLevelSupported(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK);
   if(Build.VERSION.SDK_INT>=31){modern=new Modern(manager,this::refresh,a);modern.listen();}
   callback=new AudioDeviceCallback(){@Override public void onAudioDevicesAdded(AudioDeviceInfo[] d){refresh();}@Override public void onAudioDevicesRemoved(AudioDeviceInfo[] d){refresh();}};
   manager.registerAudioDeviceCallback(callback,main);refresh();
  }catch(Exception e){requestStatus="Audio route setup unavailable";refresh();}
 }
 void media(boolean active){mediaActive=active;refresh();}
 void refresh(){if(!running||manager==null){releaseProximity();return;}int old=actual;boolean verified=false;hasEarpiece=false;hasSpeaker=false;
  try{if(modern!=null){List<AudioDeviceInfo> available=modern.available();for(AudioDeviceInfo d:available){int kind=kind(d.getType());hasSpeaker|=kind==AudioRoutePolicy.SPEAKER;hasEarpiece|=kind==AudioRoutePolicy.EARPIECE;}
      AudioDeviceInfo selected=modern.current();actual=selected==null?AudioRoutePolicy.UNKNOWN:kind(selected.getType());verified=selected!=null;
    }else{for(AudioDeviceInfo d:manager.getDevices(AudioManager.GET_DEVICES_OUTPUTS)){int k=kind(d.getType());hasSpeaker|=k==AudioRoutePolicy.SPEAKER;hasEarpiece|=k==AudioRoutePolicy.EARPIECE;}
     // Old public API reports speakerphone state, not a verified communication device.
     // Never infer a handset earpiece or trigger proximity from speakerphone=false.
     actual=manager.isSpeakerphoneOn()?AudioRoutePolicy.SPEAKER:AudioRoutePolicy.UNKNOWN;verified=false;
    }
  }catch(SecurityException e){actual=AudioRoutePolicy.UNKNOWN;verified=false;}catch(Exception e){actual=AudioRoutePolicy.UNKNOWN;verified=false;}
  confirmed=verified;if(requested!=AudioRoutePolicy.UNKNOWN&&AudioRoutePolicy.success(requested,actual,confirmed))requestStatus="";
  if(old!=actual&&requested!=AudioRoutePolicy.UNKNOWN&&!AudioRoutePolicy.success(requested,actual,confirmed)&&modern!=null)requestStatus="Route changed by Android · verify current output";
  updateProximity();changed.run();
 }
 void select(int route){if(!running||manager==null||!a.resumed)return;releaseProximity();requested=route;
  if(route!=AudioRoutePolicy.UNKNOWN&&((route==AudioRoutePolicy.SPEAKER&&!hasSpeaker)||(route==AudioRoutePolicy.EARPIECE&&!hasEarpiece))){requestStatus="Requested handset output unsupported";refresh();return;}
  try{if(modern!=null){if(route==AudioRoutePolicy.UNKNOWN){modern.clear();requestStatus="System route selected";}else{AudioDeviceInfo match=null;for(AudioDeviceInfo d:modern.available())if(kind(d.getType())==route){match=d;break;}
     boolean accepted=match!=null&&modern.select(match);requestStatus=accepted?"Waiting for Android route confirmation":"Android refused this output; using current device route";}}
    else{if(route==AudioRoutePolicy.SPEAKER){manager.setSpeakerphoneOn(true);requestStatus="Speaker requested · legacy route unverified";}else if(route==AudioRoutePolicy.EARPIECE){manager.setSpeakerphoneOn(false);requestStatus="Earpiece requested · legacy route unverified";}else{manager.setSpeakerphoneOn(priorSpeaker);requestStatus="System default · legacy route unverified";}}
  }catch(SecurityException e){requestStatus="Route permission unavailable";}catch(Exception e){requestStatus="Output change unavailable";}
  refresh();main.postDelayed(()->{if(running)refresh();},250);
 }
 void updateProximity(){boolean allow=AudioRoutePolicy.proximity(mediaActive,a.resumed,proxAvailable,confirmed,actual)&&requested!=AudioRoutePolicy.SPEAKER;
  if(!allow){releaseProximity();return;}
  try{if(proximity==null){proximity=power.newWakeLock(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK,"SalesSathiMarket:call-proximity");proximity.setReferenceCounted(false);}if(!proximity.isHeld())proximity.acquire(310000L);}
  catch(Exception e){proxAvailable=false;releaseProximity();}
 }
 void releaseProximity(){if(proximity!=null){try{if(proximity.isHeld())proximity.release();}catch(Exception ignored){}proximity=null;}}
 String status(){String route=AudioRoutePolicy.label(actual,confirmed);if(!confirmed&&actual==AudioRoutePolicy.SPEAKER)route="Speakerphone setting enabled · physical route unverified";return route+(requestStatus.isEmpty()?"":" · "+requestStatus)+(confirmed&&actual==AudioRoutePolicy.EARPIECE&&mediaActive&&proxAvailable?" · Proximity enabled":"");}
 void stop(){mediaActive=false;releaseProximity();boolean wasRunning=running;running=false;main.removeCallbacksAndMessages(null);if(manager!=null){if(callback!=null)try{manager.unregisterAudioDeviceCallback(callback);}catch(Exception ignored){}callback=null;
    if(modern!=null){try{modern.stop();}catch(Exception ignored){}try{modern.clear();}catch(Exception ignored){}modern=null;}else if(wasRunning)try{manager.setSpeakerphoneOn(priorSpeaker);}catch(Exception ignored){}
    if(wasRunning)try{manager.setMode(priorMode);}catch(Exception ignored){}}
  manager=null;power=null;confirmed=false;actual=requested=AudioRoutePolicy.UNKNOWN;hasEarpiece=hasSpeaker=proxAvailable=false;requestStatus="";changed.run();
 }
 static int kind(int t){switch(t){case AudioDeviceInfo.TYPE_BUILTIN_EARPIECE:return AudioRoutePolicy.EARPIECE;case AudioDeviceInfo.TYPE_BUILTIN_SPEAKER:return AudioRoutePolicy.SPEAKER;case AudioDeviceInfo.TYPE_WIRED_HEADPHONES:case AudioDeviceInfo.TYPE_WIRED_HEADSET:return AudioRoutePolicy.WIRED;case AudioDeviceInfo.TYPE_BLUETOOTH_SCO:case AudioDeviceInfo.TYPE_BLUETOOTH_A2DP:case AudioDeviceInfo.TYPE_BLE_HEADSET:case AudioDeviceInfo.TYPE_BLE_SPEAKER:case AudioDeviceInfo.TYPE_HEARING_AID:return AudioRoutePolicy.BLUETOOTH;case AudioDeviceInfo.TYPE_USB_HEADSET:case AudioDeviceInfo.TYPE_USB_DEVICE:case AudioDeviceInfo.TYPE_USB_ACCESSORY:return AudioRoutePolicy.USB;default:return AudioRoutePolicy.OTHER;}}
 @TargetApi(31) static final class Modern{
  final AudioManager manager;final AudioManager.OnCommunicationDeviceChangedListener listener;final Context app;
  Modern(AudioManager m,Runnable action,Context a){manager=m;app=a;listener=device->action.run();}
  void listen(){manager.addOnCommunicationDeviceChangedListener(app.getMainExecutor(),listener);}
  void stop(){manager.removeOnCommunicationDeviceChangedListener(listener);}
  List<AudioDeviceInfo> available(){return manager.getAvailableCommunicationDevices();}
  AudioDeviceInfo current(){return manager.getCommunicationDevice();}
  boolean select(AudioDeviceInfo d){return manager.setCommunicationDevice(d);}
  void clear(){manager.clearCommunicationDevice();}
 }
}
