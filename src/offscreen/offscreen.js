/* Chrome/Edge only: the service worker can't play audio, so it sends commands here. */
const player = new NoisePlayer();

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.target !== "offscreen") return false;
  handleNoiseCommand(player, msg);
  sendResponse({ ok: true, playing: player.playing });
  return false;
});
