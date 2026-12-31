
/* =========================================
   SNAP IN - APP.JS
   Authentication, Profiles, Friends,
   Posts, Feed, Privacy, Notifications,
   Camera, Location, Themes, Navigation
========================================= */

/* 1. SUPABASE CONFIGURATION */

// Keep this value aligned with the app-version meta tag in index.html.
const APP_BUILD_VERSION = document.querySelector('meta[name="app-version"]')?.getAttribute("content") || "2026.12.26.57";

const SUPABASE_URL = "https://qxmrjwugyoqxnvtruznd.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_c6So9hrRFHCO-sKU0_4dqQ_aDYP3bq1";

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_ANON_KEY
);

async function sendSnapInPushEvent(type, recordId, recipientId = null) {
  if (!currentUser || !recordId) return;
  try {
    const { error } = await supabaseClient.functions.invoke("snapin-push", {
      body: { type, record_id: recordId, recipient_id: recipientId }
    });
    if (error) console.warn("Snap IN push event could not be delivered:", error.message || error);
  } catch (error) {
    console.warn("Snap IN push event failed:", error);
  }
}

/* 2. HTML ELEMENTS */

const $ = id => document.getElementById(id);

const splashScreen = $("splash-screen");
const authScreen = $("auth-screen");
const mainScreen = $("main-screen");

const authIdentifierInput = $("auth-identifier");
const passwordInput = $("password-input");
const loginBtn = $("login-btn");
const authStatus = $("auth-status");
let passwordRecoveryOnLoad = new URLSearchParams(location.hash.replace(/^#/, "")).get("type") === "recovery";
const displayUsername = $("display-username");

const settingsBtn = $("settings-btn");
const settingsMenu = $("settings-menu");
const privacySelect = $("privacy-select");
const toggleDeviceMode = $("toggle-device-mode");
const enableNotifBtn = $("enable-notif-btn");
const logoutBtn = $("logout-btn");
const appUpdateBtn = $("app-update-btn");
const appUpdateStatus = $("app-update-status");

// Reliable PWA update flow: background checks only report availability.
// A single manual tap installs the latest published build; the service worker
// then serves fresh HTML on every future launch while retaining offline fallback.
function compareSnapInVersions(left, right) {
  // The final segment is the update sequence (5, 6, 7...).
  // The date in the label is a calendar date and may be corrected independently.
  const buildNumber = value => {
    const parts = String(value || "").split(".");
    return Number(parts[parts.length - 1]) || 0;
  };
  const a = buildNumber(left);
  const b = buildNumber(right);
  return a === b ? 0 : (a > b ? 1 : -1);
}

let snapInUpdateCheckRunning = false;
let snapInInstallingUpdate = false;

function installSnapInBuild(version) {
  if (snapInInstallingUpdate) return;
  snapInInstallingUpdate = true;
  if (appUpdateStatus) appUpdateStatus.textContent = "Installing update " + version + "…";
  if (appUpdateBtn) {
    appUpdateBtn.disabled = true;
    appUpdateBtn.textContent = "Installing…";
  }
  const target = new URL("./index.html", location.href);
  target.searchParams.set("snapin-build", version);
  target.searchParams.set("fresh", String(Date.now()));
  location.replace(target.toString());
}

async function checkSnapInAppUpdate(installIfAvailable = false) {
  if (snapInUpdateCheckRunning || snapInInstallingUpdate) return;
  snapInUpdateCheckRunning = true;
  if (installIfAvailable && appUpdateStatus) appUpdateStatus.textContent = "Checking and installing if available…";
  if (appUpdateBtn) appUpdateBtn.disabled = true;

  try {
    const checkUrl = new URL("./index.html", location.href);
    checkUrl.searchParams.set("snapin-version-check", String(Date.now()));
    const response = await fetch(checkUrl.toString(), {
      cache: "no-store",
      headers: { "Cache-Control": "no-cache, no-store, max-age=0", "Pragma": "no-cache" }
    });
    if (!response.ok) throw new Error("Could not reach the latest app version.");
    const source = await response.text();
    const match = source.match(/<meta\s+name=["']app-version["']\s+content=["']([^"']+)["']/i);
    const latest = match?.[1];
    if (!latest) throw new Error("Latest app version could not be read.");

    const comparison = compareSnapInVersions(latest, APP_BUILD_VERSION);
    if (comparison > 0) {
      if (appUpdateStatus) appUpdateStatus.textContent = "Update available · " + latest;
      if (appUpdateBtn) appUpdateBtn.textContent = "⬆ Install Update";
      if (installIfAvailable) {
        installSnapInBuild(latest);
        return;
      }
    } else if (comparison === 0) {
      if (appUpdateStatus) appUpdateStatus.textContent = "App is up to date · " + APP_BUILD_VERSION;
      if (appUpdateBtn) appUpdateBtn.textContent = "✓ App is up to date";
    } else {
      // A stale CDN response must never cause a downgrade or a false success.
      if (appUpdateStatus) appUpdateStatus.textContent = "Server is still syncing · installed build " + APP_BUILD_VERSION;
      if (appUpdateBtn) appUpdateBtn.textContent = "↻ Check App Update";
    }
  } catch (error) {
    console.error("Snap IN update check failed:", error);
    if (appUpdateStatus) appUpdateStatus.textContent = "Update check failed · " + (error.message || "Try again");
    if (appUpdateBtn) appUpdateBtn.textContent = "↻ Check App Update";
  } finally {
    snapInUpdateCheckRunning = false;
    if (appUpdateBtn && !snapInInstallingUpdate) appUpdateBtn.disabled = false;
  }
}

appUpdateBtn?.addEventListener("click", () => checkSnapInAppUpdate(true));

// Background checks never reload the page, so the opening animation is not interrupted.
window.addEventListener("online", () => checkSnapInAppUpdate(false));
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") checkSnapInAppUpdate(false);
});
window.setInterval(() => {
  if (document.visibilityState === "visible") checkSnapInAppUpdate(false);
}, 60000);
window.setTimeout(() => checkSnapInAppUpdate(false), 2500);

// Network-first PWA shell: every launch asks GitHub Pages for the current files.
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js?v=2026.12.26.57", {
      scope: "./",
      updateViaCache: "none"
    }).then(registration => registration.update()).catch(error => {
      console.warn("Snap IN offline/update worker registration failed:", error);
    });
  });
}


/* Snap IN signature two-note plucked chime for foreground/live app sessions.
   Android Web Push background sound remains controlled by the browser/OS. */
let snapInAudioContext = null;
function playSnapInSignatureTone() {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    snapInAudioContext ||= new AudioContextClass();
    if (snapInAudioContext.state === "suspended") snapInAudioContext.resume().catch(() => {});
    const ctx = snapInAudioContext, start = ctx.currentTime + 0.015;
    [659.25, 987.77].forEach((frequency, index) => {
      const at = start + index * 0.115;
      const osc = ctx.createOscillator(), overtone = ctx.createOscillator();
      const gain = ctx.createGain(), overtoneGain = ctx.createGain();
      osc.type = "triangle"; osc.frequency.setValueAtTime(frequency, at);
      overtone.type = "sine"; overtone.frequency.setValueAtTime(frequency * 2.01, at);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(index === 0 ? 0.105 : 0.085, at + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.42);
      overtoneGain.gain.setValueAtTime(0.0001, at);
      overtoneGain.gain.exponentialRampToValueAtTime(0.018, at + 0.01);
      overtoneGain.gain.exponentialRampToValueAtTime(0.0001, at + 0.19);
      osc.connect(gain); gain.connect(ctx.destination);
      overtone.connect(overtoneGain); overtoneGain.connect(ctx.destination);
      osc.start(at); overtone.start(at); osc.stop(at + 0.44); overtone.stop(at + 0.2);
    });
  } catch (error) { console.debug("Snap IN tone unavailable:", error); }
}
navigator.serviceWorker?.addEventListener("message", event => {
  if (event.data?.type === "SNAPIN_PUSH_RECEIVED") playSnapInSignatureTone();
});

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
const snapAiQueryInput = $("snap-ai-query");
const snapAiLearnButton = $("snap-ai-learn-btn");
const snapAiKbSearchButton = $("snap-ai-kb-search-btn");
const snapAiRefreshButton = $("snap-ai-refresh-btn");
const snapAiStatus = $("snap-ai-status");
const snapAiResults = $("snap-ai-results");
const snapAiSources = $("snap-ai-sources");

const conversationView = $("conversation-view");
const welcomePanel = $("welcome-panel");
const friendSearchModal = $("friend-search-modal");
const friendSearchModalInput = $("friend-search-input-modal");
const friendSearchModalResults = $("friend-search-modal-results");
const friendRequestsModalContainer = $("friend-requests-modal-container");

/* 3. APP STATE */

let currentUser = null;
let currentProfile = null;
let pendingQrUsername = null;
let activeQrScanner = null;
let pendingSuggestedUsername = null;
let currentStream = null;
let currentCamera = "environment";
let currentFriends = [];
let latestChatMessages = new Map();
let currentIncomingRequests = [];
let realtimeChannels = [];
let selectedPostImage = null;
let interfaceLoadingUserId = null;
let activeConversationFriendId = null;
let activeCall = null;
let peerConnection = null;
let localMediaStream = null;
let callSignalChannel = null;
let messageChannel = null;
let presenceChannels = new Map();
let deliveryChannel = null;
let typingChannel = null;
let presenceUserIds = new Set();
let typingTimer = null;
let typingChannelReady = false;
let typingLastSent = false;
let typingFriendIsTyping = false;
let messageSwipeStart = null;
let pendingReplyTo = null;
let onlineHeartbeat = null;
let presenceRefreshInterval = null;
let incomingCallSession = null;
let customProfileDetails = [];
let clearProfileAvatar = false;
let profilePreviewObjectUrl = null;
let messageImageUpload = null;
let messageMediaType = null;
let messageAllowSave = true;
let messageAllowScreenshot = true;
let outgoingCallTimeout = null;
let pendingIceCandidates = [];
let messageActionTarget = null;
let messageActionMenu = null;
let messageLongPressTimer = null;
let messageLoadToken = 0;
let activeMessages = [];
let chatUserSettings = new Map();
let chatBlockRelations = new Map();
let chatLockResetRequests = [];
let voiceRecorder = null;
let voiceChunks = [];
let voiceRecording = false;
let voiceRecordingStartedAt = 0;
let voiceTimerInterval = null;
let pendingVoiceObjectUrl = null;
let callScreenStream = null;
let callCameraFacing = 'user';
let callMicMuted = false;
let callCameraEnabled = true;
let callSpeakerEnabled = true;
let callOfferProcessing = false;
let remoteAudioElement = null;

/* 4. GENERAL HELPERS */

function showMessage(message) {
  alert(message);
}

const SNAPIN_SPLASH_STARTED_AT = performance.now();

// Start the opening-only logo motion only after the exact logo image is decoded.
(() => {
  const logo = document.querySelector("#splash-screen .app-logo");
  const image = logo?.querySelector("img");
  if (!logo || !image) return;
  const revealMotion = () => logo.classList.add("logo-ready");
  if (image.complete && image.naturalWidth > 0) {
    if (typeof image.decode === "function") image.decode().then(revealMotion).catch(revealMotion);
    else revealMotion();
  } else {
    image.addEventListener("load", revealMotion, { once: true });
    image.addEventListener("error", revealMotion, { once: true });
  }
})();
let snapInPendingScreenTimer = null;
let snapInPendingScreen = null;

function showScreen(screen) {
  if (screen && screen !== splashScreen && splashScreen?.classList.contains("active")) {
    snapInPendingScreen = screen;
    const elapsed = performance.now() - SNAPIN_SPLASH_STARTED_AT;
    const splashMinimum = Number(window.snapinSplashMinimumMs) || 1550;
    const wait = Math.max(0, splashMinimum - elapsed);
    if (wait > 0) {
      if (!snapInPendingScreenTimer) {
        snapInPendingScreenTimer = setTimeout(() => {
          const nextScreen = snapInPendingScreen;
          snapInPendingScreen = null;
          snapInPendingScreenTimer = null;
          showScreen(nextScreen);
        }, wait);
      }
      return;
    }
  }
  clearTimeout(snapInPendingScreenTimer);
  snapInPendingScreenTimer = null;
  snapInPendingScreen = null;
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
function linkifyPhoneText(value = "") {
  return String(value).replace(/(\+?\d[\d\s().-]{6,}\d)/g, (match) => {
    const digits = match.replace(/\D/g, "");
    if (digits.length < 8 || digits.length > 15 ||
        /^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}$/.test(match.trim()) ||
        /^\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}$/.test(match.trim())) {
      return escapeHTML(match);
    }
    return '<a class="message-phone-link" href="tel:' + digits + '">' + escapeHTML(match) + '</a>';
  });
}

function linkifyMessageText(value = "") {
  const source = String(value || "");
  const urlPattern = /(?:https?:\/\/|www\.)[^\s]+/gi;
  let output = "", cursor = 0, match;
  while ((match = urlPattern.exec(source))) {
    output += linkifyPhoneText(source.slice(cursor, match.index));
    let raw = match[0], trailing = "";
    while (/[.,!?;:)\]}]$/.test(raw)) {
      trailing = raw.slice(-1) + trailing;
      raw = raw.slice(0, -1);
    }
    if (raw) {
      const href = /^https?:\/\//i.test(raw) ? raw : "https://" + raw;
      output += '<a class="message-link" href="' + escapeHTML(href) + '" target="_blank" rel="noopener noreferrer">' + escapeHTML(raw) + '</a>';
    }
    output += escapeHTML(trailing);
    cursor = match.index + match[0].length;
  }
  output += linkifyPhoneText(source.slice(cursor));
  return output.replace(/\r?\n/g, "<br>");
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

function getDisplayName(profile, fallback = "User") {
  if (!profile) return fallback;

  const fullName = [
    profile.first_name,
    profile.last_name
  ].filter(Boolean).join(" ").trim();

  if (fullName) return fullName;
  if (profile.display_name) return profile.display_name;

  return profile.username || fallback;
}

function getProfilePicture(profile) {
  if (!profile) return "";
  const candidate = profile.profile_picture_url || profile.avatar_url || "";
  return candidate.startsWith("https://") || candidate.startsWith("http://") ? candidate : "";
}

function getProfileEmoji(profile) {
  const candidate = profile?.avatar_emoji || profile?.avatar_url || "";
  return typeof candidate === "string" && candidate.startsWith("emoji:")
    ? candidate.slice(6)
    : "";
}

function renderAvatar(profile, className = "avatar") {
  const url = getProfilePicture(profile);
  if (url) {
    return `<img class="${escapeHTML(className)}" src="${escapeHTML(url)}" alt="">`;
  }

  const emoji = getProfileEmoji(profile);
  const name = getDisplayName(profile);
  return `<div class="${escapeHTML(className)}${emoji ? " avatar-emoji" : ""}">${escapeHTML(emoji || name.charAt(0).toUpperCase())}</div>`;
}

function renderAvatarLightbox(profile, className = "avatar") {
  const url = getProfilePicture(profile);
  if (!url) return renderAvatar(profile, className);
  return `<button type="button" class="avatar-lightbox-trigger" data-open-avatar="${escapeHTML(url)}" aria-label="View profile picture full screen">${renderAvatar(profile, className)}</button>`;
}

const PROFILE_PRIVACY_FIELDS = [
  { key: "username", label: "Username / Searchability" },
  { key: "full_name", label: "Full Name" },
  { key: "date_of_birth", label: "Date of Birth" },
  { key: "status", label: "Status" },
  { key: "bio", label: "Bio / About" },
  { key: "location", label: "Location / City" },
  { key: "phone_number", label: "Mobile Number" },
  { key: "profile_picture", label: "Profile Picture" },
  { key: "member_since", label: "Member Since" }
];

function defaultProfilePrivacy() {
  return {
    username: "private",
    full_name: "private",
    date_of_birth: "private",
    status: "private",
    bio: "private",
    location: "private",
    phone_number: "private",
    profile_picture: "private",
    member_since: "private"
  };
}

function getProfilePrivacy(profile = currentProfile) {
  return { ...defaultProfilePrivacy(), ...(profile?.privacy_settings || {}) };
}

function getCustomDetails(profile) {
  if (Array.isArray(profile?.custom_details)) return profile.custom_details;
  if (typeof profile?.custom_details === "string") {
    try {
      const parsed = JSON.parse(profile.custom_details);
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {}
  }
  return [];
}

/* 6. AUTHENTICATION */

/* Name-based username suggestions. Never invent random digits or unrelated words. */
function usernameNameParts(first,last=""){const clean=value=>String(value||"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");return {first:clean(first),last:clean(last)};}
function makeUsernameSuggestions(first,last=""){const p=usernameNameParts(first,last);if(!p.first&&!p.last)return [];const f=p.first,l=p.last;const candidates=[f+l,f+"."+l,f+"_"+l,l+f,f+(l?l[0]:""),(f?f[0]:"")+l,l+(f?f[0]:"")];const seen=new Set();return candidates.filter(x=>x.length>=3&&x.length<=24&&/^[a-z0-9_.]+$/.test(x)&&!seen.has(x)&&seen.add(x)).slice(0,5);}
function escapeUsernameForIlike(value){return String(value||"").replace(/[\\%_]/g,"\\function renderUsernameSuggestions(containerId,first,last,targetId){");}
function renderUsernameSuggestions(containerId,first,last,targetId){const box=$(containerId);if(!box)return;const suggestions=makeUsernameSuggestions(first,last);if(!first?.trim()&&!last?.trim()){box.innerHTML="";return;}if(suggestions.length<5){box.innerHTML='<p class="username-suggestion-hint">Add your full name to get 5 clean username suggestions.</p>';return;}box.innerHTML='<p class="username-suggestion-hint">Username suggestions based on your name</p><div class="username-suggestion-list">'+suggestions.map(value=>'<button type="button" class="username-suggestion-chip" data-suggest-username="'+escapeHTML(value)+'" data-target-input="'+escapeHTML(targetId)+'">@'+escapeHTML(value)+'</button>').join("")+'</div>';}
function requestSuggestedUsername(value,targetId){pendingSuggestedUsername={value,targetId};const label=$("username-confirm-value");if(label)label.textContent="@"+value;$("username-confirm-modal")?.classList.remove("hidden");}
function closeUsernameConfirm(){pendingSuggestedUsername=null;$("username-confirm-modal")?.classList.add("hidden");}
document.addEventListener("click",event=>{const button=event.target.closest("[data-suggest-username]");if(!button)return;requestSuggestedUsername(button.dataset.suggestUsername,button.dataset.targetInput);});
$("cancel-username-confirm-btn")?.addEventListener("click",closeUsernameConfirm);
$("cancel-username-confirm-btn-bottom")?.addEventListener("click",closeUsernameConfirm);
$("accept-username-confirm-btn")?.addEventListener("click",()=>{if(!pendingSuggestedUsername)return;const target=$(pendingSuggestedUsername.targetId);if(target){target.value=pendingSuggestedUsername.value;target.dispatchEvent(new Event("input",{bubbles:true}));}closeUsernameConfirm();});
$("signup-name")?.addEventListener("input",()=>renderUsernameSuggestions("signup-username-suggestions",$("signup-name").value,"","signup-username"));
$("profile-first-name")?.addEventListener("input",()=>renderUsernameSuggestions("profile-username-suggestions",$("profile-first-name").value,$("profile-last-name")?.value,"profile-username"));
$("profile-last-name")?.addEventListener("input",()=>renderUsernameSuggestions("profile-username-suggestions",$("profile-first-name")?.value,$("profile-last-name").value,"profile-username"));



function setAuthView(view) {
  const views = { login: $("auth-login-view"), signup: $("auth-signup-view"), forgot: $("auth-forgot-view"), reset: $("auth-reset-view") };
  Object.entries(views).forEach(([name, element]) => element?.classList.toggle("hidden", name !== view));
  const titles = { login: "Welcome back", signup: "Create your Snap IN account", forgot: "Recover your account", reset: "Choose a new password" };
  if ($("auth-subtitle")) $("auth-subtitle").textContent = titles[view] || "Welcome to Snap IN";
  if (authStatus && view !== "reset") {
    authStatus.textContent = view === "signup" ? "A verification link will be sent to your email." : "";
    authStatus.classList.remove("auth-status-error");
  }
}
function setAuthStatus(message, isError = false) {
  if (!authStatus) return;
  authStatus.textContent = message;
  authStatus.classList.toggle("auth-status-error", Boolean(isError));
}
function setButtonBusy(button, busy, busyLabel, normalLabel) {
  if (!button) return;
  button.disabled = busy;
  button.textContent = busy ? busyLabel : normalLabel;
}
$("show-signup-btn")?.addEventListener("click", () => setAuthView("signup"));
$("show-login-btn")?.addEventListener("click", () => setAuthView("login"));
$("forgot-password-link")?.addEventListener("click", () => {
  $("forgot-identifier").value = authIdentifierInput?.value.trim() || "";
  setAuthView("forgot");
});
$("forgot-back-btn")?.addEventListener("click", () => setAuthView("login"));

async function loginWithIdentifier() {
  const identifier = authIdentifierInput?.value.trim() || "";
  const password = passwordInput?.value || "";
  if (!identifier || !password) return setAuthStatus("Enter your username/email and password.", true);
  setButtonBusy(loginBtn, true, "Logging in...", "Login");
  try {
    let data, error;
    if (identifier.includes("@")) {
      ({ data, error } = await supabaseClient.auth.signInWithPassword({ email: identifier.toLowerCase(), password }));
    } else {
      const result = await supabaseClient.functions.invoke("username-login", { body: { identifier, password } });
      if (result.error) throw result.error;
      if (result.data?.error) throw new Error(result.data.error);
      data = result.data;
      if (data?.session) {
        const { error: sessionError } = await supabaseClient.auth.setSession(data.session);
        if (sessionError) throw sessionError;
      }
    }
    if (error) throw error;
    if (!data?.user && !data?.session) throw new Error("Login failed. Check your details.");
    passwordInput.value = "";
    await updateUserInterface(data.user || data.session.user);
  } catch (error) {
    console.error("Login failed:", error);
    setAuthStatus(error.message || "Login failed. Check your details.", true);
  } finally {
    setButtonBusy(loginBtn, false, "Logging in...", "Login");
  }
}
loginBtn?.addEventListener("click", loginWithIdentifier);
authIdentifierInput?.addEventListener("keydown", event => { if (event.key === "Enter") passwordInput?.focus(); });
passwordInput?.addEventListener("keydown", event => { if (event.key === "Enter") loginWithIdentifier(); });

$("create-account-btn")?.addEventListener("click", async () => {
  const username = $("signup-username")?.value.trim() || "";
  const signupName = $("signup-name")?.value.trim() || "";
  const email = $("signup-email")?.value.trim().toLowerCase() || "";
  const password = $("signup-password")?.value || "";
  const button = $("create-account-btn");
  if (!/^[a-zA-Z0-9_.]{3,24}$/.test(username)) return setAuthStatus("Username must be 3–24 characters: letters, numbers, dot or underscore.", true);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setAuthStatus("Enter a valid email address.", true);
  if (password.length < 6) return setAuthStatus("Password must contain at least 6 characters.", true);
  setButtonBusy(button, true, "Creating account...", "Create Account");
  try {
    const { data: usernameCheck, error: usernameCheckError } = await supabaseClient.functions.invoke("username-login", {
      body: { action: "check_username", identifier: username }
    });
    if (usernameCheckError) throw usernameCheckError;
    if (usernameCheck?.available !== true) throw new Error("This username is already taken. Choose another one.");
    const { data, error } = await supabaseClient.auth.signUp({ email, password, options: { data: { username, full_name: signupName || null, first_name: signupName.split(/\s+/)[0] || null, last_name: signupName.split(/\s+/).slice(1).join(" ") || null } } });
    if (error) throw error;
    if (data.session && data.user) {
      await updateUserInterface(data.user);
      setAuthStatus("Account created successfully.");
    } else {
      setAuthStatus("Account request submitted. Open the verification link sent to your email, then log in.");
      $("signup-password").value = "";
    }
  } catch (error) {
    console.error("Account creation failed:", error);
    setAuthStatus(error.message || "Could not create account.", true);
  } finally {
    setButtonBusy(button, false, "Creating account...", "Create Account");
  }
});

$("send-reset-link-btn")?.addEventListener("click", async () => {
  const identifier = $("forgot-identifier")?.value.trim() || "";
  const button = $("send-reset-link-btn");
  if (!identifier) return setAuthStatus("Enter your username or registered email.", true);
  setButtonBusy(button, true, "Sending...", "Send Reset Link");
  try {
    const { data, error } = await supabaseClient.functions.invoke("username-login", { body: { action: "reset", identifier } });
    if (error) throw error;
    if (data?.error) throw new Error(data.error);
    setAuthStatus("If the account exists, a password reset link has been sent to its registered email.");
  } catch (error) {
    console.error("Password reset request failed:", error);
    setAuthStatus(error.message || "Could not send reset link. Try again later.", true);
  } finally {
    setButtonBusy(button, false, "Sending...", "Send Reset Link");
  }
});

$("save-new-password-btn")?.addEventListener("click", async () => {
  const password = $("new-password-input")?.value || "";
  const confirmation = $("confirm-password-input")?.value || "";
  const button = $("save-new-password-btn");
  if (password.length < 6) return setAuthStatus("New password must contain at least 6 characters.", true);
  if (password !== confirmation) return setAuthStatus("The passwords do not match.", true);
  setButtonBusy(button, true, "Saving...", "Save New Password");
  try {
    const { error } = await supabaseClient.auth.updateUser({ password });
    if (error) throw error;
    await supabaseClient.auth.signOut();
    $("new-password-input").value = "";
    $("confirm-password-input").value = "";
    if (authIdentifierInput) authIdentifierInput.value = "";
    passwordRecoveryOnLoad = false;
    setAuthView("login");
    setAuthStatus("Password changed successfully. Log in with your new password.");
  } catch (error) {
    console.error("Password update failed:", error);
    setAuthStatus(error.message || "Could not update password. Open the latest reset link and try again.", true);
  } finally {
    setButtonBusy(button, false, "Saving...", "Save New Password");
  }
});
if (passwordRecoveryOnLoad) {
  setAuthView("reset");
  showScreen(authScreen);
}

/* 7. USER PROFILE */

/* 7. USER PROFILE */

async function loadProfile() {
  if (!currentUser) return;

  // Load only the logged-in user's profile through the secure RPC function.
  const { data, error } = await supabaseClient.rpc("get_my_profile");

  if (error) {
    console.error("Profile loading failed:", error);
    throw error;
  }

  if (!data) {
    throw new Error("Profile record not found.");
  }

  currentProfile = data;

  if (displayUsername) {
    displayUsername.textContent = getDisplayName(
      data,
      getUsername(currentUser)
    );
  }

  if (privacySelect) {
    privacySelect.value = data.is_private ? "private" : "public";
  }

  const ownAvatar = document.querySelector(".profile-strip .my-avatar");
  if (ownAvatar) {
    ownAvatar.outerHTML = renderAvatar(data, "avatar my-avatar");
  }

  customProfileDetails = getCustomDetails(data).map(detail => ({
    title: detail.title || "",
    value: detail.value || "",
    visible: detail.visible !== false,
    visibility: detail.visibility === "public" ? "public" : "private"
  }));
  refreshAccountDetails();
  if (!$('my-qr-panel')?.classList.contains('hidden')) renderMyQrCode();
}

/* PROFILE EDITOR + ACCOUNT DETAILS */
const profileBtn = $("my-account-settings-btn");
const profileModal = $("profile-modal");
const closeProfileBtn = $("close-profile-btn");
const saveProfileBtn = $("save-profile-btn");
const privacySettingsBtn = $("privacy-settings-btn");
const privacySettingsModal = $("privacy-settings-modal");
const privacySettingsList = $("privacy-settings-list");
const savePrivacySettingsBtn = $("save-privacy-settings-btn");

function renderPrivacySettings() {
  if (!privacySettingsList) return;
  const settings = getProfilePrivacy();
  privacySettingsList.innerHTML = PROFILE_PRIVACY_FIELDS.map(field => `
    <label class="privacy-setting-row">
      <span>${escapeHTML(field.label)}</span>
      <select data-privacy-field="${escapeHTML(field.key)}">
        <option value="public" ${settings[field.key] === "public" ? "selected" : ""}>Public</option>
        <option value="private" ${settings[field.key] !== "public" ? "selected" : ""}>Private</option>
      </select>
    </label>`).join("");
}

function openPrivacySettings() {
  if (!currentUser || !privacySettingsModal) return;
  renderPrivacySettings();
  privacySettingsModal.classList.remove("hidden");
  settingsMenu?.classList.add("hidden");
}

privacySettingsBtn?.addEventListener("click", openPrivacySettings);
$("close-privacy-settings-btn")?.addEventListener("click", () => privacySettingsModal?.classList.add("hidden"));
privacySettingsModal?.addEventListener("click", event => {
  if (event.target === privacySettingsModal) privacySettingsModal.classList.add("hidden");
});

savePrivacySettingsBtn?.addEventListener("click", async () => {
  if (!currentUser) return;
  const nextSettings = { ...getProfilePrivacy() };
  privacySettingsList?.querySelectorAll("[data-privacy-field]").forEach(select => {
    nextSettings[select.dataset.privacyField] = select.value === "public" ? "public" : "private";
  });
  savePrivacySettingsBtn.disabled = true;
  const oldText = savePrivacySettingsBtn.textContent;
  savePrivacySettingsBtn.textContent = "Saving...";
  try {
    const { error } = await supabaseClient.from("profiles")
      .update({ privacy_settings: nextSettings, updated_at: new Date().toISOString() })
      .eq("id", currentUser.id);
    if (error) throw error;
    currentProfile = { ...currentProfile, privacy_settings: nextSettings };
    privacySettingsModal?.classList.add("hidden");
    showMessage("Privacy settings saved.");
  } catch (error) {
    showMessage(error.message || "Could not save privacy settings.");
  } finally {
    savePrivacySettingsBtn.disabled = false;
    savePrivacySettingsBtn.textContent = oldText;
  }
});



function refreshAccountDetails() {
  const setText = (id, value) => { const el = $(id); if (el) el.textContent = value || "Not available"; };
  setText("account-email", currentUser?.email);
  setText("account-phone", currentProfile?.phone_number || "Not added");
  setText("account-username", currentProfile?.username || getUsername(currentUser));
  setText("account-created", currentUser?.created_at ? new Date(currentUser.created_at).toLocaleDateString() : "");
  setText("account-user-id", currentUser?.id);

  const menuAvatar = $("my-account-menu-avatar");
  if (menuAvatar) {
    menuAvatar.innerHTML = renderAvatar(currentProfile, "my-account-avatar-render");
    menuAvatar.setAttribute("aria-label", "My profile picture");
  }
}

function renderCustomProfileDetails() {
  const container = $("custom-details-list");
  if (!container) return;
  container.innerHTML = customProfileDetails.map((detail, index) => `
    <div class="custom-detail-row" data-custom-detail="${index}">
      <input type="text" data-detail-title maxlength="40" placeholder="Label" value="${escapeHTML(detail.title)}">
      <input type="text" data-detail-value maxlength="100" placeholder="Value" value="${escapeHTML(detail.value)}">
      <label class="custom-detail-privacy">Privacy
        <select data-detail-visibility>
          <option value="public" ${detail.visibility === "public" ? "selected" : ""}>Public</option>
          <option value="private" ${detail.visibility === "private" ? "selected" : ""}>Private</option>
        </select>
      </label>
      <button type="button" data-remove-detail="${index}">Remove</button>
    </div>`).join("") || '<p class="empty-message">No extra details added.</p>';
}

function updateProfileAvatarPreview() {
  const preview = $("profile-avatar-preview");
  if (!preview) return;
  const file = $("profile-picture-input")?.files?.[0];
  const emoji = $("profile-emoji-input")?.value.trim() || "";
  preview.replaceChildren();

  if (profilePreviewObjectUrl) {
    URL.revokeObjectURL(profilePreviewObjectUrl);
    profilePreviewObjectUrl = null;
  }

  if (file) {
    profilePreviewObjectUrl = URL.createObjectURL(file);
    const img = document.createElement("img");
    img.src = profilePreviewObjectUrl;
    img.alt = "Selected profile photo";
    preview.appendChild(img);
    return;
  }

  if (emoji) {
    preview.textContent = emoji;
    return;
  }

  const existingPhoto = getProfilePicture(currentProfile);
  if (existingPhoto) {
    const img = document.createElement("img");
    img.src = existingPhoto;
    img.alt = "Current profile photo";
    preview.appendChild(img);
    return;
  }

  preview.textContent = getProfileEmoji(currentProfile) ||
    getDisplayName(currentProfile, "User").charAt(0).toUpperCase();
}

function openProfileEditor() {
  if (!currentUser || !profileModal) return;
  $("profile-username").value = currentProfile?.username || "";
  $("profile-first-name").value = currentProfile?.first_name || "";
  $("profile-last-name").value = currentProfile?.last_name || "";
  renderUsernameSuggestions("profile-username-suggestions",currentProfile?.first_name||" ",currentProfile?.last_name||"","profile-username");
  $("profile-dob").value = currentProfile?.date_of_birth || "";
  $("profile-status").value = currentProfile?.status || "";
  $("profile-location").value = currentProfile?.location || "";
  $("profile-phone-number").value = currentProfile?.phone_number || "";
  $("profile-bio").value = currentProfile?.bio || "";
  $("profile-picture-input").value = "";
  $("profile-emoji-input").value = getProfileEmoji(currentProfile);
  $("profile-avatar-options")?.classList.add("hidden");
  clearProfileAvatar = false;
  updateProfileAvatarPreview();
  refreshAccountDetails();
  renderCustomProfileDetails();
  profileModal.classList.remove("hidden");
  settingsMenu?.classList.add("hidden");
}

profileBtn?.addEventListener("click", event => {
  event.stopPropagation();
  openProfileEditor();
});

$("profile-avatar-edit-trigger")?.addEventListener("click", () => {
  $("profile-avatar-options")?.classList.toggle("hidden");
});

$("emoji-avatar-grid")?.addEventListener("click", event => {
  const button = event.target.closest("[data-avatar-emoji]");
  if (!button) return;
  $("profile-emoji-input").value = button.dataset.avatarEmoji || "";
  $("profile-picture-input").value = "";
  clearProfileAvatar = false;
  updateProfileAvatarPreview();
});

$("profile-emoji-input")?.addEventListener("input", () => {
  if ($("profile-emoji-input").value.trim()) {
    $("profile-picture-input").value = "";
    clearProfileAvatar = false;
  }
  updateProfileAvatarPreview();
});

$("profile-picture-input")?.addEventListener("change", () => {
  if ($("profile-picture-input").files?.length) {
    $("profile-emoji-input").value = "";
    clearProfileAvatar = false;
  }
  updateProfileAvatarPreview();
});

$("clear-profile-avatar-btn")?.addEventListener("click", () => {
  $("profile-picture-input").value = "";
  $("profile-emoji-input").value = "";
  clearProfileAvatar = true;
  updateProfileAvatarPreview();
});
closeProfileBtn?.addEventListener("click", () => profileModal?.classList.add("hidden"));
profileModal?.addEventListener("click", event => {
  if (event.target === profileModal) profileModal.classList.add("hidden");
});
$("add-custom-detail-btn")?.addEventListener("click", () => {
  customProfileDetails.push({ title: "", value: "", visible: true, visibility: "private" });
  renderCustomProfileDetails();
});
$("custom-details-list")?.addEventListener("click", event => {
  const button = event.target.closest("[data-remove-detail]");
  if (!button) return;
  customProfileDetails.splice(Number(button.dataset.removeDetail), 1);
  renderCustomProfileDetails();
});
$("custom-details-list")?.addEventListener("input", event => {
  const row = event.target.closest("[data-custom-detail]");
  if (!row) return;
  const item = customProfileDetails[Number(row.dataset.customDetail)];
  if (!item) return;
  if (event.target.matches("[data-detail-title]")) item.title = event.target.value;
  if (event.target.matches("[data-detail-value]")) item.value = event.target.value;
});
$("custom-details-list")?.addEventListener("change", event => {
  const row = event.target.closest("[data-custom-detail]");
  if (!row || !event.target.matches("[data-detail-visibility]")) return;
  const item = customProfileDetails[Number(row.dataset.customDetail)];
  if (item) item.visibility = event.target.value === "public" ? "public" : "private";
});

saveProfileBtn?.addEventListener("click", async () => {
  if (!currentUser) return;
  saveProfileBtn.disabled = true;
  const oldLabel = saveProfileBtn.textContent;
  saveProfileBtn.textContent = "Saving...";
  try {
    const nextUsername = $("profile-username")?.value.trim() || "";
    if (!/^[a-zA-Z0-9_.]{3,24}$/.test(nextUsername)) throw new Error("Username must be 3–24 characters: letters, numbers, dot or underscore.");
    if (nextUsername.toLowerCase() !== String(currentProfile?.username || "").toLowerCase()) {
      const { data: usernameCheck, error: usernameCheckError } = await supabaseClient.functions.invoke("username-login", {
        body: { action: "check_username", identifier: nextUsername }
      });
      if (usernameCheckError) throw usernameCheckError;
      if (usernameCheck?.available !== true) throw new Error("This username is already taken. Choose another one.");
    }
    const updates = {
      username: nextUsername,
      first_name: $("profile-first-name")?.value.trim() || null,
      last_name: $("profile-last-name")?.value.trim() || null,
      date_of_birth: $("profile-dob")?.value || null,
      status: $("profile-status")?.value.trim() || null,
      location: $("profile-location")?.value.trim() || null,
      phone_number: $("profile-phone-number")?.value.trim() || null,
      bio: $("profile-bio")?.value.trim() || null,
      custom_details: customProfileDetails
        .filter(item => item.title.trim() && item.value.trim())
        .map(item => ({
          title: item.title.trim(),
          value: item.value.trim(),
          visibility: item.visibility === "public" ? "public" : "private",
          visible: item.visible !== false
        })),
      updated_at: new Date().toISOString()
    };
    const mobileNumber = updates.phone_number || "";
    if (mobileNumber && !/^\+?[0-9\s()-]{7,20}$/.test(mobileNumber)) {
      throw new Error("Enter a valid mobile number (7–15 digits, with optional + country code).");
    }
    const file = $("profile-picture-input")?.files?.[0];
    const selectedEmoji = $("profile-emoji-input")?.value.trim() || "";
    if (file) {
      if (!["image/jpeg","image/png","image/webp"].includes(file.type)) throw new Error("Choose a JPG, PNG or WEBP image.");
      if (file.size > 5 * 1024 * 1024) throw new Error("Profile picture must be smaller than 5 MB.");
      const ext = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
      const path = `${currentUser.id}/profile_${Date.now()}.${ext}`;
      const { error: uploadError } = await supabaseClient.storage.from("snappin-media")
        .upload(path, file, { contentType: file.type, upsert: false });
      if (uploadError) throw uploadError;
      const { data: signed, error: signedError } = await supabaseClient.storage
        .from("snappin-media").createSignedUrl(path, 31536000);
      if (signedError) throw signedError;
      updates.profile_picture_url = signed.signedUrl;
      updates.avatar_url = signed.signedUrl;
    } else if (selectedEmoji) {
      updates.profile_picture_url = null;
      updates.avatar_url = `emoji:${selectedEmoji}`;
    } else if (clearProfileAvatar) {
      updates.profile_picture_url = null;
      updates.avatar_url = null;
    }
    const { error } = await supabaseClient.from("profiles").update(updates).eq("id", currentUser.id);
    if (error) throw error;
    await loadProfile();
    profileModal?.classList.add("hidden");
    showMessage("Profile updated successfully.");
  } catch (error) {
    console.error("Profile save failed:", error);
    showMessage(error.message || "Could not save profile.");
  } finally {
    saveProfileBtn.disabled = false;
    saveProfileBtn.textContent = oldLabel;
  }
});

/* Username QR generator and camera scanner. */
function buildMyQrLink(){const username=String(currentProfile?.username||getUsername(currentUser)||"").trim();if(!username)throw new Error("Your username is not available.");const url=new URL(location.pathname,location.origin);url.searchParams.set("sn-user",username);return url.toString();}
function renderMyQrCode(){const box=$("my-qr-code");if(!box||!currentUser)return;const username=currentProfile?.username||getUsername(currentUser);if($("my-qr-username"))$("my-qr-username").textContent="@"+username;box.replaceChildren();if(typeof QRCode!=="function"){box.textContent="QR generator unavailable. Check your internet connection.";return;}new QRCode(box,{text:buildMyQrLink(),width:220,height:220,colorDark:"#10131d",colorLight:"#ffffff",correctLevel:QRCode.CorrectLevel.M});}
$("show-my-qr-btn")?.addEventListener("click",()=>{$("my-qr-panel")?.classList.remove("hidden");renderMyQrCode();});
$("close-my-qr-btn")?.addEventListener("click",()=>$("my-qr-panel")?.classList.add("hidden"));
$("copy-my-profile-link-btn")?.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(buildMyQrLink());showMessage("Your profile QR link has been copied.");}catch(_){showMessage("Could not copy the link. Scan the QR code instead.");}});
async function stopUserQrScanner(){if(!activeQrScanner)return;try{if(activeQrScanner.isScanning)await activeQrScanner.stop();}catch(e){console.warn("QR scanner stop:",e);}try{await activeQrScanner.clear();}catch(_){}activeQrScanner=null;}
function resolveScannedSnapInQr(raw){try{const u=new URL(String(raw).trim());const name=u.searchParams.get("sn-user")||u.searchParams.get("username");if(name)return name.replace(/^@/,"").trim();}catch(_){}return String(raw||"").trim().replace(/^@/,"");}
async function startUserQrScanner(){const modal=$("qr-scanner-modal"),status=$("qr-scanner-status");if(!modal||!currentUser)return;modal.classList.remove("hidden");if(typeof Html5Qrcode!=="function"){if(status)status.textContent="QR scanner did not load. Check your internet connection.";return;}await stopUserQrScanner();activeQrScanner=new Html5Qrcode("qr-reader");if(status)status.textContent="Requesting camera permission...";try{await activeQrScanner.start({facingMode:"environment"},{fps:10,qrbox:{width:230,height:230},aspectRatio:1},async decoded=>{const username=resolveScannedSnapInQr(decoded);if(!/^[a-zA-Z0-9_.]{3,24}$/.test(username)){if(status)status.textContent="This is not a valid Snap IN username QR.";return;}await stopUserQrScanner();modal.classList.add("hidden");friendSearchModal?.classList.remove("hidden");if(friendSearchModalInput)friendSearchModalInput.value=username;pendingQrUsername=username;const searchNow=()=>searchFriends();requestAnimationFrame(()=>searchNow());});if(status)status.textContent="Camera active. Hold the Snap IN QR inside the frame.";}catch(e){if(status)status.textContent=e?.message||"Camera could not start. Allow camera permission and retry.";}}
$("scan-user-qr-btn")?.addEventListener("click",startUserQrScanner);
$("close-qr-scanner-btn")?.addEventListener("click",async()=>{await stopUserQrScanner();$("qr-scanner-modal")?.classList.add("hidden");});
$("qr-scanner-modal")?.addEventListener("click",async e=>{if(e.target===$("qr-scanner-modal")){await stopUserQrScanner();$("qr-scanner-modal").classList.add("hidden");}});


/* Account security actions. Mobile is stored as a private profile contact field. */
document.querySelector("[data-account-edit-email]")?.addEventListener("click",async()=>{if(!currentUser)return;const raw=prompt("Enter your new email address:",currentUser.email||"");if(raw===null)return;const email=raw.trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return showMessage("Enter a valid email address.");try{const {error}=await supabaseClient.auth.updateUser({email});if(error)throw error;showMessage("Email change requested. Confirm the verification link sent to your current and new email addresses.");}catch(e){showMessage(e.message||"Could not request email change.");}});
document.querySelector("[data-account-edit-phone]")?.addEventListener("click",async()=>{if(!currentUser)return;const raw=prompt("Add or change your private mobile number (include country code, e.g. +91):",currentProfile?.phone_number||"");if(raw===null)return;const phone=raw.trim();if(phone&&!/^\+?[0-9\s()-]{7,20}$/.test(phone))return showMessage("Enter a valid mobile number.");try{const {error}=await supabaseClient.from("profiles").update({phone_number:phone||null,updated_at:new Date().toISOString()}).eq("id",currentUser.id);if(error)throw error;currentProfile={...currentProfile,phone_number:phone||null};refreshAccountDetails();if($("profile-phone-number"))$("profile-phone-number").value=phone;showMessage(phone?"Private mobile number saved.":"Mobile number removed.");}catch(e){showMessage(e.message||"Could not save mobile number.");}});
$("account-change-password-btn")?.addEventListener("click",async()=>{if(!currentUser)return;const password=$("account-new-password")?.value||"",confirm=$("account-confirm-password")?.value||"",status=$("account-security-status");if(password.length<8){if(status)status.textContent="Use at least 8 characters.";return;}if(password!==confirm){if(status)status.textContent="Passwords do not match.";return;}const button=$("account-change-password-btn");button.disabled=true;button.textContent="Updating...";try{const {error}=await supabaseClient.auth.updateUser({password});if(error)throw error;$("account-new-password").value="";$("account-confirm-password").value="";if(status)status.textContent="Password changed successfully.";}catch(e){if(status)status.textContent=e.message||"Could not change password.";}finally{button.disabled=false;button.textContent="Change password";}});
$("delete-my-account-btn")?.addEventListener("click",async()=>{if(!currentUser)return;const confirmation=prompt("This permanently deletes your Snap IN account and profile. Type DELETE to confirm:");if(confirmation!=="DELETE"){if(confirmation!==null)showMessage("Deletion cancelled. Type DELETE exactly to confirm.");return;}const button=$("delete-my-account-btn");button.disabled=true;button.textContent="Deleting account...";try{const {data,error}=await supabaseClient.functions.invoke("delete-my-account",{body:{confirmation:"DELETE"}});if(error)throw error;if(!data?.success)throw new Error(data?.error||"Account deletion was not confirmed.");await supabaseClient.auth.signOut();currentUser=null;currentProfile=null;profileModal?.classList.add("hidden");showScreen(authScreen);showMessage("Your Snap IN account has been permanently deleted.");}catch(e){console.error("Account deletion failed:",e);showMessage(e.message||"Could not delete account.");}finally{button.disabled=false;button.textContent="Delete my account";}});


/* 8. MAIN INTERFACE */

async function updateUserInterface(user) {
  if (!user) {
    currentUser = null;
    currentProfile = null;
    interfaceLoadingUserId = null;
    snapInIsOwner = false;
    $("api-hub-btn")?.classList.add("hidden");
    $("owner-management-btn")?.classList.add("hidden");
    document.querySelector('.chat-tab[data-tab="ai"]')?.classList.add("hidden");
    showScreen(authScreen);
    return;
  }

  if (interfaceLoadingUserId === user.id) return;

  interfaceLoadingUserId = user.id;
  currentUser = user;

  try {
    await refreshSnapInOwnerAccess();
    await loadProfile();
    showScreen(mainScreen);

    await Promise.allSettled([
      loadFeed(),
      loadFriendRequests(),
      loadFriends(),
      loadNotifications()
    ]);

    await applySnapInNotificationRoute();
    await startPresenceTracking();
    subscribeToUpdates();

  } catch (error) {
   console.error("Profile loading error:", {
    message: error?.message,
    code: error?.code,
    details: error?.details,
    hint: error?.hint,
    status: error?.status
});
    showMessage(error.message || "Could not load profile.");

  } finally {
    interfaceLoadingUserId = null;
  }
}


async function applySnapInNotificationRoute() {
  const params = new URLSearchParams(location.search), destination = params.get("open");
  const qrUsername = params.get("sn-user");
  if (!destination && !qrUsername) return;
  try {
    if (qrUsername) {
      friendSearchModal?.classList.remove("hidden");
      if (friendSearchModalInput) friendSearchModalInput.value = qrUsername;
      pendingQrUsername = qrUsername;
      await searchFriends();
    } else if (destination === "chat") {
      const friendId = params.get("friend");
      document.querySelector('.chat-tab[data-tab="chats"]')?.click();
      if (friendId && currentFriends.some(friend => friend.id === friendId)) await openConversation(friendId);
    } else if (destination === "calls") {
      document.querySelector('.chat-tab[data-tab="calls"]')?.click();
      const callId = params.get("call");
      if (callId) {
        const { data: call } = await supabaseClient.from("call_sessions").select("*")
          .eq("id", callId).eq("receiver_id", currentUser.id).eq("status", "ringing").maybeSingle();
        if (call) await handleCallSessionEvent({ eventType: "INSERT", new: call });
      }
    } else if (destination === "feed") {
      document.querySelector('.chat-tab[data-tab="updates"]')?.click();
      const postId = params.get("post");
      if (postId) setTimeout(() => {
        const post = document.querySelector('[data-post-id="' + CSS.escape(postId) + '"]');
        post?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 700);
    } else if (destination === "friends") {
      await loadFriendRequests();
      friendSearchModal?.classList.remove("hidden");
      const requestId = params.get("request");
      if (requestId) setTimeout(() => {
        const request = friendRequestsModalContainer?.querySelector('[data-accept-request="' + CSS.escape(requestId) + '"], [data-reject-request="' + CSS.escape(requestId) + '"]');
        request?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 100);
    }
  } finally {
    ["open","friend","call","request","post","sn-user"].forEach(key => params.delete(key));
    history.replaceState(history.state, "", location.pathname + (params.toString() ? "?" + params.toString() : "") + location.hash);
  }
}

/* 9. SESSION CHECK */

async function checkLoginSession() {
  if (passwordRecoveryOnLoad) {
    setAuthView("reset");
    showScreen(authScreen);
    return;
  }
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
  if (event === "PASSWORD_RECOVERY") {
    passwordRecoveryOnLoad = true;
    setAuthView("reset");
    showScreen(authScreen);
    return;
  }
  if (event === "SIGNED_IN" && session?.user && !passwordRecoveryOnLoad) {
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
    if (onlineHeartbeat) clearInterval(onlineHeartbeat);
    if (presenceRefreshInterval) clearInterval(presenceRefreshInterval);
    presenceChannels.clear();
    typingChannel = null;
    presenceUserIds.clear();
    showScreen(authScreen);
  }
});

/* 10. LOGOUT */

logoutBtn?.addEventListener("click", async () => {
  if (!confirm("Are you sure you want to logout?")) return;

  try {
    await stopCamera();
    await endCurrentCall();
    await setOwnOnlineStatus(false);

    realtimeChannels.forEach(channel => {
      supabaseClient.removeChannel(channel);
    });

    realtimeChannels = [];
    if (onlineHeartbeat) clearInterval(onlineHeartbeat);
    if (presenceRefreshInterval) clearInterval(presenceRefreshInterval);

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

/* 11A. SNAP-IN API HUB */
const apiHubBtn = $("api-hub-btn");
const apiHubModal = $("api-hub-modal");
const apiHubConnections = $("api-hub-connections");
const apiHubStatus = $("api-hub-status");
const apiHubSaveBtn = $("api-hub-save");
let apiHubIsAdmin = false;

async function callApiHub(body) {
  if (!currentUser) throw new Error("Please sign in first.");
  const { data, error } = await supabaseClient.functions.invoke("snapin-api-hub", { body });
  if (error) throw new Error(error.message || "API Hub request failed.");
  if (!data) throw new Error("API Hub returned an empty response.");
  if (data.error) throw new Error(data.error);
  return data;
}

function setApiHubStatus(message, isError = false) {
  if (!apiHubStatus) return;
  apiHubStatus.textContent = message;
  apiHubStatus.classList.toggle("is-error", isError);
}

function renderApiHubConnections(items) {
  if (!apiHubConnections) return;
  if (!items?.length) {
    apiHubConnections.innerHTML = '<p class="api-hub-empty">No connections yet. Add an AI provider or service above.</p>';
    return;
  }
  const providerNames = {
    openai: "OpenAI", gemini: "Google Gemini", anthropic: "Anthropic Claude",
    groq: "Groq", openrouter: "OpenRouter", tavily: "Tavily Web Search"
  };
  apiHubConnections.innerHTML = items.map(item => {
    const status = item.enabled ? (item.status || "not_tested") : "disabled";
    const statusLabel = status === "connected" ? "Connected" : status === "error" ? "Needs attention" : status === "disabled" ? "Disabled" : "Not tested";
    const scopeLabel = item.scope === "admin" ? "Shared by app admin" : "Private to you";
    const testSupported = ["openai", "gemini", "anthropic", "groq", "openrouter"].includes(item.provider_id);
    return `
      <article class="api-hub-connection-card" data-api-hub-connection="${escapeHTML(item.id)}">
        <div class="api-hub-connection-top">
          <div><strong>${escapeHTML(providerNames[item.provider_id] || item.provider_id)}</strong><small>${escapeHTML(item.connection_name || "Default")} · ${scopeLabel}</small></div>
          <span class="api-hub-connection-status status-${escapeHTML(status)}">${statusLabel}</span>
        </div>
        <div class="api-hub-connection-actions">
          ${testSupported ? `<button type="button" data-api-hub-test="${escapeHTML(item.id)}">Test connection</button>` : '<span class="api-hub-test-note">Key saved securely · test support coming soon</span>'}
          <button type="button" class="api-hub-delete" data-api-hub-delete="${escapeHTML(item.id)}">Remove</button>
        </div>
      </article>`;
  }).join("");
}

async function refreshApiHubConnections() {
  if (!apiHubConnections) return;
  apiHubConnections.innerHTML = '<p class="api-hub-empty">Loading connections…</p>';
  try {
    const result = await callApiHub({ action: "list" });
    apiHubIsAdmin = Boolean(result.is_admin);
    const accessLabel = $("api-hub-access-label");
    if (accessLabel) accessLabel.textContent = "Owner-only connections";
    renderApiHubConnections(result.connections || []);
  } catch (error) {
    apiHubConnections.innerHTML = '<p class="api-hub-empty api-hub-error">' + escapeHTML(error.message || "Could not load connections.") + '</p>';
  }
}

async function openApiHub() {
  if (!currentUser || !apiHubModal) return;
  if (!snapInIsOwner) return showMessage("API Hub is available only to the app owner.");
  apiHubModal.classList.remove("hidden");
  settingsMenu?.classList.add("hidden");
  $("api-hub-api-key").value = "";
  setApiHubStatus("API keys are encrypted and are never returned to this screen.");
  await refreshApiHubConnections();
}

apiHubBtn?.addEventListener("click", openApiHub);
$("api-hub-close")?.addEventListener("click", () => apiHubModal?.classList.add("hidden"));
apiHubModal?.addEventListener("click", event => {
  if (event.target === apiHubModal) apiHubModal.classList.add("hidden");
});
$("api-hub-refresh")?.addEventListener("click", refreshApiHubConnections);

apiHubSaveBtn?.addEventListener("click", async () => {
  const apiKey = $("api-hub-api-key")?.value.trim() || "";
  const providerId = $("api-hub-provider")?.value || "";
  const connectionName = $("api-hub-connection-name")?.value.trim() || "Default";
  const scope = "admin";
  if (apiKey.length < 8) {
    setApiHubStatus("Please enter a valid API key.", true);
    return;
  }
  apiHubSaveBtn.disabled = true;
  apiHubSaveBtn.textContent = "Saving securely…";
  try {
    const result = await callApiHub({ action: "save", provider_id: providerId, connection_name: connectionName, api_key: apiKey, scope });
    $("api-hub-api-key").value = "";
    setApiHubStatus(result.message || "Connection saved securely.");
    await refreshApiHubConnections();
  } catch (error) {
    setApiHubStatus(error.message || "Could not save this connection.", true);
  } finally {
    apiHubSaveBtn.disabled = false;
    apiHubSaveBtn.textContent = "Save securely";
  }
});

apiHubConnections?.addEventListener("click", async event => {
  const testButton = event.target.closest("[data-api-hub-test]");
  const deleteButton = event.target.closest("[data-api-hub-delete]");
  if (testButton) {
    const id = testButton.dataset.apiHubTest;
    testButton.disabled = true;
    testButton.textContent = "Testing…";
    try {
      const result = await callApiHub({ action: "test", connection_id: id });
      setApiHubStatus(result.message || "Connection test completed.");
    } catch (error) {
      setApiHubStatus(error.message || "Connection test failed.", true);
    } finally {
      await refreshApiHubConnections();
    }
  } else if (deleteButton) {
    const id = deleteButton.dataset.apiHubDelete;
    if (!confirm("Remove this connection and permanently delete its stored API key?")) return;
    deleteButton.disabled = true;
    try {
      const result = await callApiHub({ action: "delete", connection_id: id });
      setApiHubStatus(result.message || "Connection removed.");
      await refreshApiHubConnections();
    } catch (error) {
      setApiHubStatus(error.message || "Could not remove this connection.", true);
      deleteButton.disabled = false;
    }
  }
});


/* OWNER ACCESS + MANAGEMENT DASHBOARD */
let snapInIsOwner = false;
let ownerManagementData = { users: [], reports: [], stats: {} };
let ownerReportFilter = "open";
const ownerManagementModal = $("owner-management-modal");
const ownerManagementStatus = $("owner-management-status");

async function callOwnerManagement(action, extra = {}) {
  if (!currentUser) throw new Error("Please sign in first.");
  const { data, error } = await supabaseClient.functions.invoke("snapin-owner-management", { body: { action, ...extra } });
  if (error) throw new Error(error.message || "Owner management request failed.");
  if (!data || data.error) throw new Error(data?.error || "Owner management returned no data.");
  return data;
}

async function refreshSnapInOwnerAccess() {
  if (!currentUser) snapInIsOwner = false;
  else {
    try { const result = await callOwnerManagement("bootstrap"); snapInIsOwner = Boolean(result.is_owner); }
    catch (error) { console.warn("Snap-IN owner access check failed:", error); snapInIsOwner = false; }
  }
  $("api-hub-btn")?.classList.toggle("hidden", !snapInIsOwner);
  $("owner-management-btn")?.classList.toggle("hidden", !snapInIsOwner);
  const aiTab = document.querySelector('.chat-tab[data-tab="ai"]');
  aiTab?.classList.toggle("hidden", !snapInIsOwner);
  if (!snapInIsOwner && aiTab?.classList.contains("active")) document.querySelector('.chat-tab[data-tab="chats"]')?.click();
  return snapInIsOwner;
}

function setOwnerManagementStatus(message, isError = false) {
  if (!ownerManagementStatus) return;
  ownerManagementStatus.textContent = message;
  ownerManagementStatus.classList.toggle("is-error", isError);
}
function formatOwnerDate(value) {
  if (!value) return "Not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not available" : date.toLocaleString();
}
function renderOwnerManagementStats(stats = {}) {
  const cards = [
    ["total_users","Registered users"],["new_users_7d","New this week"],
    ["open_reports","Open reports"],["suspended_users","Suspended accounts"]
  ];
  const host = $("owner-management-stats");
  if (host) host.innerHTML = cards.map(([key,label]) =>
    '<article class="owner-stat-card"><span>'+escapeHTML(label)+'</span><strong>'+Number(stats[key] || 0).toLocaleString()+'</strong></article>'
  ).join("");
}
function renderOwnerManagementUsers() {
  const host = $("owner-management-users");
  if (!host) return;
  const query = ($("owner-management-user-search")?.value || "").trim().toLowerCase();
  const users = (ownerManagementData.users || []).filter(user =>
    [user.display_name,user.username,user.email].some(value => String(value || "").toLowerCase().includes(query))
  );
  host.innerHTML = users.length ? users.map(user => {
    const name = user.display_name || user.username || "Snap-IN user";
    const state = user.is_suspended ? "Suspended" : (user.is_online ? "Online" : "Active account");
    return '<button type="button" class="owner-management-user-card" data-owner-user-id="'+escapeHTML(user.id)+'"><span class="owner-management-user-main"><strong>'+escapeHTML(name)+'</strong><small>@'+escapeHTML(user.username || "username unavailable")+' · '+escapeHTML(user.email || "Email unavailable")+'</small></span><span class="owner-management-user-state '+(user.is_suspended ? "is-suspended" : "")+'">'+escapeHTML(state)+'</span><span class="owner-management-open">Manage ›</span></button>';
  }).join("") : '<p class="api-hub-empty">No matching user accounts.</p>';
}
function renderOwnerManagementReports() {
  const host = $("owner-management-reports");
  if (!host) return;
  const reports = (ownerManagementData.reports || []).filter(report => ownerReportFilter === "all" || report.status === "open");
  host.innerHTML = reports.length ? reports.map(report => {
    const open = report.status === "open";
    return '<article class="owner-management-report"><div class="owner-management-report-top"><strong>'+escapeHTML(report.reason || "User report")+'</strong><span class="owner-report-status '+(open ? "is-open" : "")+'">'+escapeHTML(report.status || "open")+'</span></div><p><b>Reported:</b> '+escapeHTML(report.reported_name)+' · <b>By:</b> '+escapeHTML(report.reporter_name)+'</p><p>'+escapeHTML(report.details || "No additional details were provided.")+'</p><small>'+escapeHTML(formatOwnerDate(report.created_at))+'</small>'+(open ? '<div class="owner-management-report-actions"><button type="button" data-report-action="resolved" data-report-id="'+escapeHTML(report.id)+'">Mark resolved</button><button type="button" data-report-action="dismissed" data-report-id="'+escapeHTML(report.id)+'">Dismiss report</button></div>' : (report.admin_note ? '<small>Owner note: '+escapeHTML(report.admin_note)+'</small>' : ""))+'</article>';
  }).join("") : '<p class="api-hub-empty">'+(ownerReportFilter === "open" ? "No open safety reports." : "No reports found.")+'</p>';
}
function renderOwnerUserDetails(user) {
  const host = $("owner-management-users");
  if (!host) return;
  const name = user.display_name || user.username || "Snap-IN user";
  const detail = document.createElement("section");
  detail.className = "owner-management-user-detail";
  detail.innerHTML = '<div class="owner-management-detail-head"><div><h5>'+escapeHTML(name)+'</h5><small>'+escapeHTML(user.email || "Email unavailable")+'</small></div><button type="button" data-owner-detail-close>Close</button></div><dl><div><dt>Username</dt><dd>@'+escapeHTML(user.username || "—")+'</dd></div><div><dt>Joined</dt><dd>'+escapeHTML(formatOwnerDate(user.created_at))+'</dd></div><div><dt>Last seen</dt><dd>'+escapeHTML(formatOwnerDate(user.last_seen_at))+'</dd></div><div><dt>Account status</dt><dd>'+(user.is_suspended ? "Suspended" : "Not suspended")+'</dd></div><div><dt>Account ID</dt><dd>'+escapeHTML(user.id)+'</dd></div></dl><label class="owner-management-reason-label">Reason / admin note<textarea id="owner-management-action-reason" rows="2" maxlength="500" placeholder="Enter a reason before changing account access"></textarea></label><div class="owner-management-detail-actions">'+(user.is_suspended ? '<button type="button" data-user-action="restore" data-user-id="'+escapeHTML(user.id)+'">Restore account</button>' : '<button type="button" class="danger" data-user-action="suspend" data-user-id="'+escapeHTML(user.id)+'">Suspend account</button>')+'</div>';
  host.querySelector(".owner-management-user-detail")?.remove();
  host.prepend(detail);
  detail.scrollIntoView({behavior:"smooth",block:"nearest"});
}
async function refreshOwnerManagementDashboard() {
  if (!snapInIsOwner) return;
  setOwnerManagementStatus("Loading important account and safety information…");
  try {
    const data = await callOwnerManagement("dashboard");
    ownerManagementData = data;
    renderOwnerManagementStats(data.stats);
    renderOwnerManagementUsers();
    renderOwnerManagementReports();
    setOwnerManagementStatus(data.privacy_note || "Dashboard updated.");
  } catch (error) { setOwnerManagementStatus(error.message || "Could not load management data.", true); }
}
async function openOwnerManagement() {
  if (!snapInIsOwner || !ownerManagementModal) return;
  settingsMenu?.classList.add("hidden");
  ownerManagementModal.classList.remove("hidden");
  ownerReportFilter = "open";
  document.querySelectorAll("[data-report-filter]").forEach(button => button.classList.toggle("active", button.dataset.reportFilter === "open"));
  await refreshOwnerManagementDashboard();
}
$("owner-management-btn")?.addEventListener("click", openOwnerManagement);
$("owner-management-close")?.addEventListener("click", () => ownerManagementModal?.classList.add("hidden"));
$("owner-management-refresh")?.addEventListener("click", refreshOwnerManagementDashboard);
$("owner-management-user-search")?.addEventListener("input", renderOwnerManagementUsers);
$("owner-management-report-filter")?.addEventListener("click", event => {
  const button = event.target.closest("[data-report-filter]");
  if (!button) return;
  ownerReportFilter = button.dataset.reportFilter;
  document.querySelectorAll("[data-report-filter]").forEach(item => item.classList.toggle("active", item === button));
  renderOwnerManagementReports();
});
$("owner-management-users")?.addEventListener("click", async event => {
  const close = event.target.closest("[data-owner-detail-close]");
  if (close) { close.closest(".owner-management-user-detail")?.remove(); return; }
  const action = event.target.closest("[data-user-action]");
  if (action) {
    const user = ownerManagementData.users.find(item => item.id === action.dataset.userId);
    if (!user) return;
    const reason = $("owner-management-action-reason")?.value.trim() || "";
    if (!reason) return showMessage("Please enter a reason before changing account access.");
    const verb = action.dataset.userAction === "suspend" ? "suspend" : "restore access to";
    if (!window.confirm("Are you sure you want to "+verb+" this account?")) return;
    action.disabled = true;
    try {
      await callOwnerManagement("moderate_user", { user_id: user.id, moderation_action: action.dataset.userAction, reason });
      showMessage(action.dataset.userAction === "suspend" ? "Account suspended." : "Account access restored.");
      await refreshOwnerManagementDashboard();
    } catch (error) { showMessage(error.message || "Could not update account."); action.disabled = false; }
    return;
  }
  const card = event.target.closest("[data-owner-user-id]");
  if (card) {
    const user = ownerManagementData.users.find(item => item.id === card.dataset.ownerUserId);
    if (user) renderOwnerUserDetails(user);
  }
});
$("owner-management-reports")?.addEventListener("click", async event => {
  const button = event.target.closest("[data-report-action]");
  if (!button) return;
  const status = button.dataset.reportAction;
  const note = window.prompt(status === "resolved" ? "Optional note about how this report was handled:" : "Why is this report being dismissed? (optional)") || "";
  if (status === "dismissed" && !window.confirm("Dismiss this report?")) return;
  button.disabled = true;
  try {
    await callOwnerManagement("review_report", { report_id: button.dataset.reportId, status, admin_note: note });
    showMessage(status === "resolved" ? "Report marked resolved." : "Report dismissed.");
    await refreshOwnerManagementDashboard();
  } catch (error) { showMessage(error.message || "Could not update report."); button.disabled = false; }
});
ownerManagementModal?.addEventListener("click", event => {
  if (event.target === ownerManagementModal) ownerManagementModal.classList.add("hidden");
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


/* Single-tap update flow is handled by checkSnapInAppUpdate() above. */

/* 12. DEVICE MODE */

toggleDeviceMode?.addEventListener("click", () => {
  document.body.classList.toggle("desktop-mode");

  showMessage(
    document.body.classList.contains("desktop-mode")
      ? "Desktop mode enabled."
      : "Mobile mode enabled."
  );
});

/* 12A. NOTIFICATION AND RINGTONE SOUNDS */

let snapAudioContext = null;
let callRingtoneTimer = null;
let lastLiveNotificationAt = 0;

function unlockSnapAudio() {
  try {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    if (!snapAudioContext) snapAudioContext = new AudioCtor();
    if (snapAudioContext.state === "suspended") snapAudioContext.resume();
  } catch (error) {
    console.warn("Snap IN audio could not be unlocked:", error);
  }
}

document.addEventListener("pointerdown", unlockSnapAudio, { passive: true });
document.addEventListener("keydown", unlockSnapAudio);

function playSnapMelody(kind = "notification") {
  try {
    unlockSnapAudio();
    if (!snapAudioContext || snapAudioContext.state !== "running") return;
    const ctx = snapAudioContext;
    const now = ctx.currentTime;
    // Original warm, bell-like melodic chimes (not a single beep).
    const notes = kind === "call"
      ? [659.25, 783.99, 987.77, 783.99, 880.00, 1046.50, 987.77]
      : [783.99, 987.77, 1174.66, 987.77, 1318.51];
    const spacing = kind === "call" ? 0.19 : 0.15;
    notes.forEach((frequency, index) => {
      const start = now + index * spacing;
      const duration = kind === "call" ? 0.24 : 0.20;
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(frequency, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(kind === "call" ? 0.105 : 0.075, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start(start);
      oscillator.stop(start + duration + 0.015);
    });
  } catch (error) {
    console.warn("Snap IN melody playback failed:", error);
  }
}

function startCallRingtone() {
  stopCallRingtone();
  playSnapMelody("call");
  callRingtoneTimer = setInterval(() => {
    if (!incomingCallSession) {
      stopCallRingtone();
      return;
    }
    playSnapMelody("call");
  }, 2600);
}

function stopCallRingtone() {
  if (callRingtoneTimer) clearInterval(callRingtoneTimer);
  callRingtoneTimer = null;
}

function showSnapSystemNotification(title, body, tag) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  // The OS/browser chooses its configured default notification sound.
  try {
    const notification = new Notification(title, {
      body,
      tag,
      icon: "app-icon.png",
      renotify: false
    });
    notification.onclick = () => {
      window.focus();
      notification.close();
    };
  } catch (error) {
    console.warn("System notification could not be displayed:", error);
  }
}

async function handleLiveNotification(payload) {
  if (!payload || payload.eventType !== "INSERT" || !currentUser) return;
  const item = payload.new;
  if (!item || item.recipient_id !== currentUser.id) return;
  if (item.sender_id && (chatUserSettings.get(item.sender_id)?.is_locked || (chatUserSettings.get(item.sender_id)?.is_muted && /message|chat/i.test(String(item.notification_type || ""))))) {
    await loadNotifications();
    return;
  }
  const now = Date.now();
  if (now - lastLiveNotificationAt < 350) return;
  lastLiveNotificationAt = now;
  const title = item.title || "Snap IN";
  const body = item.message || "You have a new notification.";
  playSnapMelody("notification");
  if (document.visibilityState !== "visible") {
    showSnapSystemNotification(title, body, `snapin-notification-${item.id}`);
  }
  await loadNotifications();
}

/* 13. BROWSER AND WEB PUSH NOTIFICATION PERMISSION */

const SNAPIN_VAPID_PUBLIC_KEY = "BBdWCGf7ntkeoXKyeMD_mf_n_US4fjHndkIq5YZoFILk1g4XpTOVPCftBVKQH7W0WT0LVa8vvSpZ5tAgZnlcPtM";

function snapInUrlBase64ToUint8Array(value) {
  const padding = "=".repeat((4 - value.length % 4) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  return Uint8Array.from([...raw].map(char => char.charCodeAt(0)));
}

async function enableSnapInPushNotifications() {
  if (!currentUser) throw new Error("Please log in before enabling notifications.");
  if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
    throw new Error("Push notifications need an installed/compatible browser and HTTPS.");
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Notification permission was not granted.");

  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: snapInUrlBase64ToUint8Array(SNAPIN_VAPID_PUBLIC_KEY)
    });
  }

  const subscriptionJSON = subscription.toJSON();
  if (!subscriptionJSON.endpoint || !subscriptionJSON.keys?.p256dh || !subscriptionJSON.keys?.auth) {
    throw new Error("The browser returned an incomplete push subscription. Please try again.");
  }

  const { error } = await supabaseClient.from("push_subscriptions").upsert({
    user_id: currentUser.id,
    endpoint: subscriptionJSON.endpoint,
    p256dh: subscriptionJSON.keys.p256dh,
    auth: subscriptionJSON.keys.auth,
    user_agent: navigator.userAgent.slice(0, 500),
    updated_at: new Date().toISOString(),
    last_seen_at: new Date().toISOString()
  }, { onConflict: "endpoint" });

  if (error) throw error;
  registration.showNotification("Snap IN", {
    body: "Push notifications are enabled on this device.",
    icon: "./snapin-logo.png?v=2026122428",
    tag: "snapin-push-enabled"
  });
  return true;
}

enableNotifBtn?.addEventListener("click", async () => {
  try {
    unlockSnapAudio();
    await enableSnapInPushNotifications();
    playSnapMelody("notification");
    showMessage("Push notifications enabled on this device.");
    enableNotifBtn.textContent = "✓ Push Notifications Enabled";
  } catch (error) {
    console.error("Snap IN push setup failed:", error);
    showMessage(error.message || "Could not enable push notifications.");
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
$("friend-search-btn-new")?.addEventListener("click", () => {
  friendSearchModal?.classList.remove("hidden");
  loadFriendRequests().catch(error => {
    console.error("Incoming friend requests failed:", error);
    showMessage(error.message || "Could not load friend requests.");
  });
  friendSearchModalInput?.focus();
});

$("close-friend-search-btn")?.addEventListener("click", () => {
  friendSearchModal?.classList.add("hidden");
});

$("friend-search-submit-btn")?.addEventListener("click", searchFriends);

friendSearchModalInput?.addEventListener("keydown", event => {
  if (event.key === "Enter") searchFriends();
});

async function searchFriends() {
  const term =
    friendSearchModalInput?.value.trim() ||
    friendSearchInput?.value.trim();

  if (!term) {
    showMessage("Enter a username to search.");
    return;
  }
  if (!currentUser) return;

  const submitButton = $("friend-search-submit-btn");
  if (friendSearchBtn) friendSearchBtn.disabled = true;
  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = "Searching...";
  }

  const resultsContainer = friendSearchModalResults || friendSearchResults;
  if (resultsContainer) {
    resultsContainer.innerHTML = '<p class="profile-search-loading">Searching...</p>';
  }

  try {
    // Directory contains only user ID, username and display name.
    // It is available to signed-in users, including accounts set to private.
    const directoryQuery = supabaseClient.from("user_directory")
      .select("id, username, display_name, first_name, last_name, location, created_at");
    const { data: directoryProfiles, error } = await (pendingQrUsername
      ? directoryQuery.ilike("username", escapeUsernameForIlike(term))
      : directoryQuery.ilike("username", `%${escapeUsernameForIlike(term)}%`))
      .neq("id", currentUser.id).order("username", { ascending: true }).limit(25);
    const wasQrSearch = Boolean(pendingQrUsername);
    pendingQrUsername = null;

    if (error) throw error;

    // Accepted friends are sourced from the live friend list as a fallback.
    // This keeps an existing friend discoverable even if user_directory omits them.
    const matchingFriends = (currentFriends || []).filter(friend => {
      const username = String(friend.username || "").toLowerCase();
      const displayName = String(getDisplayName(friend) || "").toLowerCase();
      const needle = term.replace(/^@/, "").toLowerCase();
      return wasQrSearch
        ? username === needle
        : username.includes(needle) || displayName.includes(needle);
    });
    const profilesById = new Map();
    (directoryProfiles || []).forEach(profile => profilesById.set(profile.id, profile));
    matchingFriends.forEach(friend => {
      const existing = profilesById.get(friend.id) || {};
      profilesById.set(friend.id, { ...friend, ...existing, id: friend.id });
    });
    const data = [...profilesById.values()].sort((left, right) =>
      String(left.username || "").localeCompare(String(right.username || ""))
    ).slice(0, 25);

    if (!data.length) {
      showEmpty(resultsContainer, wasQrSearch ? "No Snap IN account matches this QR username. Ask the person to refresh their My QR code and try again." : "No matching users found. Check the spelling and try again.");
      return;
    }

    const { data: relationships, error: relationshipError } = await supabaseClient
      .from("friend_requests")
      .select("id, sender_id, receiver_id, status")
      .or(`sender_id.eq.${currentUser.id},receiver_id.eq.${currentUser.id}`);

    if (relationshipError) throw relationshipError;

    const relationshipMap = new Map();
    relationships?.forEach(request => {
      const otherId = request.sender_id === currentUser.id
        ? request.receiver_id
        : request.sender_id;
      relationshipMap.set(otherId, request);
    });

    resultsContainer.innerHTML = data.map(profile => {
      const relationship = relationshipMap.get(profile.id);
      const alreadyFriend = relationship?.status === "accepted" ||
        (currentFriends || []).some(friend => friend.id === profile.id);
      let actionMarkup = '<button type="button" data-send-request="' + escapeHTML(profile.id) + '">Add Friend</button>';

      if (alreadyFriend) {
        actionMarkup = '<span class="friend-status-badge" aria-label="Already friends"><span aria-hidden="true">✓</span> Friends</span>';
      } else if (relationship?.status === "pending" && relationship.sender_id === currentUser.id) {
        actionMarkup = `<button type="button" class="danger-btn" data-cancel-request="${escapeHTML(relationship.id)}">Cancel Request</button>`;
      } else if (relationship?.status === "pending" && relationship.receiver_id === currentUser.id) {
        actionMarkup = `
          <div class="friend-request-actions">
            <button type="button" data-accept-request="${escapeHTML(relationship.id)}">Accept</button>
            <button type="button" class="danger-btn" data-reject-request="${escapeHTML(relationship.id)}">Decline</button>
          </div>`;
      } else if (relationship?.status === "rejected" && relationship.sender_id === currentUser.id) {
        actionMarkup = `<button type="button" data-resend-request="${escapeHTML(relationship.id)}" data-resend-user="${escapeHTML(profile.id)}">Resend Request</button>`;
      }

      const joined = profile.created_at ? new Date(profile.created_at).toLocaleDateString() : "Not available";
      return `
        <div class="profile-search-card">
          ${renderAvatar(profile, "avatar")}
          <div class="profile-search-info">
            <strong>${escapeHTML(getDisplayName(profile))}</strong>
            <span>@${escapeHTML(profile.username || "user")}</span>
            <small>${profile.location ? "📍 " + escapeHTML(profile.location) : "Location not added"} · Joined ${escapeHTML(joined)}</small>
            <button type="button" class="profile-details-link" data-view-profile="${escapeHTML(profile.id)}">View Profile</button>
          </div>
          ${actionMarkup}
        </div>`;
    }).join("");

  } catch (error) {
    console.error("Friend search failed:", error);
    showEmpty(resultsContainer, "Could not search users. " + (error.message || "Please try again."));
  } finally {
    if (friendSearchBtn) friendSearchBtn.disabled = false;
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.textContent = "Search";
    }
  }
}

friendSearchBtn?.addEventListener("click", searchFriends);
$("friend-search-submit-btn")?.addEventListener("click", searchFriends);
friendSearchModalInput?.addEventListener("keydown", event => {
  if (event.key === "Enter") searchFriends();
});

async function handleFriendSearchResultClick(event) {
  const sendButton = event.target.closest("[data-send-request]");
  const acceptButton = event.target.closest("[data-accept-request]");
  const rejectButton = event.target.closest("[data-reject-request]");
  const cancelButton = event.target.closest("[data-cancel-request]");
  const resendButton = event.target.closest("[data-resend-request]");
  const viewButton = event.target.closest("[data-view-profile]");
  if (viewButton) {
    await openPublicProfile(viewButton.dataset.viewProfile, Boolean(viewButton.closest("#chat-list")));
    return;
  }
  if ((!sendButton && !acceptButton && !rejectButton && !cancelButton && !resendButton) || !currentUser) return;

  const clickedButton = sendButton || acceptButton || rejectButton || cancelButton || resendButton;
  clickedButton.disabled = true;

  try {
    if (sendButton || resendButton) {
      if (resendButton) {
        const { error: deleteError } = await supabaseClient
          .from("friend_requests")
          .delete()
          .eq("id", resendButton.dataset.resendRequest)
          .eq("sender_id", currentUser.id)
          .eq("status", "rejected");
        if (deleteError) throw deleteError;
      }
      const receiverId = sendButton
        ? sendButton.dataset.sendRequest
        : resendButton.dataset.resendUser;
      const { data: createdRequest, error } = await supabaseClient
        .from("friend_requests")
        .insert({
          sender_id: currentUser.id,
          receiver_id: receiverId,
          status: "pending"
        })
        .select("id")
        .single();
      if (error) throw error;
      void sendSnapInPushEvent("friend_request", createdRequest.id);
      showMessage(resendButton ? "A new friend request has been sent." : "Friend request sent.");
    }

    if (cancelButton) {
      const { error } = await supabaseClient
        .from("friend_requests")
        .delete()
        .eq("id", cancelButton.dataset.cancelRequest)
        .eq("sender_id", currentUser.id)
        .eq("status", "pending");
      if (error) throw error;
      showMessage("Friend request cancelled.");
    }

    if (acceptButton || rejectButton) {
      const requestId = acceptButton
        ? acceptButton.dataset.acceptRequest
        : rejectButton.dataset.rejectRequest;
      const nextStatus = acceptButton ? "accepted" : "rejected";
      const { error } = await supabaseClient
        .from("friend_requests")
        .update({ status: nextStatus })
        .eq("id", requestId)
        .eq("receiver_id", currentUser.id)
        .eq("status", "pending");
      if (error) throw error;
      if (acceptButton) void sendSnapInPushEvent("friend_request_accepted", requestId);
      showMessage(acceptButton ? "Friend request accepted." : "Friend request declined.");
    }

    await Promise.all([loadFriendRequests(), loadFriends()]);
    if (friendSearchModalInput?.value.trim()) await searchFriends();
  } catch (error) {
    clickedButton.disabled = false;
    console.error("Friend request action failed:", error);
    showMessage(error.message || "Could not update friend request.");
  }
}

friendSearchResults?.addEventListener("click", handleFriendSearchResultClick);
friendSearchModalResults?.addEventListener("click", handleFriendSearchResultClick);
friendRequestsModalContainer?.addEventListener("click", handleFriendSearchResultClick);
friendRequestsContainer?.addEventListener("click", handleFriendSearchResultClick);
$("sent-friend-requests-container")?.addEventListener("click", handleFriendSearchResultClick);


/* PROFILE PICTURE FULL-SCREEN VIEW */
const avatarLightboxModal = $("avatar-lightbox-modal");
const avatarLightboxImage = $("avatar-lightbox-image");
function openAvatarLightbox(url, includeProfileDetails = false, avatarText = "") {
  if ((!url && !avatarText) || !avatarLightboxModal || !avatarLightboxImage) return;
  const emoji = $("avatar-lightbox-emoji");
  if (url) {
    avatarLightboxImage.src = url;
    avatarLightboxImage.hidden = false;
  } else {
    avatarLightboxImage.removeAttribute("src");
    avatarLightboxImage.hidden = true;
  }
  if (emoji) {
    emoji.textContent = url ? "" : avatarText;
    emoji.hidden = Boolean(url);
  }
  const details = $("avatar-lightbox-details");
  if (details) {
    details.replaceChildren();
    if (includeProfileDetails && publicProfileDetails) {
      const profileInfo = publicProfileDetails.cloneNode(true);
      profileInfo.querySelector(".public-profile-avatar-wrap")?.remove();
      profileInfo.querySelector(".public-profile-photo-button")?.remove();
      details.appendChild(profileInfo);
    }
  }
  avatarLightboxModal.classList.toggle("has-profile-details", Boolean(includeProfileDetails));
  if (includeProfileDetails) publicProfileModal?.classList.add("hidden");
  avatarLightboxModal.classList.remove("hidden");
}
function closeAvatarLightbox() {
  avatarLightboxModal?.classList.add("hidden");
  avatarLightboxModal?.classList.remove("has-profile-details");
  if (avatarLightboxImage) { avatarLightboxImage.removeAttribute("src"); avatarLightboxImage.hidden = false; }
  const emoji = $("avatar-lightbox-emoji");
  if (emoji) { emoji.textContent = ""; emoji.hidden = true; }
  $("avatar-lightbox-details")?.replaceChildren();
}
document.addEventListener("click", event => {
  const photoButton = event.target.closest("[data-open-avatar]");
  if (photoButton) {
    const inPublicProfile = Boolean(photoButton.closest("#public-profile-details"));
    openAvatarLightbox(photoButton.dataset.openAvatar, inPublicProfile);
  }
});
$("close-avatar-lightbox-btn")?.addEventListener("click", closeAvatarLightbox);
avatarLightboxModal?.addEventListener("click", event => {
  if (event.target === avatarLightboxModal) closeAvatarLightbox();
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    closeAvatarLightbox();
    privacySettingsModal?.classList.add("hidden");
  }
});


/* PUBLIC PROFILE DETAILS */

const publicProfileModal = $("public-profile-modal");
const publicProfileDetails = $("public-profile-details");
$("conversation-view")?.addEventListener("click", event => {
  if ((event.target.closest("#active-chat-avatar") || event.target.closest("#active-chat-name")) && activeConversationFriendId) {
    openPublicProfile(activeConversationFriendId, true);
  }
});
$("close-public-profile-btn")?.addEventListener("click", () => publicProfileModal?.classList.add("hidden"));
publicProfileModal?.addEventListener("click", event => {
  if (event.target === publicProfileModal) publicProfileModal.classList.add("hidden");
});

publicProfileDetails?.addEventListener("click", async event => {
  const removeButton = event.target.closest("[data-remove-friend]");
  if (!removeButton || !currentUser) return;
  const friendId = removeButton.dataset.removeFriend;
  const relationshipId = removeButton.dataset.relationshipId;
  if (!friendId || !relationshipId) return;
  if (!confirm("Remove this friend? They will also be removed from your friend list and chats.")) return;
  removeButton.disabled = true;
  try {
    const { error } = await supabaseClient.from("friend_requests")
      .delete()
      .eq("id", relationshipId)
      .eq("status", "accepted");
    if (error) throw error;
    if (activeConversationFriendId === friendId) {
      activeConversationFriendId = null;
      conversationView?.classList.remove("active");
      document.querySelector(".messenger-app")?.classList.remove("chat-open");
      if (welcomePanel) welcomePanel.style.display = "";
    }
    publicProfileModal?.classList.add("hidden");
    await loadFriends();
    await loadFriendRequests();
    showMessage("Friend removed. The connection is removed for both accounts.");
  } catch (error) {
    console.error("Remove friend failed:", error);
    showMessage(error.message || "Could not remove friend.");
    removeButton.disabled = false;
  }
});

async function openPublicProfile(userId, fullscreen = false) {
  if (!userId || !currentUser || !publicProfileModal || !publicProfileDetails) return;
  publicProfileDetails.innerHTML = '<p class="empty-message">Loading profile...</p>';
  publicProfileModal.classList.remove("hidden");
  try {
    const { data: profile, error } = await supabaseClient
      .from("public_profiles")
      .select("id, username, display_name, first_name, last_name, date_of_birth, phone_number, location, created_at, profile_picture_url, avatar_url, status, bio, custom_details")
      .eq("id", userId)
      .maybeSingle();
    if (error) throw error;
    if (!profile) throw new Error("Profile details are not available.");
    const joined = profile.created_at
      ? new Date(profile.created_at).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })
      : "Not available";
    const { data: relationship, error: relationshipError } = await supabaseClient
      .from("friend_requests")
      .select("id")
      .eq("status", "accepted")
      .or(`and(sender_id.eq.${currentUser.id},receiver_id.eq.${userId}),and(sender_id.eq.${userId},receiver_id.eq.${currentUser.id})`)
      .maybeSingle();
    if (relationshipError) throw relationshipError;
    const visibleDetails = getCustomDetails(profile).filter(detail => detail && detail.title && detail.value);
    const fullName = [profile.first_name, profile.last_name].filter(Boolean).join(" ") || profile.display_name || "";
    const photo = getProfilePicture(profile);
    const row = (label, value) => value
      ? `<div class="public-profile-row"><span>${escapeHTML(label)}</span><strong>${escapeHTML(value)}</strong></div>`
      : "";
    publicProfileDetails.innerHTML = `
      <div class="public-profile-avatar-wrap">
        ${photo
          ? `<button type="button" class="public-profile-photo-button" data-open-avatar="${escapeHTML(photo)}" aria-label="View full-size profile picture">${renderAvatar(profile, "public-profile-avatar")}<span>Tap to view full photo</span></button>`
          : renderAvatar(profile, "public-profile-avatar")}
      </div>
      <div class="public-profile-name">${escapeHTML(fullName || profile.username || "Snap IN User")}</div>
      <div class="public-profile-row"><span>Username</span><strong>@${escapeHTML(profile.username || "user")}</strong></div>
      ${row("Status", profile.status)}
      ${row("Bio / About", profile.bio)}
      ${row("Full Name", fullName)}
      ${row("Date of Birth", profile.date_of_birth)}
      ${row("Location", profile.location)}
      ${row("Mobile Number", profile.phone_number)}
      ${row("Member Since", profile.created_at ? joined : "")}
      ${visibleDetails.map(detail => `<div class="public-profile-row"><span>${escapeHTML(detail.title)}</span><strong>${escapeHTML(detail.value)}</strong></div>`).join("")}
      ${relationship ? `<button type="button" class="danger-btn remove-friend-profile-btn" data-remove-friend="${escapeHTML(userId)}" data-relationship-id="${escapeHTML(relationship.id)}">Remove Friend</button>` : ""}
    `;
    if (fullscreen) {
      const avatarText = getProfileEmoji(profile) || (getDisplayName(profile).charAt(0).toUpperCase() || "U");
      openAvatarLightbox(photo, true, avatarText);
    }
  } catch (error) {
    console.error("Public profile loading failed:", error);
    publicProfileDetails.innerHTML = `<p class="empty-message">${escapeHTML(error.message || "Could not load profile.")}</p>`;
  }
}

/* 16. FRIEND REQUESTS */

async function loadFriendRequests() {
  if (!currentUser) return;

  const [{ data: incoming, error: incomingError }, { data: outgoing, error: outgoingError }] = await Promise.all([
    supabaseClient.from("friend_requests")
      .select("id, sender_id, created_at")
      .eq("receiver_id", currentUser.id)
      .eq("status", "pending")
      .order("created_at", { ascending: false }),
    supabaseClient.from("friend_requests")
      .select("id, receiver_id, created_at")
      .eq("sender_id", currentUser.id)
      .eq("status", "pending")
      .order("created_at", { ascending: false })
  ]);
  if (incomingError) throw incomingError;
  if (outgoingError) throw outgoingError;

  const target = friendRequestsModalContainer || friendRequestsContainer;
  const incomingIds = (incoming || []).map(item => item.sender_id);
  currentIncomingRequests = [];
  if (!incomingIds.length) {
    showEmpty(target, "No pending friend requests.");
    if (friendRequestsContainer && friendRequestsContainer !== target) showEmpty(friendRequestsContainer, "No pending friend requests.");
    renderChatList();
  } else {
    const { data: profiles, error: profileError } = await supabaseClient
      .from("user_directory")
      .select("id, username, display_name, first_name, last_name, location, created_at, profile_picture_url, avatar_url")
      .in("id", incomingIds);
    if (profileError) throw profileError;
    const profileMap = Object.fromEntries((profiles || []).map(profile => [profile.id, profile]));
    currentIncomingRequests = incoming.map(request => ({
      request,
      profile: profileMap[request.sender_id] || null
    }));
    renderChatList();
    const markup = incoming.map(request => {
      const profile = profileMap[request.sender_id];
      const displayName = profile ? getDisplayName(profile) : "Snap IN user";
      const location = profile?.location ? "📍 " + escapeHTML(profile.location) : "Location not added";
      const joined = profile?.created_at ? new Date(profile.created_at).toLocaleDateString() : "Not available";
      return `
        <div class="friend-card incoming-friend-card">
          <div class="incoming-friend-info">
            <strong>${escapeHTML(displayName)}</strong>
            <span>@${escapeHTML(profile?.username || "unknown")}</span>
            <small>${location} · Joined ${escapeHTML(joined)}</small>
            <button type="button" class="profile-details-link" data-view-profile="${escapeHTML(request.sender_id)}">View Profile</button>
          </div>
          <div class="friend-request-actions">
            <button type="button" data-accept-request="${escapeHTML(request.id)}">Accept</button>
            <button type="button" class="danger-btn" data-reject-request="${escapeHTML(request.id)}">Decline</button>
          </div>
        </div>`;
    }).join("");
    if (target) target.innerHTML = markup;
    if (friendRequestsContainer && friendRequestsContainer !== target) friendRequestsContainer.innerHTML = markup;
  }

  const sentContainer = $("sent-friend-requests-container");
  const receiverIds = (outgoing || []).map(item => item.receiver_id);
  if (!receiverIds.length) {
    showEmpty(sentContainer, "You have no pending sent requests.");
  } else {
    const { data: profiles, error: profileError } = await supabaseClient
      .from("user_directory")
      .select("id, username, display_name, first_name, last_name, location, created_at, profile_picture_url, avatar_url")
      .in("id", receiverIds);
    if (profileError) throw profileError;
    const profileMap = Object.fromEntries((profiles || []).map(profile => [profile.id, profile]));
    sentContainer.innerHTML = outgoing.map(request => {
      const profile = profileMap[request.receiver_id];
      const displayName = profile ? getDisplayName(profile) : "Snap IN user";
      const location = profile?.location ? "📍 " + escapeHTML(profile.location) : "Location not added";
      const joined = profile?.created_at ? new Date(profile.created_at).toLocaleDateString() : "Not available";
      return `
        <div class="friend-card incoming-friend-card">
          <div class="incoming-friend-info">
            <strong>${escapeHTML(displayName)}</strong>
            <span>@${escapeHTML(profile?.username || "unknown")}</span>
            <small>${location} · Joined ${escapeHTML(joined)}</small>
            <button type="button" class="profile-details-link" data-view-profile="${escapeHTML(request.receiver_id)}">View Profile</button>
          </div>
          <div class="friend-request-actions">
            <button type="button" class="danger-btn" data-cancel-request="${escapeHTML(request.id)}">Cancel Request</button>
          </div>
        </div>`;
    }).join("");
  }
}

/* 17. FRIEND LIST */

async function refreshChatLockResetRequests() {
  if (!currentUser) return;
  const { data, error } = await supabaseClient.from("chat_lock_reset_requests")
    .select("id,requester_id,friend_id,status,created_at")
    .or("requester_id.eq." + currentUser.id + ",friend_id.eq." + currentUser.id)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  chatLockResetRequests = data || [];
  renderChatList();
  renderActiveChatLockResetRequests();
}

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
    latestChatMessages = new Map();
    showEmpty(friendsContainer, "No friends added yet.");
    updateFriendDropdowns();
    renderChatList();
    return;
  }

  const [
    { data: profiles, error: profileError },
    { data: presenceProfiles, error: presenceError },
    { data: settingRows, error: settingError },
    { data: blockRows, error: blockError },
    { data: resetRows, error: resetError },
    { data: recentMessages, error: messagesError }
  ] = await Promise.all([
    supabaseClient.from("public_profiles").select("*").in("id", friendIds),
    supabaseClient.from("friend_presence").select("id,is_online,last_seen_at").in("id", friendIds),
    supabaseClient.from("chat_user_settings").select("*").eq("user_id", currentUser.id),
    supabaseClient.from("chat_blocks").select("blocker_id,blocked_id").or("blocker_id.eq." + currentUser.id + ",blocked_id.eq." + currentUser.id),
    supabaseClient.from("chat_lock_reset_requests").select("id,requester_id,friend_id,status,created_at").or("requester_id.eq." + currentUser.id + ",friend_id.eq." + currentUser.id).order("created_at", { ascending: false }).limit(50),
    supabaseClient.from("messages").select("sender_id, receiver_id, created_at").or(`sender_id.eq.${currentUser.id},receiver_id.eq.${currentUser.id}`).order("created_at", { ascending: false }).limit(500)
  ]);
  if (profileError) throw profileError;
  if (presenceError) console.warn("Friend presence details could not be loaded:", presenceError);
  if (settingError) console.warn("Chat settings could not be loaded:", settingError);
  if (blockError) console.warn("Block list could not be loaded:", blockError);
  if (resetError) console.warn("Chat lock reset requests could not be loaded:", resetError);
  if (messagesError) console.warn("Recent chat previews could not be loaded:", messagesError);

  const presenceMap = new Map((presenceProfiles || []).map(item => [item.id, item]));
  currentFriends = (profiles || []).map(profile => {
    const presence = presenceMap.get(profile.id);
    const lastSeen = presence?.last_seen_at || profile.last_seen_at || null;
    const isOnline = hasFreshOnlineHeartbeat(presence?.is_online, lastSeen);
    return { ...profile, is_online: isOnline, last_seen_at: lastSeen };
  });
  chatUserSettings = new Map((settingRows || []).map(row => [row.friend_id, row]));
  chatBlockRelations = new Map((blockRows || []).map(row => [row.blocker_id === currentUser.id ? row.blocked_id : row.blocker_id, row]));
  chatLockResetRequests = resetRows || [];

  latestChatMessages = new Map();
  (recentMessages || []).forEach(message => {
    const otherId = message.sender_id === currentUser.id ? message.receiver_id : message.sender_id;
    if (friendIds.includes(otherId) && !latestChatMessages.has(otherId)) latestChatMessages.set(otherId, message);
  });
  currentFriends.sort((left, right) =>
    new Date(latestChatMessages.get(right.id)?.created_at || 0) -
    new Date(latestChatMessages.get(left.id)?.created_at || 0)
  );

  if (friendsContainer) {
    friendsContainer.innerHTML = currentFriends.map(friend => `
      <div class="friend-card">
        ${renderAvatar(friend, "avatar")}
        <strong>${escapeHTML(getDisplayName(friend))}</strong>
        <small>@${escapeHTML(friend.username || "user")}</small>
      </div>
    `).join("");
  }

  updateFriendDropdowns();
  renderChatList();
}

function updateFriendDropdowns() {
  [locationFriendSelect, callFriendSelect].forEach(select => {
    if (!select) return;

    const oldValue = select.value;

    select.innerHTML =
      '<option value="">Select a friend</option>' +
      currentFriends.map(friend => `
        <option value="${escapeHTML(friend.id)}">
          ${escapeHTML(getDisplayName(friend))}
        </option>
      `).join("");

    if (currentFriends.some(friend => friend.id === oldValue)) {
      select.value = oldValue;
    }
  });
}

function renderActiveChatLockResetRequests(){
  const area=$("message-area");if(!area||!currentUser||!activeConversationFriendId)return;
  const requests=chatLockResetRequests.filter(row=>row.friend_id===currentUser.id&&row.requester_id===activeConversationFriendId&&row.status==="pending");
  let banner=area.querySelector(".chat-lock-reset-inline");if(!requests.length){banner?.remove();return;}
  if(!banner){banner=document.createElement("section");banner.className="chat-friend-requests chat-lock-reset-requests chat-lock-reset-inline";area.prepend(banner);}
  banner.innerHTML=`<div class="chat-request-heading"><strong>🔴 Password Reset Request</strong><span class="chat-request-critical">ACTION REQUIRED</span></div>
  ${requests.map(row=>`<div class="friend-request-chat-item chat-lock-reset-item"><div class="friend-request-chat-avatar chat-lock-reset-avatar">!</div><div class="friend-request-chat-content"><div class="chat-lock-reset-label">PASSWORD RESET REQUEST</div><strong>@${escapeHTML(currentFriends.find(friend=>friend.id===row.requester_id)?.username||"friend")} wants to reset this chat's lock.</strong><small>Allowing this request clears their old Chat Lock so they can create a new one.</small><div class="friend-request-chat-actions"><button type="button" data-lock-reset-approve="${escapeHTML(row.id)}">Allow</button><button type="button" class="danger-btn" data-lock-reset-deny="${escapeHTML(row.id)}">Deny</button></div></div></div>`).join("")}`;
}
function renderChatList() {
  if (!chatList) return;
  const archivedFriends = currentFriends.filter(friend => chatUserSettings.get(friend.id)?.is_archived && !chatUserSettings.get(friend.id)?.is_locked);
  const incomingLockRequests = chatLockResetRequests.filter(row =>
    row.friend_id === currentUser?.id && row.status === "pending" &&
    !!chatUserSettings.get(row.requester_id)?.is_locked
  );
  const showArchived = chatList.dataset.showArchived === "true";
  const friendsToShow = currentFriends.filter(friend => {
    const settings = chatUserSettings.get(friend.id) || {};
    if (settings.is_locked) return false;
    return showArchived ? !!settings.is_archived : !settings.is_archived;
  }).sort((a,b) => {
    const sa=chatUserSettings.get(a.id)||{}, sb=chatUserSettings.get(b.id)||{};
    if (!!sa.is_pinned !== !!sb.is_pinned) return sa.is_pinned ? -1 : 1;
    return new Date(latestChatMessages.get(b.id)?.created_at || 0) - new Date(latestChatMessages.get(a.id)?.created_at || 0);
  });
  const requestMarkup = currentIncomingRequests.length ? `
    <section class="chat-friend-requests">
      <div class="chat-request-heading"><strong>Friend Requests</strong><span>${currentIncomingRequests.length} NEW</span></div>
      ${currentIncomingRequests.map(({ request, profile }) => {
        const displayName = profile ? getDisplayName(profile) : "Snap IN user";
        const username = profile?.username || "unknown";
        const location = profile?.location ? "📍 " + escapeHTML(profile.location) : "New friend request";
        return `<div class="friend-request-chat-item"><div class="friend-request-chat-avatar">＋</div><div class="friend-request-chat-content"><div class="friend-request-chat-top"><strong>${escapeHTML(displayName)}</strong><time>${escapeHTML(formatDate(request.created_at))}</time></div><span>@${escapeHTML(username)}</span><small>${location}</small><div class="friend-request-chat-actions"><button type="button" data-accept-request="${escapeHTML(request.id)}">Accept</button><button type="button" class="danger-btn" data-reject-request="${escapeHTML(request.id)}">Decline</button></div></div></div>`;
      }).join("")}
    </section>` : "";
  const lockRequestMarkup = incomingLockRequests.length ? `
    <section class="chat-friend-requests chat-lock-reset-requests">
      <div class="chat-request-heading"><strong>🔴 Chat Password Reset Requests</strong><span class="chat-request-critical">IMPORTANT · ${incomingLockRequests.length} PENDING</span></div>
      ${incomingLockRequests.map(row=>{const requester=currentFriends.find(f=>f.id===row.requester_id);return `<div class="friend-request-chat-item chat-lock-reset-item"><div class="friend-request-chat-avatar chat-lock-reset-avatar">!</div><div class="friend-request-chat-content"><div class="chat-lock-reset-label">PASSWORD RESET REQUEST</div><strong>${escapeHTML(requester?getDisplayName(requester):"A friend")} wants to reset their Chat Lock.</strong><small>Review this request before allowing access.</small><div class="friend-request-chat-actions"><button type="button" data-lock-reset-approve="${row.id}">Allow Reset</button><button type="button" class="danger-btn" data-lock-reset-deny="${row.id}">Deny</button></div></div></div>`;}).join("")}
    </section>` : "";
  const toolsMarkup = `<div class="chat-list-tools">
    <button type="button" data-toggle-archived>${showArchived ? "← Back to Chats" : "📦 Archived ("+archivedFriends.length+")"}</button>
    <button type="button" data-unlock-chat>🔒 Locked Chats</button>
  </div>`;
  const friendsMarkup = friendsToShow.map(friend => {
    const settings=chatUserSettings.get(friend.id)||{};
    const lastMessage = latestChatMessages.get(friend.id);
    const preview = lastMessage ? (lastMessage.sender_id === currentUser?.id ? "You: " : "") + (lastMessage.content || (lastMessage.audio_url ? "🎤 Voice message" : "📎 Attachment")) : "Tap to start chatting";
    const time = lastMessage?.created_at ? new Date(lastMessage.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "New chat";
    const online = isFriendOnline(friend);
    const statusMarkup = online ? '<small class="chat-presence-label is-online"><span class="presence-check">✓</span>Online</small>' : `<small class="chat-presence-label">${escapeHTML(formatLastSeen(friend.last_seen_at))}</small>`;
    const tags=[settings.is_pinned?"Pinned":"",settings.is_muted?"🔕 Muted":"",chatBlockRelations.has(friend.id)?"⛔ Blocked":"",settings.is_unread?"● Unread":""].filter(Boolean).join(" · ");
    return `<div class="chat-item ${settings.is_unread?"chat-item-unread":""}" data-chat-user-id="${escapeHTML(friend.id)}">
      <button type="button" class="chat-avatar-open" data-view-profile="${escapeHTML(friend.id)}" aria-label="View ${escapeHTML(getDisplayName(friend))} profile">${renderAvatar(friend, "chat-item-profile")}</button>
      <div class="chat-item-content"><div class="chat-item-top"><strong>${escapeHTML(getDisplayName(friend))}</strong><time>${escapeHTML(time)}</time></div>
      <div class="chat-item-bottom"><span>${escapeHTML(preview.length > 54 ? preview.slice(0,51)+"..." : preview)}</span>${statusMarkup}</div>
      ${tags?`<small class="chat-item-flags">${escapeHTML(tags)}</small>`:""}</div></div>`;
  }).join("");
  const empty = !friendsMarkup ? `<div class="empty-chat-list"><strong>${showArchived?"No archived chats":"No chats to show"}</strong><p>${showArchived?"Archived conversations will appear here.":"Add a friend to start a conversation."}</p></div>` : "";
  chatList.innerHTML = toolsMarkup + lockRequestMarkup + requestMarkup + (showArchived ? "" : "") + friendsMarkup + empty;
}
async function closeActiveChatAndRelock(){
  const friendId=activeConversationFriendId;
  if(!friendId)return;
  await relockChatIfNeeded(friendId);
  activeConversationFriendId=null;activeMessages=[];pendingReplyTo=null;
  conversationView?.classList.remove("active");
  document.querySelector(".messenger-app")?.classList.remove("chat-open");
  if(welcomePanel)welcomePanel.style.display="";
}
document.addEventListener("click", event => {
  if (event.target.closest("[data-tab]") && activeConversationFriendId) closeActiveChatAndRelock();
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden" && activeConversationFriendId) closeActiveChatAndRelock();
});
chatList?.addEventListener("click", handleFriendSearchResultClick);
chatList?.addEventListener("click", event => {
  const chatItem = event.target.closest("[data-chat-user-id]");
  if (!chatItem) return;

  openConversation(chatItem.dataset.chatUserId);
});

async function openConversation(friendId) {
  if (!currentUser || !friendId) return;
  if (activeConversationFriendId && activeConversationFriendId !== friendId) await relockChatIfNeeded(activeConversationFriendId);
  const settings = chatUserSettings.get(friendId);
  if (chatUserSettings.get(friendId)?.is_locked) {
    const unlockedFriendId = await unlockLockedChatPrompt(friendId);
    if (unlockedFriendId !== friendId) return;
  }
  if (chatUserSettings.get(friendId)?.is_unread) await saveChatSettings(friendId, { is_unread: false });
  if (chatBlockRelations.has(friendId)) {
    const relation = chatBlockRelations.get(friendId);
    if (relation.blocker_id === friendId) { showMessage("This account has blocked you. You cannot send messages."); }
  }
  const friend = currentFriends.find(item => item.id === friendId);
  if (!friend) return;

  activeConversationFriendId = friendId;
  typingFriendIsTyping = false;
  activeMessages = [];
  pendingReplyTo = null;
  $("message-reply-preview")?.remove();

  const nameElement = $("active-chat-name");
  const avatarElement = $("active-chat-avatar");
  const statusElement = $("active-chat-status");

  if (nameElement) nameElement.textContent = getDisplayName(friend);
  if (statusElement) {
    statusElement.style.display = "block";
    updateConversationStatus();
  }
  if (avatarElement) {
    const avatarMarkup = renderAvatar(friend, "avatar").replace(
      'class="avatar"',
      'class="avatar" id="active-chat-avatar"'
    );
    avatarElement.outerHTML = avatarMarkup;
  }

  conversationView?.classList.add("active");
  applyChatAppearance(friendId);
  if (welcomePanel) welcomePanel.style.display = "none";
  document.querySelector(".messenger-app")?.classList.add("chat-open");

  subscribeToMessages();
  await loadMessages(friendId);
  await refreshChatRetentionMenu(friendId);
  try { await subscribeToTyping(friendId); }
  catch (typingError) { console.warn("Typing indicator subscription failed:", typingError); }

  const sendButton = $("send-message-btn");
  const input = $("message-input");
  if (sendButton) sendButton.disabled = false;
  input?.focus();
}

function withMessageTimeout(promise, ms, label) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(label + " timed out. Check your connection and retry.")), ms);
    })
  ]).finally(() => clearTimeout(timer));
}

function closeChatOptionsMenu(){
 const menu=$("chat-options-menu"),submenu=$("chat-retention-submenu"),toggle=menu?.querySelector("[data-open-retention]");
 menu?.classList.add("hidden");submenu?.classList.add("hidden");if(toggle)toggle.setAttribute("aria-expanded","false");
}
function updateChatOptionsMenuState(){
 const friendId=activeConversationFriendId,settings=chatUserSettings.get(friendId)||{},menu=$("chat-options-menu");
 if(!friendId||!menu)return;
 const actions={
  lock:settings.lock_hash?"🔒 Lock / Hide Chat":"🔐 Set Chat Lock",
  mute:settings.is_muted?"🔔 Unmute Notifications":"🔕 Mute Notifications",
  pin:settings.is_pinned?"📍 Unpin Chat":"Pin Chat",
  archive:settings.is_archived?"📂 Unarchive Chat":"📦 Archive Chat",
  unread:settings.is_unread?"✓ Mark as Read":"● Mark as Unread",
  clear:"🧹 Clear Chat"
 };
 Object.entries(actions).forEach(([key,label])=>{
  const button=menu.querySelector('[data-chat-action="'+key+'"]');
  if(button){button.textContent=label;button.classList.toggle("hidden",key==="lock"&&!!settings.is_locked);}
 });
 const relation=chatBlockRelations.get(friendId);
 const blockButton=menu.querySelector('[data-chat-action="block"]');
 if(blockButton){
  const blockedByMe=relation?.blocker_id===currentUser?.id;
  const blockedByFriend=relation?.blocked_id===currentUser?.id;
  blockButton.textContent=blockedByMe?"✅ Unblock Friend":blockedByFriend?"⛔ Blocked by Friend":"⛔ Block Friend";
  blockButton.disabled=blockedByFriend&&!blockedByMe;
 }
}
function toggleChatRetentionSubmenu(force){
 const submenu=$("chat-retention-submenu"),toggle=$("chat-options-menu")?.querySelector("[data-open-retention]");
 if(!submenu||!toggle)return;
 const open=typeof force==="boolean"?force:submenu.classList.contains("hidden");
 submenu.classList.toggle("hidden",!open);toggle.setAttribute("aria-expanded",String(open));
}
async function refreshChatRetentionMenu(friendId){
 const status=$("chat-retention-status"),menu=$("chat-options-menu");
 if(!currentUser||!friendId||!menu)return;
 try{
  const {data,error}=await supabaseClient.from("chat_retention_saves").select("user_id,friend_id,retention_days,keep_forever")
   .or("and(user_id.eq."+currentUser.id+",friend_id.eq."+friendId+"),and(user_id.eq."+friendId+",friend_id.eq."+currentUser.id+")");
  if(error)throw error;if(activeConversationFriendId!==friendId)return;
  const rows=data||[],mine=rows.find(r=>r.user_id===currentUser.id),theirs=rows.find(r=>r.user_id===friendId);
  const mineDays=mine?.keep_forever?Infinity:(mine?.retention_days||30),theirDays=theirs?.keep_forever?Infinity:(theirs?.retention_days||30);
  const effectiveDays=Math.max(mineDays,theirDays),prettyDays=effectiveDays===Infinity?"indefinitely":effectiveDays===180?"6 months":effectiveDays+" days";
  let label=mine?.keep_forever?"Kept indefinitely":"Your setting: "+(mine?.retention_days?(mine.retention_days===180?"6 months":mine.retention_days+" days"):"30 days");
  if(theirs?.keep_forever&&!mine?.keep_forever)label+=" · Friend keeps indefinitely";
  else if(!mine?.keep_forever&&effectiveDays>mineDays)label+=" · Chat retained at least "+prettyDays+" by the other setting";
  if(status)status.textContent=label;
  menu.querySelectorAll("[data-chat-retention]").forEach(b=>{
   const v=b.dataset.chatRetention;
   const currentDays=mine?.keep_forever?Infinity:(mine?.retention_days||30);
   const selected=v==="keep"?!!mine?.keep_forever:v==="default"?!mine:!mine?.keep_forever&&Number(v)===Number(mine?.retention_days);
   const sameAsCurrent=v==="keep"?currentDays===Infinity:v==="default"?currentDays===30:currentDays===Number(v);
   b.classList.toggle("selected",selected);
   b.setAttribute("aria-pressed",String(selected));
   b.classList.toggle("hidden",sameAsCurrent);
  });
  updateChatOptionsMenuState();
 }catch(e){console.warn("Chat retention status unavailable",e);if(status)status.textContent="Retention status unavailable";}
}
async function saveChatRetentionChoice(choice){
 if(!currentUser||!activeConversationFriendId)return;const friendId=activeConversationFriendId,button=$("chat-options-btn");if(button)button.disabled=true;
 try{
  if(choice==="default"){const {error}=await supabaseClient.from("chat_retention_saves").delete().eq("user_id",currentUser.id).eq("friend_id",friendId);if(error)throw error;}
  else{const keep=choice==="keep",days=keep?null:Number(choice);const {error}=await supabaseClient.from("chat_retention_saves").upsert({user_id:currentUser.id,friend_id:friendId,keep_forever:keep,retention_days:days,updated_at:new Date().toISOString()},{onConflict:"user_id,friend_id"});if(error)throw error;}
  await refreshChatRetentionMenu(friendId);showMessage(choice==="keep"?"This entire conversation, including older messages, is now kept on the server.":choice==="default"?"Default 30-day auto-delete restored.":"Auto-delete setting saved.");
 }catch(e){console.error(e);showMessage(e.message||"Could not update chat retention.");}finally{if(button)button.disabled=false;}
}
$("chat-options-btn")?.addEventListener("click",async e=>{
 e.stopPropagation();const menu=$("chat-options-menu");if(!menu)return;
 const opening=menu.classList.contains("hidden");menu.classList.toggle("hidden",!opening);
 if(opening){toggleChatRetentionSubmenu(false);updateChatOptionsMenuState();await refreshChatRetentionMenu(activeConversationFriendId);}
});
$("chat-options-menu")?.addEventListener("click",async e=>{
 const retentionToggle=e.target.closest("[data-open-retention]");
 if(retentionToggle){e.stopPropagation();toggleChatRetentionSubmenu();return;}
 let control=e.target.closest("[data-chat-action]")?.dataset.chatAction;
 if(control==="block"&&chatBlockRelations.get(activeConversationFriendId)?.blocker_id===currentUser?.id)control="unblock";
 if(e.target.closest("[data-chat-appearance-open]")) { closeChatOptionsMenu(); openChatAppearanceModal(); return; }
 if(control){closeChatOptionsMenu();await handleChatControl(control);return;}
 const choice=e.target.closest("[data-chat-retention]")?.dataset.chatRetention;
 if(choice){closeChatOptionsMenu();await saveChatRetentionChoice(choice);return;}
 if(e.target.closest("[data-delete-chat]")){
  closeChatOptionsMenu();if(!currentUser||!activeConversationFriendId)return;
  if(!confirm("Delete this conversation from your chat view? Your friend will still have their copy."))return;
  try{
   const friendId=activeConversationFriendId;
   const {data,error}=await supabaseClient.from("messages").select("id").or("and(sender_id.eq."+currentUser.id+",receiver_id.eq."+friendId+"),and(sender_id.eq."+friendId+",receiver_id.eq."+currentUser.id+")");
   if(error)throw error;
   const rows=(data||[]).map(x=>({user_id:currentUser.id,message_id:x.id}));
   for(let i=0;i<rows.length;i+=100){const {error:hideError}=await supabaseClient.from("hidden_messages").upsert(rows.slice(i,i+100),{onConflict:"user_id,message_id",ignoreDuplicates:true});if(hideError)throw hideError;}
   await loadMessages(friendId);showMessage("Chat deleted from your view. Your friend's copy is unchanged.");
  }catch(err){showMessage(err.message||"Could not delete chat.");}
 }
});
document.addEventListener("click",e=>{if(!e.target.closest(".conversation-actions"))closeChatOptionsMenu();});


/* Per-user chat controls */
async function saveChatSettings(friendId, patch) {
  if (!currentUser || !friendId) throw new Error("No active chat selected.");
  const existing = chatUserSettings.get(friendId) || { user_id: currentUser.id, friend_id: friendId };
  const row = { ...existing, ...patch, user_id: currentUser.id, friend_id: friendId, updated_at: new Date().toISOString() };
  const { error } = await supabaseClient.from("chat_user_settings").upsert(row, { onConflict: "user_id,friend_id" });
  if (error) throw error;
  chatUserSettings.set(friendId, row);
  renderChatList();
  updateChatOptionsMenuState();
  return row;
}

const CHAT_WALLPAPER_OPTIONS = ["default","aurora","midnight","sunset","forest","rose"];
const CHAT_THEME_OPTIONS = ["default","emerald","ocean","violet","rose","amber"];
function applyChatAppearance(friendId = activeConversationFriendId) {
  const settings=chatUserSettings.get(friendId)||{};
  const wallpaper=CHAT_WALLPAPER_OPTIONS.includes(settings.chat_wallpaper)?settings.chat_wallpaper:"default";
  const theme=CHAT_THEME_OPTIONS.includes(settings.chat_theme)?settings.chat_theme:"default";
  if(conversationView)conversationView.dataset.chatTheme=theme;
  const area=$("message-area");if(area)area.dataset.chatWallpaper=wallpaper;
}
function openChatAppearanceModal() {
  if(!activeConversationFriendId)return;
  const settings=chatUserSettings.get(activeConversationFriendId)||{},modal=$("chat-appearance-modal");
  if(!modal)return;
  $("chat-wallpaper-select").value=CHAT_WALLPAPER_OPTIONS.includes(settings.chat_wallpaper)?settings.chat_wallpaper:"default";
  $("chat-theme-select").value=CHAT_THEME_OPTIONS.includes(settings.chat_theme)?settings.chat_theme:"default";
  modal.classList.remove("hidden");modal.setAttribute("aria-hidden","false");
}
function closeChatAppearanceModal() {
  const modal=$("chat-appearance-modal");modal?.classList.add("hidden");modal?.setAttribute("aria-hidden","true");
}
$("chat-appearance-cancel")?.addEventListener("click",closeChatAppearanceModal);
$("chat-appearance-modal")?.addEventListener("click",event=>{if(event.target.id==="chat-appearance-modal")closeChatAppearanceModal();});
$("chat-appearance-save")?.addEventListener("click",async()=>{
  const friendId=activeConversationFriendId;if(!friendId||!currentUser)return;
  const wallpaper=$("chat-wallpaper-select")?.value||"default",theme=$("chat-theme-select")?.value||"default";
  if(!CHAT_WALLPAPER_OPTIONS.includes(wallpaper)||!CHAT_THEME_OPTIONS.includes(theme))return;
  const button=$("chat-appearance-save");if(button){button.disabled=true;button.textContent="Saving…";}
  try{await saveChatSettings(friendId,{chat_wallpaper:wallpaper,chat_theme:theme});applyChatAppearance(friendId);closeChatAppearanceModal();}
  catch(error){showMessage(error.message||"Could not save chat appearance.");}
  finally{if(button){button.disabled=false;button.textContent="Save appearance";}}
});

function chatLockDigest(password, saltHex) {
  const bytes = new Uint8Array(saltHex.match(/.{2}/g).map(x => parseInt(x,16)));
  return crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"])
    .then(key => crypto.subtle.deriveBits({name:"PBKDF2",salt:bytes,iterations:310000,hash:"SHA-256"},key,256))
    .then(bits => Array.from(new Uint8Array(bits),b=>b.toString(16).padStart(2,"0")).join(""));
}
function requestLockedChatCredentials() {
  return new Promise(resolve => {
    const overlay=document.createElement("div");overlay.className="snapin-lock-modal-overlay";
    overlay.style.cssText="position:fixed;inset:0;z-index:30000;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(0,0,0,.72);";
    const panel=document.createElement("form");
    panel.style.cssText="width:min(100%,380px);padding:22px;border-radius:18px;background:var(--wa-panel,#fff);color:var(--wa-text,#111);border:1px solid var(--wa-border,#ddd);box-shadow:0 18px 60px #0008;display:grid;gap:12px;";
    panel.innerHTML='<div data-lock-title style="font-size:18px;font-weight:800">🔒 Open Locked Chat</div><div style="font-size:13px;opacity:.75">Enter the username of the conversation and your Chat Lock password.</div><label style="display:grid;gap:6px;font-size:13px">Username<input name="lock-username" type="text" autocomplete="username" placeholder="Enter username" required style="box-sizing:border-box;width:100%;padding:13px;border-radius:10px;border:1px solid var(--wa-border,#bbb);background:var(--wa-input,#fff);color:var(--wa-text,#111);font:inherit"></label><label data-lock-password-wrap style="display:grid;gap:6px;font-size:13px">Password<input name="lock-password" type="password" autocomplete="current-password" placeholder="Chat Lock password" required style="box-sizing:border-box;width:100%;padding:13px;border-radius:10px;border:1px solid var(--wa-border,#bbb);background:var(--wa-input,#fff);color:var(--wa-text,#111);font:inherit"></label><div data-lock-error role="alert" style="min-height:18px;color:#dc3545;font-size:12px"></div><div style="display:flex;gap:8px;justify-content:space-between;flex-wrap:wrap"><button type="button" data-lock-forgot style="padding:10px 12px;border:1px solid var(--wa-border,#bbb);border-radius:10px;background:transparent;color:inherit;font-weight:700">Forgot password?</button><div style="display:flex;gap:8px"><button type="button" data-lock-cancel style="padding:10px 12px;border:1px solid var(--wa-border,#bbb);border-radius:10px;background:transparent;color:inherit;font-weight:700">Cancel</button><button type="submit" data-lock-submit style="padding:10px 14px;border:0;border-radius:10px;background:var(--wa-green,#168b55);color:white;font-weight:800">Unlock Chat</button></div></div>';
    overlay.appendChild(panel);document.body.appendChild(overlay);
    const username=panel.querySelector('[name="lock-username"]'),password=panel.querySelector('[name="lock-password"]');
    const wrap=panel.querySelector("[data-lock-password-wrap]"),error=panel.querySelector("[data-lock-error]");
    const forgot=panel.querySelector("[data-lock-forgot]"),submit=panel.querySelector("[data-lock-submit]"),title=panel.querySelector("[data-lock-title]");
    let forgotMode=false,finished=false;const finish=value=>{if(finished)return;finished=true;overlay.remove();resolve(value);};
    forgot.addEventListener("click",()=>{forgotMode=!forgotMode;wrap.classList.toggle("hidden",forgotMode);password.required=!forgotMode;title.textContent=forgotMode?"🔑 Reset Chat Lock":"🔒 Open Locked Chat";submit.textContent=forgotMode?"Send Request":"Unlock Chat";forgot.textContent=forgotMode?"Back to password":"Forgot password?";error.textContent="";if(forgotMode)username.focus();else password.focus();});
    panel.addEventListener("submit",event=>{event.preventDefault();if(!username.value.trim()){error.textContent="Enter the chat username.";username.focus();return;}if(!forgotMode&&!password.value){error.textContent="Enter your Chat Lock password.";password.focus();return;}finish({username:username.value.trim().replace(/^@/,""),password:password.value,forgot:forgotMode});});
    panel.querySelector("[data-lock-cancel]").addEventListener("click",()=>finish(null));
    overlay.addEventListener("click",event=>{if(event.target===overlay)finish(null);});
    panel.addEventListener("keydown",event=>{if(event.key==="Escape"){event.preventDefault();finish(null);}});
    username.focus();
  });
}
async function verifyChatLock(friendId,settings,password){
  if(!settings?.lock_hash||!settings?.lock_salt||!password)return false;
  return (await chatLockDigest(password,settings.lock_salt))===settings.lock_hash;
}
async function relockChatIfNeeded(friendId){
  const s=chatUserSettings.get(friendId);if(s?.lock_hash&&!s.is_locked){
    try{await saveChatSettings(friendId,{is_locked:true});}catch(e){console.warn("Could not re-lock chat on exit",e);}
  }
}
function requestChatLockPassword(){
  return new Promise(resolve=>{
    const overlay=document.createElement("div");
    overlay.className="snapin-lock-modal-overlay";
    overlay.style.cssText="position:fixed;inset:0;z-index:30000;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(0,0,0,.72);";
    const panel=document.createElement("form");
    panel.style.cssText="width:min(100%,380px);padding:22px;border-radius:18px;background:var(--wa-panel,#fff);color:var(--wa-text,#111);border:1px solid var(--wa-border,#ddd);box-shadow:0 18px 60px #0008;display:grid;gap:12px;";
    panel.innerHTML='<div style="font-size:18px;font-weight:800">🔐 Set Chat Lock</div><div style="font-size:13px;opacity:.75">Create a password with at least 8 characters.</div><label style="display:grid;gap:6px;font-size:13px">New password<input name="lock-password" type="password" minlength="8" autocomplete="new-password" required style="box-sizing:border-box;width:100%;padding:13px;border-radius:10px;border:1px solid var(--wa-border,#bbb);background:var(--wa-input,#fff);color:var(--wa-text,#111);font:inherit"></label><label style="display:grid;gap:6px;font-size:13px">Confirm password<input name="lock-confirm" type="password" minlength="8" autocomplete="new-password" required style="box-sizing:border-box;width:100%;padding:13px;border-radius:10px;border:1px solid var(--wa-border,#bbb);background:var(--wa-input,#fff);color:var(--wa-text,#111);font:inherit"></label><div data-lock-error role="alert" style="min-height:18px;color:#dc3545;font-size:12px"></div><div style="display:flex;gap:10px;justify-content:flex-end"><button type="button" data-lock-cancel style="padding:11px 16px;border:1px solid var(--wa-border,#bbb);border-radius:10px;background:transparent;color:inherit;font-weight:700">Cancel</button><button type="submit" style="padding:11px 16px;border:0;border-radius:10px;background:var(--wa-green,#168b55);color:white;font-weight:800">Set Lock</button></div>';
    overlay.appendChild(panel);document.body.appendChild(overlay);
    const first=panel.querySelector('[name="lock-password"]'),second=panel.querySelector('[name="lock-confirm"]'),error=panel.querySelector("[data-lock-error]");
    let finished=false;
    const finish=value=>{if(finished)return;finished=true;overlay.remove();resolve(value);};
    panel.addEventListener("submit",event=>{
      event.preventDefault();
      if(first.value.length<8){error.textContent="Use at least 8 characters.";first.focus();return;}
      if(first.value!==second.value){error.textContent="Passwords do not match.";second.focus();return;}
      finish(first.value);
    });
    panel.querySelector("[data-lock-cancel]").addEventListener("click",()=>finish(null));
    overlay.addEventListener("click",event=>{if(event.target===overlay)finish(null);});
    panel.addEventListener("keydown",event=>{if(event.key==="Escape"){event.preventDefault();finish(null);}});
    first.focus();
  });
}
async function lockCurrentChat(){
  const friendId=activeConversationFriendId;if(!friendId)return;
  const password=await requestChatLockPassword();if(password===null)return;
  const salt=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,"0")).join("");
  try{
    const hash=await chatLockDigest(password,salt);
    await saveChatSettings(friendId,{is_locked:true,lock_salt:salt,lock_hash:hash});
    activeConversationFriendId=null;activeMessages=[];conversationView?.classList.remove("active");
    document.querySelector(".messenger-app")?.classList.remove("chat-open");if(welcomePanel)welcomePanel.style.display="";
    showMessage("Chat locked and hidden from the normal Chats list. Messages remain on the server.");
  }catch(e){showMessage(e.message||"Could not lock chat.");}
}
async function unlockLockedChatPrompt(targetFriendId=null){
  await refreshChatLockResetRequests().catch(error=>console.warn("Latest chat lock requests unavailable:",error));
  const locked=currentFriends.filter(friend=>chatUserSettings.get(friend.id)?.is_locked&&(!targetFriendId||friend.id===targetFriendId));
  if(!locked.length){showMessage("No locked chats.");return null;}
  const credentials=await requestLockedChatCredentials();if(!credentials)return null;
  const friend=locked.find(item=>(item.username||"").toLowerCase()===credentials.username.toLowerCase());
  if(!friend){showMessage("No locked chat matches that username.");return null;}
  const settings=chatUserSettings.get(friend.id);
  const existing=chatLockResetRequests.find(row=>row.requester_id===currentUser.id&&row.friend_id===friend.id);
  if(credentials.forgot){
    if(existing?.status==="approved"){
      const {error}=await supabaseClient.from("chat_lock_reset_requests").delete().eq("id",existing.id);
      if(error){showMessage(error.message||"Could not complete the approved reset.");return null;}
      await saveChatSettings(friend.id,{is_locked:false,lock_salt:null,lock_hash:null});
      showMessage("Reset approved. The old lock is cleared; you can open the chat and set a new lock.");
      return friend.id;
    }
    if(existing?.status==="pending"){showMessage("Your password-reset request is already waiting for your friend's approval.");return null;}
    if(existing?.status==="denied"){
      const {error}=await supabaseClient.from("chat_lock_reset_requests").delete().eq("id",existing.id);
      if(error){showMessage(error.message||"Could not retry the request.");return null;}
    }
    const {data,error}=await supabaseClient.from("chat_lock_reset_requests").insert({requester_id:currentUser.id,friend_id:friend.id,status:"pending"}).select("id,requester_id,friend_id,status,created_at").single();
    if(error){showMessage(error.message||"Could not send reset request.");return null;}
    chatLockResetRequests.unshift(data);renderChatList();renderActiveChatLockResetRequests();
    showMessage("Password-reset request sent. Your chat will remain locked until your friend allows it.");return null;
  }
  const valid=await verifyChatLock(friend.id,settings,credentials.password);
  if(!valid){showMessage("Username is correct, but the Chat Lock password is incorrect. Choose Forgot password if you need a reset request.");return null;}
  await saveChatSettings(friend.id,{is_locked:false});return friend.id;
}
async function handleChatControl(action){
  const friendId=activeConversationFriendId;if(!currentUser||!friendId)return;
  const s=chatUserSettings.get(friendId)||{};
  try{
    if(action==="lock"){await lockCurrentChat();return;}
    if(action==="mute"){await saveChatSettings(friendId,{is_muted:!s.is_muted});showMessage(s.is_muted?"Notifications unmuted.":"Notifications muted.");}
    else if(action==="pin"){await saveChatSettings(friendId,{is_pinned:!s.is_pinned});showMessage(s.is_pinned?"Chat unpinned.":"Chat pinned.");}
    else if(action==="archive"){await saveChatSettings(friendId,{is_archived:!s.is_archived});showMessage(s.is_archived?"Chat unarchived.":"Chat archived.");}
    else if(action==="unread"){const next=!s.is_unread;await saveChatSettings(friendId,{is_unread:next});showMessage(next?"Chat marked as unread.":"Chat marked as read.");}
    else if(action==="clear"||action==="delete"){
      if(!confirm(action==="clear"?"Clear this chat from your view? The other person's messages remain.":"Delete this chat from your view? The other person's copy remains."))return;
      const {data,error}=await supabaseClient.from("messages").select("id").or("and(sender_id.eq."+currentUser.id+",receiver_id.eq."+friendId+"),and(sender_id.eq."+friendId+",receiver_id.eq."+currentUser.id+")");
      if(error)throw error;const rows=(data||[]).map(x=>({user_id:currentUser.id,message_id:x.id}));
      for(let i=0;i<rows.length;i+=100){const {error:e}=await supabaseClient.from("hidden_messages").upsert(rows.slice(i,i+100),{onConflict:"user_id,message_id",ignoreDuplicates:true});if(e)throw e;}
      await loadMessages(friendId);showMessage("Chat cleared from your view; server messages and your friend's copy are unchanged.");
    }else if(action==="block"||action==="unblock"){
      if(action==="block"&&!confirm("Block this friend? You will not be able to message them."))return;
      if(action==="block"){
        const {error}=await supabaseClient.from("chat_blocks").insert({blocker_id:currentUser.id,blocked_id:friendId});if(error)throw error;
        chatBlockRelations.set(friendId,{blocker_id:currentUser.id,blocked_id:friendId});showMessage("Friend blocked.");
      }else{
        const {error}=await supabaseClient.from("chat_blocks").delete().eq("blocker_id",currentUser.id).eq("blocked_id",friendId);if(error)throw error;
        chatBlockRelations.delete(friendId);showMessage("Friend unblocked.");
      }
      renderChatList();updateChatOptionsMenuState();
    }else if(action==="report"){
      const reason=prompt("Report reason: spam, harassment, scam, inappropriate, other","other");if(reason===null)return;
      const allowed=["spam","harassment","scam","inappropriate","other"];
      const normalized=reason.trim().toLowerCase();if(!allowed.includes(normalized)){showMessage("Choose: spam, harassment, scam, inappropriate, or other.");return;}
      const details=prompt("Add details (optional):")||null;
      const {error}=await supabaseClient.from("chat_reports").insert({reporter_id:currentUser.id,reported_id:friendId,reason:normalized,details});if(error)throw error;
      showMessage("Report submitted. Thank you.");
    }
  }catch(e){console.error("Chat control failed",e);showMessage(e.message||"Could not complete this action.");}
}
async function handleChatLockResetAction(e){
  const archiveToggle=e.target.closest("[data-toggle-archived]");
  if(archiveToggle){chatList.dataset.showArchived=chatList.dataset.showArchived==="true"?"false":"true";renderChatList();return;}
  if(e.target.closest("[data-unlock-chat]")){const friendId=await unlockLockedChatPrompt();if(friendId)await openConversation(friendId);return;}
  const approve=e.target.closest("[data-lock-reset-approve]"),deny=e.target.closest("[data-lock-reset-deny]");
  if(!approve&&!deny)return;
  const id=(approve||deny).dataset.lockResetApprove||(deny?.dataset.lockResetDeny),status=approve?"approved":"denied";
  const {error}=await supabaseClient.from("chat_lock_reset_requests").update({status,resolved_at:new Date().toISOString()}).eq("id",id).eq("friend_id",currentUser.id);
  if(error)showMessage(error.message);else{showMessage(status==="approved"?"Password reset allowed.":"Password reset denied.");await refreshChatLockResetRequests();}
}
chatList?.addEventListener("click",handleChatLockResetAction);
$("message-area")?.addEventListener("click",handleChatLockResetAction);

async function loadMessages(friendId) {
  const messageArea = $("message-area");
  if (!currentUser || !friendId || !messageArea) return;
  const requestToken = ++messageLoadToken;
  messageArea.innerHTML = '<p class="empty-conversation">Loading messages...</p>';

  try {
    const query = supabaseClient
      .from("messages")
      .select("*")
      .or(
        `and(sender_id.eq.${currentUser.id},receiver_id.eq.${friendId}),and(sender_id.eq.${friendId},receiver_id.eq.${currentUser.id})`
      )
      .order("created_at", { ascending: true })
      .limit(500);
    const { data, error } = await withMessageTimeout(query, 12000, "Message loading");
    if (requestToken !== messageLoadToken || activeConversationFriendId !== friendId) return;
    if (error) throw error;

    let hiddenIds = new Set();
    try {
      const hiddenQuery = supabaseClient.from("hidden_messages")
        .select("message_id").eq("user_id", currentUser.id);
      const { data: hiddenRows, error: hiddenError } =
        await withMessageTimeout(hiddenQuery, 5000, "Hidden-message filter");
      if (!hiddenError) hiddenIds = new Set((hiddenRows || []).map(row => row.message_id));
      else console.warn("Hidden message filter skipped:", hiddenError);
    } catch (hiddenError) {
      console.warn("Hidden message filter timed out; showing conversation without local filtering:", hiddenError);
    }
    if (requestToken !== messageLoadToken || activeConversationFriendId !== friendId) return;

    const visibleMessages = (data || []).filter(message => !hiddenIds.has(message.id));
    const messageIds = visibleMessages.map(message => message.id);
    let retentionRows = [];
    if (messageIds.length) {
      const { data: saves, error: savesError } = await withMessageTimeout(
        supabaseClient.from("message_retention_saves").select("message_id,user_id").in("message_id", messageIds),
        5000, "Message retention status"
      );
      if (savesError) throw savesError;
      retentionRows = saves || [];
    }
    const savedByMessage = new Map();
    retentionRows.forEach(row => {
      if (!savedByMessage.has(row.message_id)) savedByMessage.set(row.message_id, []);
      savedByMessage.get(row.message_id).push(row.user_id);
    });
    const messagesWithRetention = visibleMessages.map(message => {
      const savedBy = savedByMessage.get(message.id) || [];
      return {...message, kept_by_me: savedBy.includes(currentUser.id), kept_by_other: savedBy.some(id => id !== currentUser.id)};
    });
    activeMessages = messagesWithRetention.slice();

    // Receipts must never block the chat UI.
    supabaseClient.rpc("snapin_mark_chat_delivered", { p_sender_id: friendId })
      .then(({ error: receiptError }) => { if (receiptError) console.warn("Delivery receipt update failed:", receiptError); })
      .catch(error => console.warn("Delivery receipt update failed:", error));
    if (document.visibilityState === "visible") {
      supabaseClient.rpc("snapin_mark_chat_read", { p_sender_id: friendId })
        .then(({ error: receiptError }) => { if (receiptError) console.warn("Read receipt update failed:", receiptError); })
        .catch(error => console.warn("Read receipt update failed:", error));
    }

    renderMessages(messagesWithRetention);
  } catch (error) {
    if (requestToken !== messageLoadToken) return;
    console.error("Message loading failed:", error);
    messageArea.innerHTML = `<div class="empty-conversation"><p>Could not load messages: ${escapeHTML(error.message || "Unknown error")}</p><button type="button" data-retry-messages>Try again</button></div>`;
  }
}

function updatePinnedMessageBanner(messages) {
  const banner = $("pinned-message-banner");
  const preview = $("pinned-message-preview");
  if (!banner || !preview) return;
  const pinned = (messages || []).filter(message => message.pinned_at)
    .sort((a,b) => new Date(b.pinned_at) - new Date(a.pinned_at))[0];
  if (!pinned) {
    banner.classList.add("hidden");
    banner.dataset.messageId = "";
    return;
  }
  banner.classList.remove("hidden");
  banner.dataset.messageId = pinned.id;
  preview.textContent = pinned.content || (pinned.media_type === "video" ? "Video" : pinned.image_url ? "Photo" : pinned.audio_url ? "Voice message" : "Attachment");
}
$("pinned-message-banner")?.addEventListener("click", () => {
  const id = $("pinned-message-banner")?.dataset.messageId;
  const row = id && document.querySelector(`.message-row[data-message-id="${CSS.escape(id)}"]`);
  row?.scrollIntoView({ behavior:"smooth", block:"center" });
});
$("pinned-message-banner")?.addEventListener("keydown", event => {
  if (event.key === "Enter" || event.key === " ") { event.preventDefault(); $("pinned-message-banner")?.click(); }
});

function messageDateKey(createdAt) {
  const date = new Date(createdAt);
  return [date.getFullYear(), String(date.getMonth()+1).padStart(2,"0"), String(date.getDate()).padStart(2,"0")].join("-");
}
function messageDateLabel(createdAt) {
  return new Date(createdAt).toLocaleDateString(undefined, {day:"numeric", month:"long", year:"numeric"});
}
function messageTimeLabel(createdAt) {
  return new Date(createdAt).toLocaleTimeString(undefined, {hour:"2-digit", minute:"2-digit"});
}

function isSingleEmojiSticker(content) {
  const value = String(content || "").trim();
  if (!value) return false;
  const emojiMarks = /[\uFE0E\uFE0F\u200D\u20E3\u{1F3FB}-\u{1F3FF}\u{E0020}-\u{E007F}]/gu;
  const emojiBase = /^[\p{Extended_Pictographic}\p{Regional_Indicator}]$/u;
  try {
    const graphemes = "Segmenter" in Intl
      ? [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(value)].map(part => part.segment)
      : null;
    if (graphemes && graphemes.length !== 1) return false;
    const remaining = [...value.replace(emojiMarks, "")];
    if (remaining.length === 0) return false;
    if (remaining.every(character => emojiBase.test(character))) return true;
    return remaining.length === 1 && /^[0-9#*]$/u.test(remaining[0]) && value.includes("\u20E3");
  } catch {
    return false;
  }
}

function messageRowMarkup(message, messageMap) {
  const outgoing = message.sender_id === currentUser.id;
  const parentMessage = message.reply_to_id ? messageMap.get(message.reply_to_id) : null;
  const replyHTML = parentMessage ? `<div class="message-reply-quote"><strong>${parentMessage.sender_id === currentUser.id ? "You" : "Reply"}</strong><span>${escapeHTML(parentMessage.content || "Attachment")}</span></div>` : "";
  const receiptHTML = outgoing ? `<span class="message-receipt ${message.read_at ? "read" : ""}">${message.read_at ? "✓✓ Read" : message.delivered_at ? "✓✓ Delivered" : "✓ Sent"}</span>` : "";
  const mediaType = message.media_type || "image";
  const mediaHTML = message.image_url ? `<div class="message-media-frame">
    ${mediaType === "video"
      ? `<video class="message-media" data-media-kind="video" data-media-path="${escapeHTML(message.image_url)}" controls playsinline preload="metadata"></video>`
      : `<img class="message-media message-image" data-media-kind="image" data-media-path="${escapeHTML(message.image_url)}" alt="Shared image" loading="lazy">`}
    ${message.allow_download !== false ? `<button type="button" class="message-media-download" data-save-media="${escapeHTML(message.id)}" aria-label="Download media" title="Download">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v11m0 0 4-4m-4 4-4-4"/><path d="M5 16v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3"/></svg>
      <span class="media-download-size" data-media-size-for="${escapeHTML(message.id)}">Checking size…</span>
    </button>` : ""}
  </div>` : "";
  const privacyHTML = message.image_url && message.allow_screenshot === false
    ? '<div class="media-privacy-note">Sender requests no screenshots. This cannot be technically enforced in a web browser.</div>' : "";
  const audioHTML = message.audio_url ? `<audio class="message-audio" data-media-kind="audio" data-media-path="${escapeHTML(message.audio_url)}" controls preload="none"></audio>` : "";
  // Retention is a conversation-level setting in the three-dot menu; never print it on every message.
  const emojiSticker = !message.image_url && !message.audio_url && !message.reply_to_id && !message.pinned_at && isSingleEmojiSticker(message.content);
  const version = JSON.stringify([message.content, message.reply_to_id, message.edited_at, message.pinned_at, message.kept_by_me, message.kept_by_other]);
  if (emojiSticker) {
    return `
      <div class="message-row ${outgoing ? "outgoing" : "incoming"} emoji-sticker-message" data-message-id="${escapeHTML(message.id)}" data-message-version="${escapeHTML(version)}">
        <div class="message-bubble emoji-sticker-bubble" data-image-url="" data-audio-url="">
          <span class="emoji-sticker-content" role="img" aria-label="Emoji sticker">${escapeHTML(message.content.trim())}</span>
          <time class="emoji-sticker-time">${escapeHTML(messageTimeLabel(message.created_at))} ${receiptHTML}</time>
        </div>
      </div>`;
  }
  return `
    <div class="message-row ${outgoing ? "outgoing" : "incoming"}" data-message-id="${escapeHTML(message.id)}" data-message-version="${escapeHTML(version)}">
      <div class="message-bubble" data-image-url="${escapeHTML(message.image_url || "")}" data-audio-url="${escapeHTML(message.audio_url || "")}">
        ${message.pinned_at ? '<div class="message-pinned-label">Pinned message</div>' : ""}
        ${replyHTML}
        ${message.content ? `<p>${linkifyMessageText(message.content)}</p>` : ""}
        ${mediaHTML}
        ${audioHTML}
        ${privacyHTML}
        <div class="message-reactions" data-reactions-for="${escapeHTML(message.id)}"></div>
        <time>${escapeHTML(messageTimeLabel(message.created_at))}${message.edited_at ? " · edited" : ""} ${receiptHTML}</time>
      </div>
    </div>`;
}
function renderMessages(messages) {
  const messageArea = $("message-area");
  if (!messageArea) return;
  updatePinnedMessageBanner(messages);
  if (!messages.length) {
    messageArea.innerHTML = '<div class="empty-conversation"><h3>Your conversations start here</h3><p>Send the first message to this friend.</p></div>';
    renderActiveChatLockResetRequests();
    return;
  }
  messageArea.querySelector(".empty-conversation")?.remove();

  const wasNearBottom = messageArea.scrollHeight - messageArea.scrollTop - messageArea.clientHeight < 140;
  const messageMap = new Map(messages.map(message => [message.id, message]));
  const existingRows = new Map([...messageArea.querySelectorAll(".message-row[data-message-id]")].map(row => [row.dataset.messageId, row]));
  const existingIds = new Set(existingRows.keys());
  const addedMessages = [];

  // Remove only messages that disappeared; keep every unaffected bubble and media player mounted.
  for (const [id, row] of existingRows) {
    if (!messageMap.has(id)) row.remove();
  }

  const datesPresent = new Set([...messageArea.querySelectorAll(".date-divider")].map(node => node.dataset.dateKey || node.textContent));
  for (const message of messages) {
    const date = messageDateKey(message.created_at);
    if (!datesPresent.has(date)) {
      const divider = document.createElement("div");
      divider.className = "date-divider";
      divider.dataset.dateKey = date;
      divider.textContent = messageDateLabel(message.created_at);
      messageArea.appendChild(divider);
      datesPresent.add(date);
    }

    const markup = messageRowMarkup(message, messageMap);
    const temp = document.createElement("div");
    temp.innerHTML = markup.trim();
    const freshRow = temp.firstElementChild;
    const oldRow = existingRows.get(message.id);
    if (!oldRow) {
      messageArea.appendChild(freshRow);
      addedMessages.push(message);
    } else if (oldRow.dataset.messageVersion !== freshRow.dataset.messageVersion) {
      oldRow.replaceWith(freshRow);
      addedMessages.push(message);
    } else {
      // Receipt changes update only the timestamp; the audio/image element is left untouched.
      const oldTime = oldRow.querySelector("time");
      const newTime = freshRow.querySelector("time");
      if (oldTime && newTime && oldTime.innerHTML !== newTime.innerHTML) oldTime.innerHTML = newTime.innerHTML;
    }
  }

  // Keep chronological order without rebuilding the message area.
  const rows = [...messageArea.querySelectorAll(".message-row[data-message-id]")];
  const orderedIds = messages.map(message => String(message.id));
  const actualIds = rows.map(row => row.dataset.messageId);
  if (orderedIds.join("|") !== actualIds.join("|")) {
    // This is only needed for out-of-order inserts/deletes; normal new messages append in place.
    const fragment = document.createDocumentFragment();
    const dateNodes = new Map([...messageArea.querySelectorAll(".date-divider")].map(node => [node.dataset.dateKey || node.textContent, node]));
    let lastDate = "";
    for (const message of messages) {
      const date = new Date(message.created_at).toLocaleDateString();
      if (date !== lastDate && dateNodes.has(date)) fragment.appendChild(dateNodes.get(date));
      const row = messageArea.querySelector(`.message-row[data-message-id="${CSS.escape(String(message.id))}"]`);
      if (row) fragment.appendChild(row);
      lastDate = date;
    }
    messageArea.appendChild(fragment);
  }

  if (wasNearBottom || addedMessages.some(message => message.sender_id === currentUser.id)) {
    messageArea.scrollTop = messageArea.scrollHeight;
  }
  if (addedMessages.length) {
    hydrateMessageExtras(addedMessages).catch(error => console.warn("New message media could not be loaded:", error));
  }
  renderActiveChatLockResetRequests();
}

async function hydrateMessageExtras(messages) {
  const messageArea = $("message-area");
  if (!messageArea || !messages?.length) return;
  const rows = new Map([...messageArea.querySelectorAll(".message-row[data-message-id]")]
    .map(row => [row.dataset.messageId, row]));

  const mediaJobs = [];
  for (const message of messages) {
    const row = rows.get(message.id);
    if (!row) continue;
    for (const [field, selector] of [["image_url", "img[data-media-kind='image'],video[data-media-kind='video']"], ["audio_url", "audio[data-media-kind='audio']"]]) {
      const path = message[field];
      const element = row.querySelector(selector);
      if (!path || !element) continue;
      const loadMedia = async () => {
        let mediaUrl = path;
        if (!/^https?:\/\//i.test(path)) {
          const { data, error } = await supabaseClient.storage.from("snappin-media").createSignedUrl(path, 3600);
          if (error) throw error;
          mediaUrl = data?.signedUrl;
        }
        if (element.isConnected && mediaUrl) element.src = mediaUrl;
        if (field === "image_url") {
          const sizeLabel = row.querySelector("[data-media-size-for]");
          if (sizeLabel && mediaUrl) {
            try {
              const head = await fetch(mediaUrl, { method: "HEAD" });
              const bytes = Number(head.headers.get("content-length"));
              if (head.ok && bytes > 0) sizeLabel.textContent = formatMediaBytes(bytes);
              else sizeLabel.textContent = "Download";
            } catch { sizeLabel.textContent = "Download"; }
          }
        }
      };
      mediaJobs.push(loadMedia());
    }
  }

  const messageIds = messages.map(message => message.id);
  const reactionsJob = supabaseClient.from("message_reactions")
    .select("message_id,user_id,emoji").in("message_id", messageIds)
    .then(({ data, error }) => {
      if (error) throw error;
      const grouped = new Map();
      (data || []).forEach(reaction => {
        if (!grouped.has(reaction.message_id)) grouped.set(reaction.message_id, []);
        grouped.get(reaction.message_id).push(reaction);
      });
      grouped.forEach((items, messageId) => {
        const container = messageArea.querySelector(`[data-reactions-for="${CSS.escape(messageId)}"]`);
        if (!container) return;
        const counts = new Map();
        items.forEach(item => counts.set(item.emoji, (counts.get(item.emoji) || 0) + 1));
        container.innerHTML = [...counts.entries()].map(([emoji, count]) =>
          `<button type="button" class="message-reaction ${items.some(item => item.user_id === currentUser.id && item.emoji === emoji) ? "mine" : ""}" data-react-message="${escapeHTML(messageId)}" data-emoji="${emoji}">${emoji} ${count}</button>`
        ).join("");
      });
    });
  await Promise.allSettled([...mediaJobs, reactionsJob]);
}

$("message-area")?.addEventListener("click", async event => {
  if (event.target.closest("[data-retry-messages]") && activeConversationFriendId) {
    loadMessages(activeConversationFriendId); return;
  }
  const saveButton = event.target.closest("[data-save-media]");
  if (saveButton) {
    const message = activeMessages.find(item => item.id === saveButton.dataset.saveMedia);
    if (!message || message.allow_download === false || !message.image_url) return;
    const originalLabel = saveButton.querySelector(".media-download-size");
    if (originalLabel) originalLabel.textContent = "Preparing…";
    saveButton.disabled = true;
    try {
      const { data, error } = await supabaseClient.storage.from("snappin-media")
        .createSignedUrl(message.image_url, 300, { download: true });
      if (error) throw error;
      const response = await fetch(data.signedUrl);
      if (!response.ok) throw new Error("Download failed (" + response.status + ").");
      const blob = await response.blob();
      const filename = (String(message.image_url).split("/").pop() || "snapin-media").replace(/[^a-zA-Z0-9._-]/g, "_");
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl; link.download = filename;
      document.body.appendChild(link); link.click(); link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
      if (originalLabel) originalLabel.textContent = "Saved · " + formatMediaBytes(blob.size);
    } catch (error) {
      if (originalLabel) originalLabel.textContent = "Try again";
      showMessage(error.message || "Could not download this media.");
    } finally {
      saveButton.disabled = false;
    }
  }
});

function closeMessageActionMenu() {
  if (messageActionMenu) messageActionMenu.remove();
  messageActionMenu = null;
  messageActionTarget = null;
}

function openMessageActionMenu(messageId, x, y) {
  const row = document.querySelector(`.message-row[data-message-id="${CSS.escape(messageId)}"]`);
  if (!row || !currentUser) return;
  const bubble = row.querySelector(".message-bubble");
  const isMine = row.classList.contains("outgoing");
  const content = bubble?.querySelector("p")?.textContent || "";
  const imageUrl = bubble?.dataset.imageUrl || null;
  const audioUrl = bubble?.dataset.audioUrl || null;
  const isPinned = !!bubble?.querySelector(".message-pinned-label");
  closeMessageActionMenu();
  messageActionTarget = { id: messageId, isMine, content, imageUrl, audioUrl };
  messageActionMenu = document.createElement("div");
  messageActionMenu.className = "message-action-menu";
  const messageData = activeMessages.find(item => item.id === messageId);
  const actions = [
    ...(isMine && content ? [["edit","Edit"]] : []),
    ["copy","Copy"], ["forward","Forward"],
    ["keep",messageData?.kept_by_me ? "Resume 30-day auto-delete" : "Keep on server"],
    ["pin",isPinned ? "Unpin" : "Pin"],
    ["delete-me","Delete for me"],
    ...(isMine ? [["delete-everyone","Delete for everyone"]] : [])
  ];
  actions.splice(0, 0, ["reply","Reply"], ["react","React"]);
  messageActionMenu.innerHTML = actions.map(([action,label]) =>
    `<button type="button" data-message-action="${action}">${label}</button>`).join("");
  document.body.appendChild(messageActionMenu);
  const width = messageActionMenu.offsetWidth || 198;
  const height = messageActionMenu.offsetHeight || 220;
  messageActionMenu.style.left = Math.max(8, Math.min(x, window.innerWidth - width - 8)) + "px";
  messageActionMenu.style.top = Math.max(8, Math.min(y, window.innerHeight - height - 8)) + "px";
}

async function performMessageAction(action) {
  const target = messageActionTarget;
  if (!target || !currentUser) return;
  try {
    if (action === "keep") {
      const message = activeMessages.find(item => item.id === target.id);
      if (!message) throw new Error("Message is no longer loaded. Refresh the chat.");
      if (message.kept_by_me) {
        const { error } = await supabaseClient.from("message_retention_saves").delete()
          .eq("message_id", target.id).eq("user_id", currentUser.id);
        if (error) throw error;
      } else {
        const { error } = await supabaseClient.from("message_retention_saves")
          .insert({message_id: target.id, user_id: currentUser.id});
        if (error && error.code !== "23505") throw error;
      }
      closeMessageActionMenu();
      await loadMessages(activeConversationFriendId);
      return;
    }
    if (action === "reply") {
      beginReplyToMessage(target.id);
      closeMessageActionMenu();
      $("message-input")?.focus();
      return;
    }
    if (action === "react") {
      const row = document.querySelector(`.message-row[data-message-id="${CSS.escape(target.id)}"]`);
      if (!row) return;
      let picker = row.querySelector(".message-reaction-picker");
      if (!picker) {
        picker = document.createElement("div");
        picker.className = "message-reaction-picker";
        picker.innerHTML = ["❤️","😂","👍","😮","😢","🙏"].map(emoji =>
          `<button type="button" data-react-message="${escapeHTML(target.id)}" data-emoji="${emoji}">${emoji}</button>`
        ).join("");
        row.querySelector(".message-bubble")?.appendChild(picker);
      }
      closeMessageActionMenu();
      return;
    }
    if (action === "copy") {
      if (!target.content) throw new Error("This message has no text to copy.");
      await navigator.clipboard.writeText(target.content);
      closeMessageActionMenu(); showMessage("Message copied."); return;
    }
    if (action === "edit") {
      const nextText = prompt("Edit message:", target.content);
      if (nextText === null) return;
      if (!nextText.trim()) throw new Error("Message cannot be empty.");
      const { error } = await supabaseClient.from("messages")
        .update({ content: nextText.trim(), edited_at: new Date().toISOString() })
        .eq("id", target.id).eq("sender_id", currentUser.id);
      if (error) throw error;
      closeMessageActionMenu(); await loadMessages(activeConversationFriendId); return;
    }
    if (action === "forward") {
      const choices = currentFriends.map((friend, i) => `${i + 1}. ${getDisplayName(friend)} (@${friend.username || "user"})`).join("\n");
      if (!choices) throw new Error("No accepted friends available.");
      const choice = prompt("Forward to which friend? Enter number:\n" + choices);
      if (choice === null) return;
      const friend = currentFriends[Number(choice) - 1];
      if (!friend) throw new Error("Invalid friend number.");
      if (!target.content && !target.imageUrl && !target.audioUrl) throw new Error("This message has no forwardable content.");
      const { error } = await supabaseClient.from("messages").insert({
        sender_id: currentUser.id, receiver_id: friend.id,
        content: target.content || "",
        image_url: target.imageUrl,
        audio_url: target.audioUrl
      });
      if (error) throw error;
      closeMessageActionMenu(); showMessage("Message forwarded."); return;
    }
    if (action === "pin") {
      const pinned = !!document.querySelector(`.message-row[data-message-id="${CSS.escape(target.id)}"] .message-pinned-label`);
      const { error } = await supabaseClient.from("messages")
        .update({ pinned_at: pinned ? null : new Date().toISOString(), pinned_by: pinned ? null : currentUser.id })
        .eq("id", target.id);
      if (error) throw error;
      closeMessageActionMenu(); await loadMessages(activeConversationFriendId); return;
    }
    if (action === "delete-me") {
      if (!confirm("Delete this message only from your chat?")) return;
      const { error } = await supabaseClient.from("hidden_messages")
        .insert({ user_id: currentUser.id, message_id: target.id });
      if (error) throw error;
      closeMessageActionMenu(); await loadMessages(activeConversationFriendId); return;
    }
    if (action === "delete-everyone") {
      if (!confirm("Delete this message for both people?")) return;
      const { error } = await supabaseClient.from("messages").delete().eq("id", target.id);
      if (error) throw error;
      closeMessageActionMenu(); await loadMessages(activeConversationFriendId);
      showMessage("Message deleted for everyone."); return;
    }
  } catch (error) {
    console.error("Message action failed:", error);
    showMessage(error.message || "Could not complete this message action.");
  }
}


$("message-area")?.addEventListener("contextmenu", event => {
  const row = event.target.closest(".message-row[data-message-id]");
  if (!row) return;
  event.preventDefault();
  openMessageActionMenu(row.dataset.messageId, event.clientX, event.clientY);
});
function beginReplyToMessage(messageId) {
  const message = activeMessages.find(item => item.id === messageId);
  if (!message) return;
  pendingReplyTo = { id:message.id, content:message.content || (message.audio_url ? "Voice message" : message.image_url ? "Photo" : "Attachment") };
  ensureReplyPreview(); $("message-input")?.focus();
}
$("message-area")?.addEventListener("pointerdown", event => {
  const row = event.target.closest(".message-row[data-message-id]");
  if (!row || event.pointerType === "mouse" || event.target.closest("button,a,audio,video")) return;
  clearTimeout(messageLongPressTimer);
  messageSwipeStart = { id:row.dataset.messageId, x:event.clientX, y:event.clientY, pointerId:event.pointerId, moved:false, longPressed:false };
  messageLongPressTimer = setTimeout(() => {
    if (!messageSwipeStart || messageSwipeStart.moved) return;
    const rect = row.getBoundingClientRect(); messageSwipeStart.longPressed = true;
    openMessageActionMenu(row.dataset.messageId, rect.left + rect.width/2, rect.top + rect.height/2);
  }, 550);
});
$("message-area")?.addEventListener("pointermove", event => {
  if (!messageSwipeStart || event.pointerId !== messageSwipeStart.pointerId) return;
  if (Math.abs(event.clientX-messageSwipeStart.x)>12 || Math.abs(event.clientY-messageSwipeStart.y)>12) {
    messageSwipeStart.moved = true; clearTimeout(messageLongPressTimer);
  }
});
$("message-area")?.addEventListener("pointerup", event => {
  clearTimeout(messageLongPressTimer);
  const start = messageSwipeStart; messageSwipeStart = null;
  if (!start || start.longPressed || event.pointerId !== start.pointerId) return;
  const dx=event.clientX-start.x, dy=event.clientY-start.y;
  if (dx>=58 && Math.abs(dx)>Math.abs(dy)*1.25) beginReplyToMessage(start.id);
});
["pointercancel","pointerleave"].forEach(name => $("message-area")?.addEventListener(name, () => {
  clearTimeout(messageLongPressTimer); messageSwipeStart=null;
}, { passive:true }));
document.addEventListener("click", event => {
  const button = event.target.closest("[data-message-action]");
  if (button) { performMessageAction(button.dataset.messageAction); return; }
  if (messageActionMenu && !event.target.closest(".message-action-menu")) closeMessageActionMenu();
});
window.addEventListener("resize", closeMessageActionMenu);

document.querySelectorAll(".chat-tab[data-tab]").forEach(tab => {
  tab.addEventListener("click", () => {
    const type = tab.dataset.tab;

    document.querySelectorAll(".chat-tab[data-tab]").forEach(item => {
      item.classList.toggle("active", item === tab);
    });

    const chatListPanel = $("chat-list");
    const updatesPanel = $("updates-panel");
    const callsPanel = $("calls-panel");
    if (chatListPanel) chatListPanel.classList.toggle("hidden", type !== "chats");
    if (updatesPanel) updatesPanel.classList.toggle("hidden", type !== "updates");
    if (callsPanel) callsPanel.classList.toggle("hidden", type !== "calls");

    const snapAiPanel = $("snap-ai-panel");
    const sidebarSearch = document.querySelector(".search-wrap");
    const sidebarHeading = document.querySelector(".chat-list-heading");
    if (snapAiPanel) snapAiPanel.classList.toggle("hidden", type !== "ai");
    if (sidebarSearch) sidebarSearch.classList.toggle("hidden", type === "ai");
    if (sidebarHeading) sidebarHeading.classList.toggle("hidden", type === "ai");

    if (type === "updates") openUpdatesPanel();
    if (type === "calls") loadCallHistory();
    if (type === "ai") loadSnapAiSources();
  });

});

function renderSnapAiSourceCards(items) {
  if (!snapAiResults) return;
  if (!Array.isArray(items) || !items.length) {
    snapAiResults.innerHTML = '<div class="snap-ai-empty">No matching knowledge found yet.</div>';
    return;
  }
  snapAiResults.innerHTML = items.map(item => {
    const title = escapeHTML(item.title || "Untitled source");
    const url = escapeHTML(item.url || item.source_url || "");
    const content = escapeHTML(item.content || item.snippet || "");
    const meta = item.sections ? `${Number(item.sections)} sections saved` : (item.domain || "Knowledge Base");
    return `
      <article class="snap-ai-result">
        <div class="snap-ai-result-meta">${escapeHTML(meta)}</div>
        <strong>${title}</strong>
        <p>${content}</p>
        ${url ? `<a href="${url}" target="_blank" rel="noopener noreferrer">Open source ↗</a>` : ""}
      </article>`;
  }).join("");
}

async function loadSnapAiSources() {
  if (!snapAiSources || !currentUser) return;
  snapAiSources.innerHTML = '<div class="snap-ai-empty">Loading saved sources…</div>';
  const { data, error } = await supabaseClient
    .from("snap_ai_sources")
    .select("id,title,canonical_url,domain,status,created_at")
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) {
    snapAiSources.innerHTML = '<div class="snap-ai-empty">Could not load your saved sources.</div>';
    console.error("Snap AI source list failed:", error);
    return;
  }
  if (!data?.length) {
    snapAiSources.innerHTML = '<div class="snap-ai-empty">Your Knowledge Base is empty. Search the web to add your first sources.</div>';
    return;
  }
  snapAiSources.innerHTML = data.map(source => `
    <article class="snap-ai-source-row">
      <span class="snap-ai-source-dot"></span>
      <div class="snap-ai-source-info">
        <strong>${escapeHTML(source.title || source.domain || "Saved source")}</strong>
        <small>${escapeHTML(source.domain || source.canonical_url || "")} · ${escapeHTML(source.status || "saved")}</small>
      </div>
      <a href="${escapeHTML(source.canonical_url || "")}" target="_blank" rel="noopener noreferrer" aria-label="Open source">↗</a>
    </article>`).join("");
}

async function runSnapAiWebLearn() {
  const query = snapAiQueryInput?.value.trim() || "";
  if (query.length < 3) {
    if (snapAiStatus) snapAiStatus.textContent = "Enter a topic or question first.";
    snapAiQueryInput?.focus();
    return;
  }
  if (!currentUser) {
    if (snapAiStatus) snapAiStatus.textContent = "Please sign in to use Snap AI.";
    return;
  }

  if (snapAiLearnButton) {
    snapAiLearnButton.disabled = true;
    snapAiLearnButton.textContent = "Researching…";
  }
  if (snapAiKbSearchButton) snapAiKbSearchButton.disabled = true;
  if (snapAiStatus) snapAiStatus.textContent = "Searching the web and saving useful pages to your private Knowledge Base…";
  if (snapAiResults) snapAiResults.innerHTML = '<div class="snap-ai-loading">Searching trusted web sources…</div>';

  try {
    const { data, error } = await supabaseClient.functions.invoke("snap-ai-search-learn", {
      body: { query, max_results: 5 }
    });
    if (error) throw new Error(data?.error || error.message || "Web research failed.");
    if (data?.error) throw new Error(data.error);

    renderSnapAiSourceCards(data?.indexed || []);
    const skipped = Number(data?.skipped?.length || 0);
    if (snapAiStatus) {
      snapAiStatus.textContent = `Found ${Number(data?.found || 0)} pages · saved ${Number(data?.indexed_count || 0)} · skipped ${skipped}.`;
    }
    await loadSnapAiSources();
  } catch (error) {
    console.error("Snap AI web research failed:", error);
    let message = error?.message || "Snap AI could not search the web.";
    if (error?.context && typeof error.context.clone === "function") {
      const serverError = await error.context.clone().json().catch(() => null);
      if (serverError?.error) message = serverError.error;
    }
    if (snapAiStatus) snapAiStatus.textContent = message;
    if (snapAiResults) {
      snapAiResults.innerHTML = '<div class="snap-ai-empty">Web research could not run. Check the status message above.</div>';
    }
  } finally {
    if (snapAiLearnButton) {
      snapAiLearnButton.disabled = false;
      snapAiLearnButton.textContent = "Search web & learn";
    }
    if (snapAiKbSearchButton) snapAiKbSearchButton.disabled = false;
  }
}

async function runSnapAiKnowledgeSearch() {
  const query = snapAiQueryInput?.value.trim() || "";
  if (query.length < 2) {
    if (snapAiStatus) snapAiStatus.textContent = "Enter a word or question to search your Knowledge Base.";
    snapAiQueryInput?.focus();
    return;
  }
  if (!currentUser) return;

  if (snapAiKbSearchButton) {
    snapAiKbSearchButton.disabled = true;
    snapAiKbSearchButton.textContent = "Searching…";
  }
  if (snapAiLearnButton) snapAiLearnButton.disabled = true;
  if (snapAiStatus) snapAiStatus.textContent = "Searching only your saved Knowledge Base…";

  try {
    const { data, error } = await supabaseClient.rpc("snap_ai_search", {
      query_text: query,
      match_count: 8
    });
    if (error) throw error;
    renderSnapAiSourceCards((data || []).map(item => ({
      title: item.title,
      source_url: item.source_url,
      content: item.content,
      domain: "Saved knowledge"
    })));
    if (snapAiStatus) snapAiStatus.textContent = `Knowledge Base search complete · ${data?.length || 0} matching sections.`;
  } catch (error) {
    console.error("Snap AI Knowledge Base search failed:", error);
    if (snapAiStatus) snapAiStatus.textContent = error.message || "Knowledge Base search failed.";
  } finally {
    if (snapAiKbSearchButton) {
      snapAiKbSearchButton.disabled = false;
      snapAiKbSearchButton.textContent = "Search my knowledge";
    }
    if (snapAiLearnButton) snapAiLearnButton.disabled = false;
  }
}

snapAiLearnButton?.addEventListener("click", runSnapAiWebLearn);
snapAiKbSearchButton?.addEventListener("click", runSnapAiKnowledgeSearch);
snapAiRefreshButton?.addEventListener("click", loadSnapAiSources);
snapAiQueryInput?.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    runSnapAiWebLearn();
  }
});

/* ANDROID / BROWSER BACK-BUTTON NAVIGATION */
(function installSnapInBackNavigation() {
  if (window.__snapInBackNavigationInstalled) return;
  window.__snapInBackNavigationInstalled = true;

  const addBackGuard = () => {
    try {
      history.pushState({ snapInBackGuard: true }, "", location.href);
    } catch (error) {
      console.warn("Could not prepare app back navigation:", error);
    }
  };

  const closeOpenChat = () => {
    const messenger = document.querySelector(".messenger-app");
    const conversation = document.getElementById("conversation-view");
    const welcome = document.getElementById("welcome-panel");
    if (!messenger?.classList.contains("chat-open")) return false;

    messageLoadToken++;
    activeMessages = [];
    activeConversationFriendId = null;
    pendingReplyTo = null;
    const area = document.getElementById("message-area");
    if (area) area.replaceChildren();
    document.getElementById("message-reply-preview")?.remove();
    closeMessageActionMenu();
    if (messageChannel) { supabaseClient.removeChannel(messageChannel); messageChannel = null; }
    if (typingChannel) { supabaseClient.removeChannel(typingChannel); typingChannel = null; }
    messenger.classList.remove("chat-open");
    conversation?.classList.remove("active");
    if (welcome) welcome.style.display = "";
    document.querySelectorAll(".chat-item").forEach(item => item.classList.remove("selected"));
    return true;
  };

  const showChatsTab = () => {
    const chatsTab = document.querySelector('.chat-tab[data-tab="chats"]');
    if (chatsTab && !chatsTab.classList.contains("active")) chatsTab.click();
  };

  addBackGuard();
  window.addEventListener("popstate", () => {
    // A visible Settings menu is the top-most in-app layer: close it first and
    // keep the user on the current screen instead of navigating away or exiting.
    if (settingsMenu && !settingsMenu.classList.contains("hidden")) {
      settingsMenu.classList.add("hidden");
      addBackGuard();
      return;
    }

    // The chat-opening action adds its own history entry. Android Back therefore
    // returns to the existing app page instead of closing the browser/PWA.
    if (closeOpenChat()) {
      addBackGuard();
      return;
    }

    const activeTab = document.querySelector(".chat-tab.active")?.dataset.tab;
    if (activeTab && activeTab !== "chats") {
      showChatsTab();
      addBackGuard();
      return;
    }

    // Keep the app on its home screen; the browser may close it only after
    // the user presses Back again from the app's home screen.
    addBackGuard();
  });
})();

$("chat-search")?.addEventListener("input", event => {
  const term = event.target.value.toLowerCase();
  document.querySelectorAll(".chat-item").forEach(item => {
    item.classList.toggle(
      "hidden",
      !item.textContent.toLowerCase().includes(term)
    );
  });
});

let snapinStoryGroups = new Map();
let snapinStoryViewerState = null;
let snapinStoryTimer = null;
let snapinStoryViewer = null;
function snapinEscape(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function snapinInitial(v){const s=String(v||"U").trim();return snapinEscape((s.match(/[A-Za-z0-9]/)?.[0]||s[0]||"U").toUpperCase());}
function ensureSnapinStoryViewer(){
 if(snapinStoryViewer)return snapinStoryViewer;
 const v=document.createElement("div");v.id="snapin-story-viewer";v.className="snapin-story-viewer hidden";
 v.innerHTML=`<div class="snapin-story-stage" role="dialog" aria-modal="true" aria-label="Story viewer"><div class="snapin-story-progress" id="snapin-story-progress"></div><header class="snapin-story-viewer-head"><div class="snapin-story-viewer-user" id="snapin-story-viewer-user"></div><button type="button" class="snapin-story-close" data-story-viewer-action="close">×</button></header><button type="button" class="snapin-story-nav prev" data-story-viewer-action="prev">‹</button><div class="snapin-story-media" id="snapin-story-media"></div><button type="button" class="snapin-story-nav next" data-story-viewer-action="next">›</button><footer class="snapin-story-viewer-foot"><div class="snapin-story-caption-wrap"><p id="snapin-story-viewer-caption"></p><div id="snapin-story-viewers" class="snapin-story-viewers hidden"></div></div><button type="button" class="snapin-story-delete hidden" data-story-viewer-action="delete">Delete my status</button></footer></div>`;
 document.body.appendChild(v);snapinStoryViewer=v;
 v.addEventListener("click",async e=>{const act=e.target.closest("[data-story-viewer-action]")?.dataset.storyViewerAction;if(!act){if(e.target===v)closeSnapinStoryViewer();return;}if(act==="close")closeSnapinStoryViewer();if(act==="next")await stepSnapinStory(1);if(act==="prev")await stepSnapinStory(-1);if(act==="delete")await deleteCurrentSnapinStory();});
 return v;
}
function closeSnapinStoryViewer(){if(snapinStoryTimer)clearTimeout(snapinStoryTimer);snapinStoryTimer=null;snapinStoryViewer?.querySelector("video")?.pause();snapinStoryViewer?.classList.add("hidden");snapinStoryViewerState=null;}
async function stepSnapinStory(d){if(!snapinStoryViewerState)return;if(snapinStoryTimer)clearTimeout(snapinStoryTimer);const {userId,index}=snapinStoryViewerState;const g=snapinStoryGroups.get(userId);if(!g||index+d<0||index+d>=g.stories.length)return closeSnapinStoryViewer();await showSnapinStory(userId,index+d);}
async function showSnapinStory(userId,index){
 const g=snapinStoryGroups.get(userId),s=g?.stories[index];if(!s)return closeSnapinStoryViewer();
 const v=ensureSnapinStoryViewer();snapinStoryViewerState={userId,index,storyId:s.id};v.classList.remove("hidden");
 const viewersBox=$("snapin-story-viewers");if(viewersBox){viewersBox.classList.add("hidden");viewersBox.innerHTML="";}
 if(s.user_id!==currentUser?.id){
  const {error:viewError}=await supabaseClient.from("snapin_story_views").upsert({story_id:s.id,viewer_id:currentUser.id,viewed_at:new Date().toISOString()},{onConflict:"story_id,viewer_id"});
  if(viewError)console.warn("Story view receipt could not be saved:",viewError.message);
 }else{await loadSnapinStoryViewers(s.id);}
 $("snapin-story-viewer-user").textContent=(g.name||"Friend")+" · "+new Date(s.created_at).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"});
 $("snapin-story-viewer-caption").textContent=s.media_type==="text"?"":(s.content||"");
 $("snapin-story-progress").innerHTML=g.stories.map((_,i)=>`<span class="${i<index?"done":i===index?"current":""}"><i></i></span>`).join("");
 v.querySelector('[data-story-viewer-action="delete"]').classList.toggle("hidden",s.user_id!==currentUser?.id);
 const media=$("snapin-story-media");media.innerHTML='<div class="snapin-story-loading">Loading status…</div>';
 if(s.media_type==="text")media.innerHTML=`<div class="snapin-story-text-card"><span>SNAP IN · 24 HOURS</span><p>${snapinEscape(s.content)}</p></div>`;
 else{const {data,error}=await supabaseClient.storage.from("snapin-stories").createSignedUrl(s.media_path,900);if(error)media.innerHTML='<div class="snapin-story-loading">Status unavailable.</div>';else if(s.media_type==="video"){media.innerHTML=`<video src="${snapinEscape(data.signedUrl)}" autoplay muted playsinline controls></video>`;media.querySelector("video")?.addEventListener("ended",()=>stepSnapinStory(1),{once:true});}else media.innerHTML=`<img src="${snapinEscape(data.signedUrl)}" alt="Status photo">`;}
 if(snapinStoryTimer)clearTimeout(snapinStoryTimer);const duration=s.media_type==="video"?15000:6000;const bar=$("snapin-story-progress")?.querySelector(".current i");if(bar){bar.style.transitionDuration=duration+"ms";requestAnimationFrame(()=>bar.style.width="100%");}snapinStoryTimer=setTimeout(()=>stepSnapinStory(1),duration);
}
async function loadSnapinStoryViewers(storyId){
 const box=$("snapin-story-viewers");if(!box||!currentUser)return;
 box.classList.remove("hidden");box.innerHTML='<div class="snapin-story-viewers-loading">Loading viewers…</div>';
 const {data:views,error}=await supabaseClient.from("snapin_story_views").select("viewer_id,viewed_at").eq("story_id",storyId).order("viewed_at",{ascending:false});
 if(error){box.innerHTML='<div class="snapin-story-viewers-loading">Could not load viewers.</div>';console.error("Story viewers failed:",error);return;}
 if(!views?.length){box.innerHTML='<div class="snapin-story-viewers-loading">No views yet.</div>';return;}
 const ids=[...new Set(views.map(v=>v.viewer_id))];
 const {data:profiles,error:profileError}=await supabaseClient.from("public_profiles").select("id,username,display_name,first_name,last_name,profile_picture_url").in("id",ids);
 const names=new Map((profiles||[]).map(p=>[p.id,getDisplayName(p,"Friend")]));
 box.innerHTML='<div class="snapin-story-viewers-title">👁 Seen by '+views.length+'</div>'+views.map(v=>'<div class="snapin-story-viewer-row"><strong>'+snapinEscape(names.get(v.viewer_id)||"Friend")+'</strong><time>'+new Date(v.viewed_at).toLocaleString([],{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})+'</time></div>').join("");
 if(profileError)console.warn("Story viewer profiles:",profileError.message);
}
async function deleteCurrentSnapinStory(){
 if(!snapinStoryViewerState||!currentUser)return;const g=snapinStoryGroups.get(snapinStoryViewerState.userId),s=g?.stories[snapinStoryViewerState.index];if(!s||s.user_id!==currentUser.id)return;
 if(!confirm("Delete this status for everyone in your private circle?"))return;
 if(s.media_path){const {error:e}=await supabaseClient.storage.from("snapin-stories").remove([s.media_path]);if(e)return showMessage(e.message||"Could not delete media.");}
 const {error}=await supabaseClient.from("snapin_stories").delete().eq("id",s.id).eq("user_id",currentUser.id);if(error)return showMessage(error.message||"Could not delete status.");
 const nextIndex=snapinStoryViewerState.index;showMessage("Status deleted.");closeSnapinStoryViewer();await loadSnapinStories();const mine=snapinStoryGroups.get(currentUser.id);if(mine?.stories.length)await showSnapinStory(currentUser.id,Math.min(nextIndex,mine.stories.length-1));
}
async function publishSnapinTextStory(){
 if(!currentUser)return;const raw=prompt("Write a status for your private circle (up to 700 characters):");if(raw===null)return;const content=raw.trim();if(!content)return showMessage("Write something before publishing.");if(content.length>700)return showMessage("Status must be 700 characters or less.");
 const {error}=await supabaseClient.from("snapin_stories").insert({user_id:currentUser.id,media_type:"text",media_path:null,content});if(error)return showMessage(error.message||"Could not publish status.");showMessage("Your 24-hour status is live.");await loadSnapinStories();
}
let snapinStoryDraftFile=null,snapinStoryDraftUrl=null;
function closeSnapinStoryComposer(){
 const modal=$("snapin-story-composer");if(modal)modal.remove();
 if(snapinStoryDraftUrl)URL.revokeObjectURL(snapinStoryDraftUrl);
 snapinStoryDraftUrl=null;snapinStoryDraftFile=null;
}
function openSnapinStoryComposer(file){
 closeSnapinStoryComposer();snapinStoryDraftFile=file;snapinStoryDraftUrl=URL.createObjectURL(file);
 const modal=document.createElement("div");modal.id="snapin-story-composer";modal.className="snapin-story-composer";
 modal.innerHTML='<div class="snapin-story-composer-stage"><header><button type="button" data-story-compose="cancel">×</button><strong>Preview status</strong><span>24 hours</span></header><div class="snapin-story-composer-photo"><img src="'+snapinEscape(snapinStoryDraftUrl)+'" alt="Status preview"><label class="snapin-story-caption-overlay"><textarea id="snapin-story-caption-input" maxlength="700" placeholder="Add a caption…"></textarea></label></div><footer><span id="snapin-story-caption-count">0/700</span><button type="button" data-story-compose="share">Share status ↗</button></footer></div>';
 document.body.appendChild(modal);
 const input=$("snapin-story-caption-input"),count=$("snapin-story-caption-count");
 input?.addEventListener("input",()=>{if(count)count.textContent=input.value.length+"/700";});
 modal.addEventListener("click",async e=>{const action=e.target.closest("[data-story-compose]")?.dataset.storyCompose;if(action==="cancel")closeSnapinStoryComposer();if(action==="share"){const caption=input?.value.trim()||"";const chosen=snapinStoryDraftFile;closeSnapinStoryComposer();await publishSnapinMediaStory(chosen,caption);}});
}
async function publishSnapinMediaStory(file,caption=""){
 if(!currentUser||!file)return;const allowed=["image/jpeg","image/png","image/webp"];if(!allowed.includes(file.type))return showMessage("Choose a JPG, PNG or WEBP photo.");if(file.size>30*1024*1024)return showMessage("Status media must be 30 MB or smaller.");
 const ext={"image/jpeg":"jpg","image/png":"png","image/webp":"webp"}[file.type],id=crypto.randomUUID(),path=`${currentUser.id}/${id}.${ext}`;
 try{showMessage("Uploading your status…");const {error:up}=await supabaseClient.storage.from("snapin-stories").upload(path,file,{contentType:file.type,upsert:false});if(up)throw up;
 const {error:ins}=await supabaseClient.from("snapin_stories").insert({id,user_id:currentUser.id,media_type:"image",media_path:path,content:String(caption||"").trim().slice(0,700)});if(ins){await supabaseClient.storage.from("snapin-stories").remove([path]);throw ins;}showMessage("Your 24-hour status is live.");await loadSnapinStories();
 }catch(e){showMessage(e.message||"Could not upload status.");}
}
async function loadSnapinStories(){
 const panel=$("updates-panel");if(!panel||!currentUser)return;const now=new Date().toISOString();
 try{
  const {data:expired,error:ee}=await supabaseClient.from("snapin_stories").select("id,media_path").eq("user_id",currentUser.id).lt("expires_at",now).limit(100);if(ee)throw ee;
  const paths=(expired||[]).map(x=>x.media_path).filter(Boolean);if(paths.length){const {error:e}=await supabaseClient.storage.from("snapin-stories").remove(paths);if(e)console.warn("Expired story media cleanup:",e.message);}
  if(expired?.length){const {error:e}=await supabaseClient.from("snapin_stories").delete().eq("user_id",currentUser.id).in("id",expired.map(x=>x.id));if(e)throw e;}
  const {data:stories,error}=await supabaseClient.from("snapin_stories").select("id,user_id,media_type,media_path,content,created_at,expires_at").gt("expires_at",new Date().toISOString()).order("created_at",{ascending:true}).limit(150);if(error)throw error;
  const acceptedFriendIds=new Set((currentFriends||[]).map(friend=>friend.id).filter(Boolean));
  const circleStories=(stories||[]).filter(story=>story.user_id===currentUser.id||acceptedFriendIds.has(story.user_id));
  const ids=[...new Set(circleStories.map(s=>s.user_id))];let profiles=[];
  if(ids.length){const {data,error:e}=await supabaseClient.from("public_profiles").select("id,username,display_name,first_name,last_name,profile_picture_url").in("id",ids);if(e)throw e;profiles=data||[];}
  const pmap=new Map(profiles.map(p=>[p.id,{name:getDisplayName(p,"Friend"),avatar:p.profile_picture_url||""}]));snapinStoryGroups=new Map();
  circleStories.forEach(s=>{if(!snapinStoryGroups.has(s.user_id)){const p=pmap.get(s.user_id)||{name:"Friend",avatar:""};snapinStoryGroups.set(s.user_id,{userId:s.user_id,name:s.user_id===currentUser.id?"Your status":p.name,avatar:p.avatar,stories:[]});}snapinStoryGroups.get(s.user_id).stories.push(s);});
  const mine=snapinStoryGroups.get(currentUser.id),latest=mine?.stories.at(-1);let myUrl="";
  if(latest?.media_path){const {data}=await supabaseClient.storage.from("snapin-stories").createSignedUrl(latest.media_path,600);myUrl=data?.signedUrl||"";}
  const avatar=currentProfile?.profile_picture_url||"";
  panel.querySelector("#snapin-my-status-button").innerHTML=latest
   ?`<button class="snapin-status-avatar has-story" data-story-open="${currentUser.id}">${myUrl?`<img src="${snapinEscape(myUrl)}" alt="">`:"✦"}</button>`
   :`<div class="snapin-status-avatar">${avatar?`<img src="${snapinEscape(avatar)}" alt="">`:snapinInitial(getDisplayName(currentProfile,"You"))}</div>`;
  panel.querySelector("#snapin-my-status-label").textContent=mine?mine.stories.length+" active update(s)":"Share a photo or text for 24 hours";
  const friends=[...snapinStoryGroups.values()].filter(g=>g.userId!==currentUser.id).sort((a,b)=>new Date(b.stories.at(-1).created_at)-new Date(a.stories.at(-1).created_at));
  const cards=await Promise.all(friends.map(async g=>{const s=g.stories.at(-1);let cover="";if(s.media_path){const {data}=await supabaseClient.storage.from("snapin-stories").createSignedUrl(s.media_path,600);cover=data?.signedUrl||"";}return `<button class="snapin-friend-story" data-story-open="${g.userId}"><span class="snapin-friend-story-ring"><span class="snapin-friend-story-avatar">${cover?`<img src="${snapinEscape(cover)}" alt="">`:snapinInitial(g.name)}</span></span><strong>${snapinEscape(g.name)}</strong><small>${g.stories.length} update${g.stories.length===1?"":"s"}</small></button>`;}));
  panel.querySelector("#snapin-friend-stories").innerHTML=cards.join("")||'<div class="snapin-status-empty"><span class="snapin-status-empty-icon">✧</span><strong>No new statuses</strong><p>When your private friends share a moment, it will appear here.</p></div>';
  
 }catch(e){console.error("Stories failed:",e);const list=panel.querySelector("#snapin-friend-stories");if(list)list.innerHTML=`<div class="snapin-status-error">${snapinEscape(e.message||"Could not load statuses.")}</div>`;}
}
async function openUpdatesPanel(){
 const panel=$("updates-panel");if(!panel||!currentUser)return;
 panel.innerHTML=`<section class="snapin-status-home" aria-label="Private status updates">
 <header class="snapin-updates-title"><h2>Updates</h2><span>🔒 Friends only</span></header>
 <section class="snapin-my-status-panel">
  <div class="snapin-my-status-left" id="snapin-my-status-button"><div class="snapin-status-avatar">＋</div></div>
  <div class="snapin-my-status-info"><strong>My status</strong><span id="snapin-my-status-label">Tap + to add a status</span></div>
  <div class="snapin-status-create-actions"><button type="button" data-story-action="photo" aria-label="Add photo status">＋</button><button type="button" data-story-action="text" aria-label="Add text status">T</button></div>
 </section>
 <div class="snapin-status-section-title"><strong>Recent updates</strong></div>
 <div class="snapin-friend-stories" id="snapin-friend-stories"><div class="snapin-status-loading">Loading updates…</div></div>
 <input id="snapin-story-file" type="file" accept="image/jpeg,image/png,image/webp" hidden>
 </section>`;
 panel.onclick=async e=>{const action=e.target.closest("[data-story-action]")?.dataset.storyAction;if(action==="photo")panel.querySelector("#snapin-story-file")?.click();if(action==="text")await publishSnapinTextStory();const open=e.target.closest("[data-story-open]");if(open)await showSnapinStory(open.dataset.storyOpen,0);};
 panel.onchange=async e=>{if(e.target.id!=="snapin-story-file")return;const file=e.target.files?.[0];if(file)openSnapinStoryComposer(file);e.target.value="";};
 await loadSnapinStories();
}

let isSendingMessage = false;

const CHAT_EMOJIS = ["😀","😃","😄","😁","😆","😅","😂","🤣","😊","🙂","😉","😍","🥰","😘","😎","🤩","🥳","😭","😢","😡","👍","👎","👏","🙏","❤️","💙","💚","🔥","✨","🎉","🤝","💯","🌹","🌟","😇","🤔","🙌","💪","🤗","😴","🤤","😋","😜","🤪","😱","🤐","😷","🤒","🤧","🐱","🐶","🌈","☀️","🌙"];
const emojiPicker = $("emoji-picker");
if (emojiPicker) emojiPicker.innerHTML = CHAT_EMOJIS.map(emoji => `<button type="button" data-insert-emoji="${emoji}" aria-label="Insert ${emoji}">${emoji}</button>`).join("");
$("emoji-picker-btn")?.addEventListener("click", () => {
  const willOpen = !!emojiPicker?.classList.contains("hidden");
  if (willOpen) $("message-input")?.blur();
  emojiPicker?.classList.toggle("hidden", !willOpen);
});
emojiPicker?.addEventListener("click", event => {
  const button = event.target.closest("[data-insert-emoji]");
  if (!button) return;
  const input = $("message-input");
  if (!input) return;
  const start = input.selectionStart ?? input.value.length, end = input.selectionEnd ?? start;
  input.setRangeText(button.dataset.insertEmoji, start, end, "end");
  input.focus(); input.dispatchEvent(new Event("input", { bubbles: true }));
});

// Native device keyboard is used for message input. Snap IN custom keyboard removed.
document.addEventListener("click", event => {
  if (!event.target.closest("#emoji-picker") && !event.target.closest("#emoji-picker-btn")) emojiPicker?.classList.add("hidden");
});

$("send-message-btn")?.addEventListener("click", sendMessage);
$("message-input")?.addEventListener("input", () => {
  sendTypingState(true);
  const send = $("send-message-btn");
  if (send) send.disabled = !($("message-input")?.value.trim() || messageImageUpload || window.pendingVoiceMessage);
});
$("message-input")?.addEventListener("blur", () => sendTypingState(false));
$("message-input")?.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    sendMessage();
  }
});

$("attach-message-image-btn")?.addEventListener("click", () => {
  $("message-image-input")?.click();
});

$("message-image-input")?.addEventListener("change", event => {
  const file = event.target.files?.[0];
  if (!file) return;
  const isImage = ["image/jpeg","image/png","image/webp"].includes(file.type);
  if (!isImage) {
    showMessage("Choose a JPG, PNG or WEBP image.");
    event.target.value = "";
    return;
  }
  if (file.size > 50 * 1024 * 1024) {
    showMessage("Media must be 50 MB or smaller.");
    event.target.value = "";
    return;
  }
  messageImageUpload = file;
  messageMediaType = "image";
  messageAllowSave = $("media-allow-save")?.checked !== false;
  messageAllowScreenshot = $("media-allow-screenshot")?.checked !== false;
  $("media-permission-panel")?.classList.remove("hidden");
  const status = $("message-upload-status");
  if (status) {
    status.classList.remove("hidden");
    status.textContent = `Image ready · ${formatMediaBytes(file.size)} · permissions set by you`;
  }
  const send = $("send-message-btn");
  if (send) send.disabled = false;
});
$("media-allow-save")?.addEventListener("change", event => { messageAllowSave = !!event.target.checked; });
$("media-allow-screenshot")?.addEventListener("change", event => {
  messageAllowScreenshot = !!event.target.checked;
  if (!messageAllowScreenshot) showMessage("Note: web browsers cannot reliably block Android or system screenshots.");
});
function formatMediaBytes(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(2) + " MB";
}
function showMediaUploadProgress(file, loaded, total) {
  const box = $("message-upload-status");
  if (!box) return;
  const percent = total ? Math.min(100, Math.round(loaded / total * 100)) : 0;
  box.classList.remove("hidden");
  box.innerHTML = `Uploading ${escapeHTML(file.name)} · ${formatMediaBytes(loaded)} / ${formatMediaBytes(total || file.size)} (${percent}%)<div class="message-upload-track"><span style="width:${percent}%"></span></div>`;
}
async function uploadMessageFileWithProgress(file, path) {
  const { data: sessionData, error: sessionError } = await supabaseClient.auth.getSession();
  if (sessionError || !sessionData?.session?.access_token) throw sessionError || new Error("Please sign in again.");
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${SUPABASE_URL}/storage/v1/object/snappin-media/${encodedPath}`);
    xhr.setRequestHeader("apikey", SUPABASE_ANON_KEY);
    xhr.setRequestHeader("Authorization", `Bearer ${sessionData.session.access_token}`);
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    xhr.setRequestHeader("x-upsert", "false");
    xhr.upload.onprogress = event => showMediaUploadProgress(file, event.loaded, event.total || file.size);
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else {
        let detail = xhr.responseText;
        try { detail = JSON.parse(xhr.responseText).message || detail; } catch {}
        reject(new Error(detail || `Upload failed (${xhr.status})`));
      }
    };
    xhr.onerror = () => reject(new Error("Network error during media upload."));
    xhr.onabort = () => reject(new Error("Media upload cancelled."));
    xhr.send(file);
  });
}

function formatVoiceDuration(milliseconds) {
  const total = Math.max(0, Math.floor(milliseconds / 1000));
  return String(Math.floor(total / 60)).padStart(2, "0") + ":" + String(total % 60).padStart(2, "0");
}
function updateVoiceTimer() {
  const status = $("voice-record-status");
  if (status && voiceRecordingStartedAt) status.textContent = formatVoiceDuration(Date.now() - voiceRecordingStartedAt);
}
function resetVoiceComposer() {
  if (voiceTimerInterval) clearInterval(voiceTimerInterval);
  voiceTimerInterval = null;
  voiceRecordingStartedAt = 0;
  voiceRecording = false;
  voiceChunks = [];
  if (pendingVoiceObjectUrl) URL.revokeObjectURL(pendingVoiceObjectUrl);
  pendingVoiceObjectUrl = null;
  window.pendingVoiceMessage = null;
  const panel = $("voice-recording-panel");
  const status = $("voice-record-status");
  const preview = $("voice-preview-audio");
  const button = $("voice-record-btn");
  panel?.classList.add("hidden");
  if (status) status.textContent = "";
  if (preview) { preview.pause(); preview.removeAttribute("src"); preview.load(); }
  if (button) {
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3Z"/><path d="M19 11a7 7 0 0 1-14 0M12 18v4m-4 0h8"/></svg>';
    button.classList.remove("recording");
    button.setAttribute("aria-label", "Record voice message");
    button.title = "Record voice message";
  }
}
function cancelVoiceRecording() {
  if (voiceRecorder && voiceRecorder.state !== "inactive") {
    const recorder = voiceRecorder;
    recorder.onstop = () => {
      recorder.stream.getTracks().forEach(track => track.stop());
      if (voiceRecorder === recorder) voiceRecorder = null;
    };
    recorder.stop();
  }
  resetVoiceComposer();
  const send = $("send-message-btn");
  if (send) send.disabled = !($("message-input")?.value.trim() || messageImageUpload);
}
async function toggleVoiceRecording() {
  const button = $("voice-record-btn");
  const panel = $("voice-recording-panel");
  const status = $("voice-record-status");
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    showMessage("Voice recording is not supported in this browser. Use the latest Chrome over HTTPS.");
    return;
  }
  if (voiceRecording && voiceRecorder) {
    voiceRecorder.stop();
    voiceRecording = false;
    if (voiceTimerInterval) clearInterval(voiceTimerInterval);
    voiceTimerInterval = null;
    if (button) {
      button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3Z"/><path d="M19 11a7 7 0 0 1-14 0M12 18v4m-4 0h8"/></svg>';
      button.classList.remove("recording");
      button.setAttribute("aria-label", "Record voice message");
    }
    if (status) status.textContent = formatVoiceDuration(Date.now() - voiceRecordingStartedAt);
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
      ? "audio/webm;codecs=opus"
      : (MediaRecorder.isTypeSupported("audio/mp4") ? "audio/mp4" : "");
    voiceChunks = [];
    voiceRecorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    voiceRecorder.ondataavailable = event => { if (event.data?.size) voiceChunks.push(event.data); };
    voiceRecorder.onerror = event => {
      console.error("Voice recorder error:", event.error);
      stream.getTracks().forEach(track => track.stop());
      resetVoiceComposer();
      showMessage("Voice recording failed. Check microphone permission.");
    };
    voiceRecorder.onstop = () => {
      const type = voiceRecorder?.mimeType || mimeType || "audio/webm";
      const blob = new Blob(voiceChunks, { type });
      stream.getTracks().forEach(track => track.stop());
      voiceChunks = [];
      voiceRecorder = null;
      if (!blob.size) { resetVoiceComposer(); return; }
      const extension = type.includes("mp4") ? "m4a" : "webm";
      window.pendingVoiceMessage = new File([blob], `voice-${Date.now()}.${extension}`, { type });
      if (pendingVoiceObjectUrl) URL.revokeObjectURL(pendingVoiceObjectUrl);
      pendingVoiceObjectUrl = URL.createObjectURL(blob);
      const preview = $("voice-preview-audio");
      if (preview) preview.src = pendingVoiceObjectUrl;
      if (panel) panel.classList.remove("hidden");
      if (status) status.textContent = formatVoiceDuration(Date.now() - voiceRecordingStartedAt);
      const send = $("send-message-btn");
      if (send) send.disabled = false;
    };
    voiceRecordingStartedAt = Date.now();
    voiceRecorder.start(250);
    voiceRecording = true;
    if (panel) panel.classList.remove("hidden");
    if (status) status.textContent = "00:00";
    if (button) {
      button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>';
      button.classList.add("recording");
      button.setAttribute("aria-label", "Stop recording");
      button.title = "Stop recording";
    }
    voiceTimerInterval = setInterval(updateVoiceTimer, 250);
  } catch (error) {
    console.error("Microphone permission failed:", error);
    showMessage("Could not access microphone. Allow microphone permission for Snap IN.");
  }
}
$("voice-record-btn")?.addEventListener("click", toggleVoiceRecording);
$("voice-cancel-btn")?.addEventListener("click", cancelVoiceRecording);



async function sendMessage() {
  if (!currentUser || !activeConversationFriendId) { showMessage("Open a conversation first."); return; }
  const block = chatBlockRelations.get(activeConversationFriendId);
  if (block) { showMessage("Messaging is blocked for this conversation. Unblock first."); return; }
  if (isSendingMessage) return;
  const input = $("message-input");
  const rawContent = input?.value.trim() || "";
  const content = document.body.classList.contains("desktop-mode") || !window.matchMedia("(max-width: 700px) and (pointer: coarse)").matches
    ? (window.snapInApplyTypingStyle ? window.snapInApplyTypingStyle(rawContent) : rawContent)
    : rawContent;
  const file = messageImageUpload;
  const audioFile = window.pendingVoiceMessage || null;
  if (!content && !messageImageUpload && !window.pendingVoiceMessage) return;
  isSendingMessage = true;
  const sendButton = $("send-message-btn");
  if (sendButton) sendButton.disabled = true;
  let imagePath = null, audioPath = null;
  try {
    if (file) {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      imagePath = `messages/${currentUser.id}/${Date.now()}_${safeName}`;
      const progress = $("message-upload-status");
      if (progress) { progress.classList.remove("hidden"); progress.textContent = `Starting upload · ${formatMediaBytes(file.size)}`; }
      await uploadMessageFileWithProgress(file, imagePath);
    }
    if (audioFile) {
      const extension = audioFile.type.includes("mp4") ? "m4a" : "webm";
      audioPath = `messages/${currentUser.id}/voice_${Date.now()}.${extension}`;
      const audioContentType = (audioFile.type || "audio/webm").split(";")[0].trim().toLowerCase();
      const { error: audioUploadError } = await supabaseClient.storage.from("snappin-media")
        .upload(audioPath, audioFile, { contentType: audioContentType, upsert: false });
      if (audioUploadError) throw audioUploadError;
    }
    const { data: insertedMessage, error } = await supabaseClient.from("messages").insert({
      sender_id: currentUser.id,
      receiver_id: activeConversationFriendId,
      content,
      image_url: imagePath,
      media_type: file ? messageMediaType : null,
      allow_download: file ? messageAllowSave : true,
      allow_screenshot: file ? messageAllowScreenshot : true,
      audio_url: audioPath,
      reply_to_id: pendingReplyTo?.id || null
    }).select("*").single();
    if (error) throw error;
    if (insertedMessage?.id) void sendSnapInPushEvent("message", insertedMessage.id);
    if (insertedMessage && activeConversationFriendId === insertedMessage.receiver_id) upsertLiveMessage(insertedMessage);
    if (input) input.value = "";
    messageImageUpload = null; messageMediaType = null;
    messageAllowSave = true; messageAllowScreenshot = true;
    window.pendingVoiceMessage = null; resetVoiceComposer(); pendingReplyTo = null;
    $("message-reply-preview")?.remove();
    $("media-permission-panel")?.classList.add("hidden");
    $("message-upload-status")?.classList.add("hidden");
    if ($("media-allow-save")) $("media-allow-save").checked = true;
    if ($("media-allow-screenshot")) $("media-allow-screenshot").checked = true;
    sendTypingState(false);
    if ($("message-image-input")) $("message-image-input").value = "";
  } catch (error) {
    console.error("Message send failed:", error);
    showMessage("Message could not be sent. " + (error.message || "Check your connection and try again."));
  } finally {
    isSendingMessage = false;
    if (sendButton) sendButton.disabled = !(input?.value.trim() || messageImageUpload || window.pendingVoiceMessage);
  }
}

function updateLatestChatPreview(_message) {
  // Message bodies are never cached in the chat list.
}

function upsertLiveMessage(message) {
  if (!message || !currentUser || !activeConversationFriendId) return;
  const belongsToOpenChat =
    (message.sender_id === currentUser.id && message.receiver_id === activeConversationFriendId) ||
    (message.sender_id === activeConversationFriendId && message.receiver_id === currentUser.id);
  if (!belongsToOpenChat) return;
  const index = activeMessages.findIndex(item => item.id === message.id);
  if (index >= 0) activeMessages[index] = { ...activeMessages[index], ...message };
  else activeMessages.push(message);
  activeMessages.sort((x, y) => new Date(x.created_at) - new Date(y.created_at));
  renderMessages(activeMessages);
  updateLatestChatPreview(message);
  if (message.sender_id !== currentUser.id && document.visibilityState === "visible") {
    supabaseClient.rpc("snapin_mark_chat_delivered", { p_sender_id: message.sender_id })
      .then(({ error }) => { if (error) console.warn("Live delivery receipt failed:", error); })
      .catch(error => console.warn("Live delivery receipt failed:", error));
    supabaseClient.rpc("snapin_mark_chat_read", { p_sender_id: message.sender_id })
      .then(({ error }) => { if (error) console.warn("Live read receipt failed:", error); })
      .catch(error => console.warn("Live read receipt failed:", error));
  }
}

function subscribeToMessages() {
  if (!currentUser || !activeConversationFriendId) return;
  if (messageChannel) {
    supabaseClient.removeChannel(messageChannel);
    messageChannel = null;
  }
  const channel = supabaseClient
    .channel(`snap-in-messages-${currentUser.id}`)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, payload => {
      const message = payload.new;
      if (
        (message.sender_id === currentUser.id && message.receiver_id === activeConversationFriendId) ||
        (message.sender_id === activeConversationFriendId && message.receiver_id === currentUser.id)
      ) {
        upsertLiveMessage(message);
        updateLatestChatPreview(message);
      }
    })
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages" }, payload => {
      upsertLiveMessage(payload.new);
    })
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "message_reactions" }, () => {
      if (activeConversationFriendId) hydrateMessageExtras(activeMessages).catch(error => console.warn("Reaction refresh failed:", error));
    })
    .on("postgres_changes", { event: "DELETE", schema: "public", table: "message_reactions" }, () => {
      if (activeConversationFriendId) hydrateMessageExtras(activeMessages).catch(error => console.warn("Reaction refresh failed:", error));
    })
    .on("postgres_changes", { event: "DELETE", schema: "public", table: "messages" }, payload => {
      const deletedId = payload.old?.id;
      if (deletedId) {
        activeMessages = activeMessages.filter(item => item.id !== deletedId);
        renderMessages(activeMessages);
      }
      loadFriends().catch(error => console.warn("Chat list refresh failed:", error));
    })
    .subscribe(status => {
      console.info("Snap IN live chat channel:", status);
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        console.warn("Live chat connection is not active:", status);
      }
    });
  messageChannel = channel;
  realtimeChannels.push(channel);
}


/* 17A. REPLY, REACTIONS, TYPING AND PRESENCE */
function ensureReplyPreview() {
  let preview = $("message-reply-preview");
  const composer = document.querySelector(".composer");
  if (!composer || !pendingReplyTo) return;
  if (!preview) {
    preview = document.createElement("div");
    preview.id = "message-reply-preview";
    preview.className = "message-reply-preview";
    composer.parentNode.insertBefore(preview, composer);
  }
  preview.innerHTML = `<div><strong>Replying to</strong><span>${escapeHTML(pendingReplyTo.content)}</span></div><button type="button" aria-label="Cancel reply">×</button>`;
  preview.querySelector("button").addEventListener("click", () => {
    pendingReplyTo = null;
    preview.remove();
  });
}

$("message-area")?.addEventListener("click", async event => {
  const button = event.target.closest("[data-react-message][data-emoji]");
  if (!button || !currentUser) return;
  const messageId = button.dataset.reactMessage;
  const emoji = button.dataset.emoji;
  try {
    const { data: existing, error: readError } = await supabaseClient
      .from("message_reactions").select("emoji")
      .eq("message_id", messageId).eq("user_id", currentUser.id).maybeSingle();
    if (readError) throw readError;
    let reactionAdded = false;
    if (existing?.emoji === emoji) {
      const { error } = await supabaseClient.from("message_reactions")
        .delete().eq("message_id", messageId).eq("user_id", currentUser.id);
      if (error) throw error;
    } else {
      if (existing) {
        const { error: deleteError } = await supabaseClient.from("message_reactions")
          .delete().eq("message_id", messageId).eq("user_id", currentUser.id);
        if (deleteError) throw deleteError;
      }
      const { error } = await supabaseClient.from("message_reactions")
        .insert({ message_id: messageId, user_id: currentUser.id, emoji });
      if (error) throw error;
      reactionAdded = true;
    }
    if (reactionAdded) void sendSnapInPushEvent("reaction", messageId);
    await loadMessages(activeConversationFriendId);
  } catch (error) {
    console.error("Reaction update failed:", error);
    showMessage(error.message || "Could not update reaction.");
  }
});

function hasFreshOnlineHeartbeat(isOnline, lastSeenAt) {
  if (!isOnline || !lastSeenAt) return false;
  const timestamp = Date.parse(lastSeenAt);
  const age = Date.now() - timestamp;
  // The heartbeat runs every 45 seconds. Allow a little network/background margin,
  // then treat a crashed or closed client as offline instead of leaving it online.
  return Number.isFinite(timestamp) && age >= -30000 && age <= 120000;
}

function isFriendOnline(friend) {
  return !!friend && hasFreshOnlineHeartbeat(friend.is_online, friend.last_seen_at);
}

function formatLastSeen(value) {
  if (!value) return "Last seen unavailable";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Last seen unavailable";
  const today = new Date().toDateString() === date.toDateString();
  const yesterday = new Date(Date.now() - 86400000).toDateString() === date.toDateString();
  const day = today ? "today" : yesterday ? "yesterday" : date.toLocaleDateString();
  return `Last seen ${day} at ${date.toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}`;
}

function updateConversationStatus(typing = typingFriendIsTyping) {
  const status = $("active-chat-status");
  if (!status || !activeConversationFriendId) return;
  const friend = currentFriends.find(item => item.id === activeConversationFriendId);
  if (typing) {
    status.textContent = "typing…";
  } else if (isFriendOnline(friend)) {
    status.innerHTML = '<span class="presence-check">✓</span><span class="presence-online-text">Online</span>';
    status.classList.add("is-online");
  } else {
    status.textContent = formatLastSeen(friend?.last_seen_at);
    status.classList.remove("is-online");
  }
  status.style.display = "block";
}

async function setOwnOnlineStatus(online) {
  if (!currentUser) return;
  const timestamp = new Date().toISOString();
  const update = { is_online: !!online, last_seen_at: timestamp };
  const { error } = await supabaseClient.from("profiles").update(update).eq("id", currentUser.id);
  if (error) { console.warn("Online status update failed:", error); return; }
  if (currentProfile) {
    currentProfile.is_online = !!online;
    if (!online) currentProfile.last_seen_at = timestamp;
  }
}

async function startPresenceTracking() {
  if (!currentUser) return;
  await supabaseClient.realtime.setAuth();
  if (deliveryChannel) {
    await supabaseClient.removeChannel(deliveryChannel);
    realtimeChannels = realtimeChannels.filter(item => item !== deliveryChannel);
    deliveryChannel = null;
  }
  deliveryChannel = supabaseClient.channel(`snapin-delivery-${currentUser.id}`);
  deliveryChannel.on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, payload => {
    const message = payload.new;
    if (message.receiver_id === currentUser.id) {
      supabaseClient.rpc("snapin_mark_chat_delivered", { p_sender_id: message.sender_id })
        .then(({ error }) => { if (error) console.warn("Delivery receipt update failed:", error); });
      updateLatestChatPreview(message);
    }
  }).subscribe(status => {
    if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") console.warn("Delivery realtime channel status:", status);
  });
  realtimeChannels.push(deliveryChannel);

  const { data: pendingDeliveryRows, error: pendingDeliveryError } = await supabaseClient
    .from("messages").select("sender_id").eq("receiver_id", currentUser.id).is("delivered_at", null);
  if (!pendingDeliveryError) {
    for (const senderId of new Set((pendingDeliveryRows || []).map(row => row.sender_id))) {
      await supabaseClient.rpc("snapin_mark_chat_delivered", { p_sender_id: senderId });
    }
  }

  await setOwnOnlineStatus(true);
  if (onlineHeartbeat) clearInterval(onlineHeartbeat);
  onlineHeartbeat = setInterval(() => {
    if (currentUser && document.visibilityState === "visible") void setOwnOnlineStatus(true);
  }, 45000);
  if (presenceRefreshInterval) clearInterval(presenceRefreshInterval);
  presenceRefreshInterval = setInterval(async () => {
    if (!currentUser || document.visibilityState !== "visible" || !currentFriends.length) return;
    const ids = currentFriends.map(friend => friend.id);
    const { data, error } = await supabaseClient.from("friend_presence").select("id,is_online,last_seen_at").in("id", ids);
    if (error) { console.warn("Live online status refresh failed:", error); return; }
    let changed = false;
    for (const row of data || []) {
      const friend = currentFriends.find(item => item.id === row.id);
      if (!friend) continue;
      const lastSeen = row.last_seen_at || friend.last_seen_at || null;
      const online = hasFreshOnlineHeartbeat(row.is_online, lastSeen);
      if (friend.is_online !== online || friend.last_seen_at !== lastSeen) changed = true;
      friend.is_online = online;
      friend.last_seen_at = lastSeen;
    }
    if (changed) { renderChatList(); updateConversationStatus(); }
  }, 12000);

  const oldPresenceChannels = [...presenceChannels.values()];
  if (oldPresenceChannels.length) {
    await Promise.all(oldPresenceChannels.map(channel => supabaseClient.removeChannel(channel)));
    realtimeChannels = realtimeChannels.filter(item => !oldPresenceChannels.includes(item));
  }
  presenceChannels.clear();
  presenceUserIds.clear();

  const targetIds = [...new Set([currentUser.id, ...currentFriends.map(friend => friend.id)])];
  for (const targetId of targetIds) {
    const channel = supabaseClient.channel(`snapin-presence:${targetId}`, {
      config: { private: true, presence: { key: currentUser.id } }
    });
    const syncTargetPresence = () => {
      const state = channel.presenceState();
      const realtimeOnline = Object.values(state).flat().some(item => item.user_id === targetId);
      const friend = currentFriends.find(item => item.id === targetId);
      if (friend) {
        // Database heartbeat is authoritative; a stale Realtime presence payload must not keep a user online.
        friend.is_online = hasFreshOnlineHeartbeat(friend.is_online, friend.last_seen_at);
      }
      if (realtimeOnline) console.debug("Realtime presence active; database heartbeat remains authoritative:", targetId);
      renderChatList();
      updateConversationStatus();
    };
    channel.on("presence", { event: "sync" }, syncTargetPresence);
    channel.on("presence", { event: "join" }, syncTargetPresence);
    channel.on("presence", { event: "leave" }, syncTargetPresence);
    presenceChannels.set(targetId, channel);
    realtimeChannels.push(channel);
    channel.subscribe(async status => {
      console.info("Snap IN presence channel", targetId, status);
      if (status === "SUBSCRIBED" && targetId === currentUser.id && currentUser) {
        await setOwnPresence(true);
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        console.warn("Presence channel is not connected:", targetId, status);
      }
    });
  }
}

async function setOwnPresence(online) {
  if (!currentUser) return;
  const channel = presenceChannels.get(currentUser.id);
  if (!channel) return;
  try {
    if (online) {
      await channel.track({ user_id: currentUser.id, online_at: new Date().toISOString() });
    } else {
      await channel.untrack();
    }
  } catch (error) {
    console.warn("Presence state update failed:", error);
  }
}

async function subscribeToTyping(friendId) {
  if (!currentUser || !friendId) return;
  if (typingChannel) {
    await supabaseClient.removeChannel(typingChannel);
    realtimeChannels = realtimeChannels.filter(item => item !== typingChannel);
    typingChannel = null;
  }
  typingChannelReady = false; typingLastSent = false; typingFriendIsTyping = false;
  if (typingTimer) clearTimeout(typingTimer);
  const ids = [currentUser.id, friendId].sort();
  await supabaseClient.realtime.setAuth();
  const channel = supabaseClient.channel(`snapin-typing:${ids[0]}:${ids[1]}`, { config: { private: true } });
  channel.on("broadcast", { event: "typing" }, message => {
    if (message.payload?.user_id !== friendId) return;
    typingFriendIsTyping = !!message.payload.is_typing;
    updateConversationStatus(typingFriendIsTyping);
    if (typingTimer) clearTimeout(typingTimer);
    if (typingFriendIsTyping) typingTimer = setTimeout(() => {
      typingFriendIsTyping = false; updateConversationStatus(false);
    }, 3000);
  });
  typingChannel = channel; realtimeChannels.push(channel);
  await new Promise((resolve, reject) => {
    let settled = false;
    const timeout = setTimeout(() => {
      if (settled) return; settled = true;
      reject(new Error("Typing channel subscription timed out."));
    }, 10000);
    channel.subscribe(status => {
      if (status === "SUBSCRIBED" && !settled) {
        settled = true; clearTimeout(timeout); typingChannelReady = true; resolve();
      } else if (["CHANNEL_ERROR","TIMED_OUT","CLOSED"].includes(status) && !settled) {
        settled = true; clearTimeout(timeout); reject(new Error("Typing channel connection failed: " + status));
      }
    });
  });
}

function sendTypingState(isTyping) {
  if (!typingChannel || !typingChannelReady || !currentUser) return;
  if (typingTimer) clearTimeout(typingTimer);
  if (isTyping) typingTimer = setTimeout(() => sendTypingState(false), 1800);
  if (typingLastSent === !!isTyping) return;
  typingLastSent = !!isTyping;
  typingChannel.send({ type:"broadcast", event:"typing", payload:{ user_id:currentUser.id, is_typing:!!isTyping } })
    .then(status => { if (status !== "ok") console.warn("Typing broadcast was not acknowledged:", status); })
    .catch(error => { console.warn("Typing indicator send failed:", error); typingLastSent = false; });
}

document.addEventListener("visibilitychange", () => {
  if (!currentUser) return;
  if (document.visibilityState === "visible") {
    void startPresenceTracking().catch(error => console.warn("Presence reconnect failed:", error));
    if (activeConversationFriendId) {
      void subscribeToTyping(activeConversationFriendId).catch(error => console.warn("Typing reconnect failed:", error));
      loadMessages(activeConversationFriendId);
    }
  } else {
    sendTypingState(false); typingFriendIsTyping = false;
    setOwnPresence(false); setOwnOnlineStatus(false);
  }
});
window.addEventListener("pagehide", () => {
  setOwnPresence(false); setOwnOnlineStatus(false);
  messageLoadToken++;
  activeMessages = [];
  latestChatMessages.clear();
  const area = document.getElementById("message-area");
  if (area) area.replaceChildren();
});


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

    const { data: createdPost, error } = await supabaseClient
      .from("posts")
      .insert({
        user_id: currentUser.id,
        content,
        image_url: imagePath
      })
      .select("id")
      .single();

    if (error) throw error;
    const { data: relationships, error: relationshipsError } = await supabaseClient
      .from("friend_requests")
      .select("sender_id,receiver_id")
      .eq("status", "accepted")
      .or(`sender_id.eq.${currentUser.id},receiver_id.eq.${currentUser.id}`);
    if (relationshipsError) throw relationshipsError;
    const friendIds = [...new Set((relationships || []).map(item =>
      item.sender_id === currentUser.id ? item.receiver_id : item.sender_id
    ))];
    friendIds.forEach(friendId => void sendSnapInPushEvent("new_post", createdPost.id, friendId));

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
        .from("public_profiles")
        .select("*")
        .in("id", userIds);

    if (profileError) throw profileError;

    const profileMap = Object.fromEntries(
      profiles.map(profile => [profile.id, getDisplayName(profile)])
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
    .select("*")
    .eq("recipient_id", currentUser.id)
    .order("created_at", { ascending: false })
    .limit(30);

  if (error) throw error;

  const visibleNotifications = (data || []).filter(item => !item.sender_id || !(chatUserSettings.get(item.sender_id)?.is_locked || (chatUserSettings.get(item.sender_id)?.is_muted && /message|chat/i.test(String(item.notification_type || "")))));

  if (!visibleNotifications.length) {
    showEmpty(notificationsContainer, "No notifications.");
    return;
  }

  const senderIds = [
    ...new Set(visibleNotifications.map(item => item.sender_id).filter(Boolean))
  ];
  let senderMap = {};

  if (senderIds.length) {
    const { data: profiles } = await supabaseClient
      .from("public_profiles")
      .select("*")
      .in("id", senderIds);
    senderMap = Object.fromEntries(
      (profiles || []).map(profile => [profile.id, getDisplayName(profile)])
    );
  }

  notificationsContainer.innerHTML = visibleNotifications.map(item => `
    <div class="notification-card">
      <strong>${escapeHTML(
        senderMap[item.sender_id] ||
        item.title ||
        "Notification"
      )}</strong>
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

    ["friend_requests", async payload => {
      await loadFriendRequests();
      // Pending requests only affect the request strip; accepted/deleted
      // relationships also need the heavier friend/profile/chat refresh.
      if (payload?.eventType === "DELETE" || payload?.new?.status === "accepted" || payload?.old?.status === "accepted") {
        await loadFriends();
      }
    }],

    ["chat_lock_reset_requests", async () => {
      try { await refreshChatLockResetRequests(); }
      catch (error) { console.warn("Live chat lock request refresh failed:", error); }
    }],

    ["notifications", handleLiveNotification],
    ["call_sessions", async payload => {
      await handleCallSessionEvent(payload);
    }]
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
          refresh(payload);
        }
      )
      .subscribe();

    realtimeChannels.push(channel);
  });
}

/* 26. CALLING STATUS */


function setCallMediaLayout(callType) {
  const isVideo = callType === "video";
  ["camera-toggle-btn","switch-call-camera-btn","share-screen-btn"].forEach(id => {
    const element = $(id);
    if (element) element.hidden = !isVideo;
  });
  if (remoteVideo) remoteVideo.style.display = isVideo ? "block" : "none";
  const placeholder = $("audio-call-placeholder");
  if (placeholder) placeholder.style.display = isVideo ? "none" : "grid";
}

function showCallSetupMessage(type) {
  callModal?.classList.remove("hidden");

  if (callStatus) {
    callStatus.textContent =
      `${type} call is ready to connect.`;
  }
}

startAudioCallBtn?.addEventListener("click", () => {
  const friendId =
    callFriendSelect?.value || activeConversationFriendId;
  if (friendId) startCall(friendId, "audio");
});

startVideoCallBtn?.addEventListener("click", () => {
  const friendId =
    callFriendSelect?.value || activeConversationFriendId;
  if (friendId) startCall(friendId, "video");
});

muteBtn?.addEventListener("click", () => {
  if (!localMediaStream) {
    showMessage("No active call.");
    return;
  }

  const audioTracks = localMediaStream.getAudioTracks();
  if (!audioTracks.length) return;

  const nextMuted = audioTracks.every(track => !track.enabled);
  audioTracks.forEach(track => {
    track.enabled = nextMuted;
  });
  callMicMuted = !nextMuted;
  muteBtn.textContent = nextMuted ? "🎙 Unmute" : "🔇 Mute";
});

async function endCurrentCall(updateStatus = true) {
  stopCallRingtone();
  if (outgoingCallTimeout) {
    clearTimeout(outgoingCallTimeout);
    outgoingCallTimeout = null;
  }
  pendingIceCandidates = [];
  callOfferProcessing = false;

  if (updateStatus && activeCall?.id) {
    await supabaseClient
      .from("call_sessions")
      .update({
        status: "ended",
        ended_at: new Date().toISOString()
      })
      .eq("id", activeCall.id)
      .or(
        `caller_id.eq.${currentUser.id},receiver_id.eq.${currentUser.id}`
      );
  }

  if (callSignalChannel) {
    await supabaseClient.removeChannel(callSignalChannel);
    callSignalChannel = null;
  }

  if (peerConnection) {
    peerConnection.onicecandidate = null;
    peerConnection.ontrack = null;
    peerConnection.close();
    peerConnection = null;
  }

  if (localMediaStream) {
    localMediaStream.getTracks().forEach(track => track.stop());
    localMediaStream = null;
  }

  if (localVideo) localVideo.srcObject = null;
  if (remoteVideo) { remoteVideo.srcObject = null; remoteVideo.style.display = ""; }
  const audioPlaceholder = $("audio-call-placeholder");
  if (audioPlaceholder) audioPlaceholder.style.display = "none";
  const remoteAudio = $("remote-audio");
  if (remoteAudio) remoteAudio.srcObject = null;
  if (callScreenStream) {
    callScreenStream.getTracks().forEach(track => track.stop());
    callScreenStream = null;
  }
  const screenButton = $("share-screen-btn");
  if (screenButton) screenButton.textContent = "▣ Share";
  callMicMuted = false;
  callCameraEnabled = true;
  callSpeakerEnabled = true;

  activeCall = null;
  incomingCallSession = null;
}

endCallBtn?.addEventListener("click", async () => {
  await endCurrentCall();

  callModal?.classList.add("hidden");

  if (callStatus) {
    callStatus.textContent = "Ready to connect.";
  }
});

$("start-audio-call-header")?.addEventListener("click", () => {
  if (activeConversationFriendId) {
    startCall(activeConversationFriendId, "audio");
  } else {
    showMessage("Open a conversation or select a friend first.");
  }
});

$("start-video-call-header")?.addEventListener("click", () => {
  if (activeConversationFriendId) {
    startCall(activeConversationFriendId, "video");
  } else {
    showMessage("Open a conversation or select a friend first.");
  }
});

$("camera-toggle-btn")?.addEventListener("click", () => {
  if (!localMediaStream) {
    showMessage("No active call.");
    return;
  }

  const videoTracks = localMediaStream.getVideoTracks();
  if (!videoTracks.length) {
    showMessage("Camera is only available for video calls.");
    return;
  }

  const nextEnabled = videoTracks.every(track => !track.enabled);
  videoTracks.forEach(track => {
    track.enabled = nextEnabled;
  });
  callCameraEnabled = nextEnabled;
  $("camera-toggle-btn").textContent =
    nextEnabled ? "📷 Camera" : "🚫 Camera Off";
});

$("switch-call-camera-btn")?.addEventListener("click", async () => {
  if (!localMediaStream || activeCall?.call_type !== "video") return;
  try {
    callCameraFacing = callCameraFacing === "user" ? "environment" : "user";
    const replacement = await navigator.mediaDevices.getUserMedia({
      audio: false, video: { facingMode: { ideal: callCameraFacing } }
    });
    const nextTrack = replacement.getVideoTracks()[0];
    const sender = peerConnection?.getSenders().find(item => item.track?.kind === "video");
    if (sender && nextTrack) await sender.replaceTrack(nextTrack);
    localMediaStream.getVideoTracks().forEach(track => track.stop());
    const audioTracks = localMediaStream.getAudioTracks();
    localMediaStream = new MediaStream([...audioTracks, nextTrack].filter(Boolean));
    if (localVideo) localVideo.srcObject = localMediaStream;
  } catch (error) {
    console.error("Camera switch failed:", error);
    showMessage("Could not switch camera on this device.");
  }
});

$("share-screen-btn")?.addEventListener("click", async () => {
  if (!peerConnection || !navigator.mediaDevices?.getDisplayMedia) {
    showMessage("Screen sharing is not supported in this browser.");
    return;
  }
  try {
    if (callScreenStream) {
      callScreenStream.getTracks().forEach(track => track.stop());
      return;
    }
    callScreenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
    const screenTrack = callScreenStream.getVideoTracks()[0];
    const sender = peerConnection.getSenders().find(item => item.track?.kind === "video");
    if (!sender || !screenTrack) throw new Error("No video sender available.");
    const cameraTrack = localMediaStream?.getVideoTracks()[0] || null;
    await sender.replaceTrack(screenTrack);
    if (localVideo) localVideo.srcObject = callScreenStream;
    $("share-screen-btn").textContent = "Stop Share";
    screenTrack.onended = async () => {
      if (cameraTrack && peerConnection) await sender.replaceTrack(cameraTrack);
      if (localVideo && localMediaStream) localVideo.srcObject = localMediaStream;
      callScreenStream = null;
      $("share-screen-btn").textContent = "▣ Share";
    };
  } catch (error) {
    console.error("Screen share failed:", error);
    showMessage(error.message || "Could not share screen.");
  }
});

$("speaker-toggle-btn")?.addEventListener("click", () => {
  callSpeakerEnabled = !callSpeakerEnabled;
  if (remoteVideo) remoteVideo.muted = !callSpeakerEnabled;
  const audio = $("remote-audio");
  if (audio) audio.muted = !callSpeakerEnabled;
  $("speaker-toggle-btn").textContent = callSpeakerEnabled ? "🔊 Speaker" : "🔇 Silent";
});


function createPeerConnection(callId) {
  const rtc = new RTCPeerConnection({
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
      ...(Array.isArray(window.SNAPIN_TURN_SERVERS) ? window.SNAPIN_TURN_SERVERS : [])
    ]
  });

  rtc.onicecandidate = async event => {
    if (!event.candidate || !currentUser) return;

    await supabaseClient
      .from("call_signals")
      .insert({
        call_id: callId,
        sender_id: currentUser.id,
        receiver_id:
          activeCall?.caller_id === currentUser.id
            ? activeCall.receiver_id
            : activeCall.caller_id,
        signal_type: "ice",
        payload: event.candidate.toJSON()
      });
  };

  rtc.ontrack = event => {
    const remoteStream = event.streams[0] || new MediaStream([event.track]);
    if (activeCall?.call_type === "video") {
      if (remoteVideo && remoteVideo.srcObject !== remoteStream) {
        remoteVideo.srcObject = remoteStream;
        remoteVideo.play?.().catch(() => {});
      }
    } else {
      remoteAudioElement = $("remote-audio");
      if (remoteAudioElement && remoteAudioElement.srcObject !== remoteStream) {
        remoteAudioElement.srcObject = remoteStream;
        remoteAudioElement.play?.().catch(() => {});
      }
    }
  };

  rtc.onconnectionstatechange = () => {
    const state = rtc.connectionState;
    if (callStatus) {
      callStatus.textContent = state === "connected" ? "Connected"
        : state === "connecting" ? "Connecting…"
        : state === "disconnected" ? "Network interrupted — reconnecting…"
        : state === "failed" ? "Connection failed — check network or TURN server"
        : state === "closed" ? "Call ended" : "Setting up call…";
    }
  };
  rtc.oniceconnectionstatechange = () => {
    if (callStatus && rtc.iceConnectionState === "checking") callStatus.textContent = "Connecting media…";
    if (callStatus && rtc.iceConnectionState === "connected") callStatus.textContent = "Connected";
  };

  if (localMediaStream) {
    localMediaStream.getTracks().forEach(track => {
      rtc.addTrack(track, localMediaStream);
    });
  }

  peerConnection = rtc;
  return rtc;
}

async function getCallMedia(callType) {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Calling requires HTTPS or localhost.");
  }

  if (callType === "video") {
    return navigator.mediaDevices.getUserMedia({
      audio: true,
      video: true
    });
  }

  return navigator.mediaDevices.getUserMedia({
    audio: true,
    video: false
  });
}

async function startCall(friendId, callType) {
  if (!currentUser) return;

  const friend = currentFriends.find(item => item.id === friendId);
  if (!friend) {
    showMessage("You can only call accepted friends.");
    return;
  }

  showCallSetupMessage(callType === "video" ? "Video" : "Audio");
  setCallMediaLayout(callType);

  try {
    localMediaStream = await getCallMedia(callType);
    if (localVideo) localVideo.srcObject = localMediaStream;

    const { data: call, error } = await supabaseClient
      .from("call_sessions")
      .insert({
        caller_id: currentUser.id,
        receiver_id: friendId,
        call_type: callType,
        status: "ringing",
        started_at: new Date().toISOString()
      })
      .select("*")
      .single();

    if (error) throw error;

    void sendSnapInPushEvent("call", call.id);
    activeCall = call;
    if (callStatus) callStatus.textContent = "Ringing...";

    outgoingCallTimeout = setTimeout(async () => {
      if (!activeCall || activeCall.status === "answered") return;

      await supabaseClient
        .from("call_sessions")
        .update({
          status: "missed",
          ended_at: new Date().toISOString()
        })
        .eq("id", call.id)
        .eq("status", "ringing");

      if (callStatus) callStatus.textContent = "No answer";
      showMessage("Call was not answered.");
    }, 60000);

    const rtc = createPeerConnection(call.id);
    await subscribeToCallSignals(call.id);
    const offer = await rtc.createOffer();
    await rtc.setLocalDescription(offer);

    const { error: signalError } = await supabaseClient
      .from("call_signals")
      .insert({
        call_id: call.id,
        sender_id: currentUser.id,
        receiver_id: friendId,
        signal_type: "offer",
        payload: { type: offer.type, sdp: offer.sdp }
      });
    if (signalError) throw signalError;
  } catch (error) {
    console.error("Call start failed:", error);
    await endCurrentCall();
    callModal?.classList.add("hidden");
    showMessage(
      error.message ||
      "Could not start call. Check camera and microphone permissions."
    );
  }
}

async function subscribeToCallSignals(callId) {
  if (callSignalChannel) await supabaseClient.removeChannel(callSignalChannel);
  return new Promise((resolve, reject) => {
    let settled = false;
    const channel = supabaseClient
      .channel(`snap-in-call-signals-${callId}`)
      .on("postgres_changes", {
        event: "INSERT", schema: "public", table: "call_signals",
        filter: `call_id=eq.${callId}`
      }, async payload => {
        const signal = payload.new;
        if (!signal || signal.sender_id === currentUser?.id || activeCall?.id !== callId) return;
        try {
          if (signal.signal_type === "offer" && activeCall?.receiver_id === currentUser?.id && peerConnection && !peerConnection.remoteDescription && !callOfferProcessing) {
            callOfferProcessing = true;
            await peerConnection.setRemoteDescription(new RTCSessionDescription(signal.payload));
            for (const candidate of pendingIceCandidates.splice(0)) {
              await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
            }
            const answer = await peerConnection.createAnswer();
            await peerConnection.setLocalDescription(answer);
            const { error } = await supabaseClient.from("call_signals").insert({
              call_id: callId, sender_id: currentUser.id, receiver_id: activeCall.caller_id,
              signal_type: "answer", payload: { type: answer.type, sdp: answer.sdp }
            });
            if (error) throw error;
          } else if (signal.signal_type === "answer" && peerConnection && !peerConnection.remoteDescription) {
            await peerConnection.setRemoteDescription(new RTCSessionDescription(signal.payload));
            for (const candidate of pendingIceCandidates.splice(0)) {
              await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
            }
          } else if (signal.signal_type === "ice" && peerConnection) {
            if (peerConnection.remoteDescription?.type) {
              await peerConnection.addIceCandidate(new RTCIceCandidate(signal.payload));
            } else {
              pendingIceCandidates.push(signal.payload);
            }
          } else if (signal.signal_type === "end") {
            await endCurrentCall(false);
            callModal?.classList.add("hidden");
          }
        } catch (error) {
          console.error("Call signal handling failed:", error);
          if (callStatus) callStatus.textContent = "Call connection error.";
        }
      })
      .subscribe(status => {
        if (status === "SUBSCRIBED" && !settled) {
          settled = true; callSignalChannel = channel; realtimeChannels.push(channel); resolve(channel);
        } else if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(status) && !settled) {
          settled = true; reject(new Error("Could not connect to the call signalling service. Check Supabase Realtime."));
        }
      });
    setTimeout(() => {
      if (!settled) { settled = true; reject(new Error("Call signalling timed out. Try again.")); }
    }, 12000);
  });
}

async function handleCallSessionEvent(payload) {
  if (!payload || !currentUser) return;

  if (
    payload.eventType === "INSERT" &&
    payload.new?.receiver_id === currentUser.id &&
    payload.new?.status === "ringing"
  ) {
    incomingCallSession = payload.new;
    startCallRingtone();
    showSnapSystemNotification(
      "Incoming " + (payload.new.call_type === "video" ? "video call" : "audio call"),
      "Someone is calling you on Snap IN.",
      `snapin-call-${payload.new.id}`
    );

    const { data: caller } = await supabaseClient
      .from("public_profiles")
      .select("*")
      .eq("id", payload.new.caller_id)
      .single();

    const callerName = getDisplayName(caller, "Incoming caller");
    if ($("incoming-call-name")) {
      $("incoming-call-name").textContent = callerName;
    }
    if ($("incoming-call-type")) {
      $("incoming-call-type").textContent =
        payload.new.call_type === "video"
          ? "Incoming video call"
          : "Incoming audio call";
    }

    const avatar = $("incoming-call-avatar");
    if (avatar) {
      const avatarMarkup = renderAvatar(caller, "incoming-call-avatar").replace(
        'class="incoming-call-avatar"',
        'class="incoming-call-avatar" id="incoming-call-avatar"'
      );
      avatar.outerHTML = avatarMarkup;
    }

    $("incoming-call-modal")?.classList.remove("hidden");
  }

  if (
    payload.eventType === "UPDATE" &&
    incomingCallSession?.id === payload.new?.id &&
    ["declined", "missed", "ended", "failed", "answered"].includes(payload.new.status)
  ) {
    stopCallRingtone();
  }

  if (
    payload.eventType === "UPDATE" &&
    activeCall?.id === payload.new?.id
  ) {
    if (payload.new.status === "answered") {
      if (activeCall) activeCall.status = "answered";
      if (callStatus) callStatus.textContent = "Connected";
    } else if (payload.new.status === "declined") {
      if (callStatus) callStatus.textContent = "Call declined";
      showMessage("Call declined.");
      await endCurrentCall(false);
      callModal?.classList.add("hidden");
    } else if (payload.new.status === "missed") {
      if (callStatus) callStatus.textContent = "No answer";
      showMessage("Call was not answered.");
      await endCurrentCall(false);
      callModal?.classList.add("hidden");
    } else if (payload.new.status === "ended") {
      if (callStatus) callStatus.textContent = "Call ended";
      await endCurrentCall();
      callModal?.classList.add("hidden");
    }
  }

  if (
    payload.eventType === "UPDATE" &&
    incomingCallSession?.id === payload.new?.id &&
    ["declined", "missed", "ended", "failed"].includes(payload.new.status)
  ) {
    $("incoming-call-modal")?.classList.add("hidden");
    incomingCallSession = null;
  }
}

$("accept-call-btn")?.addEventListener("click", async () => {
  if (!incomingCallSession) return;

  stopCallRingtone();
  const call = incomingCallSession;
  activeCall = call;
  activeCall.status = "answered";

  try {
    localMediaStream =
      await getCallMedia(call.call_type);

    if (localVideo) localVideo.srcObject = localMediaStream;

    const { error: answerStatusError } = await supabaseClient
      .from("call_sessions")
      .update({
        status: "answered",
        answered_at: new Date().toISOString()
      })
      .eq("id", call.id);
    if (answerStatusError) throw answerStatusError;

    $("incoming-call-modal")?.classList.add("hidden");
    callModal?.classList.remove("hidden");
    setCallMediaLayout(call.call_type);
    if (callStatus) callStatus.textContent = "Connecting...";

    const rtc = createPeerConnection(call.id);
    await subscribeToCallSignals(call.id);

    const { data: signals } = await supabaseClient
      .from("call_signals")
      .select("*")
      .eq("call_id", call.id)
      .eq("signal_type", "offer")
      .order("created_at", { ascending: true })
      .limit(1);

    const offer = signals?.[0]?.payload;
    if (offer && !rtc.remoteDescription && !callOfferProcessing) {
      callOfferProcessing = true;
      await rtc.setRemoteDescription(new RTCSessionDescription(offer));
      for (const candidate of pendingIceCandidates.splice(0)) {
        await rtc.addIceCandidate(new RTCIceCandidate(candidate));
      }
      const answer = await rtc.createAnswer();
      await rtc.setLocalDescription(answer);
      const { error: answerError } = await supabaseClient.from("call_signals").insert({
        call_id: call.id, sender_id: currentUser.id, receiver_id: call.caller_id,
        signal_type: "answer", payload: { type: answer.type, sdp: answer.sdp }
      });
      if (answerError) throw answerError;
    }
  } catch (error) {
    console.error("Call accept failed:", error);
    await endCurrentCall();
    $("incoming-call-modal")?.classList.add("hidden");
    showMessage(
      error.message ||
      "Could not accept call. Check media permissions."
    );
  }
});

$("decline-call-btn")?.addEventListener("click", async () => {
  if (!incomingCallSession) return;
  stopCallRingtone();

  await supabaseClient
    .from("call_sessions")
    .update({
      status: "declined",
      ended_at: new Date().toISOString()
    })
    .eq("id", incomingCallSession.id)
    .eq("receiver_id", currentUser.id);

  $("incoming-call-modal")?.classList.add("hidden");
  incomingCallSession = null;
});

async function loadCallHistory() {
  const panel = $("calls-panel");
  if (!panel || !currentUser) return;

  panel.innerHTML =
    '<div class="section-empty"><strong>Loading calls...</strong></div>';

  const { data, error } = await supabaseClient
    .from("call_sessions")
    .select("*")
    .or(
      `caller_id.eq.${currentUser.id},receiver_id.eq.${currentUser.id}`
    )
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    panel.innerHTML =
      `<div class="section-empty"><strong>Could not load calls</strong><span>${escapeHTML(error.message)}</span></div>`;
    return;
  }

  if (!data?.length) {
    panel.innerHTML =
      '<div class="section-empty"><strong>No calls yet</strong></div>';
    return;
  }

  const participantIds = [
    ...new Set(data.flatMap(call =>
      [call.caller_id, call.receiver_id]
    ))
  ].filter(id => id !== currentUser.id);

  let profileMap = {};
  if (participantIds.length) {
    const { data: profiles } = await supabaseClient
      .from("public_profiles")
      .select("*")
      .in("id", participantIds);
    profileMap = Object.fromEntries(
      (profiles || []).map(profile => [profile.id, profile])
    );
  }

  panel.innerHTML = data.map(call => {
    const incoming = call.receiver_id === currentUser.id;
    const participantId =
      incoming ? call.caller_id : call.receiver_id;
    const participant =
      profileMap[participantId] || { username: "User" };

    return `
      <div class="call-history-card">
        ${renderAvatar(participant, "avatar")}
        <div class="call-history-content">
          <strong>${escapeHTML(getDisplayName(participant))}</strong>
          <span>${incoming ? "Incoming" : "Outgoing"} · ${escapeHTML(call.call_type || "audio")} · ${escapeHTML(call.status || "unknown")}</span>
          <small>${escapeHTML(formatDate(call.created_at || call.started_at))}</small>
        </div>
      </div>
    `;
  }).join("");
}

/* 27. PREMIUM THEMES + FULL-SCREEN LIVE WALLPAPER */
(() => {
  const body = document.body;
  const messenger = document.querySelector(".messenger-app");
  const conversation = $("conversation-view");
  const welcome = $("welcome-panel");
  const menu = $("settings-menu");
  if (!messenger) return;

  const christmasEndsAt = Date.parse("2026-12-26T12:00:00+05:30");
  const newYearEndsAt = Date.parse("2027-01-02T12:00:00+05:30");
  const newYearActive = Date.now() < newYearEndsAt;
  let themes = ["christmas","male","kids","amoled","sapphire","amethyst","rainbow","newyear"]
    .filter(theme => (theme !== "christmas" || Date.now() < christmasEndsAt) &&
                     (theme !== "newyear" || newYearActive));
  const themeDecorations = {
    christmas: ["❄️","🎄","🎁","⭐","✨","🔔","🕯️","🧦","🍬","🦌","☃️","🌟","🎀","🧤","🌨️","🍪","🧣","🛷","❤️","🤍","🌲","❄️","🎅","🧊"],
    male: ["🔥","⚡","🏎️","🚘","🏁","🏆","⚽","🏀","🎮","🕹️","🎧","🎤","💻","⌨️","🛸","🚀","🦾","🥷","🐺","🦅","🦂","🐉","💎","♠️","🖤","🔱","🏋️","🥊","🏍️","🚁","🎯","🧿","💥","🌌"],
    kids: ["🧸","🐻","🐼","🐰","🐣","🐥","🦄","🐸","🐳","🐬","🦕","🦖","🚀","🚂","🚗","🚁","🎈","🎉","🌈","⭐","🌟","🍭","🍬","🍉","🍓","🧩","🎨","🪁","⚽","🎮","🛝","🦋","🐱","🐶","🍦","🎂","🫧","🪄"],
    amoled: ["💎","✦","✧","◈","◇","🔮","✨","🪩","💠","🌌","🫧","⭐","🌟","🧿","💫","🔷","🔹","🪐"],
    sapphire: ["💎","🔷","🔹","🧊","🌊","🪼","🦋","✨","💠","🌌","🫧","❄️","🪬","🔮","⭐","🩵"],
    amethyst: ["💜","🔮","💎","🪻","🌙","🦄","✨","🪩","🫧","💠","☂️","🌌","🦋","⭐","🪬","💫"],
    rainbow: ["🌈","🦄","🎨","🪩","✨","💖","💛","💚","🩵","💜","🧡","🎈","⭐","🌟","🫧","🍭","🎉","🦋"],
    newyear: ["🎉","🎊","🥂","🍾","🎆","🎇","✨","🪩","🎈","⭐","💫","🌟","❄️","❅","🧊","🩵","💜","💖"]
  };

  const themeLabels = {
    christmas:"Christmas • Snow & Glow", male:"Men • Beast Mode", kids:"Kids • Play World",
    amoled:"AMOLED • Pure Black", sapphire:"Sapphire • Ice Blue",
    amethyst:"Amethyst • Purple Gem", rainbow:"Rainbow • Prism",
    newyear:"New Year • Snow & Celebration"
  };

  const snapinRand = (min,max) => min + Math.random() * (max-min);
  function snapinScatterLayer(layer, theme) {
    if (!layer) return;
    const nodes = [...layer.querySelectorAll(".theme-deco,.ambient-gem")];
    const points = [];
    nodes.forEach((node,index) => {
      node.getAnimations?.().forEach(animation => animation.cancel());
      node.style.animation = theme === "christmas" ? "" : "none";
      node.style.position = "absolute";
      node.style.display = "block";
      node.style.left = "0";
      node.style.top = "0";
      node.style.willChange = "transform";
      let point;
      for (let attempt=0; attempt<180; attempt++) {
        const candidate={x:snapinRand(2,98),y:snapinRand(2,98)};
        if(points.every(p=>Math.hypot(candidate.x-p.x,candidate.y-p.y)>=6.2)){point=candidate;break;}
      }
      point ||= {x:snapinRand(2,98),y:snapinRand(2,98)};
      points.push(point);
      node.style.left=point.x+"%";
      node.style.top=point.y+"%";
      if(theme==="christmas"||typeof node.animate!=="function") return;
      const frames=Array.from({length:5},(_,step)=>({
        transform:`translate3d(${snapinRand(-34,34)}vw,${snapinRand(-32,32)}vh,0) rotate(${snapinRand(-150,150)}deg) scale(${snapinRand(.78,1.22)})`,
        offset:step/4
      }));
      node.animate(frames,{duration:snapinRand(22000,59000),delay:-snapinRand(0,58000),iterations:Infinity,direction:"alternate",easing:["ease-in-out","cubic-bezier(.45,0,.55,1)","ease"][index%3],fill:"both"});
    });
  }

  function updateDecorations(theme) {
    const layer = $("snapin-theme-decoration");
    if (!layer) return;
    const symbols = themeDecorations[theme] || themeDecorations.amoled;
    layer.querySelectorAll(".theme-deco").forEach(element => {
      element.textContent = symbols[Math.floor(Math.random()*symbols.length)];
      element.style.fontSize = snapinRand(15,39)+"px";
      element.style.opacity = snapinRand(.24,.62);
    });
    snapinScatterLayer(layer,theme);
  }

  function applyTheme(theme, userInitiated = false) {
    if (!themes.includes(theme)) return;
    body.dataset.theme = theme;
    try {
      localStorage.setItem("snapin-theme", theme);
      if (userInitiated) localStorage.setItem("snapin-theme-user-choice", "1");
    }
    catch (error) { console.warn("Theme preference could not be saved.", error); }
    const selector = $("snapin-theme-select");
    if (selector) selector.value = theme;
    document.querySelectorAll("[data-snapin-theme]").forEach(button => {
      button.classList.toggle("selected", button.dataset.snapinTheme === theme);
    });
    updateDecorations(theme);
    updateAmbientLayers(theme);
  }

  let savedTheme = Date.now() < christmasEndsAt ? "christmas" : "sapphire";
  try {
    const rolloutKey = "snapin-christmas-rollout-v1";
    const hasSeenChristmas = localStorage.getItem(rolloutKey) === "1";
    const storedTheme = localStorage.getItem("snapin-theme");
    const userChoseTheme = localStorage.getItem("snapin-theme-user-choice") === "1";
    if (newYearActive && !userChoseTheme) savedTheme = "newyear";
    else if (hasSeenChristmas && themes.includes(storedTheme)) savedTheme = storedTheme;
    if (!themes.includes(savedTheme)) savedTheme = "sapphire";
    localStorage.setItem(rolloutKey, "1");
    localStorage.setItem("snapin-theme", savedTheme);
  } catch (error) { console.warn("Could not read saved theme.", error); }

  if (menu && !$("snapin-theme-settings")) {
    const themeBox = document.createElement("div");
    themeBox.id = "snapin-theme-settings";
    themeBox.className = "snapin-theme-settings";
    themeBox.innerHTML = `
      <div class="theme-heading">✦ Premium Appearance</div>
      <label for="snapin-theme-select">Choose your world</label>
      <select id="snapin-theme-select">
        ${themes.map(theme => `<option value="${theme}">${themeLabels[theme]}</option>`).join("")}
      </select>
      <div class="theme-gem-grid">
        ${themes.map(theme => `<button type="button" class="theme-gem-chip" data-snapin-theme="${theme}" data-theme-choice="${theme}" aria-label="${themeLabels[theme]}" title="${themeLabels[theme]}"><span></span><small>${themeLabels[theme].split(" • ")[0]}</small></button>`).join("")}
      </div>
      <p class="theme-description">Animated full-screen wallpaper • AMOLED-friendly • Your choice is saved on this device.</p>
    `;
    const accountButton = $("my-account-settings-btn");
    if (accountButton?.parentElement === menu) accountButton.insertAdjacentElement("afterend", themeBox);
    else menu.prepend(themeBox);
    themeBox.querySelector("select").addEventListener("change", event => applyTheme(event.target.value, true));
    themeBox.querySelectorAll("[data-theme-choice]").forEach(button => {
      button.addEventListener("click", () => applyTheme(button.dataset.themeChoice, true));
    });
  }

  function createDecorationLayer() {
    if ($("snapin-theme-decoration")) return;
    const layer = document.createElement("div");
    layer.id = "snapin-theme-decoration";
    layer.setAttribute("aria-hidden", "true");
    layer.innerHTML = Array.from({length:96}, (_,i) =>
      `<span class="theme-deco deco-${i+1}"></span>`
    ).join("");
    if (conversation) conversation.prepend(layer);
    else messenger.appendChild(layer);
  }

  if (!$("snapin-theme-style")) {
    const style = document.createElement("style");
    style.id = "snapin-theme-style";
    style.textContent = `
      .snapin-theme-settings{padding:12px 0 15px;border-bottom:1px solid var(--wa-border)}
      .snapin-theme-settings .theme-heading{margin:0 0 12px;color:var(--wa-text);font-size:15px;font-weight:900;letter-spacing:.02em}
      .snapin-theme-settings label{display:block;margin-bottom:8px;color:var(--wa-muted);font-size:11px}
      .snapin-theme-settings select{width:100%;height:44px;padding:0 12px;color:var(--wa-text);background:var(--wa-input);border:1px solid var(--wa-border);border-radius:12px;outline:none}
      .theme-gem-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin-top:12px}
      .theme-gem-chip{display:flex;align-items:center;gap:6px;min-width:0;padding:7px 5px;border:1px solid var(--wa-border);border-radius:10px;background:var(--wa-panel-soft);color:var(--wa-text)}
      .theme-gem-chip span{width:13px;height:13px;flex:0 0 13px;border-radius:50%;background:linear-gradient(135deg,#fff,var(--wa-green),#9b5cff);box-shadow:0 0 12px var(--wa-green)}
      .theme-gem-chip small{font-size:9px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .theme-gem-chip.selected{outline:2px solid var(--wa-green);background:var(--wa-accent-soft)}
      .theme-description{margin-top:10px;color:var(--wa-muted);font-size:10px;line-height:1.5}
      .messenger-app{position:relative;isolation:isolate;overflow:hidden;background:var(--wa-bg)}
      .conversation-view{position:relative;isolation:isolate}
      #snapin-theme-decoration{position:absolute;inset:0;z-index:0;overflow:hidden;pointer-events:none;opacity:.78;contain:paint}
      #snapin-theme-decoration .theme-deco{position:absolute;display:block;line-height:1;user-select:none;opacity:.52;filter:drop-shadow(0 0 13px var(--wa-green)) drop-shadow(0 0 22px #9b5cff);animation:snapin-gem-float 7s ease-in-out infinite alternate;will-change:transform}
      .conversation-view>*:not(#snapin-theme-decoration){position:relative;z-index:1}
      .conversation-view .message-area{background:transparent}
      .conversation-header,.pinned-message-banner,.composer,.voice-recording-panel,.message-upload-status,.media-permission-panel,.emoji-picker{background:color-mix(in srgb,var(--wa-sidebar) 88%,transparent);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px)}
      .message-area::before{opacity:.20;font-size:34px;line-height:3.1;letter-spacing:20px;filter:drop-shadow(0 0 9px var(--wa-green))}
      .message-bubble{backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border:1px solid color-mix(in srgb,var(--wa-green) 18%,transparent);box-shadow:0 8px 26px rgba(0,0,0,.16),0 0 18px color-mix(in srgb,var(--wa-green) 9%,transparent)}
      .chat-sidebar{background:color-mix(in srgb,var(--wa-sidebar) 92%,transparent);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px)}
      .conversation-header{border-bottom-color:color-mix(in srgb,var(--wa-green) 25%,transparent)}
      .composer{border-top:1px solid color-mix(in srgb,var(--wa-green) 22%,transparent)}
      .brand-icon,.app-logo,.welcome-logo{background:linear-gradient(135deg,var(--wa-green),var(--wa-green-dark),#a855f7);box-shadow:0 0 24px color-mix(in srgb,var(--wa-green) 42%,transparent),0 0 52px color-mix(in srgb,#a855f7 18%,transparent)}
      .send-btn{background:linear-gradient(135deg,var(--wa-green),var(--wa-green-dark));box-shadow:0 0 18px color-mix(in srgb,var(--wa-green) 35%,transparent)}

      .snapin-ambient-host{position:relative!important;isolation:isolate!important;overflow:hidden}
      .snapin-ambient-host>.snapin-ambient-layer{position:absolute;inset:0;z-index:0;overflow:hidden;pointer-events:none;contain:paint}
      .snapin-ambient-layer .ambient-gem{position:absolute;display:block;line-height:1;opacity:.36;filter:drop-shadow(0 0 12px var(--wa-green)) drop-shadow(0 0 24px #8b5cf6);animation:snapin-gem-float 8s ease-in-out infinite alternate;will-change:transform}
      .snapin-ambient-host>.splash-content,.snapin-ambient-host>.auth-container,.snapin-ambient-host>.welcome-art,.snapin-ambient-host>.welcome-panel-content{position:relative;z-index:2}
      #splash-screen,#auth-screen,.welcome-panel{background-color:transparent!important}
      #auth-screen{background-image:radial-gradient(ellipse at 15% 15%,rgba(0,210,255,.12),transparent 42%),radial-gradient(ellipse at 85% 80%,rgba(164,85,255,.13),transparent 45%)!important}
      .auth-container{position:relative;z-index:2;background:color-mix(in srgb,var(--wa-sidebar) 82%,transparent);backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px);border-color:color-mix(in srgb,var(--wa-green) 28%,transparent)}
      .welcome-panel{background-image:radial-gradient(ellipse at 50% 42%,color-mix(in srgb,var(--wa-green) 13%,transparent),transparent 48%),radial-gradient(ellipse at 15% 80%,rgba(143,74,255,.12),transparent 45%)!important}
      .welcome-panel>*:not(.snapin-ambient-layer){position:relative;z-index:2}
      #splash-screen .app-logo,#auth-screen .app-logo,.welcome-logo,.brand-icon{transform-origin:center;animation:snapin-logo-spin 18s linear infinite;will-change:transform}
      .app-logo,.welcome-logo{box-shadow:0 0 25px color-mix(in srgb,var(--wa-green) 55%,transparent),0 0 65px rgba(143,74,255,.3),inset 0 0 18px rgba(255,255,255,.18)}
      .brand-icon{animation-duration:24s}
      body[data-theme="kids"] #snapin-theme-decoration{opacity:.88}
      body[data-theme="kids"] #snapin-theme-decoration .theme-deco{opacity:.7;font-size:clamp(25px,4vw,46px)!important;filter:drop-shadow(0 0 12px #ffd447) drop-shadow(0 0 20px #ff66c4);animation-duration:6s!important}
      body[data-theme="kids"] .snapin-ambient-layer .ambient-gem{opacity:.55;filter:drop-shadow(0 0 14px #ffd447) drop-shadow(0 0 22px #ff66c4)}
      body[data-theme="amoled"] .snapin-ambient-layer .ambient-gem{opacity:.48;filter:drop-shadow(0 0 14px #9c75ff) drop-shadow(0 0 26px #2858ff)}
      @keyframes snapin-logo-spin{to{transform:rotate(360deg)}}
      @keyframes snapin-gem-float{0%{transform:translate3d(0,-12px,0) rotate(-12deg) scale(.85)}50%{transform:translate3d(13px,8px,0) rotate(8deg) scale(1.12)}100%{transform:translate3d(-10px,18px,0) rotate(18deg) scale(.94)}}
      @media(max-width:600px){#snapin-theme-decoration{opacity:.62}#snapin-theme-decoration .theme-deco{opacity:.38}.message-area::before{font-size:29px;letter-spacing:15px}.theme-gem-grid{gap:5px}.theme-gem-chip{padding:7px 3px}}
      @media(prefers-reduced-motion:reduce){#snapin-theme-decoration .theme-deco,.snapin-ambient-layer .ambient-gem,#splash-screen .app-logo,#auth-screen .app-logo,.welcome-logo,.brand-icon{animation:none;will-change:auto}}
    `;
    document.head.appendChild(style);
  }

  const splashExtraDecorations = ["✨","💫","🌟","💎","🦋","🪐","🌙","🫧","🔮","💠","🪽","🌸","🪄","🎀","⚡","🌈","💖","🌺","⭐","🩵"];
  function ambientSymbols(themeKey, isSplash = false) {
    const base = themeDecorations[themeKey] || themeDecorations.amoled;
    return isSplash ? [...base, ...splashExtraDecorations] : base;
  }

  function createAmbientLayer(host, themeKey, count = 34) {
    if (!host || host.querySelector(":scope > .snapin-ambient-layer")) return;
    host.classList.add("snapin-ambient-host");
    const layer = document.createElement("div");
    layer.className = "snapin-ambient-layer";
    layer.setAttribute("aria-hidden", "true");
    const isSplash = host.id === "splash-screen";
    const symbols = ambientSymbols(themeKey, isSplash);
    layer.innerHTML = Array.from({length:count}, (_,i) => {
      const left = isSplash ? 12 + Math.random() * 76 : 2 + Math.random() * 95;
      const top = isSplash ? 18 + Math.random() * 64 : 2 + Math.random() * 95;
      const delay = -Math.random() * 18;
      const duration = 9 + Math.random() * 14;
      const size = isSplash ? 17 + Math.random() * 24 : 14 + Math.random() * 25;
      const motion = ["drift-a","drift-b","drift-c","drift-d","drift-e"][i % 5];
      return `<span class="ambient-gem ${motion}" style="left:${left}%;top:${top}%;font-size:${size}px;animation-delay:${delay}s;animation-duration:${duration}s">${symbols[Math.floor(Math.random() * symbols.length)]}</span>`;
    }).join("");
    host.prepend(layer);
  }

  function updateAmbientLayers(theme) {
    ["splash-screen","auth-screen","welcome-panel"].forEach(id => {
      const host=$(id), layer=host?.querySelector(":scope > .snapin-ambient-layer");
      if(!layer) return;
      const isSplash = id === "splash-screen";
      const symbols=ambientSymbols(theme,isSplash);
      layer.querySelectorAll(".ambient-gem").forEach(node=>{
        node.textContent=symbols[Math.floor(Math.random()*symbols.length)];
        node.style.fontSize=(isSplash?snapinRand(17,41):snapinRand(14,38))+"px";
        node.style.opacity=isSplash?snapinRand(.72,.96):snapinRand(.2,.5);
        if(isSplash){
          node.style.left=(12+Math.random()*76)+"%";
          node.style.top=(18+Math.random()*64)+"%";
        }
      });
      snapinScatterLayer(layer,theme);
    });
  }

  createDecorationLayer();
  createAmbientLayer($("splash-screen"), savedTheme, 42);
  createAmbientLayer($("auth-screen"), savedTheme, 42);
  createAmbientLayer(welcome, savedTheme, 48);
  applyTheme(savedTheme);

  // Keep the original Snap-IN logo intro, then reveal a short New Year greeting.
  if (newYearActive) {
    window.snapinSplashMinimumMs = 6500;
    const splashContent = $("splash-screen")?.querySelector(".splash-content");
    if (splashContent && !$("snapin-splash-newyear")) {
      const greeting = document.createElement("div");
      greeting.id = "snapin-splash-newyear";
      greeting.setAttribute("aria-hidden", "true");
      greeting.innerHTML = '<span class="snapin-splash-newyear-kicker">✦ A NEW BEGINNING ✦</span><strong>HAPPY NEW YEAR <span>2027</span></strong><span class="snapin-splash-newyear-sparkles">🎆 ✨ 🥂 🎊 ✨ 🎇</span>';
      splashContent.appendChild(greeting);
      if (! $("snapin-splash-newyear-style")) {
        const splashStyle = document.createElement("style");
        splashStyle.id = "snapin-splash-newyear-style";
        splashStyle.textContent = `
          #snapin-splash-newyear{position:absolute;left:50%;top:calc(100% + 12px);width:min(94vw,520px);transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:7px;text-align:center;opacity:0;pointer-events:none;animation:snapin-splash-newyear-in 2.65s cubic-bezier(.2,.75,.25,1) 3.7s both}
          #snapin-splash-newyear .snapin-splash-newyear-kicker{font-size:9px;font-weight:800;letter-spacing:.32em;color:#9deaff;text-shadow:0 0 12px rgba(80,210,255,.8)}
          #snapin-splash-newyear strong{font-size:clamp(23px,6.6vw,39px);font-weight:1000;line-height:1.1;letter-spacing:.035em;background:linear-gradient(100deg,#ff5da2,#ffd166,#6ef3d6,#77a7ff,#c78bff,#ff5da2);background-size:300% 300%;-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 0 13px rgba(139,116,255,.42));animation:snapin-splash-newyear-colors 3s ease-in-out infinite}
          #snapin-splash-newyear strong span{white-space:nowrap}
          #snapin-splash-newyear .snapin-splash-newyear-sparkles{font-size:clamp(15px,4vw,21px);letter-spacing:.25em;filter:drop-shadow(0 0 9px rgba(255,210,125,.7))}
          @keyframes snapin-splash-newyear-in{0%{opacity:0;transform:translate(-50%,14px) scale(.82);filter:blur(8px)}18%{opacity:1;transform:translate(-50%,0) scale(1.04);filter:blur(0)}78%{opacity:1;transform:translate(-50%,0) scale(1);filter:blur(0)}100%{opacity:0;transform:translate(-50%,-8px) scale(1.03);filter:blur(2px)}}
          @keyframes snapin-splash-newyear-colors{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}
          @media(max-width:600px){#snapin-splash-newyear{top:calc(100% + 8px)}}
          @media(prefers-reduced-motion:reduce){#snapin-splash-newyear{animation:none;opacity:1}#snapin-splash-newyear strong{animation:none}}
        `;
        document.head.appendChild(splashStyle);
      }
    }
  }

  // Christmas theme is a temporary in-app event and expires automatically at noon IST on Dec 26, 2026.
  const christmasExpiryDelay = christmasEndsAt - Date.now();
  if (christmasExpiryDelay > 0) {
    setTimeout(() => {
      if (body.dataset.theme === "christmas") applyTheme("sapphire");
      themes = themes.filter(theme => theme !== "christmas");
      document.querySelectorAll('[data-snapin-theme="christmas"],[data-theme-choice="christmas"]').forEach(node => node.remove());
      $("snapin-theme-select")?.querySelector('option[value="christmas"]')?.remove();
      $("christmas-chat-effects")?.remove();
      try { if (localStorage.getItem("snapin-theme") === "christmas") localStorage.setItem("snapin-theme", "sapphire"); } catch (_) {}
    }, christmasExpiryDelay);
  } else {
    $("christmas-chat-effects")?.remove();
    try { if (localStorage.getItem("snapin-theme") === "christmas") localStorage.setItem("snapin-theme", "sapphire"); } catch (_) {}
  }

  const newYearExpiryDelay = newYearEndsAt - Date.now();
  if (newYearExpiryDelay > 0) {
    setTimeout(() => {
      themes = themes.filter(theme => theme !== "newyear");
      document.querySelectorAll('[data-snapin-theme="newyear"],[data-theme-choice="newyear"]').forEach(node => node.remove());
      $("snapin-theme-select")?.querySelector('option[value="newyear"]')?.remove();
      $("snapin-splash-newyear")?.remove();
      $("snapin-splash-newyear-style")?.remove();
      $("snapin-newyear-style")?.remove();
      document.querySelectorAll(".snapin-newyear-layer").forEach(node => node.remove());
      if (body.dataset.theme === "newyear") {
        applyTheme("sapphire");
        try { localStorage.removeItem("snapin-theme-user-choice"); } catch (_) {}
      }
    }, newYearExpiryDelay);
  }

  document.querySelectorAll('[data-chat^="demo"], .demo-chat, .demo-message').forEach(element => element.remove());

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
        document.querySelectorAll(".chat-item").forEach(item => item.classList.remove("selected"));
      });
    }
  }

  const sidebar = document.querySelector(".chat-sidebar");
  sidebar?.addEventListener("click", event => {
    const chat = event.target.closest(".chat-item");
    if (!chat || !sidebar.contains(chat)) return;
    sidebar.querySelectorAll(".chat-item").forEach(item => item.classList.remove("selected"));
    chat.classList.add("selected");
    if (!messenger.classList.contains("chat-open")) {
      try { history.pushState({snapInView:"chat"}, "", location.href); }
      catch (error) { console.warn("Could not add chat history state:", error); }
    }
    messenger.classList.add("chat-open");
    conversation?.classList.add("active");
    if (welcome) welcome.style.display = "none";
  });

  if (window.matchMedia("(min-width: 761px)").matches) conversation?.classList.remove("active");
})();

/* 28. CLEANUP */

window.addEventListener("beforeunload", () => {
  if (currentStream) {
    currentStream.getTracks().forEach(track => track.stop());
  }

});

/* 29. START APPLICATION */

checkLoginSession();

/* 30. NEW YEAR CHAT ATMOSPHERE · 2027 */
(() => {
  const now = new Date();
  const newYearEndsAt = Date.parse("2027-01-02T12:00:00+05:30");
  // One fixed IST cutoff, shared by chat and opening effects.
  if (now.getTime() >= newYearEndsAt) return;

  const nextYear = 2027;
  const css = `
    .message-area{position:relative;isolation:isolate}
    .snapin-newyear-layer{position:absolute;inset:0;z-index:0;overflow:hidden;pointer-events:none;contain:paint}
    .snapin-newyear-title{position:absolute;left:50%;top:44%;width:min(94%,560px);transform:translate(-50%,-50%);text-align:center;font-weight:1000;line-height:1.12;letter-spacing:.045em;text-transform:uppercase;font-size:clamp(24px,6vw,48px);opacity:.19;filter:drop-shadow(0 0 13px rgba(111,137,255,.65));background:linear-gradient(100deg,#ff5da2,#ffd166,#6ef3d6,#77a7ff,#c78bff,#ff5da2);background-size:300% 300%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:snapin-ny-gradient 7s ease-in-out infinite,snapin-ny-breathe 4.5s ease-in-out infinite}
    .snapin-newyear-title[data-style="2"]{font-family:Georgia,serif;font-style:italic;letter-spacing:.015em;filter:drop-shadow(0 0 16px rgba(255,194,91,.65))}
    .snapin-newyear-title[data-style="3"]{font-family:system-ui,sans-serif;font-weight:950;letter-spacing:.12em;-webkit-text-stroke:1px rgba(255,255,255,.45);filter:drop-shadow(0 0 16px rgba(94,218,255,.7))}
    .snapin-newyear-title[data-style="4"]{font-family:Georgia,serif;font-weight:900;letter-spacing:.08em;filter:drop-shadow(0 0 15px rgba(255,100,181,.7))}
    .snapin-ny-flake{position:absolute;top:-8%;left:var(--x);z-index:1;color:rgba(242,250,255,var(--alpha));font-size:var(--size);line-height:1;text-shadow:0 0 5px rgba(210,237,255,.75),0 0 12px rgba(190,225,255,.35);animation:snapin-ny-fall var(--duration) linear var(--delay) infinite;will-change:transform;pointer-events:none}
    .snapin-ny-flake.is-soft{filter:blur(1.15px);opacity:.62}
    .snapin-ny-flake.is-near{ text-shadow:0 0 7px rgba(255,255,255,.9),0 0 16px rgba(190,225,255,.7)}
    .snapin-newyear-layer::before{content:"";position:absolute;inset:0;z-index:2;pointer-events:none;background:radial-gradient(ellipse 46% 17% at 0% 0%,rgba(226,246,255,.25),transparent 78%),radial-gradient(ellipse 46% 17% at 100% 0%,rgba(226,246,255,.23),transparent 78%),radial-gradient(ellipse 38% 12% at 0% 100%,rgba(220,243,255,.18),transparent 80%),radial-gradient(ellipse 38% 12% at 100% 100%,rgba(220,243,255,.18),transparent 80%),linear-gradient(180deg,rgba(224,244,255,.10),transparent 13%,transparent 86%,rgba(224,244,255,.07));}
    .snapin-newyear-layer::after{content:"";position:absolute;inset:0;z-index:2;pointer-events:none;opacity:.48;background:repeating-linear-gradient(128deg,transparent 0 31px,rgba(225,245,255,.055) 32px,transparent 34px 59px),repeating-linear-gradient(42deg,transparent 0 47px,rgba(225,245,255,.045) 48px,transparent 50px 83px);mask-image:linear-gradient(180deg,#000 0%,transparent 23%,transparent 77%,#000 100%);-webkit-mask-image:linear-gradient(180deg,#000 0%,transparent 23%,transparent 77%,#000 100%)}
    .snapin-ny-emoji{position:absolute;left:var(--x);top:var(--y);z-index:1;font-size:var(--size);opacity:.25;filter:drop-shadow(0 0 10px rgba(255,190,110,.42));animation:snapin-ny-float var(--duration) ease-in-out var(--delay) infinite alternate;will-change:transform}
    body[data-theme="newyear"] .snapin-ambient-layer .ambient-gem{opacity:.48;filter:drop-shadow(0 0 12px rgba(255,190,110,.55)) drop-shadow(0 0 20px rgba(90,180,255,.45))}
    body[data-theme="newyear"] #snapin-theme-decoration .theme-deco{opacity:.58!important;filter:drop-shadow(0 0 12px rgba(255,190,110,.62)) drop-shadow(0 0 22px rgba(120,160,255,.5))}
    .message-area>.snapin-newyear-layer{z-index:0}
    .message-area>.empty-conversation,.message-area>.date-divider,.message-area>.message-row{z-index:1}
    @keyframes snapin-ny-fall{0%{transform:translate3d(0,-5vh,0) rotate(0);opacity:0}12%{opacity:1}88%{opacity:.8}100%{transform:translate3d(var(--drift),112vh,0) rotate(260deg);opacity:0}}
    @keyframes snapin-ny-float{0%{transform:translate3d(-8px,8px,0) rotate(-12deg) scale(.85)}100%{transform:translate3d(10px,-14px,0) rotate(14deg) scale(1.12)}}
    @keyframes snapin-ny-gradient{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}
    @keyframes snapin-ny-breathe{0%,100%{opacity:.12;letter-spacing:.04em}50%{opacity:.27;letter-spacing:.09em}}
    @media(max-width:600px){.snapin-newyear-title{top:43%;font-size:clamp(22px,7vw,34px);opacity:.16}.snapin-ny-emoji{opacity:.19}}
    @media(prefers-reduced-motion:reduce){.snapin-newyear-title,.snapin-ny-flake,.snapin-ny-emoji{animation:none!important}}
  `;
  if (!document.getElementById("snapin-newyear-style")) {
    const style = document.createElement("style");
    style.id = "snapin-newyear-style";
    style.textContent = css;
    document.head.appendChild(style);
  }

  const flakes = ["❄","❅","❆","✧","·"];
  const celebration = ["🎉","🎊","🥂","🍾","🎆","🎇","✨","🪩","🎈","⭐","💫","🌟"];
  const random = (min,max) => min + Math.random() * (max-min);
  function mountNewYearLayer(area) {
    if (!area || area.querySelector(":scope > .snapin-newyear-layer")) return;
    const layer = document.createElement("div");
    layer.className = "snapin-newyear-layer";
    layer.setAttribute("aria-hidden","true");
    const snow = Array.from({length:58},(_,index) => {
      const symbol = flakes[Math.floor(Math.random()*flakes.length)];
      const depth = index % 5;
      const size = depth === 0 ? random(3,5) : depth === 1 ? random(5,8) : depth === 2 ? random(8,11) : random(10,16);
      const className = depth === 0 || depth === 1 ? "snapin-ny-flake is-soft" : depth === 4 ? "snapin-ny-flake is-near" : "snapin-ny-flake";
      return '<span class="'+className+'" style="--x:'+random(0,100)+'%;--size:'+size+'px;--alpha:'+random(.28,.78)+';--duration:'+random(13,27)+'s;--delay:-'+random(0,27)+'s;--drift:'+random(-72,72)+'px">'+symbol+'</span>';
    }).join("");
    const emojis = Array.from({length:13},() => {
      const symbol = celebration[Math.floor(Math.random()*celebration.length)];
      return '<span class="snapin-ny-emoji" style="--x:'+random(4,94)+'%;--y:'+random(8,88)+'%;--size:'+random(16,29)+'px;--duration:'+random(5,11)+'s;--delay:-'+random(0,11)+'s">'+symbol+'</span>';
    }).join("");
    const title = document.createElement("div");
    title.className = "snapin-newyear-title";
    title.dataset.style = "1";
    title.textContent = "HAPPY NEW YEAR " + nextYear;
    layer.appendChild(title);
    layer.insertAdjacentHTML("beforeend",snow+emojis);
    area.prepend(layer);
    let styleIndex = 1;
    const styleTimer = window.setInterval(() => {
      if (!layer.isConnected) { window.clearInterval(styleTimer); return; }
      styleIndex = styleIndex % 4 + 1;
      title.dataset.style = String(styleIndex);
    },3900);
  }

  // The conversation area is part of the static app shell; mount once without a
  // document-wide observer so message updates never trigger unnecessary rescans.
  document.querySelectorAll(".message-area").forEach(mountNewYearLayer);
})();
