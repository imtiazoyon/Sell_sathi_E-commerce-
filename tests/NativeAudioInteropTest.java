package com.salessathi.market.qa;
import android.media.AudioDeviceInfo;
public final class NativeAudioInteropTest {
  static void same(int device,int expected){if(NativeAudioRoute.kind(device)!=expected)throw new AssertionError("Route classification "+device);}
  public static void main(String[] args){
    same(AudioDeviceInfo.TYPE_BUILTIN_EARPIECE,AudioRoutePolicy.EARPIECE);
    same(AudioDeviceInfo.TYPE_BUILTIN_SPEAKER,AudioRoutePolicy.SPEAKER);
    same(AudioDeviceInfo.TYPE_WIRED_HEADSET,AudioRoutePolicy.WIRED);
    same(AudioDeviceInfo.TYPE_BLUETOOTH_SCO,AudioRoutePolicy.BLUETOOTH);
    same(AudioDeviceInfo.TYPE_USB_HEADSET,AudioRoutePolicy.USB);
    same(-100,AudioRoutePolicy.OTHER);
    if(AudioRoutePolicy.proximity(true,true,true,false,AudioRoutePolicy.EARPIECE)||AudioRoutePolicy.proximity(true,true,true,true,AudioRoutePolicy.SPEAKER))throw new AssertionError("Unverified/speaker proximity");
    System.out.println("PASS actual Kotlin Android route type classification and verified-earpiece-only proximity policy.");
  }
}
