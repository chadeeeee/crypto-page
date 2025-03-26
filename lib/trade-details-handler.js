// Function to log database sdelka_mode information
export async function logSdelkaModeInfo() {
  try {
    const userId = localStorage.getItem("user_id") || "";
    if (!userId) {
      console.log("❌ No user_id found in localStorage");
      return;
    }
    
    console.log("🔍 Database query info for sdelka_mode:");
    console.log(`📋 Table name: user_${userId}`);
    console.log(`📊 Column name: sdelka_mode`);
    
    try {
      // Try to fetch the actual value from API
      const response = await fetch(`/api/user-settings?user_id=${encodeURIComponent(userId)}&t=${Date.now()}`, {
        headers: {
          "Cache-Control": "no-cache",
          "Pragma": "no-cache",
        },
      });
      
      if (response.ok) {
        const data = await response.json();
        console.log(`✅ Value in database: ${data.sdelka_mode}`);
      } else {
        console.log(`❌ Failed to fetch sdelka_mode value from API: ${response.status} ${response.statusText}`);
      }
    } catch (e) {
      console.log("❌ Error fetching sdelka_mode:", e);
    }
    
  } catch (error) {
    console.error("Error in logSdelkaModeInfo:", error);
  }
}

// This is the JS version of the calculateTradeResult function
export async function calculateTradeResult(amount, tradeType, openPrice = 0) {
  try {
    // Safely check for window existence before accessing
    if (typeof window !== 'undefined') {
      // Minimal logging with throttling
      if (!window.loggedJsTradeCalc) {
        console.log("calculateTradeResult JS called with:", amount, tradeType, "openPrice:", openPrice);
        window.loggedJsTradeCalc = true;
      }
    }
    
    // Get actual database value instead of hardcoding
    let isWin = false; // Default fallback
    
    try {
      // Only access localStorage in browser environment
      if (typeof window !== 'undefined') {
        const userId = localStorage.getItem("user_id") || "";
        if (userId) {
          // Try multiple API formats
          let success = false;
          
          // Try first format
          try {
            const response = await fetch(`/api/user-settings?user_id=${encodeURIComponent(userId)}&t=${Date.now()}`, {
              headers: {
                "Cache-Control": "no-cache",
                "Pragma": "no-cache",
              },
            });
            
            if (response.ok) {
              const data = await response.json();
              // The database stores sdelka_mode as a string "true"/"false"
              isWin = data.sdelka_mode === "true";
              console.log(`JS: Using database sdelka_mode value: ${data.sdelka_mode} (isWin: ${isWin})`);
              success = true;
            }
          } catch (e) {
            console.log("JS: First API format failed, trying alternative");
          }
          
          // If first format failed, try fallback format
          if (!success) {
            try {
              // Try using the debugUserSettings approach from trade-details-modal.tsx
              const response = await fetch(`/api/user/${encodeURIComponent(userId)}/settings?t=${Date.now()}`, {
                headers: {
                  "Cache-Control": "no-cache",
                  "Pragma": "no-cache",
                },
              });
              
              if (response.ok) {
                const data = await response.json();
                isWin = data.sdelka_mode === "true";
                console.log(`JS: Using fallback API with sdelka_mode value: ${data.sdelka_mode} (isWin: ${isWin})`);
                success = true;
              }
            } catch (e) {
              console.log("JS: Alternative API format also failed");
            }
          }
          
          // Last resort: check localStorage if all API attempts failed
          if (!success) {
            const localStorageMode = localStorage.getItem("sdelka_mode");
            if (localStorageMode !== null) {
              isWin = localStorageMode === "true";
              console.log(`JS: Using localStorage sdelka_mode value: ${localStorageMode} (isWin: ${isWin})`);
            } else {
              console.log("JS: No sdelka_mode in localStorage, using default isWin = false");
            }
          }
        }
      } else {
        // Server-side execution
        // Use a default value when running on server
        console.log("JS: Server-side execution detected, using default isWin value");
      }
    } catch (e) {
      console.log("JS: Error fetching user settings, using default isWin = false");
    }
    
    // Do NOT override the sdelka_mode in localStorage
    
    const winPercent = 0.8; // 80% profit
    
    // Calculate profit without adding openPrice
    const profit = isWin ? amount * winPercent : -amount;
    const totalAmount = isWin ? amount + profit : 0;
    
    // Return openPrice as a separate value for display purposes
    return { 
      profit, 
      totalAmount, 
      isWin,
      openPrice  // Include openPrice in the result for reference
    };
  } catch (error) {
    console.error("Error in calculateTradeResult:", error);
    // Even on error, return a consistent value
    return { profit: -amount, totalAmount: 0, isWin: false, openPrice };
  }
}