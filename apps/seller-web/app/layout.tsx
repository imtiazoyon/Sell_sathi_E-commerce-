import type {Metadata} from 'next';
import React from 'react';
import './globals.css';
export const metadata:Metadata={title:'SalesSathi MarketPro — seller prototype',description:'Isolated marketplace design prototype',robots:{index:false,follow:false}};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
