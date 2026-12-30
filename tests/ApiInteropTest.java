package com.salessathi.market.qa;
import org.json.JSONObject;
import java.io.IOException;

public final class ApiInteropTest {
    public static void main(String[] args)throws Exception{
        if(Api.RPC.size()!=29||!Api.RPC.contains("market_human_call_create")||!Api.RPC.contains("account_saved_address_change")||Api.RPC.contains("market_ai_claim")||Api.RPC.contains("market_human_call_ai")||Api.RPC.contains("controller_staff_save")||NativeAiVoice.APPROVED)throw new AssertionError("RPC/AI scope changed: "+Api.RPC.size());
        JSONObject object=Api.obj("value",42,"missing",null);if(object.getInt("value")!=42||!object.isNull("missing")||Api.object(object)!=object)throw new AssertionError("JSON bridge");
        try{Api.arr(object);throw new AssertionError("Invalid list accepted");}catch(IOException expected){}
        if(!Api.friendly(new Api.HttpError(401,"invalid_session")).contains("সেশন"))throw new AssertionError("Error mapping");
        System.out.println("PASS actual Kotlin Market Api Java ABI, exact RPC scope, disabled native AI and JSON/error contracts.");
    }
}
