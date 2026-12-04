const video = document.querySelector(".hero-water video");
const button = document.querySelector(".hero-motion");
video.defaultPlaybackRate = 0.75;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const english = document.documentElement.lang === "en";
const playLabel = english ? "Play the river video" : "Wasserbewegung abspielen";
const pauseLabel = english ? "Pause the river video" : "Wasserbewegung pausieren";

function updateButton() {
  button.textContent = video.paused ? (english ? "Play" : "Abspielen") : "Pause";
  button.setAttribute("aria-label", video.paused ? playLabel : pauseLabel);
}

async function playVideo() {
  video.playbackRate = video.defaultPlaybackRate;
  if (!video.hasAttribute("src")) video.src = video.dataset.src;
  try {
    await video.play();
  } catch {
    updateButton();
  }
}

function applyMotionPreference() {
  button.hidden = reducedMotion.matches;
  if (reducedMotion.matches) {
    video.pause();
    video.classList.remove("is-ready");
  } else {
    playVideo();
  }
}

video.addEventListener("playing", () => video.classList.add("is-ready"));
video.addEventListener("play", updateButton);
video.addEventListener("pause", updateButton);
video.addEventListener("error", () => {
  video.classList.remove("is-ready");
  button.hidden = true;
});
button.addEventListener("click", () => {
  if (video.paused) playVideo();
  else video.pause();
});
reducedMotion.addEventListener("change", applyMotionPreference);
applyMotionPreference();
