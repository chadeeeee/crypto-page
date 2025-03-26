export async function logSdelkaModeInfo() {
  // Only run this in browser environment
  if (typeof window === 'undefined') {
    console.log('logSdelkaModeInfo: Running in server environment, skipping');
    return;
  }

  try {
    const userId = localStorage.getItem("user_id") || "";
    if (!userId) {
      console.log("logSdelkaModeInfo: No user_id found in localStorage");
      return;
    }

    // Log the mode first from localStorage
    const localStorageMode = localStorage.getItem("sdelka_mode");
    console.log(`SDELKA MODE from localStorage: ${localStorageMode}`);

    // Try to fetch from database
    try {
      const response = await fetch(`/api/user/${userId}?t=${Date.now()}`, {
        headers: {
          "Cache-Control": "no-cache",
          "Pragma": "no-cache"
        }
      });

      if (response.ok) {
        const userData = await response.json();
        console.log(`SDELKA MODE from database: ${userData.sdelka_mode}`);
        
        // Log if they match or not
        if (localStorageMode === userData.sdelka_mode) {
          console.log("✓ Values match between localStorage and database");
        } else {
          console.log("⚠ WARNING: Mismatch between localStorage and database values");
        }
      }
    } catch (err) {
      console.error("Failed to fetch sdelka_mode from database:", err);
    }
  } catch (err) {
    console.error("Error in logSdelkaModeInfo:", err);
  }
} 