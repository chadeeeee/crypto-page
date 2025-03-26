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

export async function calculateTradeResult(amount, tradeType, openPrice = 0) {
  // Minimal logging - just once
  if (!window.loggedTradeCalculation) {
    console.log('calculateTradeResult called with:', amount, tradeType, 'openPrice:', openPrice);
    window.loggedTradeCalculation = true;
  }
  
  // Get actual database value instead of hardcoding
  let isWin = false; // Default fallback
  
  try {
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
          console.log(`Using database sdelka_mode value: ${data.sdelka_mode} (isWin: ${isWin})`);
          success = true;
        }
      } catch (e) {
        console.log("First API format failed, trying alternative");
      }
      
      // Try second format if first failed
      if (!success) {
        try {
          const response = await fetch(`/api/user/${encodeURIComponent(userId)}/settings?t=${Date.now()}`, {
            headers: {
              "Cache-Control": "no-cache",
              "Pragma": "no-cache",
            },
          });
          
          if (response.ok) {
            const data = await response.json();
            isWin = data.sdelka_mode === "true";
            console.log(`Using fallback API with sdelka_mode value: ${data.sdelka_mode} (isWin: ${isWin})`);
            success = true;
          }
        } catch (e) {
          console.log("Alternative API format also failed");
        }
      }
      
      // Last resort: check localStorage if all API attempts failed
      if (!success) {
        const localStorageMode = localStorage.getItem("sdelka_mode");
        if (localStorageMode !== null) {
          isWin = localStorageMode === "true";
          console.log(`Using localStorage sdelka_mode value: ${localStorageMode} (isWin: ${isWin})`);
        } else {
          console.log("No sdelka_mode in localStorage, using default isWin = false");
        }
      }
    }
  } catch (e) {
    console.log("Error fetching user settings, using default isWin = false");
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
}