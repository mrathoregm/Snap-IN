// ==========================================
// 1. SUPABASE CONFIGURATION 
// ==========================================
const SUPABASE_URL = "https://qxmrjwugyoqxnvtruznd.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_c6So9hrRFHCO-sKU0_4dqQ_aDYP3bq1";
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// State Variables
let currentUser = localStorage.getItem("snappin_user") || null;
let isChromebook = localStorage.getItem("snappin_mode") === "chromebook";
let currentStream = null;
let facingMode = "user";
let peerConnection = null;

// Free Google STUN Servers for Audio/Video Call
const rtcConfig = {
  iceServers: [
    { urls: "stun:https://google.com" },
    { urls: "stun:https://google.com" }
  ]
};

// ==========================================
// 2. CUSTOM SOUND SYNTHESIZER (No MP3 Needed)
// ==========================================
function playTone(type = "notif") {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.connect(gain);
  gain.connect(ctx.destination);

  if (type === "notif") {
    osc.type = "sine";
    osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15); // A5
    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
  } else if (type === "ring") {
    osc.type = "triangle";
    osc.frequency.setValueAtTime(440, ctx.currentTime);
    osc.frequency.setValueAtTime(554.37, ctx.currentTime + 0.2);
    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.6);
    osc.start();
    osc.stop(ctx.currentTime + 0.6);
  }
}

// ==========================================
// 3. INITIALIZATION & SPLASH SCREEN
// ==========================================
window.addEventListener("DOMContentLoaded", () => {
  applyDeviceMode();

  setTimeout(() => {
    document.getElementById("splash-screen").classList.remove("active");
    if (currentUser) {
      openMainApp();
    } else {
      document.getElementById("auth-screen").classList.add("active");
    }
  }, 1800);
});

// ==========================================
// 4. AUTHENTICATION & WHATSAPP LINK
// ==========================================
document.getElementById("login-btn").addEventListener("click", async () => {
  const username = document.getElementById("username-input").value.trim();
  const password = document.getElementById("password-input").value.trim();
  const phone = document.getElementById("phone-input").value.trim();

  if (!username || !password) {
    alert("कृपया यूजरनेम और पासवर्ड दोनों भरें!");
    return;
  }

  // Save/Verify User in Supabase
  await supabase.from("app_users").upsert({
    username: username,
    password: password,
    phone: phone
  }, { onConflict: "username" });

  currentUser = username;
  localStorage.setItem("snappin_user", currentUser);
  playTone("notif");
  openMainApp();
});

document.getElementById("whatsapp-login-btn").addEventListener("click", () => {
  const tempUser = "WA_" + Math.floor(1000 + Math.random() * 9000);
  const text = encodeURIComponent(`मेरा SnapPin अकाउंट लिंक हो गया है! मेरी ID: @${tempUser}`);
  window.open(`https://wa.me{text}`, "_blank");
  currentUser = tempUser;
  localStorage.setItem("snappin_user", currentUser);
  openMainApp();
});

document.getElementById("share-wa-btn").addEventListener("click", () => {
  const link = window.location.href;
  const msg = encodeURIComponent(`आओ SnapPin पर जुड़ें! मेरी ID: @${currentUser} \nलिंक: ${link}`);
  window.open(`https://wa.me{msg}`, "_blank");
});

document.getElementById("logout-btn").addEventListener("click", () => {
  localStorage.removeItem("snappin_user");
  location.reload();
});

// ==========================================
// 5. MAIN APP & MOBILE / CHROMEBOOK SWITCH
// ==========================================
function openMainApp() {
  document.getElementById("auth-screen").classList.remove("active");
  document.getElementById("main-screen").classList.add("active");
  document.getElementById("display-username").textContent = `@${currentUser}`;
  loadFeed();
  subscribeRealtime();
}

document.getElementById("settings-btn").addEventListener("click", () => {
  document.getElementById("settings-menu").classList.toggle("hidden");
});

document.getElementById("toggle-device-mode").addEventListener("click", () => {
  isChromebook = !isChromebook;
  localStorage.setItem("snappin_mode", isChromebook ? "chromebook" : "mobile");
  applyDeviceMode();
});

function applyDeviceMode() {
  const btn = document.getElementById("toggle-device-mode");
  if (isChromebook) {
    document.body.classList.remove("mobile-mode");
    document.body.classList.add("chromebook-mode");
    if (btn) btn.textContent = "💻 Chromebook";
  } else {
    document.body.classList.remove("chromebook-mode");
    document.body.classList.add("mobile-mode");
    if (btn) btn.textContent = "📱 Mobile";
  }
}

// ==========================================
// 6. FULL-SCREEN CAMERA + AUTO COMPRESSION
// ==========================================
const cameraModal = document.getElementById("camera-modal");
const videoPreview = document.getElementById("camera-preview");
const filterSelect = document.getElementById("filter-select");

document.getElementById("open-camera-btn").addEventListener("click", startCamera);
document.getElementById("close-camera-btn").addEventListener("click", stopCamera);

document.getElementById("switch-cam-btn").addEventListener("click", () => {
  facingMode = facingMode === "user" ? "environment" : "user";
  startCamera();
});

filterSelect.addEventListener("change", () => {
  videoPreview.style.filter = filterSelect.value;
});

async function startCamera() {
  cameraModal.classList.remove("hidden");
  if (currentStream) {
    currentStream.getTracks().forEach(t => t.stop());
  }
  try {
    currentStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: facingMode },
      audio: false
    });
    videoPreview.srcObject = currentStream;
  } catch (err) {
    alert("कैमरा एक्सेस नहीं मिल पाया: " + err.message);
  }
}

function stopCamera() {
  if (currentStream) {
    currentStream.getTracks().forEach(t => t.stop());
  }
  cameraModal.classList.add("hidden");
}

// Capture & Compress Photo + 30-Day Expiry
document.getElementById("capture-btn").addEventListener("click", async () => {
  const canvas = document.getElementById("photo-canvas");
  const ctx = canvas.getContext("2d");

  // Auto-compress resolution to save Supabase free storage
  const maxWidth = 720;
  const scale = maxWidth / videoPreview.videoWidth;
  canvas.width = maxWidth;
  canvas.height = videoPreview.videoHeight * scale;

  ctx.filter = filterSelect.value;
  ctx.drawImage(videoPreview, 0, 0, canvas.width, canvas.height);

  // Convert to compressed JPEG (0.7 quality)
  const compressedDataUrl = canvas.toDataURL("image/jpeg", 0.7);
  stopCamera();

  // Set expiry to 30 days from now
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

  await supabase.from("snaps").insert({
    sender: currentUser,
    type: "photo",
    content: compressedDataUrl,
    reactions: "❤️:0,😂:0,🔥:0,👀:0",
    expires_at: expiresAt
  });

  playTone("notif");
  loadFeed();
});

// ==========================================
// 7. LIVE LOCATION SHARING
// ==========================================
document.getElementById("send-location-btn").addEventListener("click", () => {
  if (!navigator.geolocation) {
    alert("आपके ब्राउज़र में लोकेशन सपोर्ट नहीं है।");
    return;
  }
  navigator.geolocation.getCurrentPosition(async (pos) => {
    const mapUrl = `https://google.com{pos.coords.latitude},${pos.coords.longitude}`;
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

    await supabase.from("snaps").insert({
      sender: currentUser,
      type: "location",
      content: mapUrl,
      reactions: "❤️:0,😂:0,🔥:0,👀:0",
      expires_at: expiresAt
    });

    playTone("notif");
    loadFeed();
  }, () => alert("लोकेशन परमिशन ऑन करें।"));
});

// ==========================================
// 8. LOAD FEED (LEFT-RIGHT BOXES + AUTO DELETE)
// ==========================================
async function loadFeed() {
  const nowIso = new Date().toISOString();

  // Auto-delete expired snaps (older than 30 days)
  await supabase.from("snaps").delete().lt("expires_at", nowIso);

  const { data } = await supabase
    .from("snaps")
    .select("*")
    .order("created_at", { ascending: true })
    .limit(50);

  const container = document.getElementById("feed-container");
  container.innerHTML = "";

  if (!data) return;

  data.forEach((item, index) => {
    // Left-Right alternating box alignment
    const sideClass = index % 2 === 0 ? "left" : "right";
    const box = document.createElement("div");
    box.className = `snap-box ${sideClass}`;

    let bodyHtml = "";
    if (item.type === "photo") {
      bodyHtml = `
        <div class="snap-img-wrapper">
          <img src="${item.content}" alt="Snap" />
          <button class="download-btn" onclick="downloadSnap('${item.content}')">⬇️ Save</button>
        </div>
      `;
    } else if (item.type === "location") {
      bodyHtml = `
        <a href="${item.content}" target="_blank" style="color:#38bdf8; font-weight:600; text-decoration:none;">
          📍 लाइव लोकेशन देखें (Google Maps) ↗
        </a>
      `;
    }

    box.innerHTML = `
      <div class="snap-meta">
        <span>@${item.sender}</span>
        <span>30d auto-vanish</span>
      </div>
      ${bodyHtml}
      <div class="reaction-bar">
        <button class="react-btn" onclick="reactSnap(${item.id}, '❤️')">❤️</button>

        😂
🔥
👀
${item.reactions || ""}

`;
container.appendChild(box);
});
container.scrollTop = container.scrollHeight;
}
// Manual Gallery Download Only When Clicked
window.downloadSnap = function(dataUrl) {
const a = document.createElement("a");
a.href = dataUrl;
a.download = SnapPin_${Date.now()}.jpg;
a.click();
};
// Quick Emoji Reaction
window.reactSnap = async function(id, emoji) {
const { data } = await supabase.from("snaps").select("reactions").eq("id", id).single();
const updated = (data?.reactions || "") + " " + emoji;
await supabase.from("snaps").update({ reactions: updated }).eq("id", id);
loadFeed();
};
// Realtime Updates & Top Notification
function subscribeRealtime() {
supabase
.channel("public:snaps")
.on("postgres_changes", { event: "INSERT", schema: "public", table: "snaps" }, (payload) => {
if (payload.new.sender !== currentUser) {
playTone("notif");
if (Notification.permission === "granted") {
new Notification("SnapPin नया अपडेट", {
body: @${payload.new.sender} ने नया स्नैप/लोकेशन भेजा है!
});
}
}
loadFeed();
})
.subscribe();
}
document.getElementById("enable-notif-btn").addEventListener("click", () => {
Notification.requestPermission().then(perm => {
if (perm === "granted") alert("नोटिफिकेशन चालू हो गए हैं!");
});
});
// ==========================================
// 9. 1-ON-1 AUDIO / VIDEO CALL (WebRTC)
// ==========================================
document.getElementById("start-audio-call").addEventListener("click", () => startCall(false));
document.getElementById("start-video-call").addEventListener("click", () => startCall(true));
document.getElementById("end-call-btn").addEventListener("click", endCall);
async function startCall(withVideo) {
document.getElementById("call-modal").classList.remove("hidden");
document.getElementById("call-status").textContent = withVideo ? "वीडियो कॉल चल रही है..." : "ऑडियो कॉल चल रही है...";
playTone("ring");
try {
currentStream = await navigator.mediaDevices.getUserMedia({
video: withVideo,
audio: true
});
document.getElementById("local-video").srcObject = currentStream;
peerConnection = new RTCPeerConnection(rtcConfig);
currentStream.getTracks().forEach(track => peerConnection.addTrack(track, currentStream));
peerConnection.ontrack = (event) => {
document.getElementById("remote-video").srcObject = event.streams[0];
};
} catch (err) {
alert("माइक/कैमरा परमिशन दें: " + err.message);
endCall();
}
}
function endCall() {
if (currentStream) currentStream.getTracks().forEach(t => t.stop());
if (peerConnection) peerConnection.close();
document.getElementById("call-modal").classList.add("hidden");
}


