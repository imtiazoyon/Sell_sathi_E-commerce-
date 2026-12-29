import React from 'react';
import {Tabs} from 'expo-router';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Icon,usePreview} from '../../src/ui';
import {color,size} from '@marketpro/design';
export default function Layout(){const {t}=usePreview();const inset=useSafeAreaInsets();return <Tabs screenOptions={{headerShown:false,tabBarActiveTintColor:color.accent,tabBarInactiveTintColor:color.textSecondary,tabBarStyle:{backgroundColor:color.surface,borderTopColor:color.border,height:size.bottomNav+inset.bottom,paddingTop:5,paddingBottom:Math.max(5,inset.bottom)},tabBarLabelStyle:{fontSize:11,fontWeight:'600'},tabBarItemStyle:{minHeight:48}}}>
<Tabs.Screen name="index" options={{title:t('home'),tabBarIcon:({color:c,focused})=><Icon name={focused?'home':'home-outline'} tint={typeof c==="string"?c:color.textSecondary}/>}}/>
<Tabs.Screen name="categories" options={{title:t('categories'),tabBarIcon:({color:c,focused})=><Icon name={focused?'grid':'grid-outline'} tint={typeof c==="string"?c:color.textSecondary}/>}}/>
<Tabs.Screen name="discover" options={{title:t('discover'),tabBarIcon:({color:c})=><Icon name="search-outline" tint={typeof c==="string"?c:color.textSecondary}/>}}/>
<Tabs.Screen name="wishlist" options={{title:t('wishlist'),tabBarIcon:({color:c,focused})=><Icon name={focused?'heart':'heart-outline'} tint={typeof c==="string"?c:color.textSecondary}/>}}/>
<Tabs.Screen name="account" options={{title:t('account'),tabBarIcon:({color:c,focused})=><Icon name={focused?'person':'person-outline'} tint={typeof c==="string"?c:color.textSecondary}/>}}/>
</Tabs>}
