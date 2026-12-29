import React from 'react';
import {Stack} from 'expo-router';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {PreviewProvider} from '../src/ui';
import {ShopProvider} from '../src/shop';
import {StatusBar} from 'expo-status-bar';
export default function Root(){return <SafeAreaProvider><PreviewProvider><ShopProvider><StatusBar style="dark"/><Stack screenOptions={{headerShown:false,animation:'none'}}/></ShopProvider></PreviewProvider></SafeAreaProvider>}
