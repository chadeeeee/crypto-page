import { Html, Head, Main, NextScript } from 'next/document'

export default function Document() {
  return (
    <Html>
      <Head>
        {/* Add any global head elements here */}
      </Head>
      <body>
        <Main />
        <NextScript />
        {/* 
          Define global variables for SSR safety
          This ensures window.loggedTradeCalc and other properties exist 
          during server-side rendering
        */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              // Initialize global variables that might be accessed before DOM is ready
              window.loggedTradeCalc = false;
              window.loggedTsTradeCalc = false;
              window.loggedJsTradeCalc = false;
              window.loggedModalTradeCalc = false;
            `,
          }}
        />
      </body>
    </Html>
  )
} 