import type { Metadata } from "next"
import { Inter } from 'next/font/google'
import "./globals.css"
// import { ActivityTracker } from './components/activity-tracker' // Temporarily disabled

const inter = Inter({ subsets: ["latin"] })

export const metadata: Metadata = {
  title: "Trading Platform",
  description: "A modern trading platform",
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className={inter.className}>
        {/* <ActivityTracker /> Temporarily disabled */}
        {children}
      </body>
    </html>
  )
}



import './globals.css'