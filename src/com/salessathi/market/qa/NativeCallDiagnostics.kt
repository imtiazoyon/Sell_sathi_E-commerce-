package com.salessathi.market.qa
import android.content.Context
import android.content.SharedPreferences
/** Local fixed stage code only. No identities, SDP, audio, exceptions, timestamps or remote logs. */
class NativeCallDiagnostics(c:Context) {
    @JvmField val p:SharedPreferences=c.getSharedPreferences("call_qa_stage_v1",Context.MODE_PRIVATE)
    fun interrupted():String{if(!p.getBoolean("active",false))return "";val value=CallDiagnosticPolicy.code(p.getString("stage","CALLBACK_ERROR"));end();return value}
    fun stage(code:String){p.edit().putBoolean("active",true).putString("stage",CallDiagnosticPolicy.code(code)).commit()}
    fun end(){p.edit().clear().commit()}
}
