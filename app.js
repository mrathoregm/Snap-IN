
/* =========================================
   SNAP IN - APP.JS
   Authentication, Profiles, Friends,
   Posts, Feed, Privacy, Notifications,
   Camera, Location, Themes, Navigation
   + ONE ORIGINAL GUITAR RINGTONE
========================================= */

/* 1. SUPABASE CONFIGURATION */

const SUPABASE_URL = "https://qxmrjwugyoqxnvtruznd.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_c6So9hrRFHCO-sKU0_4dqQ_aDYP3bq1";

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_ANON_KEY
);

/* 2. HTML ELEMENTS */

const $ = id => document.getElementById(id);

const splashScreen = $("splash-screen");
const authScreen = $("auth-screen");
const mainScreen = $("main-screen");

const usernameInput = $("username-input");
const emailInput = $("email-input");
const passwordInput = $("password-input");
const loginBtn = $("login-btn");
const displayUsername = $("display-username");

const settingsBtn = $("settings-btn");
const settingsMenu = $("settings-menu");
const privacySelect = $("privacy-select");
const toggleDeviceMode = $("toggle-device-mode");
const enableNotifBtn = $("enable-notif-btn");
const logoutBtn = $("logout-btn");

const postContentInput = $("post-content-input");
const postImageInput = $("post-image-input");
const createPostBtn = $("create-post-btn");
const feedContainer = $("feed-container");
const filterSelect = $("filter-select");

const friendSearchInput = $("friend-search-input");
const friendSearchBtn = $("friend-search-btn");
const friendSearchResults = $("friend-search-results");
const friendRequestsContainer = $("friend-requests-container");
const friendsContainer = $("friends-container");

const notificationsContainer = $("notifications-container");

const locationFriendSelect = $("location-friend-select");
const locationDurationSelect = $("location-duration-select");
const sendLocationBtn = $("send-location-btn");
const stopLocationBtn = $("stop-location-btn");

const shareWhatsAppBtn = $("share-wa-btn");

const openCameraBtn = $("open-camera-btn");
const cameraModal = $("camera-modal");
const closeCameraBtn = $("close-camera-btn");
const cameraPreview = $("camera-preview");
const photoCanvas = $("photo-canvas");
const captureBtn = $("capture-btn");
const switchCamBtn = $("switch-cam-btn");

const callFriendSelect = $("call-friend-select");
const startAudioCallBtn = $("start-audio-call");
const startVideoCallBtn = $("start-video-call");
const callModal = $("call-modal");
const callStatus = $("call-status");
const remoteVideo = $("remote-video");
const localVideo = $("local-video");
const muteBtn = $("mute-btn");
const endCallBtn = $("end-call-btn");

const chatList = $("chat-list");
const conversationView = $("conversation-view");
const welcomePanel = $("welcome-panel");

/* 3. APP STATE */

let currentUser = null;
let currentProfile = null;
let currentStream = null;
let currentCamera = "environment";
let currentFriends = [];
let realtimeChannels = [];
let selectedPostImage = null;
let interfaceLoadingUserId = null;

/* 4. GENERAL HELPERS */

function showMessage(message) {
  alert(message);
}

function showScreen(screen) {
  [splashScreen, authScreen, mainScreen].forEach(item => {
    if (item) item.classList.remove("active");
  });

  if (screen) screen.classList.add("active");
}

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function getUsername(user) {
  return (
    user?.user_metadata?.username ||
    user?.email?.split("@")[0] ||
    "User"
  );
}

function formatDate(date) {
  return new Date(date).toLocaleString();
}

function showEmpty(container, message) {
  if (container) {
    container.innerHTML =
      `<p class="empty-message">${escapeHTML(message)}</p>`;
  }
}

/* =========================================
   5. SINGLE ORIGINAL GUITAR RINGTONE
   Same ringtone for notifications and calls
========================================= */

const SnapINRingtones = (() => {
  let audioContext = null;
  let activeNodes = [];
  let activeTimer = null;
  let generation = 0;
  let isPlaying = false;

  const STORAGE_KEY = "snapin-guitar-ringtone-enabled";

  /*
    Original romantic melody.
    Guitar-like plucked strings are synthesized
    with Web Audio API. This is not a recording
    or reproduction of a copyrighted song.
  */

  const melody = [
    ["E4", 0.00, 0.42],
    ["G4", 0.48, 0.35],
    ["B4", 0.90, 0.55],
    ["E5", 1.55, 0.65],

    ["D5", 2.35, 0.42],
    ["B4", 2.85, 0.38],
    ["G4", 3.30, 0.70],

    ["A4", 4.15, 0.42],
    ["C5", 4.65, 0.38],
    ["E5", 5.10, 0.60],

    ["D5", 5.85, 0.42],
    ["C5", 6.35, 0.38],
    ["B4", 6.80, 0.70],

    ["G4", 7.65, 0.45],
    ["B4", 8.15, 0.40],
    ["D5", 8.60, 0.65],

    ["E5", 9.40, 0.45],
    ["D5", 9.90, 0.40],
    ["B4", 10.35, 0.65],

    ["A4", 11.15, 0.45],
    ["G4", 11.65, 0.45],
    ["E4", 12.15, 1.05]
  ];

  const chords = [
    { time: 0.00, notes: ["E3", "B3", "E4"] },
    { time: 2.35, notes: ["G3", "D4", "G4"] },
    { time: 4.15, notes: ["A3", "E4", "A4"] },
    { time: 7.65, notes: ["E3", "B3", "E4"] },
    { time: 9.40, notes: ["C3", "G3", "C4"] },
    { time: 11.15, notes: ["E3", "B3", "E4"] }
  ];

  const noteMap = {
    C: 0, "C#": 1, Db: 1,
    D: 2, "D#": 3, Eb: 3,
    E: 4, F: 5, "F#": 6,
    Gb: 6, G: 7, "G#": 8,
    Ab: 8, A: 9, "A#": 10,
    Bb: 10, B: 11
  };

  function noteFrequency(note) {
    const match = /^([A-G]#?b?)(-?\d)$/.exec(note);

    if (!match) return 440;

    const pitch = noteMap[match[1]];
    const octave = Number(match[2]);
    const midi = (octave + 1) * 12 + pitch;

    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function getAudioContext() {
    const AudioContextClass =
      window.AudioContext || window.webkitAudioContext;

    if (!AudioContextClass) {
      throw new Error("Audio is not supported by this browser.");
    }

    if (!audioContext) {
      audioContext = new AudioContextClass();
    }

    if (audioContext.state === "suspended") {
      audioContext.resume();
    }

    return audioContext;
  }

  function track(node) {
    activeNodes.push(node);
    return node;
  }

  function stop() {
    generation++;

    if (activeTimer) {
      clearTimeout(activeTimer);
      activeTimer = null;
    }

    activeNodes.forEach(node => {
      try {
        if (typeof node.stop === "function") node.stop();
      } catch (_) {}

      try {
        node.disconnect();
      } catch (_) {}
    });

    activeNodes = [];
    isPlaying = false;

    document.querySelectorAll("[data-guitar-stop]")
      .forEach(button => {
        button.disabled = true;
        button.textContent = "Stop Preview";
      });
  }

  /*
    Guitar-like plucked sound:
    - Fast attack
    - Natural decay
    - Multiple harmonics
    - Slight pitch movement
  */

  function playGuitarNote(note, start, duration, volume = 0.12) {
    const ctx = getAudioContext();
    const frequency = noteFrequency(note);

    const master = track(ctx.createGain());
    master.gain.setValueAtTime(0.0001, start);
    master.gain.exponentialRampToValueAtTime(
      volume,
      start + 0.012
    );
    master.gain.exponentialRampToValueAtTime(
      0.0001,
      start + duration
    );

    const filter = track(ctx.createBiquadFilter());
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(4200, start);
    filter.frequency.exponentialRampToValueAtTime(
      900,
      start + duration
    );
    filter.Q.value = 0.7;

    filter.connect(master);
    master.connect(ctx.destination);

    const harmonics = [
      { ratio: 1, gain: 1 },
      { ratio: 2, gain: 0.34 },
      { ratio: 3, gain: 0.14 },
      { ratio: 4, gain: 0.055 }
    ];

    harmonics.forEach((harmonic, index) => {
      const oscillator = track(ctx.createOscillator());
      const gain = track(ctx.createGain());

      oscillator.type = index === 0 ? "triangle" : "sine";
      oscillator.frequency.setValueAtTime(
        frequency * harmonic.ratio,
        start
      );

      oscillator.detune.setValueAtTime(
        index === 0 ? -2 : index * 1.5,
        start
      );

      gain.gain.setValueAtTime(
        harmonic.gain,
        start
      );

      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        start + duration * (0.72 - index * 0.09)
      );

      oscillator.connect(gain);
      gain.connect(filter);

      oscillator.start(start);
      oscillator.stop(start + duration + 0.04);
    });

    /*
      Quiet octave shimmer adds a little
      natural string-like character.
    */

    const shimmer = track(ctx.createOscillator());
    const shimmerGain = track(ctx.createGain());

    shimmer.type = "sine";
    shimmer.frequency.setValueAtTime(
      frequency * 2.005,
      start
    );

    shimmerGain.gain.setValueAtTime(0.0001, start);
    shimmerGain.gain.exponentialRampToValueAtTime(
      volume * 0.055,
      start + 0.018
    );
    shimmerGain.gain.exponentialRampToValueAtTime(
      0.0001,
      start + duration * 0.55
    );

    shimmer.connect(shimmerGain);
    shimmerGain.connect(ctx.destination);

    shimmer.start(start);
    shimmer.stop(start + duration * 0.6);
  }

  function playChord(notes, start, duration) {
    notes.forEach((note, index) => {
      playGuitarNote(
        note,
        start + index * 0.035,
        duration,
        0.035
      );
    });
  }

  function playTune(shouldRepeat = false) {
    stop();

    const runId = generation;
    const ctx = getAudioContext();
    const start = ctx.currentTime + 0.08;

    melody.forEach(([note, time, duration]) => {
      playGuitarNote(
        note,
        start + time,
        duration,
        0.105
      );
    });

    chords.forEach(chord => {
      playChord(
        chord.notes,
        start + chord.time,
        1.45
      );
    });

    const totalDuration = 13.6;

    isPlaying = true;

    if (shouldRepeat) {
      activeTimer = setTimeout(() => {
        if (generation === runId && isPlaying) {
          playTune(true);
        }
      }, totalDuration * 1000);
    } else {
      activeTimer = setTimeout(() => {
        if (generation === runId) stop();
      }, totalDuration * 1000 + 250);
    }
  }

  function isEnabled() {
    try {
      return localStorage.getItem(STORAGE_KEY) !== "false";
    } catch (_) {
      return true;
    }
  }

  function setEnabled(enabled) {
    try {
      localStorage.setItem(STORAGE_KEY, String(enabled));
    } catch (_) {}
  }

  function renderSettings() {
    const host = $("snapin-ringtone-settings");
    if (!host) return;

    host.innerHTML = `
      <div class="snapin-ringtone-heading">
        <span class="snapin-ringtone-icon">♫</span>
        <div>
          <strong>Guitar Ringtone</strong>
          <small>One original romantic guitar melody</small>
        </div>
      </div>

      <div class="snapin-guitar-card">
        <div class="snapin-guitar-details">
          <strong>Romantic Guitar Melody</strong>
          <small>Same tune for calls and notifications</small>
        </div>

        <button
          type="button"
          class="snapin-guitar-preview"
          data-guitar-preview>
          ▶ Preview
        </button>
      </div>

      <label class="snapin-guitar-toggle">
        <input
          type="checkbox"
          id="snapin-guitar-enabled"
          ${isEnabled() ? "checked" : ""}>
        <span>Enable ringtone</span>
      </label>

      <button
        type="button"
        class="snapin-tone-stop"
        data-guitar-stop
        disabled>
        Stop Preview
      </button>

      <p class="snapin-tone-note">
        This original guitar-style ringtone is saved on this device.
      </p>
    `;

    const toggle = $("snapin-guitar-enabled");

    toggle?.addEventListener("change", event => {
      setEnabled(event.target.checked);

      if (!event.target.checked) stop();
    });
  }

  function handleClick(event) {
    const preview = event.target.closest("[data-guitar-preview]");
    const stopButton = event.target.closest("[data-guitar-stop]");

    if (stopButton) {
      stop();
      return;
    }

    if (preview) {
      if (!isEnabled()) {
        showMessage("Please enable the ringtone first.");
        return;
      }

      try {
        playTune(false);

        document.querySelectorAll("[data-guitar-stop]")
          .forEach(button => {
            button.disabled = false;
            button.textContent = "■ Stop Preview";
          });

      } catch (error) {
        console.error(error);
        showMessage(error.message || "Could not play ringtone.");
      }
    }
  }

  function addStyles() {
    if ($("snapin-ringtone-style")) return;

    const style = document.createElement("style");
    style.id = "snapin-ringtone-style";

    style.textContent = `
      #snapin-ringtone-settings {
        margin-top: 14px;
        padding: 14px 0;
        border-top: 1px solid var(--wa-border);
      }

      .snapin-ringtone-heading {
        display: flex;
        align-items: center;
        gap: 11px;
        margin-bottom: 14px;
      }

      .snapin-ringtone-icon {
        width: 39px;
        height: 39px;
        display: grid;
        place-items: center;
        border-radius: 12px;
        color: #fff;
        background: linear-gradient(135deg, #0b9d85, #5369d8);
        font-size: 23px;
      }

      .snapin-ringtone-heading strong,
      .snapin-ringtone-heading small {
        display: block;
      }

      .snapin-ringtone-heading strong {
        color: var(--wa-text);
        font-size: 14px;
      }

      .snapin-ringtone-heading small {
        margin-top: 3px;
        color: var(--wa-muted);
        font-size: 10px;
      }

      .snapin-guitar-card {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 12px;
        border: 1px solid var(--wa-border);
        border-radius: 11px;
        background: var(--wa-input);
      }

      .snapin-guitar-details {
        min-width: 0;
      }

      .snapin-guitar-details strong,
      .snapin-guitar-details small {
        display: block;
      }

      .snapin-guitar-details strong {
        color: var(--wa-text);
        font-size: 12px;
      }

      .snapin-guitar-details small {
        margin-top: 4px;
        color: var(--wa-muted);
        font-size: 10px;
      }

      .snapin-guitar-preview,
      .snapin-tone-stop {
        border: 1px solid var(--wa-border);
        border-radius: 8px;
        padding: 8px 11px;
        font-size: 10px;
        font-weight: 700;
        cursor: pointer;
      }

      .snapin-guitar-preview {
        flex-shrink: 0;
        color: #fff;
        background: #078b78;
        border-color: #078b78;
      }

      .snapin-guitar-toggle {
        display: flex;
        align-items: center;
        gap: 9px;
        margin-top: 13px;
        color: var(--wa-text);
        font-size: 11px;
      }

      .snapin-guitar-toggle input {
        accent-color: #078b78;
      }

      .snapin-tone-stop {
        width: 100%;
        margin-top: 12px;
        color: #fff;
        background: #a33d48;
        border-color: #a33d48;
      }

      .snapin-tone-stop:disabled {
        opacity: .45;
        cursor: not-allowed;
      }

      .snapin-tone-note {
        margin: 9px 0 0;
        color: var(--wa-muted);
        font-size: 9px;
        line-height: 1.5;
      }

      @media (max-width: 420px) {
        .snapin-guitar-card {
          align-items: flex-start;
          flex-direction: column;
        }

        .snapin-guitar-preview {
          width: 100%;
        }
      }
    `;

    document.head.appendChild(style);
  }

  function initialize() {
    const menu = $("settings-menu");
    if (!menu) return;

    /*
      Remove old ringtone preferences so the
      previous 20-tone setup is no longer used.
    */

    try {
      localStorage.removeItem("snapin-notification-ringtone");
      localStorage.removeItem("snapin-call-ringtone");
    } catch (_) {}

    let host = $("snapin-ringtone-settings");

    if (!host) {
      host = document.createElement("div");
      host.id = "snapin-ringtone-settings";
      menu.appendChild(host);
    }

    addStyles();
    renderSettings();

    if (!menu.dataset.ringtoneListenerAdded) {
      menu.addEventListener("click", handleClick);
      menu.dataset.ringtoneListenerAdded = "true";
    }
  }

  function playNotification() {
    if (!isEnabled()) return;

    try {
      playTune(false);
    } catch (error) {
      console.error("Guitar notification ringtone error:", error);
    }
  }

  function startCall() {
    if (!isEnabled()) return;

    try {
      playTune(true);
    } catch (error) {
      console.error("Guitar call ringtone error:", error);
    }
  }

  function stopCall() {
    stop();
  }

  return {
    initialize,
    stop,
    playNotification,
    startCall,
    stopCall
  };
})();

/* Incoming-call / call-ended events */

window.addEventListener("snapin:incoming-call", () => {
  SnapINRingtones.startCall();
});

window.addEventListener("snapin:call-ended", () => {
  SnapINRingtones.stopCall();
});

/* 6. AUTHENTICATION */

async function loginOrSignup() {
  const username = usernameInput?.value.trim() || "";
  const email = emailInput?.value.trim() || "";
  const password = passwordInput?.value || "";

  if (!email || !password) {
    showMessage("Please enter email and password.");
    return;
  }

  if (password.length < 6) {
    showMessage("Password must contain at least 6 characters.");
    return;
  }

  if (loginBtn) {
    loginBtn.disabled = true;
    loginBtn.textContent = "Please wait...";
  }

  try {
    const { data, error } =
      await supabaseClient.auth.signInWithPassword({
        email,
        password
      });

    if (!error && data.user) {
      passwordInput.value = "";
      await updateUserInterface(data.user);
      return;
    }

    const createAccount = confirm(
      "Login failed.\n\n" +
      "Press OK only if you want to create a new account.\n" +
      "Press Cancel to check your login details."
    );

    if (!createAccount) return;

    if (!username) {
      showMessage("Enter a username for your new account.");
      return;
    }

    const { data: signupData, error: signupError } =
      await supabaseClient.auth.signUp({
        email,
        password,
        options: { data: { username } }
      });

    if (signupError) throw signupError;

    if (signupData.session) {
      await updateUserInterface(signupData.user);
      showMessage("Account created successfully.");
    } else {
      showMessage(
        "Registration submitted. Please verify your email, then log in."
      );
    }

  } catch (error) {
    console.error(error);
    showMessage(error.message || "Authentication failed.");

  } finally {
    if (loginBtn) {
      loginBtn.disabled = false;
      loginBtn.textContent = "Login / Sign Up";
    }
  }
}

loginBtn?.addEventListener("click", loginOrSignup);

/* 7. USER PROFILE */

async function loadProfile() {
  if (!currentUser) return;

  const { data, error } = await supabaseClient
    .from("profiles")
    .select("id, username, created_at, is_private")
    .eq("id", currentUser.id)
    .single();

  if (error) throw error;

  currentProfile = data;

  if (displayUsername) {
    displayUsername.textContent =
      data.username || getUsername(currentUser);
  }

  if (privacySelect) {
    privacySelect.value = data.is_private ? "private" : "public";
  }
}

async function updatePrivacy() {
  if (!currentUser || !privacySelect) return;

  const isPrivate = privacySelect.value === "private";

  const { error } = await supabaseClient
    .from("profiles")
    .update({ is_private: isPrivate })
    .eq("id", currentUser.id);

  if (error) {
    showMessage(error.message);
    return;
  }

  if (currentProfile) currentProfile.is_private = isPrivate;

  showMessage("Privacy settings updated.");
}

privacySelect?.addEventListener("change", updatePrivacy);

/* 8. MAIN INTERFACE */

async function updateUserInterface(user) {
  if (!user) {
    currentUser = null;
    currentProfile = null;
    interfaceLoadingUserId = null;
    showScreen(authScreen);
    return;
  }

  if (interfaceLoadingUserId === user.id) return;

  interfaceLoadingUserId = user.id;
  currentUser = user;

  try {
    await loadProfile();
    showScreen(mainScreen);

    await Promise.allSettled([
      loadFeed(),
      loadFriendRequests(),
      loadFriends(),
      loadNotifications()
    ]);

    subscribeToUpdates();

  } catch (error) {
    console.error("Profile loading error:", error);
    showMessage(error.message || "Could not load profile.");

  } finally {
    interfaceLoadingUserId = null;
  }
}

/* 9. SESSION CHECK */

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
    console.error(error);
    showScreen(authScreen);
  }
}

supabaseClient.auth.onAuthStateChange((event, session) => {
  if (event === "SIGNED_IN" && session?.user) {
    setTimeout(() => {
      if (
        currentUser?.id !== session.user.id &&
        interfaceLoadingUserId !== session.user.id
      ) {
        updateUserInterface(session.user);
      }
    }, 0);
  }

  if (event === "SIGNED_OUT") {
    currentUser = null;
    currentProfile = null;
    interfaceLoadingUserId = null;

    realtimeChannels.forEach(channel => {
      supabaseClient.removeChannel(channel);
    });

    realtimeChannels = [];
    SnapINRingtones.stop();
    showScreen(authScreen);
  }
});

/* 10. LOGOUT */

logoutBtn?.addEventListener("click", async () => {
  if (!confirm("Are you sure you want to logout?")) return;

  try {
    await stopCamera();
    await endCurrentCall();
    SnapINRingtones.stop();

    realtimeChannels.forEach(channel => {
      supabaseClient.removeChannel(channel);
    });

    realtimeChannels = [];

    const { error } = await supabaseClient.auth.signOut();

    if (error) throw error;

    if (passwordInput) passwordInput.value = "";

    settingsMenu?.classList.add("hidden");

  } catch (error) {
    showMessage(error.message || "Logout failed.");
  }
});

/* 11. SETTINGS MENU */

settingsBtn?.addEventListener("click", event => {
  event.stopPropagation();
  settingsMenu?.classList.toggle("hidden");
});

settingsMenu?.addEventListener("click", event => {
  event.stopPropagation();
});

document.addEventListener("click", event => {
  if (
    settingsBtn &&
    settingsMenu &&
    !settingsBtn.contains(event.target) &&
    !settingsMenu.contains(event.target)
  ) {
    settingsMenu.classList.add("hidden");
  }
});

/* 12. DEVICE MODE */

toggleDeviceMode?.addEventListener("click", () => {
  document.body.classList.toggle("desktop-mode");

  showMessage(
    document.body.classList.contains("desktop-mode")
      ? "Desktop mode enabled."
      : "Mobile mode enabled."
  );
});

/* 13. BROWSER NOTIFICATION PERMISSION */

enableNotifBtn?.addEventListener("click", async () => {
  if (!("Notification" in window)) {
    showMessage("Notifications are not supported.");
    return;
  }

  try {
    const permission = await Notification.requestPermission();

    showMessage(
      permission === "granted"
        ? "Browser notification permission enabled."
        : "Notification permission was not granted."
    );

  } catch (error) {
    showMessage(error.message);
  }
});

/* 14. WHATSAPP SHARE */

shareWhatsAppBtn?.addEventListener("click", () => {
  const url = "https://wa.me/?text=" +
    encodeURIComponent("Check out Snap IN!");

  window.open(url, "_blank", "noopener,noreferrer");
});

/* 15. FRIEND SEARCH */

friendSearchBtn?.addEventListener("click", searchFriends);

async function searchFriends() {
  const term = friendSearchInput?.value.trim();

  if (!term) {
    showMessage("Enter a username to search.");
    return;
  }

  if (!currentUser || !friendSearchBtn) return;

  friendSearchBtn.disabled = true;

  try {
    const { data, error } = await supabaseClient
      .from("profiles")
      .select("id, username, is_private")
      .ilike("username", `%${term}%`)
      .neq("id", currentUser.id)
      .limit(20);

    if (error) throw error;

    if (!data.length) {
      showEmpty(friendSearchResults, "No users found.");
      return;
    }

    friendSearchResults.innerHTML = data.map(profile => `
      <div class="friend-card">
        <span>${escapeHTML(profile.username || "User")}</span>
        <button class="action-btn"
          data-send-request="${escapeHTML(profile.id)}">
          Add Friend
        </button>
      </div>
    `).join("");

  } catch (error) {
    showMessage(error.message);

  } finally {
    friendSearchBtn.disabled = false;
  }
}

friendSearchResults?.addEventListener("click", async event => {
  const button = event.target.closest("[data-send-request]");
  if (!button || !currentUser) return;

  try {
    const { error } = await supabaseClient
      .from("friend_requests")
      .insert({
        sender_id: currentUser.id,
        receiver_id: button.dataset.sendRequest,
        status: "pending"
      });

    if (error) throw error;

    button.disabled = true;
    button.textContent = "Request Sent";

    showMessage("Friend request sent.");

  } catch (error) {
    showMessage(error.message);
  }
});

/* 16. FRIEND REQUESTS */

async function loadFriendRequests() {
  if (!currentUser || !friendRequestsContainer) return;

  const { data, error } = await supabaseClient
    .from("friend_requests")
    .select("id, sender_id, created_at")
    .eq("receiver_id", currentUser.id)
    .eq("status", "pending");

  if (error) throw error;

  if (!data.length) {
    showEmpty(friendRequestsContainer, "No pending requests.");
    return;
  }

  const senderIds = data.map(item => item.sender_id);

  const { data: profiles, error: profileError } =
    await supabaseClient
      .from("profiles")
      .select("id, username")
      .in("id", senderIds);

  if (profileError) throw profileError;

  const profileMap = Object.fromEntries(
    profiles.map(profile => [profile.id, profile.username])
  );

  friendRequestsContainer.innerHTML = data.map(request => `
    <div class="friend-card">
      <span>${escapeHTML(profileMap[request.sender_id] || "User")}</span>
      <button class="action-btn"
        data-accept-request="${escapeHTML(request.id)}">
        Accept
      </button>
      <button class="danger-btn"
        data-reject-request="${escapeHTML(request.id)}">
        Reject
      </button>
    </div>
  `).join("");
}

friendRequestsContainer?.addEventListener("click", async event => {
  const accept = event.target.closest("[data-accept-request]");
  const reject = event.target.closest("[data-reject-request]");

  if ((!accept && !reject) || !currentUser) return;

  try {
    if (accept) {
      const { error } = await supabaseClient
        .from("friend_requests")
        .update({ status: "accepted" })
        .eq("id", accept.dataset.acceptRequest)
        .eq("receiver_id", currentUser.id);

      if (error) throw error;

      showMessage("Friend request accepted.");
    }

    if (reject) {
      const { error } = await supabaseClient
        .from("friend_requests")
        .update({ status: "rejected" })
        .eq("id", reject.dataset.rejectRequest)
        .eq("receiver_id", currentUser.id);

      if (error) throw error;

      showMessage("Friend request rejected.");
    }

    await loadFriendRequests();
    await loadFriends();

  } catch (error) {
    showMessage(error.message);
  }
});

/* 17. FRIEND LIST */

async function loadFriends() {
  if (!currentUser) return;

  const { data, error } = await supabaseClient
    .from("friend_requests")
    .select("sender_id, receiver_id")
    .eq("status", "accepted")
    .or(
      `sender_id.eq.${currentUser.id},receiver_id.eq.${currentUser.id}`
    );

  if (error) throw error;

  const friendIds = [...new Set(data.map(item =>
    item.sender_id === currentUser.id
      ? item.receiver_id
      : item.sender_id
  ))];

  if (!friendIds.length) {
    currentFriends = [];
    showEmpty(friendsContainer, "No friends added yet.");
    updateFriendDropdowns();
    return;
  }

  const { data: profiles, error: profileError } =
    await supabaseClient
      .from("profiles")
      .select("id, username")
      .in("id", friendIds);

  if (profileError) throw profileError;

  currentFriends = profiles || [];

  if (friendsContainer) {
    friendsContainer.innerHTML = currentFriends.map(friend => `
      <div class="friend-card">
        ${escapeHTML(friend.username || "User")}
      </div>
    `).join("");
  }

  updateFriendDropdowns();
}

function updateFriendDropdowns() {
  [locationFriendSelect, callFriendSelect].forEach(select => {
    if (!select) return;

    const oldValue = select.value;

    select.innerHTML =
      '<option value="">Select a friend</option>' +
      currentFriends.map(friend => `
        <option value="${escapeHTML(friend.id)}">
          ${escapeHTML(friend.username || "User")}
        </option>
      `).join("");

    if (currentFriends.some(friend => friend.id === oldValue)) {
      select.value = oldValue;
    }
  });
}

/* 18. CREATE POST AND PHOTO UPLOAD */

createPostBtn?.addEventListener("click", createPost);

async function createPost() {
  if (!currentUser || !createPostBtn) return;

  const content = postContentInput?.value.trim() || "";
  const file = postImageInput?.files?.[0] || selectedPostImage;

  if (!content && !file) {
    showMessage("Write something or select a photo.");
    return;
  }

  if (file && !file.type.startsWith("image/")) {
    showMessage("Please select an image file.");
    return;
  }

  createPostBtn.disabled = true;
  let uploadedImagePath = null;

  try {
    let imagePath = null;

    if (file) {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      imagePath = `${currentUser.id}/${Date.now()}_${safeName}`;

      const { error: uploadError } =
        await supabaseClient.storage
          .from("snappin-media")
          .upload(imagePath, file, {
            contentType: file.type,
            upsert: false
          });

      if (uploadError) throw uploadError;
      uploadedImagePath = imagePath;
    }

    const { error } = await supabaseClient
      .from("posts")
      .insert({
        user_id: currentUser.id,
        content,
        image_url: imagePath
      });

    if (error) throw error;

    if (postContentInput) postContentInput.value = "";
    if (postImageInput) postImageInput.value = "";

    selectedPostImage = null;

    showMessage("Post published successfully.");
    await loadFeed();

  } catch (error) {
    console.error(error);

    if (uploadedImagePath) {
      await supabaseClient.storage
        .from("snappin-media")
        .remove([uploadedImagePath]);
    }

    showMessage(error.message || "Could not publish post.");

  } finally {
    createPostBtn.disabled = false;
  }
}

/* 19. LOAD FEED */

async function loadFeed() {
  if (!currentUser || !feedContainer) return;

  feedContainer.innerHTML = "Loading posts...";

  try {
    const { data: posts, error } = await supabaseClient
      .from("posts")
      .select("id, user_id, content, image_url, created_at")
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) throw error;

    if (!posts.length) {
      showEmpty(feedContainer, "No posts available yet.");
      return;
    }

    const userIds = [...new Set(posts.map(post => post.user_id))];

    const { data: profiles, error: profileError } =
      await supabaseClient
        .from("profiles")
        .select("id, username")
        .in("id", userIds);

    if (profileError) throw profileError;

    const profileMap = Object.fromEntries(
      profiles.map(profile => [profile.id, profile.username])
    );

    let html = "";

    for (const post of posts) {
      let imageHTML = "";

      if (post.image_url) {
        const { data: signedData, error: signedError } =
          await supabaseClient.storage
            .from("snappin-media")
            .createSignedUrl(post.image_url, 3600);

        if (!signedError && signedData?.signedUrl) {
          imageHTML = `
            <img class="post-image"
              src="${escapeHTML(signedData.signedUrl)}"
              alt="Post image">
          `;
        }
      }

      html += `
        <article class="post-card">
          <div class="post-header">
            <strong>${escapeHTML(profileMap[post.user_id] || "User")}</strong>
            <small>${escapeHTML(formatDate(post.created_at))}</small>
          </div>

          <p>${escapeHTML(post.content || "")}</p>
          ${imageHTML}

          ${
            post.user_id === currentUser.id
              ? `<button class="danger-btn"
                   data-delete-post="${escapeHTML(post.id)}">
                   Delete
                 </button>`
              : ""
          }
        </article>
      `;
    }

    feedContainer.innerHTML = html;

  } catch (error) {
    console.error("Feed error:", error);
    showEmpty(feedContainer, "Could not load feed: " + error.message);
  }
}

filterSelect?.addEventListener("change", loadFeed);

/* 20. DELETE OWN POST */

feedContainer?.addEventListener("click", async event => {
  const button = event.target.closest("[data-delete-post]");

  if (!button || !currentUser) return;
  if (!confirm("Delete this post?")) return;

  try {
    const postId = button.dataset.deletePost;

    const { data: post, error: readError } = await supabaseClient
      .from("posts")
      .select("id, image_url")
      .eq("id", postId)
      .eq("user_id", currentUser.id)
      .single();

    if (readError) throw readError;

    const { error } = await supabaseClient
      .from("posts")
      .delete()
      .eq("id", postId)
      .eq("user_id", currentUser.id);

    if (error) throw error;

    if (post.image_url) {
      await supabaseClient.storage
        .from("snappin-media")
        .remove([post.image_url]);
    }

    await loadFeed();

  } catch (error) {
    showMessage(error.message);
  }
});

/* 21. NOTIFICATIONS */

async function loadNotifications() {
  if (!currentUser || !notificationsContainer) return;

  const { data, error } = await supabaseClient
    .from("notifications")
    .select("id, title, message, is_read, created_at")
    .eq("recipient_id", currentUser.id)
    .order("created_at", { ascending: false })
    .limit(30);

  if (error) throw error;

  if (!data.length) {
    showEmpty(notificationsContainer, "No notifications.");
    return;
  }

  notificationsContainer.innerHTML = data.map(item => `
    <div class="notification-card">
      <strong>${escapeHTML(item.title || "Notification")}</strong>
      <p>${escapeHTML(item.message || "")}</p>
      <small>${escapeHTML(formatDate(item.created_at))}</small>

      ${
        !item.is_read
          ? `<button data-read-notification="${escapeHTML(item.id)}">
               Mark as read
             </button>`
          : "<small>Read</small>"
      }
    </div>
  `).join("");
}

notificationsContainer?.addEventListener("click", async event => {
  const button = event.target.closest("[data-read-notification]");

  if (!button || !currentUser) return;

  const { error } = await supabaseClient
    .from("notifications")
    .update({ is_read: true })
    .eq("id", button.dataset.readNotification)
    .eq("recipient_id", currentUser.id);

  if (error) {
    showMessage(error.message);
    return;
  }

  await loadNotifications();
});

/* 22. ONE-TIME LOCATION SHARING */

sendLocationBtn?.addEventListener("click", async () => {
  if (!currentUser) return;

  const receiverId = locationFriendSelect?.value;

  if (!receiverId) {
    showMessage("Select a friend first.");
    return;
  }

  if (!confirm(
    "This shares your current location once with the selected friend. Continue?"
  )) return;

  if (!navigator.geolocation) {
    showMessage("Location is not supported by this browser.");
    return;
  }

  sendLocationBtn.disabled = true;

  navigator.geolocation.getCurrentPosition(
    async position => {
      try {
        const duration = Number(locationDurationSelect?.value || 15);

        if (![15, 30, 60].includes(duration)) {
          throw new Error("Invalid sharing duration.");
        }

        const expiresAt = new Date(
          Date.now() + duration * 60 * 1000
        ).toISOString();

        const { error } = await supabaseClient
          .from("private_location_shares")
          .upsert({
            sender_id: currentUser.id,
            receiver_id: receiverId,
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            updated_at: new Date().toISOString(),
            expires_at: expiresAt
          }, {
            onConflict: "sender_id,receiver_id"
          });

        if (error) throw error;

        showMessage(
          "Your location has been shared once. " +
          "It will expire according to the selected duration."
        );

      } catch (error) {
        showMessage(error.message);

      } finally {
        sendLocationBtn.disabled = false;
      }
    },

    () => {
      sendLocationBtn.disabled = false;
      showMessage("Location permission denied or unavailable.");
    },

    {
      enableHighAccuracy: false,
      timeout: 15000,
      maximumAge: 0
    }
  );
});

stopLocationBtn?.addEventListener("click", async () => {
  if (!currentUser) return;

  const receiverId = locationFriendSelect?.value;

  if (!receiverId) {
    showMessage("Select a friend first.");
    return;
  }

  try {
    const { error } = await supabaseClient
      .from("private_location_shares")
      .delete()
      .eq("sender_id", currentUser.id)
      .eq("receiver_id", receiverId);

    if (error) throw error;

    showMessage("Location sharing stopped.");

  } catch (error) {
    showMessage(error.message);
  }
});

/* 23. CAMERA */

async function startCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    showMessage("Camera requires HTTPS or localhost.");
    return;
  }

  try {
    await stopCamera();

    currentStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: currentCamera },
      audio: false
    });

    if (cameraPreview) {
      cameraPreview.srcObject = currentStream;
    }

    cameraModal?.classList.remove("hidden");
    await cameraPreview?.play();

  } catch (error) {
    console.error(error);
    showMessage("Could not open camera. Check camera permission.");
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

openCameraBtn?.addEventListener("click", startCamera);

closeCameraBtn?.addEventListener("click", async () => {
  await stopCamera();
  cameraModal?.classList.add("hidden");
});

switchCamBtn?.addEventListener("click", async () => {
  if (!currentStream) return;

  currentCamera =
    currentCamera === "environment" ? "user" : "environment";

  await startCamera();
});

/* 24. CAPTURE PHOTO */

captureBtn?.addEventListener("click", () => {
  if (
    !currentStream ||
    !cameraPreview?.videoWidth ||
    !photoCanvas
  ) {
    showMessage("Camera is not ready.");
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

    selectedPostImage = new File(
      [blob],
      `SnapIN_${Date.now()}.jpg`,
      { type: "image/jpeg" }
    );

    if (postImageInput) {
      const transfer = new DataTransfer();
      transfer.items.add(selectedPostImage);
      postImageInput.files = transfer.files;
    }

    showMessage(
      "Photo captured. Now press Create Post to publish it."
    );

    stopCamera();
    cameraModal?.classList.add("hidden");

  }, "image/jpeg", 0.92);
});

/* 25. REALTIME UPDATES */

function subscribeToUpdates() {
  realtimeChannels.forEach(channel => {
    supabaseClient.removeChannel(channel);
  });

  realtimeChannels = [];

  if (!currentUser) return;

  const tables = [
    ["posts", loadFeed],

    ["friend_requests", async () => {
      await loadFriendRequests();
      await loadFriends();
    }],

    ["notifications", loadNotifications]
  ];

  tables.forEach(([table, refresh]) => {
    const channel = supabaseClient
      .channel(`snap-in-${table}-${currentUser.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table
        },
        payload => {
          if (
            table === "notifications" &&
            payload.eventType === "INSERT" &&
            payload.new?.recipient_id === currentUser?.id
          ) {
            SnapINRingtones.playNotification();
          }

          refresh();
        }
      )
      .subscribe();

    realtimeChannels.push(channel);
  });
}

/* 26. CALLING STATUS */

function showCallSetupMessage(type) {
  callModal?.classList.remove("hidden");

  if (callStatus) {
    callStatus.textContent =
      `${type} calling is not connected yet.`;
  }

  showMessage(
    "Audio and video calling will be connected in the next step. " +
    "No call has been started."
  );
}

startAudioCallBtn?.addEventListener("click", () => {
  showCallSetupMessage("Audio");
});

startVideoCallBtn?.addEventListener("click", () => {
  showCallSetupMessage("Video");
});

muteBtn?.addEventListener("click", () => {
  showMessage("No active call.");
});

async function endCurrentCall() {
  SnapINRingtones.stopCall();

  if (localVideo) localVideo.srcObject = null;
  if (remoteVideo) remoteVideo.srcObject = null;
}

endCallBtn?.addEventListener("click", async () => {
  await endCurrentCall();

  callModal?.classList.add("hidden");

  if (callStatus) {
    callStatus.textContent = "Ready to connect.";
  }
});

/* 27. THEMES AND BACKGROUND DECORATIONS */

(() => {
  const body = document.body;
  const messenger = document.querySelector(".messenger-app");
  const conversation = $("conversation-view");
  const welcome = $("welcome-panel");
  const menu = $("settings-menu");

  if (!messenger) return;

  const themes = ["kids", "mens", "girls", "romance"];

  const themeDecorations = {
    kids: [
      "🧸", "⭐", "🌈", "🦋", "🎈", "🍭",
      "🐻", "🌼", "🚀", "🐣", "💫", "🎨"
    ],

    mens: [
      "⚡", "⚽", "🎧", "🚀", "🎮", "🏀",
      "💻", "◇", "◆", "✦", "◈", "⬡"
    ],

    girls: [
      "🌸", "♡", "✿", "🦋", "✨", "🌷",
      "💜", "🌙", "⭐", "🎀", "❀", "♥"
    ],

    romance: [
      "❤️", "💕", "💞", "💘", "🌹", "💌",
      "💗", "✨", "🕊️", "🌷", "💓", "♥"
    ]
  };

  function updateDecorations(theme) {
    const layer = $("snapin-theme-decoration");
    if (!layer) return;

    const symbols = themeDecorations[theme];
    if (!symbols) return;

    layer.querySelectorAll(".theme-deco").forEach((element, index) => {
      element.textContent = symbols[index % symbols.length];
    });
  }

  function applyTheme(theme) {
    if (!themes.includes(theme)) return;

    body.dataset.theme = theme;

    try {
      localStorage.setItem("snapin-theme", theme);
    } catch (error) {
      console.warn("Theme preference could not be saved.", error);
    }

    const selector = $("snapin-theme-select");

    if (selector) selector.value = theme;

    document.querySelectorAll("[data-snapin-theme]").forEach(button => {
      button.classList.toggle(
        "selected",
        button.dataset.snapinTheme === theme
      );
    });

    updateDecorations(theme);
  }

  let savedTheme = "mens";

  try {
    const storedTheme = localStorage.getItem("snapin-theme");

    if (themes.includes(storedTheme)) {
      savedTheme = storedTheme;
    }
  } catch (error) {
    console.warn("Could not read saved theme.", error);
  }

  if (menu && !$("snapin-theme-settings")) {
    const themeBox = document.createElement("div");

    themeBox.id = "snapin-theme-settings";
    themeBox.className = "snapin-theme-settings";

    themeBox.innerHTML = `
      <div class="theme-heading">Appearance</div>

      <label for="snapin-theme-select">
        Choose your theme
      </label>

      <select id="snapin-theme-select">
        <option value="kids">🧸 Kids Theme</option>
        <option value="mens">⚡ Men's Theme</option>
        <option value="girls">🌸 Girls' Theme</option>
        <option value="romance">❤️ Romance Theme</option>
      </select>

      <p class="theme-description">
        Change the look and background of Snap IN.
      </p>
    `;

    menu.prepend(themeBox);

    themeBox.querySelector("select").addEventListener(
      "change",
      event => applyTheme(event.target.value)
    );
  }

  function createDecorationLayer() {
    if ($("snapin-theme-decoration")) return;

    const layer = document.createElement("div");

    layer.id = "snapin-theme-decoration";
    layer.setAttribute("aria-hidden", "true");

    layer.innerHTML = `
      <span class="theme-deco deco-1"></span>
      <span class="theme-deco deco-2"></span>
      <span class="theme-deco deco-3"></span>
      <span class="theme-deco deco-4"></span>
      <span class="theme-deco deco-5"></span>
      <span class="theme-deco deco-6"></span>
      <span class="theme-deco deco-7"></span>
      <span class="theme-deco deco-8"></span>
      <span class="theme-deco deco-9"></span>
      <span class="theme-deco deco-10"></span>
      <span class="theme-deco deco-11"></span>
      <span class="theme-deco deco-12"></span>
    `;

    messenger.appendChild(layer);
  }

  if (!$("snapin-theme-style")) {
    const style = document.createElement("style");

    style.id = "snapin-theme-style";

    style.textContent = `
      .snapin-theme-settings {
        padding: 8px 0 14px;
        border-bottom: 1px solid var(--wa-border);
      }

      .snapin-theme-settings .theme-heading {
        margin-bottom: 12px;
        color: var(--wa-text);
        font-size: 14px;
        font-weight: 800;
      }

      .snapin-theme-settings label {
        display: block;
        margin-bottom: 8px;
        color: var(--wa-muted);
        font-size: 11px;
      }

      .snapin-theme-settings select {
        width: 100%;
        height: 42px;
        padding: 0 10px;
        color: var(--wa-text);
        background: var(--wa-input);
        border: 1px solid var(--wa-border);
        border-radius: 10px;
        outline: none;
      }

      .theme-description {
        margin-top: 9px;
        color: var(--wa-muted);
        font-size: 10px;
        line-height: 1.5;
      }

      #snapin-theme-decoration {
        position: absolute;
        inset: 76px 0 0;
        overflow: hidden;
        pointer-events: none;
        z-index: 0;
        opacity: .12;
      }

      #snapin-theme-decoration .theme-deco {
        position: absolute;
        display: block;
        font-size: 30px;
        line-height: 1;
        user-select: none;
        opacity: .55;
        animation: snapin-float 9s ease-in-out infinite alternate;
      }

      #snapin-theme-decoration .deco-1 { top: 8%; left: 8%; }
      #snapin-theme-decoration .deco-2 { top: 17%; right: 12%; }
      #snapin-theme-decoration .deco-3 { top: 36%; left: 18%; }
      #snapin-theme-decoration .deco-4 { top: 48%; right: 8%; }
      #snapin-theme-decoration .deco-5 { top: 68%; left: 7%; }
      #snapin-theme-decoration .deco-6 { top: 78%; right: 19%; }
      #snapin-theme-decoration .deco-7 { top: 25%; left: 48%; }
      #snapin-theme-decoration .deco-8 { top: 58%; left: 43%; }
      #snapin-theme-decoration .deco-9 { top: 88%; left: 38%; }
      #snapin-theme-decoration .deco-10 { top: 10%; left: 76%; }
      #snapin-theme-decoration .deco-11 { top: 42%; left: 78%; }
      #snapin-theme-decoration .deco-12 { top: 84%; left: 72%; }

      @keyframes snapin-float {
        from { transform: translateY(-5px) rotate(-7deg); }
        to { transform: translateY(8px) rotate(7deg); }
      }

      .messenger-app {
        position: relative;
        isolation: isolate;
      }

      .conversation-view,
      .welcome-panel,
      .message-area,
      .conversation-header,
      .composer {
        position: relative;
      }

      .conversation-view,
      .welcome-panel {
        z-index: 1;
      }

      #snapin-theme-decoration {
        z-index: 0;
      }

      #snapin-back-button {
        display: none;
        flex-shrink: 0;
        margin-right: 8px;
      }

      @media (max-width: 760px) {
        #snapin-back-button {
          display: inline-grid;
          place-items: center;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        #snapin-theme-decoration .theme-deco {
          animation: none;
        }
      }
    `;

    document.head.appendChild(style);
  }

  createDecorationLayer();
  applyTheme(savedTheme);

  document.querySelectorAll(
    '[data-chat^="demo"], .demo-chat, .demo-message'
  ).forEach(element => element.remove());

  if (conversation) {
    const header = conversation.querySelector(".conversation-header");

    if (header && !$("snapin-back-button")) {
      const backButton = document.createElement("button");

      backButton.id = "snapin-back-button";
      backButton.type = "button";
      backButton.className = "icon-btn";
      backButton.textContent = "‹";
      backButton.setAttribute("aria-label", "Back to chats");

      header.prepend(backButton);

      backButton.addEventListener("click", () => {
        messenger.classList.remove("chat-open");
        conversation.classList.remove("active");

        if (welcome) welcome.style.display = "";

        document.querySelectorAll(".chat-item").forEach(item => {
          item.classList.remove("selected");
        });
      });
    }
  }

  const sidebar = document.querySelector(".chat-sidebar");

  sidebar?.addEventListener("click", event => {
    const chat = event.target.closest(".chat-item");

    if (!chat || !sidebar.contains(chat)) return;

    sidebar.querySelectorAll(".chat-item").forEach(item => {
      item.classList.remove("selected");
    });

    chat.classList.add("selected");

    messenger.classList.add("chat-open");
    conversation?.classList.add("active");

    if (welcome) welcome.style.display = "none";
  });

  if (window.matchMedia("(min-width: 761px)").matches) {
    conversation?.classList.remove("active");
  }

})();

/* 28. INITIALIZE SINGLE RINGTONE */

SnapINRingtones.initialize();

/* 29. CLEANUP */

window.addEventListener("beforeunload", () => {
  if (currentStream) {
    currentStream.getTracks().forEach(track => track.stop());
  }

  SnapINRingtones.stop();
});

/* 30. START APPLICATION */

checkLoginSession();
