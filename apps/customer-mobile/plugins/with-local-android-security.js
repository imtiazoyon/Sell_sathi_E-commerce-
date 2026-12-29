// MarketPro development-only: debug may use explicit loopback cleartext,
// release has no network-security override and local API __DEV__ gate remains.
const {withAndroidManifest,withDangerousMod,AndroidConfig}=require('expo/config-plugins');
const fs=require('node:fs/promises'),path=require('node:path');
module.exports=function withLocalAndroidSecurity(config){
 config=withAndroidManifest(config,c=>{
  const app=AndroidConfig.Manifest.getMainApplicationOrThrow(c.modResults);
  app.$['android:allowBackup']='false';app.$['android:usesCleartextTraffic']='false';
  return c;
 });
 return withDangerousMod(config,['android',async c=>{
  const debug=path.join(c.modRequest.platformProjectRoot,'app/src/debug'),xml=path.join(debug,'res/xml');
  await fs.mkdir(xml,{recursive:true});
  await fs.writeFile(path.join(xml,'marketpro_loopback_network_security.xml'),`<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false"/>
  <domain-config cleartextTrafficPermitted="true">
    <domain includeSubdomains="false">127.0.0.1</domain>
    <domain includeSubdomains="false">localhost</domain>
    <domain includeSubdomains="false">10.0.2.2</domain>
  </domain-config>
</network-security-config>
`);
  await fs.writeFile(path.join(debug,'AndroidManifest.xml'),`<manifest xmlns:android="http://schemas.android.com/apk/res/android">
  <application android:networkSecurityConfig="@xml/marketpro_loopback_network_security" android:usesCleartextTraffic="false"/>
</manifest>
`);
  return c;
 }]);
};
