
/* =====================================
   SNAPPIN PRO - APP.JS
   Authentication + Camera + Settings
===================================== */

/* 1. SUPABASE CONFIGURATION */

const SUPABASE_URL = "https://qxmrjwugyoqxnvtruznd.supabase.co";

const SUPABASE_ANON_KEY =
  "sb_publishable_c6So9hrRFHCO-sKU_0_4dqQ_aDYP3bq1";

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_ANON_KEY
);


/* 2. HTML ELEMENTS */

const splashScreen = document.getElementById("splash-screen");
const authScreen = document.getElementById("auth-screen");
const mainScreen = document.getElementById("main-screen");

const usernameInput = document.getElementById("username-input");
const emailInput = document.getElementById("email-input");
const passwordInput = document.getElementById("password-input");

const loginBtn = document.getElementById("login-btn");

const displayUsername = document.getElementById("display-username");

const settingsBtn = document.getElementById("settings-btn");
const settingsMenu = document.getElementById("settings-menu");
const logoutBtn = document.getElementById("logout-btn");

const toggleDeviceMode = document.getElementById("toggle-device-mode");
const enableNotifBtn = document.getElementById("enable-notif-btn");

const shareWhatsAppBtn = document.getElementById("share-wa-btn");
const sendLocationBtn = document.getElementById("send-location-btn");

const openCameraBtn = document.getElementById("open-camera-btn");
const cameraModal = document.getElementById("camera-modal");
const closeCameraBtn = document.getElementById("close-camera-btn");
const cameraPreview = document.getElementById("camera-preview");
const photoCanvas = document.getElementById("photo-canvas");
const captureBtn = document.getElementById("capture-btn");
const switchCamBtn = document.getElementById("switch-cam-btn");

const feedContainer = document.getElementById("feed-container");
const filterSelect = document.getElementById("filter-select");

const startAudioCallBtn = document.getElementById("start-audio-call");
const startVideoCallBtn = document.getElementById("start-video-call");
const callModal = document.getElementById("call-modal");
const callStatus = document.getElementById("call-status");
const muteBtn = document.getElementById("mute-btn");
const endCallBtn = document.getElementById("end-call-btn");


/* 3. SCREEN MANAGEMENT */

function showScreen(screen) {
  [splashScreen, authScreen, mainScreen].forEach(item => {
    if (item) item.classList.remove("active");
  });

  if (screen) screen.classList.add("active");
}

function showMessage(message) {
  alert(message);
}


/* 4. USER AUTHENTICATION */

function getUsername(user) {
  return (
    user.user_metadata?.username ||
    user.email?.split("@")[0] ||
    "User"
  );
}

async function updateUserInterface(user) {
  if (user) {
    if (displayUsername) {
      displayUsername.textContent = getUsername(user);
    }

    showScreen(mainScreen);
  } else {
    showScreen(authScreen);
  }
}

async function loginOrSignup() {
  const username = usernameInput.value.trim();
  const email = emailInput.value.trim();
  const password = passwordInput.value;

  if (!email || !password) {
    showMessage("Please enter your email and password.");
    return;
  }

  if (password.length < 6) {
    showMessage("Password must contain at least 6 characters.");
    return;
  }

  loginBtn.disabled = true;
  loginBtn.textContent = "Please wait...";

  try {
    // First try normal login.
    const { data, error } =
      await supabaseClient.auth.signInWithPassword({
        email,
        password
      });

    if (!error && data.user) {
      await updateUserInterface(data.user);
      passwordInput.value = "";
      return;
    }

    // Ask before creating a new account.
    const createAccount = confirm(
      "Login failed.\n\n" +
      "If you are a new user, press OK to create an account.\n" +
      "Otherwise press Cancel and check your login details."
    );

    if (!createAccount) return;

    if (!username) {
      showMessage("Please enter a username for your new account.");
      return;
    }

    // Create account using Supabase Auth.
    const { data: signupData, error: signupError } =
      await supabaseClient.auth.signUp({
        email,
        password,
        options: {
          data: {
            username: username
          }
        }
      });

    if (signupError) {
      throw signupError;
    }

    if (signupData.session) {
      await updateUserInterface(signupData.user);
      showMessage("Account created successfully.");
    } else {
      showMessage(
        "Account registration submitted.\n\n" +
        "Please check your email and click the verification link. " +
        "After verification, return and log in."
      );
    }

  } catch (error) {
    console.error("Authentication error:", error);
    showMessage(error.message || "Authentication failed.");
  } finally {
    loginBtn.disabled = false;
    loginBtn.textContent = "Login / Sign Up";
  }
}

loginBtn.addEventListener("click", loginOrSignup);


/* 5. CHECK EXISTING LOGIN SESSION */

async function checkLoginSession() {
  try {
    const { data, error } =
      await supabaseClient.auth.getSession();

    if (error) throw error;

    if (data.session?.user) {
      await updateUserInterface(data.session.user);
    } else {
      showScreen(authScreen);
    }

  } catch (error) {
    console.error("Session error:", error);
    showScreen(authScreen);
  }
}

supabaseClient.auth.onAuthStateChange((event, session) => {
  if (event === "SIGNED_IN" && session?.user) {
    updateUserInterface(session.user);
  }

  if (event === "SIGNED_OUT") {
    showScreen(authScreen);
  }
});


/* 6. LOGOUT */

logoutBtn.addEventListener("click", async () => {
  const confirmLogout = confirm("Are you sure you want to logout?");

  if (!confirmLogout) return;

  try {
    await stopCamera();

    const { error } = await supabaseClient.auth.signOut();

    if (error) throw error;

    passwordInput.value = "";
    settingsMenu.classList.add("hidden");

  } catch (error) {
    showMessage(error.message || "Logout failed.");
  }
});


/* 7. SETTINGS MENU */

settingsBtn.addEventListener("click", () => {
  settingsMenu.classList.toggle("hidden");
});

document.addEventListener("click", event => {
  if (
    !settingsBtn.contains(event.target) &&
    !settingsMenu.contains(event.target)
  ) {
    settingsMenu.classList.add("hidden");
  }
});


/* 8. DEVICE MODE */

toggleDeviceMode.addEventListener("click", () => {
  document.body.classList.toggle("desktop-mode");

  showMessage(
    document.body.classList.contains("desktop-mode")
      ? "Desktop mode enabled."
      : "Mobile mode enabled."
  );
});


/* 9. NOTIFICATIONS */

enableNotifBtn.addEventListener("click", async () => {
  if (!("Notification" in window)) {
    showMessage("Notifications are not supported by this browser.");
    return;
  }

  try {
    const permission = await Notification.requestPermission();

    if (permission === "granted") {
      showMessage("Notifications enabled.");
    } else {
      showMessage("Notification permission was not granted.");
    }
  } catch (error) {
    showMessage("Could not enable notifications.");
  }
});


/* 10. WHATSAPP SHARE */

shareWhatsAppBtn.addEventListener("click", () => {
  const message = "Check out SnapPin Pro!";

  const whatsappURL =
    "https://wa.me/?text=" + encodeURIComponent(message);

  window.open(whatsappURL, "_blank", "noopener,noreferrer");
});


/* 11. LOCATION SHARING */

sendLocationBtn.addEventListener("click", () => {
  showMessage(
    "Location sharing is not enabled yet.\n\n" +
    "First, a private sharing system and database security rules " +
    "must be configured."
  );
});


/* 12. CAMERA */

let currentStream = null;
let currentCamera = "environment";

async function startCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    showMessage(
      "Camera is unavailable. Open this app using HTTPS or localhost."
    );
    return;
  }

  try {
    await stopCamera();

    currentStream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: currentCamera
      },
      audio: false
    });

    cameraPreview.srcObject = currentStream;
    cameraModal.classList.remove("hidden");

    await cameraPreview.play();

  } catch (error) {
    console.error("Camera error:", error);

    showMessage(
      "Could not open camera. Please check camera permission."
    );

    await stopCamera();
  }
}

async function stopCamera() {
  if (currentStream) {
    currentStream.getTracks().forEach(track => track.stop());
    currentStream = null;
  }

  if (cameraPreview) {
    cameraPreview.srcObject = null;
  }
}

openCameraBtn.addEventListener("click", startCamera);

closeCameraBtn.addEventListener("click", async () => {
  await stopCamera();
  cameraModal.classList.add("hidden");
});


/* 13. SWITCH CAMERA */

switchCamBtn.addEventListener("click", async () => {
  if (!currentStream) return;

  currentCamera =
    currentCamera === "environment"
      ? "user"
      : "environment";

  await startCamera();
});


/* 14. CAPTURE PHOTO */

captureBtn.addEventListener("click", () => {
  if (!currentStream || !cameraPreview.videoWidth) {
    showMessage("Camera is not ready yet.");
    return;
  }

  photoCanvas.width = cameraPreview.videoWidth;
  photoCanvas.height = cameraPreview.videoHeight;

  const context = photoCanvas.getContext("2d");

  context.drawImage(
    cameraPreview,
    0,
    0,
    photoCanvas.width,
    photoCanvas.height
  );

  photoCanvas.toBlob(blob => {
    if (!blob) {
      showMessage("Could not capture photo.");
      return;
    }

    const imageURL = URL.createObjectURL(blob);
    const downloadLink = document.createElement("a");

    downloadLink.href = imageURL;
    downloadLink.download = `SnapPin_${Date.now()}.jpg`;

    document.body.appendChild(downloadLink);
    downloadLink.click();
    downloadLink.remove();

    URL.revokeObjectURL(imageURL);

    showMessage("Photo saved successfully.");
  }, "image/jpeg", 0.92);
});


/* 15. FEED PLACEHOLDER */

function showFeedMessage() {
  if (!feedContainer) return;

  feedContainer.textContent =
    "Your private snaps feed will appear here after database setup.";
}

filterSelect.addEventListener("change", () => {
  showFeedMessage();
});


/* 16. AUDIO AND VIDEO CALL PLACEHOLDERS */

function showCallSetupMessage(type) {
  callModal.classList.remove("hidden");

  callStatus.textContent =
    type + " calling requires WebRTC signaling setup.";

  showMessage(
    "Calling is not connected yet.\n\n" +
    "A secure signaling system and private call database " +
    "must be configured first."
  );
}

startAudioCallBtn.addEventListener("click", () => {
  showCallSetupMessage("Audio");
});

startVideoCallBtn.addEventListener("click", () => {
  showCallSetupMessage("Video");
});

muteBtn.addEventListener("click", () => {
  showMessage("No active call.");
});

endCallBtn.addEventListener("click", () => {
  callModal.classList.add("hidden");
  callStatus.textContent = "Ready to connect.";
});


/* 17. CLEANUP */

window.addEventListener("beforeunload", () => {
  if (currentStream) {
    currentStream.getTracks().forEach(track => track.stop());
  }
});


/* 18. START APPLICATION */

checkLoginSession();
