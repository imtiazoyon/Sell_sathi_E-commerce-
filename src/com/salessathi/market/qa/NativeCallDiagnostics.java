package com.salessathi.market.qa;
import android.content.*;
/** Local fixed stage code only. No identities, SDP, audio, exceptions, timestamps or remote logs. */
final class NativeCallDiagnostics {
 final SharedPreferences p;
 NativeCallDiagnostics(Context c){p=c.getSharedPreferences("call_qa_stage_v1",Context.MODE_PRIVATE);}
 String interrupted(){if(!p.getBoolean("active",false))return "";String v=CallDiagnosticPolicy.code(p.getString("stage","CALLBACK_ERROR"));end();return v;}
 void stage(String code){p.edit().putBoolean("active",true).putString("stage",CallDiagnosticPolicy.code(code)).commit();}
 void end(){p.edit().clear().commit();}
}
